import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:geolocator/geolocator.dart';
import 'package:get/get.dart';

import '../../core/constants/api_endpoints.dart';
import '../../core/constants/db_enums.dart';
import '../../core/network/dio_client.dart';
import '../../core/network/socket_service.dart';
import '../../core/services/reverse_geocoding_service.dart';
import '../../core/utils/geo_utils.dart';
import '../../models/passenger_ride_models.dart';
import '../auth/passenger_auth_controller.dart';
import '../home/screens/passenger_home_screen.dart';
import '../ratings/screens/rate_driver_screen.dart';
import 'screens/passenger_active_ride_screen.dart';

/// وحدة التحكم بحجز الرحلات، التسعير المسبق، والتتبع اللحظي للعميل
class PassengerRideController extends GetxController {
  static const double defaultIbbLat = 13.9667;
  static const double defaultIbbLng = 44.1833;

  final DioClient _dioClient = DioClient();
  final SocketService _socketService = SocketService();
  final PassengerAuthController _authController =
      Get.find<PassengerAuthController>();

  // نقاط الانطلاق والوجهة والمعالم المرجعية (جدول locations)
  final RxDouble pickupLat = defaultIbbLat.obs;
  final RxDouble pickupLng = defaultIbbLng.obs;
  final RxString pickupAddress = 'وسط مدينة إب'.obs;
  final RxnInt pickupLocationId = RxnInt();

  final RxnDouble dropoffLat = RxnDouble();
  final RxnDouble dropoffLng = RxnDouble();
  final RxString dropoffAddress = ''.obs;
  final RxnInt dropoffLocationId = RxnInt();

  final RxList<ReferenceLocationModel> referenceLocations =
      <ReferenceLocationModel>[].obs;

  /// وضع النقر على الخريطة: 'pickup' أو 'dropoff'
  final RxString selectionMode = 'dropoff'.obs;

  // فئات المركبات والتسعير وخيارات الطلب
  final RxList<VehicleCategoryModel> categories =
      <VehicleCategoryModel>[...VehicleCategoryModel.defaultCategories].obs;
  final RxInt selectedCategoryId = 1.obs;
  final RxString paymentMethod = 'cash'.obs; // 'cash' أو 'wallet'
  final RxBool isScheduled = false.obs;
  final Rxn<DateTime> scheduledDateTime = Rxn<DateTime>();

  final Rxn<FareEstimateModel> fareEstimate = Rxn<FareEstimateModel>();
  final RxBool isEstimating = false.obs;
  final RxBool isRequestingRide = false.obs;

  // السائقون المتصلون حول العميل
  final RxList<OnlineDriverPin> onlineDrivers = <OnlineDriverPin>[].obs;

  // حالة الطلب المعلّق والرحلة النشطة وموقع السائق الحي
  final Rxn<PassengerRideRequestModel> pendingRequest =
      Rxn<PassengerRideRequestModel>();
  final Rxn<PassengerActiveRideModel> activeRide =
      Rxn<PassengerActiveRideModel>();
  final RxnDouble liveDriverLat = RxnDouble();
  final RxnDouble liveDriverLng = RxnDouble();
  final RxDouble liveDriverHeading = 0.0.obs;
  final RxnDouble liveRemainingDistanceKm = RxnDouble();
  final RxnInt liveEtaMinutes = RxnInt();
  final RxBool isCancelling = false.obs;

  Timer? _driversTimer;

  @override
  void onInit() {
    super.onInit();
    _bindSocketListeners();
    unawaited(_initialize());
  }

  @override
  void onClose() {
    _driversTimer?.cancel();
    super.onClose();
  }

  Future<void> _initialize() async {
    await _socketService.connect();
    await Future.wait([
      fetchCategories(),
      fetchReferenceLocations(),
      fetchOnlineDrivers(),
      detectCurrentLocationAsPickup(),
      checkActiveRide(navigateIfFound: true),
    ]);

    _driversTimer = Timer.periodic(const Duration(seconds: 12), (_) {
      unawaited(fetchOnlineDrivers());
    });
  }

  Future<void> fetchCategories() async {
    try {
      final res = await _dioClient.get(ApiEndpoints.vehicleCategories);
      final body = res.data as Map<String, dynamic>;
      final raw = body['data'] as List<dynamic>? ?? const [];
      final fetched = raw
          .whereType<Map<String, dynamic>>()
          .map(VehicleCategoryModel.fromJson)
          .toList();
      if (fetched.isNotEmpty) {
        categories.assignAll(fetched);
        selectedCategoryId.value = fetched.first.categoryId;
      }
    } catch (_) {}
  }

  Future<void> fetchReferenceLocations() async {
    try {
      final res = await _dioClient.get(ApiEndpoints.locations);
      final body = res.data as Map<String, dynamic>;
      final raw = body['data'] as List<dynamic>? ?? const [];
      referenceLocations.assignAll(
        raw
            .whereType<Map<String, dynamic>>()
            .map(ReferenceLocationModel.fromJson)
            .toList(),
      );
    } catch (_) {}
  }

  /// اختيار معلم مرجعي من جدول locations كنقطة انطلاق أو وجهة حسب الوضع النشط
  Future<void> selectReferenceLocation(ReferenceLocationModel loc) async {
    if (selectionMode.value == 'pickup') {
      pickupLat.value = loc.latitude;
      pickupLng.value = loc.longitude;
      pickupAddress.value = loc.title;
      pickupLocationId.value = loc.locationId;
    } else {
      dropoffLat.value = loc.latitude;
      dropoffLng.value = loc.longitude;
      dropoffAddress.value = loc.title;
      dropoffLocationId.value = loc.locationId;
    }
    if (dropoffLat.value != null && dropoffLng.value != null) {
      await estimateFare();
    }
  }

  Future<void> fetchOnlineDrivers() async {
    try {
      final res = await _dioClient.get(ApiEndpoints.onlineDriversLocations);
      final body = res.data as Map<String, dynamic>;
      final raw = body['data'] as List<dynamic>? ?? const [];
      onlineDrivers.assignAll(
        raw
            .whereType<Map<String, dynamic>>()
            .map(OnlineDriverPin.fromJson)
            .toList(),
      );
    } catch (_) {}
  }

  /// تحديد نقطة الانطلاق تلقائياً عبر GPS (مع بديل إب عند التعذر)
  Future<void> detectCurrentLocationAsPickup() async {
    try {
      final enabled = await Geolocator.isLocationServiceEnabled();
      if (enabled) {
        var perm = await Geolocator.checkPermission();
        if (perm == LocationPermission.denied) {
          perm = await Geolocator.requestPermission();
        }
        if (perm != LocationPermission.denied &&
            perm != LocationPermission.deniedForever) {
          final pos = await Geolocator.getCurrentPosition(
            locationSettings: const LocationSettings(
              accuracy: LocationAccuracy.medium,
              timeLimit: Duration(seconds: 4),
            ),
          );
          pickupLat.value = double.parse(pos.latitude.toStringAsFixed(6));
          pickupLng.value = double.parse(pos.longitude.toStringAsFixed(6));
          pickupLocationId.value = null;
        }
      }
    } catch (_) {}

    pickupAddress.value = await ReverseGeocodingService.resolveAddress(
      pickupLat.value,
      pickupLng.value,
    );
    if (dropoffLat.value != null && dropoffLng.value != null) {
      await estimateFare();
    }
  }

  /// النقر على الخريطة لتحديد نقطة الانطلاق أو الوجهة
  Future<void> onMapTapped(double lat, double lng) async {
    final cleanLat = double.parse(lat.toStringAsFixed(6));
    final cleanLng = double.parse(lng.toStringAsFixed(6));
    final addr = await ReverseGeocodingService.resolveAddress(cleanLat, cleanLng);

    if (selectionMode.value == 'pickup') {
      pickupLat.value = cleanLat;
      pickupLng.value = cleanLng;
      pickupAddress.value = addr;
      pickupLocationId.value = null;
    } else {
      dropoffLat.value = cleanLat;
      dropoffLng.value = cleanLng;
      dropoffAddress.value = addr;
      dropoffLocationId.value = null;
    }

    if (dropoffLat.value != null && dropoffLng.value != null) {
      await estimateFare();
    }
  }

  /// حساب التسعيرة المسبقة عبر POST /api/v1/pricing/estimate
  Future<void> estimateFare() async {
    if (dropoffLat.value == null || dropoffLng.value == null) return;
    isEstimating.value = true;
    try {
      final res = await _dioClient.post(
        ApiEndpoints.estimateFare,
        data: {
          'category_id': selectedCategoryId.value,
          'pickup_lat': pickupLat.value,
          'pickup_lng': pickupLng.value,
          'dropoff_lat': dropoffLat.value,
          'dropoff_lng': dropoffLng.value,
        },
      );
      final body = res.data as Map<String, dynamic>;
      final data = body['data'];
      if (data is Map<String, dynamic>) {
        // يدعم استجابة فئة واحدة أو قائمة estimates
        if (data['estimates'] is List && (data['estimates'] as List).isNotEmpty) {
          final list = (data['estimates'] as List).whereType<Map<String, dynamic>>();
          final match = list.firstWhere(
            (e) =>
                (e['category_id'] ?? e['category']?['category_id']) ==
                selectedCategoryId.value,
            orElse: () => list.first,
          );
          fareEstimate.value = FareEstimateModel.fromJson({
            ...match,
            'distance_km': data['distance_km'] ?? match['distance_km'],
            'duration_minutes':
                data['duration_minutes'] ?? match['duration_minutes'],
          });
        } else {
          fareEstimate.value = FareEstimateModel.fromJson(data);
        }
      }
    } catch (_) {
      // تقدير محلي احتياطي بـ Haversine
      final distM = GeoUtils.calculateDistanceMeters(
        pickupLat.value,
        pickupLng.value,
        dropoffLat.value!,
        dropoffLng.value!,
      );
      final km = (distM / 1000.0).clamp(0.2, 500.0);
      final mins = GeoUtils.estimateEtaMinutes(distM);
      final cat = categories.firstWhere(
        (c) => c.categoryId == selectedCategoryId.value,
        orElse: () => VehicleCategoryModel.defaultCategories.first,
      );
      final base = cat.baseFare ?? 500.0;
      fareEstimate.value = FareEstimateModel(
        categoryId: cat.categoryId,
        categoryName: cat.categoryName,
        distanceKm: double.parse(km.toStringAsFixed(2)),
        durationMinutes: mins,
        estimatedFare: double.parse((base + km * 200 + mins * 20).toStringAsFixed(0)),
        currency: 'YER',
      );
    } finally {
      isEstimating.value = false;
    }
  }

  /// إنشاء طلب رحلة (فورية أو مجدولة) عبر POST /api/v1/ride-requests
  Future<void> confirmAndRequestRide() async {
    if (dropoffLat.value == null || dropoffLng.value == null) {
      _showError('يرجى تحديد الوجهة على الخريطة أولاً');
      return;
    }
    if (isScheduled.value && scheduledDateTime.value == null) {
      _showError('يرجى اختيار موعد الرحلة المجدولة');
      return;
    }
    if (isRequestingRide.value) return;
    isRequestingRide.value = true;

    try {
      final res = await _dioClient.post(
        ApiEndpoints.createRideRequest,
        data: {
          'category_id': selectedCategoryId.value,
          'pickup_location_id': ?pickupLocationId.value,
          'pickup_address': pickupAddress.value.isNotEmpty
              ? pickupAddress.value
              : 'موقع العميل — إب',
          'pickup_latitude': pickupLat.value,
          'pickup_longitude': pickupLng.value,
          'dropoff_location_id': ?dropoffLocationId.value,
          'dropoff_address': dropoffAddress.value.isNotEmpty
              ? dropoffAddress.value
              : 'الوجهة المحددة — إب',
          'dropoff_latitude': dropoffLat.value,
          'dropoff_longitude': dropoffLng.value,
          'payment_method': paymentMethod.value,
          if (isScheduled.value && scheduledDateTime.value != null)
            'scheduled_at': scheduledDateTime.value!.toIso8601String(),
        },
      );

      final body = res.data as Map<String, dynamic>;
      final req = PassengerRideRequestModel.fromJson(
        body['data'] as Map<String, dynamic>,
      );
      pendingRequest.value = req;
      activeRide.value = null;

      _showSuccess('تم إرسال طلبك بنجاح! جارٍ البحث عن أقرب سائق متاح...');
      Get.to(() => const PassengerActiveRideScreen());
    } catch (error) {
      _showError(DioClient.extractErrorMessage(error));
    } finally {
      isRequestingRide.value = false;
    }
  }

  Future<PassengerActiveRideModel?> checkActiveRide({
    bool navigateIfFound = false,
  }) async {
    try {
      final res = await _dioClient.get(ApiEndpoints.activeRide);
      final body = res.data as Map<String, dynamic>;
      final data = body['data'];
      if (data is Map<String, dynamic>) {
        final ride = PassengerActiveRideModel.fromJson(data);
        if (ride.isActive) {
          activeRide.value = ride;
          pendingRequest.value = null;
          _socketService.joinRideRoom(ride.rideId);
          if (navigateIfFound) {
            Get.to(() => const PassengerActiveRideScreen());
          }
          return ride;
        }
      }
    } catch (_) {}
    return null;
  }

  Future<void> cancelActiveRide(String reason) async {
    final ride = activeRide.value;
    final pending = pendingRequest.value;
    if (isCancelling.value) return;
    isCancelling.value = true;
    try {
      if (ride == null && pending != null) {
        await _dioClient.patch(ApiEndpoints.cancelRideRequest(pending.requestId));
        pendingRequest.value = null;
        _showInfo('تم إلغاء طلب الرحلة بنجاح');
        Get.offAll(() => const PassengerHomeScreen());
        return;
      }
      if (ride == null) {
        Get.offAll(() => const PassengerHomeScreen());
        return;
      }
      await _dioClient.patch(
        ApiEndpoints.rideStatus(ride.rideId),
        data: {
          'ride_status': RideStatusEnum.cancelled,
          'cancellation_reason':
              reason.trim().isNotEmpty ? reason.trim() : 'إلغاء من قِبل العميل',
        },
      );
      activeRide.value = null;
      pendingRequest.value = null;
      _showInfo('تم إلغاء الرحلة بنجاح');
      Get.offAll(() => const PassengerHomeScreen());
    } catch (error) {
      _showError(DioClient.extractErrorMessage(error));
    } finally {
      isCancelling.value = false;
    }
  }

  /// إرسال نداء استغاثة SOS أثناء الرحلة النشطة (جدول sos_alerts)
  Future<void> triggerSosAlert() async {
    final ride = activeRide.value;
    if (ride == null) return;
    try {
      await _dioClient.post(
        ApiEndpoints.sosAlerts,
        data: {
          'ride_id': ride.rideId,
          'latitude': liveDriverLat.value ?? ride.pickupLatitude,
          'longitude': liveDriverLng.value ?? ride.pickupLongitude,
        },
      );
      HapticFeedback.heavyImpact();
      _showError('تم إرسال نداء الاستغاثة (SOS) إلى فريق الطوارئ بنجاح!');
    } catch (error) {
      _showError(DioClient.extractErrorMessage(error));
    }
  }

  Future<bool> submitRating({
    required int rideId,
    required int ratingValue,
    String? comment,
  }) async {
    try {
      await _dioClient.post(
        ApiEndpoints.rateRide(rideId),
        data: {
          'rating_value': ratingValue,
          if (comment != null && comment.trim().isNotEmpty)
            'comment': comment.trim(),
        },
      );
      _showSuccess('شكراً لتقييمك! نسعد بخدمتك دائماً.');
      return true;
    } catch (error) {
      _showError(DioClient.extractErrorMessage(error));
      return false;
    }
  }

  void _bindSocketListeners() {
    _socketService.onRideAccepted = (data) {
      try {
        final ride = PassengerActiveRideModel.fromJson(data);
        pendingRequest.value = null;
        activeRide.value = ride;
        _socketService.joinRideRoom(ride.rideId);
        HapticFeedback.heavyImpact();
        _showSuccess('قبل الكابتن ${ride.driverName} رحلتك وهو في الطريق إليك!');
      } catch (_) {}
    };

    _socketService.onRideStatusUpdated = (data) {
      try {
        final updated = PassengerActiveRideModel.fromJson(data);
        if (activeRide.value?.rideId != updated.rideId) return;

        if (updated.rideStatus == RideStatusEnum.completed) {
          activeRide.value = null;
          pendingRequest.value = null;
          unawaited(_authController.refreshProfile());
          Get.off(() => RateDriverScreen(completedRide: updated));
        } else if (updated.rideStatus == RideStatusEnum.cancelled) {
          activeRide.value = null;
          pendingRequest.value = null;
          _showInfo('تم إلغاء الرحلة');
          Get.offAll(() => const PassengerHomeScreen());
        } else {
          activeRide.value = updated;
          if (updated.rideStatus == RideStatusEnum.arriving) {
            HapticFeedback.heavyImpact();
            _showInfo('الكابتن وصل إلى نقطة الانطلاق بانتظارك!');
          } else if (updated.rideStatus == RideStatusEnum.inProgress) {
            _showSuccess('بدأت الرحلة — نتمنى لك رحلة سعيدة!');
          }
        }
      } catch (_) {}
    };

    _socketService.onDriverLocationUpdate = (data) {
      final lat = (data['lat'] is num) ? (data['lat'] as num).toDouble() : null;
      final lng = (data['lng'] is num) ? (data['lng'] as num).toDouble() : null;
      if (lat != null && lng != null) {
        liveDriverLat.value = lat;
        liveDriverLng.value = lng;
      }
      if (data['heading'] is num) {
        liveDriverHeading.value = (data['heading'] as num).toDouble();
      }
      if (data['remaining_distance_km'] is num) {
        liveRemainingDistanceKm.value =
            (data['remaining_distance_km'] as num).toDouble();
      }
      if (data['eta_minutes'] is num) {
        liveEtaMinutes.value = (data['eta_minutes'] as num).toInt();
      }
    };

    _socketService.onDriverNearPickup = (data) {
      HapticFeedback.heavyImpact();
      final msg = (data['passenger_message'] ?? 'السائق قريب جداً من موقعك الآن')
          .toString();
      _showInfo(msg);
    };

    _socketService.onDriverNearDropoff = (data) {
      final msg = (data['passenger_message'] ?? 'أوشكت على الوصول إلى وجهتك')
          .toString();
      _showInfo(msg);
    };
  }

  void _showSuccess(String message) {
    Get.snackbar(
      'مساري',
      message,
      snackPosition: SnackPosition.TOP,
      backgroundColor: const Color(0xFF0F766E),
      colorText: Colors.white,
      margin: const EdgeInsets.all(16),
      borderRadius: 12,
    );
  }

  void _showInfo(String message) {
    Get.snackbar(
      'تحديث الرحلة',
      message,
      snackPosition: SnackPosition.TOP,
      backgroundColor: const Color(0xFF1D4ED8),
      colorText: Colors.white,
      margin: const EdgeInsets.all(16),
      borderRadius: 12,
    );
  }

  void _showError(String message) {
    Get.snackbar(
      'تنبيه',
      message,
      snackPosition: SnackPosition.TOP,
      backgroundColor: const Color(0xFFDC2626),
      colorText: Colors.white,
      margin: const EdgeInsets.all(16),
      borderRadius: 12,
    );
  }
}
