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

  final observedAt = Rxn<DateTime>();
  final hasFreshLocation = false.obs;
  Timer? _expiry;
  int _gpsGeneration = 0;
  DateTime? _lastAutomaticSend;

  static bool usableFix(double lat, double lng, DateTime? at, DateTime now) =>
      lat.isFinite && lng.isFinite && lat.abs() <= 90 && lng.abs() <= 180 &&
      (lat != 0 || lng != 0) && at != null &&
      !at.isBefore(now.subtract(const Duration(minutes: 1))) &&
      !at.isAfter(now.add(const Duration(minutes: 1)));

  void _recordFix(DateTime at) {
    observedAt.value = at;
    hasFreshLocation.value = true;
    _expiry?.cancel();
    _expiry = Timer(at.add(const Duration(minutes: 1)).difference(DateTime.now()), () {
      hasFreshLocation.value = false;
      locationStatusText.value = 'آخر موقع قديم، بانتظار رصد جديد';
    });
  }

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
    _expiry?.cancel();
    super.onClose();
  }

  /// تحديث الإحداثيات عند النقر على الخريطة التفاعلية (وحساب الاتجاه heading تلقائياً)
  void updatePinFromMap(double newLat, double newLng) {
    final now = DateTime.now();
    if (!usableFix(newLat, newLng, now, now)) return;
    _recordFix(now);
    currentSpeedKmh.value = 0;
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
    observedAt.value = null;
    hasFreshLocation.value = false;
    _expiry?.cancel();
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
  Future<void> sendLocationNow({bool manual = true}) async {
    if (isClosed || isUpdatingLocation.value || (!isOnline && !isOnTrip)) return;
    final at = observedAt.value;
    final lat = currentLat.value;
    final lng = currentLng.value;
    if (at == null || !usableFix(lat, lng, at, DateTime.now())) {
      if (manual) _showInfoSnackbar('حدّد نقطة جديدة أو فعّل الموقع أولاً');
      return;
    }
    if (lastLocationSyncedAt.value != null && !at.isAfter(lastLocationSyncedAt.value!)) {
      if (manual) _showInfoSnackbar('أُرسل هذا الرصد مسبقًا');
      return;
    }
    final ride = Get.isRegistered<RideController>() ? Get.find<RideController>() : null;
    final rideId = ride?.activeRide.value?.rideId;
    if (isOnTrip && rideId == null) return;
    if (!manual) {
      final now = DateTime.now();
      if (_lastAutomaticSend != null &&
          now.difference(_lastAutomaticSend!) < const Duration(seconds: 1)) {
        return;
      }
      _lastAutomaticSend = now;
    }
    isUpdatingLocation.value = true;
    final heading = double.parse(currentHeading.value.toStringAsFixed(1)) % 360;
    try {
      final viaSocket = !manual && await _socketService.sendDriverLocation(
        observedAt: at, rideId: rideId, latitude: lat, longitude: lng,
        heading: heading, speedKmh: currentSpeedKmh.value,
      );
      if (isClosed || (!isOnline && !isOnTrip) ||
          rideId != ride?.activeRide.value?.rideId) {
        return;
      }
      if (!viaSocket) {
        // Keep the original timestamp on fallback. A lost ACK must not create a second point.
        await _dioClient.put(ApiEndpoints.driverLocation, data: {
          'latitude': lat, 'longitude': lng, 'heading': heading,
          'observed_at': at.toUtc().toIso8601String(),
        });
      }
      if (isClosed) return;
      lastLocationSyncedAt.value = at;
      locationSyncCount.value++;
      if (rideId != null && ride?.activeRide.value?.rideId == rideId) {
        ride!.rideLocationBroadcastCount.value++;
      }
      locationStatusText.value = 'آخر رصد مؤكد ${_formatTime(at.toLocal())}';
      if (manual) _showSuccessSnackbar('تم إرسال الموقع بنجاح');
    } catch (error) {
      if (isClosed) return;
      if (error is DioException && error.response?.statusCode == 409) {
        if (observedAt.value == at) {
          observedAt.value = null;
          hasFreshLocation.value = false;
          _expiry?.cancel();
          locationStatusText.value = 'الرصد قديم أو مكرر، بانتظار موقع جديد';
        }
        return;
      }
      if (manual) _showErrorSnackbar(DioClient.extractErrorMessage(error));
      locationStatusText.value = 'تعذر تأكيد المزامنة، بانتظار اتصال أو رصد جديد';
    } finally {
      isUpdatingLocation.value = false;
    }
  }

  void _startPeriodicLocationBroadcast() {
    _stopPeriodicLocationBroadcast();
    _locationTimer = Timer.periodic(const Duration(seconds: 10), (_) {
      if (isOnline) {
        unawaited(sendLocationNow(manual: false));
        unawaited(fetchOnlineDriversLocations());
      } else if (!isOnTrip) {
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
    final generation = _gpsGeneration;
    try {
      final serviceEnabled = await Geolocator.isLocationServiceEnabled();
      if (!serviceEnabled) {
        locationStatusText.value = 'خدمة الموقع متوقفة، يمكنك تحديد نقطة يدويًا';
        return;
      }

      var permission = await Geolocator.checkPermission();
      if (permission == LocationPermission.denied) {
        permission = await Geolocator.requestPermission();
      }
      if (permission == LocationPermission.denied ||
          permission == LocationPermission.deniedForever) {
        locationStatusText.value = 'إذن الموقع غير متاح، يمكنك تحديد نقطة يدويًا';
        return;
      }
      if (generation != _gpsGeneration || isClosed) return;

      _gpsSubscription = Geolocator.getPositionStream(
        locationSettings: const LocationSettings(
          accuracy: LocationAccuracy.high,
          distanceFilter: 5,
        ),
      ).listen((pos) {
        if (isClosed || generation != _gpsGeneration || (!isOnline && !isOnTrip)) return;
        if (!usableFix(pos.latitude, pos.longitude, pos.timestamp, DateTime.now()) ||
            (observedAt.value != null && !pos.timestamp.isAfter(observedAt.value!))) {
          return;
        }
        _recordFix(pos.timestamp);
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
        locationStatusText.value = pos.accuracy.isFinite && pos.accuracy > 0
            ? 'رصد GPS جديد، الدقة ±${pos.accuracy.round()} م'
            : 'رصد GPS جديد دون تقدير للدقة';
        if (isOnline && (lastLocationSyncedAt.value == null ||
            pos.timestamp.difference(lastLocationSyncedAt.value!) >= const Duration(seconds: 10))) {
          unawaited(sendLocationNow(manual: false));
        }

        if (Get.isRegistered<RideController>()) {
          final rideCtrl = Get.find<RideController>();
          if (rideCtrl.activeRide.value != null &&
              rideCtrl.activeRide.value!.isActive) {
            rideCtrl.emitActiveRideLocationNow();
          }
        }
      }, onError: (_) {
        locationStatusText.value = 'تعذر استقبال الموقع، تحقق من الإذن وخدمة الموقع';
      });
    } catch (_) {
      // في المتصفح أو عند تعطيل GPS نكمل بسلاسة بدون أخطاء
    }
  }

  void _stopLiveGpsStream() {
    _gpsGeneration++;
    _gpsSubscription?.cancel();
    _expiry?.cancel();
    observedAt.value = null;
    hasFreshLocation.value = false;
    // Keep the acknowledged time across an offline/online toggle. A device may
    // return its previous fix when the stream starts again.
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
