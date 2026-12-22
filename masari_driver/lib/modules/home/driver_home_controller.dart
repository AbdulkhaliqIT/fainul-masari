import 'dart:async';
import 'dart:math' as math;

import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:geolocator/geolocator.dart';
import 'package:get/get.dart';

import '../../core/constants/api_endpoints.dart';
import '../../core/network/dio_client.dart';
import '../../core/network/socket_service.dart';
import '../auth/auth_controller.dart';
import '../rides/ride_controller.dart';
import '../vehicles/screens/vehicles_screen.dart';
import 'widgets/ibb_interactive_map.dart';

/// وحدة التحكم باللوحة الرئيسية للسائق: التوفر (Online/Offline) وبث الموقع اللحظي
class DriverHomeController extends GetxController {
  /// الإحداثيات الافتراضية لمدينة إب
  static const double defaultIbbLat = 13.9667;
  static const double defaultIbbLng = 44.1833;

  final DioClient _dioClient = DioClient();
  final SocketService _socketService = SocketService();
  final AuthController _authController = Get.find<AuthController>();

  final RxBool isTogglingAvailability = false.obs;
  final RxBool isUpdatingLocation = false.obs;

  final RxDouble currentLat = defaultIbbLat.obs;
  final RxDouble currentLng = defaultIbbLng.obs;
  final RxDouble currentHeading = 0.0.obs;
  final RxDouble currentSpeedKmh = 0.0.obs;

  final Rxn<DateTime> lastLocationSyncedAt = Rxn<DateTime>();
  final RxInt locationSyncCount = 0.obs;
  final RxString locationStatusText = 'متمركز افتراضياً على مدينة إب'.obs;
  final RxList<OnlineDriverPin> otherOnlineDrivers = <OnlineDriverPin>[].obs;

  Timer? _locationTimer;
  StreamSubscription<Position>? _gpsSubscription;

  String get availabilityStatus =>
      _authController.currentUser.value?.availabilityStatus ?? 'offline';

  bool get isOnline => availabilityStatus == 'online';
  bool get isOnTrip => availabilityStatus == 'on_trip';

  @override
  void onInit() {
    super.onInit();
    unawaited(fetchOnlineDriversLocations());
    // إذا كان السائق متصلاً أو في رحلة نشطة نبدأ البث الدوري وتتبع الـ GPS التلقائي
    if (isOnline || isOnTrip) {
      _startPeriodicLocationBroadcast();
      unawaited(_startLiveGpsStream());
    }
  }

  @override
  void onClose() {
    _stopPeriodicLocationBroadcast();
    _stopLiveGpsStream();
    super.onClose();
  }

  /// تحديث الإحداثيات عند النقر على الخريطة التفاعلية (وحساب الاتجاه heading تلقائياً)
  void updatePinFromMap(double newLat, double newLng) {
    final prevLat = currentLat.value;
    final prevLng = currentLng.value;
    if ((newLat - prevLat).abs() > 0.00001 || (newLng - prevLng).abs() > 0.00001) {
      currentHeading.value = _calculateBearing(prevLat, prevLng, newLat, newLng);
    }
    currentLat.value = double.parse(newLat.toStringAsFixed(6));
    currentLng.value = double.parse(newLng.toStringAsFixed(6));
    locationStatusText.value = 'تم تحديث النقطة على الخريطة (جاهز للإرسال)';
  }

  /// إعادة التمركز على وسط مدينة إب
  void recenterOnIbb() {
    currentLat.value = defaultIbbLat;
    currentLng.value = defaultIbbLng;
    currentHeading.value = 0.0;
    locationStatusText.value = 'تم التمركز على وسط مدينة إب';
  }

  /// تبديل حالة التوفر بين online و offline عبر PATCH /api/v1/drivers/me/availability
  Future<void> toggleAvailability() async {
    if (isTogglingAvailability.value || isOnTrip) return;

    final targetStatus = isOnline ? 'offline' : 'online';
    isTogglingAvailability.value = true;

    try {
      final response = await _dioClient.patch(
        ApiEndpoints.driverAvailability,
        data: {'availability_status': targetStatus},
      );

      final body = response.data as Map<String, dynamic>;
      final data = body['data'] as Map<String, dynamic>?;
      final newStatus =
          (data?['availability_status'] ?? targetStatus).toString();

      await _authController.updateAvailabilityLocally(newStatus);

      if (newStatus == 'online') {
        _startPeriodicLocationBroadcast();
        unawaited(_startLiveGpsStream());
        // إرسال فوري للموقع بمجرد التحول إلى متصل
        unawaited(sendLocationNow(manual: false, tryGps: true));
        if (Get.isRegistered<RideController>()) {
          unawaited(Get.find<RideController>().onDriverWentOnline());
        }
        _showSuccessSnackbar('أنت الآن متصل وجاهز لاستقبال الرحلات');
      } else {
        _stopPeriodicLocationBroadcast();
        _stopLiveGpsStream();
        if (Get.isRegistered<RideController>()) {
          Get.find<RideController>().onDriverWentOffline();
        }
        _showInfoSnackbar('تم تحويل حالتك إلى غير متصل');
      }
    } on DioException catch (error) {
      final responseData = error.response?.data;
      final errorCode = responseData is Map<String, dynamic> &&
              responseData['error'] is Map<String, dynamic>
          ? responseData['error']['code']?.toString()
          : null;

      if (error.response?.statusCode == 422 &&
          errorCode == 'NO_ACTIVE_VEHICLE') {
        _showNoActiveVehicleDialog();
      } else {
        _showErrorSnackbar(DioClient.extractErrorMessage(error));
      }
    } catch (error) {
      _showErrorSnackbar(DioClient.extractErrorMessage(error));
    } finally {
      isTogglingAvailability.value = false;
    }
  }

  /// إرسال الموقع اللحظي عبر Socket.IO مباشرة مع احتياطي HTTP (PUT /api/v1/drivers/me/location)
  Future<void> sendLocationNow({
    bool manual = true,
    bool tryGps = false,
  }) async {
    if (isUpdatingLocation.value) return;
    isUpdatingLocation.value = true;

    try {
      if (tryGps) {
        await _tryReadDeviceGps();
      }

      // ضمان أن heading ضمن النطاق [0, 360) المطابق لـ driver.validator.js
      final normalizedHeading = double.parse(
        ((currentHeading.value % 360) + 360).remainder(360).toStringAsFixed(1),
      );

      final activeRideId = Get.isRegistered<RideController>()
          ? Get.find<RideController>().activeRide.value?.rideId
          : null;

      // 1. البث المباشر عبر Socket.IO أولاً لتفادي أخطاء/تأخير HTTP
      final sentViaSocket = !manual && _socketService.sendDriverLocation(
        rideId: activeRideId,
        latitude: currentLat.value,
        longitude: currentLng.value,
        heading: normalizedHeading,
        speedKmh: currentSpeedKmh.value,
      );

      // 2. احتياطي HTTP عند انقطاع Socket أو عند الإرسال اليدوي
      if (!sentViaSocket) {
        await _dioClient.put(
          ApiEndpoints.driverLocation,
          data: {
            'latitude': currentLat.value,
            'longitude': currentLng.value,
            'heading': normalizedHeading,
          },
        );
      }

      lastLocationSyncedAt.value = DateTime.now();
      locationSyncCount.value += 1;
      locationStatusText.value = sentViaSocket
          ? 'بث حي عبر Socket.IO (${_formatTime(lastLocationSyncedAt.value!)})'
          : 'تمت المزامنة مع السيرفر (${_formatTime(lastLocationSyncedAt.value!)})';

      if (manual) {
        _showSuccessSnackbar(
          'تم إرسال الموقع بنجاح (${currentLat.value.toStringAsFixed(4)}, ${currentLng.value.toStringAsFixed(4)})',
        );
      }
    } catch (error) {
      if (manual) {
        _showErrorSnackbar(DioClient.extractErrorMessage(error));
      } else {
        locationStatusText.value = 'جارٍ إعادة مزامنة الموقع تلقائياً...';
      }
    } finally {
      isUpdatingLocation.value = false;
    }
  }

  /// محاولة قراءة موقع GPS الحقيقي بلطف دون تعطيل العمل على المتصفح
  Future<void> _tryReadDeviceGps() async {
    try {
      final serviceEnabled = await Geolocator.isLocationServiceEnabled();
      if (!serviceEnabled) return;

      var permission = await Geolocator.checkPermission();
      if (permission == LocationPermission.denied) {
        permission = await Geolocator.requestPermission();
      }
      if (permission == LocationPermission.denied ||
          permission == LocationPermission.deniedForever) {
        return;
      }

      final pos = await Geolocator.getCurrentPosition(
        locationSettings: const LocationSettings(
          accuracy: LocationAccuracy.medium,
          timeLimit: Duration(seconds: 4),
        ),
      );

      currentLat.value = double.parse(pos.latitude.toStringAsFixed(6));
      currentLng.value = double.parse(pos.longitude.toStringAsFixed(6));
      if (pos.heading.isFinite && pos.heading >= 0 && pos.heading < 360) {
        currentHeading.value = double.parse(pos.heading.toStringAsFixed(1));
      }
    } catch (_) {
      // في المتصفح أو عند رفض GPS نكمل بإحداثيات الخريطة التفاعلية
    }
  }

  void _startPeriodicLocationBroadcast() {
    _stopPeriodicLocationBroadcast();
    _locationTimer = Timer.periodic(const Duration(seconds: 10), (_) {
      if (isOnline) {
        sendLocationNow(manual: false, tryGps: false);
        unawaited(fetchOnlineDriversLocations());
      } else {
        _stopPeriodicLocationBroadcast();
      }
    });
  }

  /// جلب مواقع السائقين والمركبات المتصلة حولك من قاعدة البيانات لعرضها على الخريطة
  Future<void> fetchOnlineDriversLocations() async {
    try {
      final res = await _dioClient.get(ApiEndpoints.onlineDriversLocations);
      final body = res.data as Map<String, dynamic>;
      final list = body['data'] as List<dynamic>? ?? const [];
      otherOnlineDrivers.assignAll(
        list
            .whereType<Map<String, dynamic>>()
            .map(OnlineDriverPin.fromJson)
            .toList(),
      );
    } catch (_) {}
  }

  void _stopPeriodicLocationBroadcast() {
    _locationTimer?.cancel();
    _locationTimer = null;
  }

  /// بدء التتبع التلقائي المباشر لحركة الـ GPS لتحريك الأيقونة الخضراء مع حركة السائق الفعلية
  Future<void> _startLiveGpsStream() async {
    _stopLiveGpsStream();
    try {
      final serviceEnabled = await Geolocator.isLocationServiceEnabled();
      if (!serviceEnabled) return;

      var permission = await Geolocator.checkPermission();
      if (permission == LocationPermission.denied) {
        permission = await Geolocator.requestPermission();
      }
      if (permission == LocationPermission.denied ||
          permission == LocationPermission.deniedForever) {
        return;
      }

      _gpsSubscription = Geolocator.getPositionStream(
        locationSettings: const LocationSettings(
          accuracy: LocationAccuracy.high,
          distanceFilter: 5,
        ),
      ).listen((pos) {
        final prevLat = currentLat.value;
        final prevLng = currentLng.value;
        final newLat = double.parse(pos.latitude.toStringAsFixed(6));
        final newLng = double.parse(pos.longitude.toStringAsFixed(6));

        if (pos.heading.isFinite && pos.heading >= 0 && pos.heading < 360) {
          currentHeading.value = double.parse(pos.heading.toStringAsFixed(1));
        } else if ((newLat - prevLat).abs() > 0.00001 ||
            (newLng - prevLng).abs() > 0.00001) {
          currentHeading.value =
              _calculateBearing(prevLat, prevLng, newLat, newLng);
        }

        currentLat.value = newLat;
        currentLng.value = newLng;
        if (pos.speed.isFinite && pos.speed >= 0) {
          currentSpeedKmh.value =
              double.parse((pos.speed * 3.6).toStringAsFixed(1));
        }
        locationStatusText.value = 'تتبع GPS حي نشط';

        if (Get.isRegistered<RideController>()) {
          final rideCtrl = Get.find<RideController>();
          if (rideCtrl.activeRide.value != null &&
              rideCtrl.activeRide.value!.isActive) {
            rideCtrl.emitActiveRideLocationNow();
          }
        }
      }, onError: (_) {});
    } catch (_) {
      // في المتصفح أو عند تعطيل GPS نكمل بسلاسة بدون أخطاء
    }
  }

  void _stopLiveGpsStream() {
    _gpsSubscription?.cancel();
    _gpsSubscription = null;
  }

  /// نافذة تنبيه واضحة عند خطأ NO_ACTIVE_VEHICLE (422)
  void _showNoActiveVehicleDialog() {
    Get.dialog(
      AlertDialog(
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(20)),
        icon: Container(
          width: 56,
          height: 56,
          decoration: const BoxDecoration(
            color: Color(0xFFFEF3C7),
            shape: BoxShape.circle,
          ),
          child: const Icon(
            Icons.directions_car_outlined,
            color: Color(0xFFD97706),
            size: 30,
          ),
        ),
        title: const Text(
          'لا توجد مركبة مفعّلة',
          textAlign: TextAlign.center,
          style: TextStyle(fontWeight: FontWeight.bold, fontSize: 18),
        ),
        content: const Text(
          'يجب إضافة مركبة وتفعيلها من الإدارة قبل التحول إلى متصل',
          textAlign: TextAlign.center,
          style: TextStyle(fontSize: 14.5, height: 1.5, color: Color(0xFF475569)),
        ),
        actionsAlignment: MainAxisAlignment.center,
        actions: [
          OutlinedButton(
            onPressed: () => Get.back(),
            child: const Text('إغلاق'),
          ),
          FilledButton.icon(
            onPressed: () {
              Get.back();
              Get.to(() => const VehiclesScreen());
            },
            icon: const Icon(Icons.directions_car_filled_rounded, size: 18),
            label: const Text('الانتقال إلى مركباتي'),
          ),
        ],
      ),
    );
  }

  double _calculateBearing(double lat1, double lng1, double lat2, double lng2) {
    final phi1 = lat1 * math.pi / 180;
    final phi2 = lat2 * math.pi / 180;
    final dLambda = (lng2 - lng1) * math.pi / 180;
    final y = math.sin(dLambda) * math.cos(phi2);
    final x = math.cos(phi1) * math.sin(phi2) -
        math.sin(phi1) * math.cos(phi2) * math.cos(dLambda);
    final theta = math.atan2(y, x);
    return ((theta * 180 / math.pi) + 360) % 360;
  }

  String _formatTime(DateTime dt) {
    final h = dt.hour.toString().padLeft(2, '0');
    final m = dt.minute.toString().padLeft(2, '0');
    final s = dt.second.toString().padLeft(2, '0');
    return '$h:$m:$s';
  }

  void _showSuccessSnackbar(String message) {
    Get.snackbar(
      'تم',
      message,
      snackPosition: SnackPosition.TOP,
      backgroundColor: const Color(0xFF0F766E),
      colorText: Colors.white,
      margin: const EdgeInsets.all(16),
      borderRadius: 12,
      icon: const Icon(Icons.check_circle_outline, color: Colors.white),
    );
  }

  void _showInfoSnackbar(String message) {
    Get.snackbar(
      'تحديث التوفر',
      message,
      snackPosition: SnackPosition.TOP,
      backgroundColor: const Color(0xFF334155),
      colorText: Colors.white,
      margin: const EdgeInsets.all(16),
      borderRadius: 12,
      icon: const Icon(Icons.info_outline, color: Colors.white),
    );
  }

  void _showErrorSnackbar(String message) {
    Get.snackbar(
      'تنبيه',
      message,
      snackPosition: SnackPosition.TOP,
      backgroundColor: const Color(0xFFDC2626),
      colorText: Colors.white,
      margin: const EdgeInsets.all(16),
      borderRadius: 12,
      icon: const Icon(Icons.error_outline, color: Colors.white),
    );
  }
}
