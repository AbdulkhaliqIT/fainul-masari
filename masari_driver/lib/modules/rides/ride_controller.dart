import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:get/get.dart';

import '../../core/constants/api_endpoints.dart';
import '../../core/network/dio_client.dart';
import '../../core/network/socket_service.dart';
import '../../core/utils/geo_utils.dart';
import '../../models/ride_models.dart';
import '../auth/auth_controller.dart';
import '../home/driver_home_controller.dart';
import '../home/screens/driver_home_screen.dart';
import 'screens/active_ride_screen.dart';

enum RideRequestsLoadState { loading, ready, failed }

enum RideRecoveryState { checking, ready, failed }

/// وحدة التحكم باستقبال وتنفيذ الرحلات عبر REST API و Socket.IO
class RideController extends GetxController {
  final DioClient _dioClient = DioClient();
  final SocketService _socketService = SocketService();
  final AuthController _authController = Get.find<AuthController>();

  final RxList<RideRequestModel> availableRequests = <RideRequestModel>[].obs;
  final Rxn<ActiveRideModel> activeRide = Rxn<ActiveRideModel>();
  final rideRecoveryState = RideRecoveryState.checking.obs;

  static const double proximityThresholdMeters = 200.0;
  static const double nearbyRequestRadiusMeters = 15000.0;

  final RxBool isLoadingRequests = false.obs;
  final requestsLoadState = RideRequestsLoadState.loading.obs;
  final RxnInt acceptingRequestId = RxnInt();
  final RxBool isUpdatingStatus = false.obs;
  final RxInt rideLocationBroadcastCount = 0.obs;

  // حالة الاقتراب والمسافة الحية والـ ETA للرحلة النشطة
  final RxDouble distanceToTargetMeters = 0.0.obs;
  final RxInt etaToTargetMinutes = 1.obs;
  final RxBool isNearPickup = false.obs;
  final RxBool isNearDropoff = false.obs;

  final Set<String> _alertedStages = <String>{};

  Worker? _connectionWorker;
  bool _disconnected = false;
  bool _statusUncertain = false;
  Timer? _rideLocationTimer;
  Timer? _availableRequestsTimer;
  Future<void>? _availableRequestsFetch;
  Future<ActiveRideModel?>? _activeRideFetch;

  bool get _canReceiveRequests =>
      !isClosed &&
      rideRecoveryState.value == RideRecoveryState.ready &&
      _authController.currentUser.value?.availabilityStatus == 'online' &&
      activeRide.value == null;

  @override
  void onInit() {
    super.onInit();
    _bindSocketCallbacks();
    _connectionWorker = ever(_socketService.isConnected, (connected) {
      if (!connected) {
        _disconnected = true;
      } else if (_disconnected) {
        _disconnected = false;
        if (activeRide.value != null) {
          unawaited(_reconcileStatus(activeRide.value!));
        } else if (acceptingRequestId.value == null) {
          unawaited(recoverActiveRide());
        }
      }
    });
    _availableRequestsTimer = Timer.periodic(const Duration(seconds: 10), (_) {
      if (acceptingRequestId.value == null &&
          requestsLoadState.value != RideRequestsLoadState.failed) {
        unawaited(fetchAvailableRequests(background: true));
      }
    });
    unawaited(initializeRideSystem());
  }

  @override
  void onClose() {
    _connectionWorker?.dispose();
    _availableRequestsTimer?.cancel();
    _stopActiveRideLocationBroadcast();
    _socketService.clearActiveRideRoom();
    super.onClose();
  }

  /// تهيئة الاتصال اللحظي وفحص الرحلة النشطة وجلب الطلبات المتاحة
  Future<void> initializeRideSystem() async {
    final availability =
        _authController.currentUser.value?.availabilityStatus ?? 'offline';
    final isOnline = availability == 'online';

    await _socketService.connect(joinOnlineOnConnect: isOnline);
    await recoverActiveRide();
  }

  Future<void> recoverActiveRide() async {
    final ride = await checkActiveRide(navigateIfFound: true);
    if (ride == null) {
      await fetchAvailableRequests();
    }
  }

  /// استدعاء عند تحول السائق إلى online
  Future<void> onDriverWentOnline() async {
    await _socketService.connect(joinOnlineOnConnect: true);
    _socketService.joinDriversOnline();
    await fetchAvailableRequests();
  }

  /// استدعاء عند تحول السائق إلى offline
  void onDriverWentOffline() {
    _socketService.leaveDriversOnline();
    availableRequests.clear();
    requestsLoadState.value = RideRequestsLoadState.loading;
  }

  Future<ActiveRideModel?> checkActiveRide({bool navigateIfFound = false}) {
    final driverId = _authController.currentUser.value?.userId;
    if (isClosed || driverId == null) {
      return Future<ActiveRideModel?>.value();
    }
    return _activeRideFetch ??=
        _checkActiveRide(
          driverId,
          navigateIfFound: navigateIfFound,
        ).whenComplete(() {
          _activeRideFetch = null;
        });
  }

  Future<ActiveRideModel?> _checkActiveRide(
    int driverId, {
    required bool navigateIfFound,
  }) async {
    rideRecoveryState.value = RideRecoveryState.checking;
    try {
      final ride = await _findActiveDriverRide(driverId);
      if (isClosed) return null;

      if (ride != null &&
          _authController.currentUser.value?.availabilityStatus != 'on_trip') {
        await _authController.updateAvailabilityLocally('on_trip');
        if (isClosed) return null;
      }
      activeRide.value = ride;
      if (ride != null) {
        _socketService.joinRideRoom(ride.rideId);
        _startActiveRideLocationBroadcast();
      } else {
        _socketService.clearActiveRideRoom();
        _stopActiveRideLocationBroadcast();
      }
      rideRecoveryState.value = RideRecoveryState.ready;
      if (ride != null && navigateIfFound) {
        Get.to(() => const ActiveRideScreen());
      }
      return ride;
    } catch (_) {
      if (!isClosed) rideRecoveryState.value = RideRecoveryState.failed;
      return null;
    }
  }

  Future<ActiveRideModel?> _findActiveDriverRide(int driverId) async {
    final response = await _dioClient.get(ApiEndpoints.activeRide);
    final body = response.data as Map<String, dynamic>;
    if (body['success'] != true) {
      throw const FormatException('استجابة الرحلات غير صالحة');
    }
    final data = body['data'];
    if (data == null) return null;
    final row = data as Map<String, dynamic>;
    final ride = ActiveRideModel.fromJson(row);
    if (row['ride_status'] != ride.rideStatus ||
        !ride.isActive ||
        ride.rideId <= 0 ||
        ride.requestId <= 0 ||
        ride.driverId != driverId) {
      throw const FormatException('بيانات الرحلة النشطة غير صالحة');
    }
    return ride;
  }

  Future<void> fetchAvailableRequests({bool background = false}) {
    if (!_canReceiveRequests) return Future<void>.value();
    return _availableRequestsFetch ??=
        _loadAvailableRequests(background: background).whenComplete(() {
          _availableRequestsFetch = null;
        });
  }

  Future<void> _loadAvailableRequests({required bool background}) async {
    isLoadingRequests.value = true;
    if (!background) requestsLoadState.value = RideRequestsLoadState.loading;

    try {
      final response = await _dioClient.get(ApiEndpoints.availableRideRequests);
      final body = response.data as Map<String, dynamic>;
      final rawList = body['data'];
      if (body['success'] != true || rawList is! List) {
        throw const FormatException('استجابة قائمة الطلبات غير صالحة');
      }
      final requests = rawList
          .cast<Map<String, dynamic>>()
          .map(RideRequestModel.fromJson)
          .toList(growable: false);
      if (requests.any((request) => request.requestId <= 0)) {
        throw const FormatException('معرّف طلب الرحلة غير صالح');
      }
      if (!_canReceiveRequests) return;
      availableRequests.assignAll(requests);
      requestsLoadState.value = RideRequestsLoadState.ready;
    } catch (_) {
      if (_canReceiveRequests) {
        requestsLoadState.value = RideRequestsLoadState.failed;
      }
    } finally {
      isLoadingRequests.value = false;
    }
  }

  /// قبول الطلب بمعرّفه ثم متابعة الرحلة بمعرّف الرحلة الذي أعاده الخادم.
  Future<void> acceptRequest(RideRequestModel request) async {
    if (acceptingRequestId.value != null || !_canReceiveRequests) return;
    acceptingRequestId.value = request.requestId;

    try {
      final response = await _dioClient.post(
        ApiEndpoints.acceptRideRequest(request.requestId),
      );
      final body = response.data as Map<String, dynamic>;
      final data = body['data'] as Map<String, dynamic>;
      final ride = ActiveRideModel.fromJson(data);
      if (body['success'] != true ||
          ride.rideId <= 0 ||
          ride.requestId != request.requestId) {
        throw const FormatException('تعذّر تأكيد معرّف الرحلة المقبولة');
      }

      activeRide.value = ride;
      availableRequests.clear();
      requestsLoadState.value = RideRequestsLoadState.loading;
      await _authController.updateAvailabilityLocally('on_trip');

      // الانضمام لغرفة الرحلة وبث الموقع اللحظي عبر Socket.IO
      _socketService.joinRideRoom(ride.rideId);
      _startActiveRideLocationBroadcast();

      _showSuccessSnackbar(
        'تم قبول الرحلة بنجاح! توجه الآن لنقطة انطلاق الراكب.',
      );
      Get.to(() => const ActiveRideScreen());
    } catch (error) {
      final restored = await checkActiveRide(navigateIfFound: true);
      if (restored != null || isClosed) return;
      _showErrorSnackbar(
        error is FormatException
            ? error.message
            : DioClient.extractErrorMessage(error),
      );
      final ongoingFetch = _availableRequestsFetch;
      if (ongoingFetch != null) await ongoingFetch;
      await fetchAvailableRequests();
    } finally {
      acceptingRequestId.value = null;
    }
  }

  // Resolve an ambiguous write from the original ride, including terminal states.
  Future<void> _reconcileStatus(ActiveRideModel original) async {
    try {
      final response = await _dioClient.get(ApiEndpoints.rideById(original.rideId));
      if (isClosed || !identical(activeRide.value, original)) return;
      final row = response.data['data'] as Map<String, dynamic>;
      final saved = ActiveRideModel.fromJson(row);
      if (saved.rideId != original.rideId || saved.driverId != original.driverId ||
          saved.requestId != original.requestId || row['ride_status'] != saved.rideStatus) {
        return;
      }
      _statusUncertain = false;
      if (saved.rideStatus == 'completed') {
        await _handleRideCompleted(saved);
      } else if (saved.rideStatus == 'cancelled') {
        await _handleRideCancelled(message: 'أُلغيت الرحلة');
      } else {
        activeRide.value = saved;
      }
    } catch (_) {
      if (!isClosed && identical(activeRide.value, original)) {
        _statusUncertain = true;
      }
    }
  }

  /// تحديث حالة الرحلة عبر PATCH /api/v1/rides/:id/status
  Future<void> updateRideStatus(
    String nextStatus, {
    String? cancellationReason,
  }) async {
    final current = activeRide.value;
    if (current == null || isUpdatingStatus.value) return;
    isUpdatingStatus.value = true;

    try {
      if (_statusUncertain) {
        await _reconcileStatus(current);
        if (_statusUncertain) _showErrorSnackbar('تعذر التحقق من آخر قرار، أعد الاتصال أولاً');
        if (!_statusUncertain && activeRide.value?.rideStatus == current.rideStatus) {
          _showSuccessSnackbar('تم التحقق من الحالة، يمكنك إعادة المحاولة الآن');
        }
        return;
      }
      final payload = <String, dynamic>{'ride_status': nextStatus};
      if (cancellationReason != null && cancellationReason.trim().isNotEmpty) {
        payload['cancellation_reason'] = cancellationReason.trim();
      }

      final response = await _dioClient.patch(
        ApiEndpoints.rideStatus(current.rideId),
        data: payload,
      );
      final body = response.data as Map<String, dynamic>;
      final data = body['data'] as Map<String, dynamic>;
      final updatedRide = ActiveRideModel.fromJson(data);

      if (updatedRide.rideStatus == 'completed') {
        await _handleRideCompleted(updatedRide);
      } else if (updatedRide.rideStatus == 'cancelled') {
        await _handleRideCancelled(
          message: 'تم إلغاء الرحلة بنجاح وعادت حالتك إلى متصل',
        );
      } else {
        activeRide.value = updatedRide;
        _showSuccessSnackbar(_statusTransitionMessage(updatedRide.rideStatus));
      }
    } catch (error) {
      if (activeRide.value?.rideId != current.rideId) return;
      _statusUncertain = true;
      await _reconcileStatus(current);
      if (activeRide.value?.rideStatus == current.rideStatus) {
        _showErrorSnackbar(_statusUncertain
            ? 'تعذر تأكيد العملية. سنتحقق من الخادم قبل إعادة المحاولة'
            : DioClient.extractErrorMessage(error));
      }
    } finally {
      isUpdatingStatus.value = false;
    }
  }

  /// بث فوري لموقع السائق الحالي عبر Socket.IO (مع احتياطي HTTP) أثناء الرحلة النشطة
  void emitActiveRideLocationNow() {
    final ride = activeRide.value;
    if (ride == null || !ride.isActive) return;

    if (!Get.isRegistered<DriverHomeController>()) return;
    final home = Get.find<DriverHomeController>();
    if (!home.hasFreshLocation.value) return;
    recalculateActiveRideProximity(home.currentLat.value, home.currentLng.value);
    unawaited(home.sendLocationNow(manual: false));
  }

  /// حساب المسافة الحقيقية (Haversine) والـ ETA وإطلاق تنبيه الاقتراب (< 200 متر)
  void recalculateActiveRideProximity(double driverLat, double driverLng) {
    final ride = activeRide.value;
    if (ride == null || !ride.isActive) {
      isNearPickup.value = false;
      isNearDropoff.value = false;
      return;
    }

    final isDropoffStage = ride.rideStatus == 'in_progress';
    final targetLat = isDropoffStage
        ? ride.dropoffLatitude
        : ride.pickupLatitude;
    final targetLng = isDropoffStage
        ? ride.dropoffLongitude
        : ride.pickupLongitude;

    final distMeters = GeoUtils.calculateDistanceMeters(
      driverLat,
      driverLng,
      targetLat,
      targetLng,
    );
    distanceToTargetMeters.value = distMeters;
    etaToTargetMinutes.value = GeoUtils.estimateEtaMinutes(distMeters);

    final nearPickupNow =
        ride.rideStatus == 'accepted' && distMeters <= proximityThresholdMeters;
    final nearDropoffNow =
        ride.rideStatus == 'in_progress' &&
        distMeters <= proximityThresholdMeters;

    isNearPickup.value = nearPickupNow;
    isNearDropoff.value = nearDropoffNow;

    if (nearPickupNow) {
      _triggerLocalProximityAlert(
        stageKey: '${ride.rideId}:pickup',
        title: 'أنت قريب جداً من موقع الراكب',
        message:
            'أنت قريب جداً من موقع الراكب - تبعد ${distMeters.round()} متر',
      );
    } else if (nearDropoffNow) {
      _triggerLocalProximityAlert(
        stageKey: '${ride.rideId}:dropoff',
        title: 'أوشكت على الوصول للوجهة',
        message: 'أنت قريب جداً من الوجهة - تبعد ${distMeters.round()} متر',
      );
    }
  }

  /// استخراج الطلبات الواردة القريبة من السائق (< 1.5 كم) لعرضها على الخريطة
  List<(RideRequestModel, double)> getNearbyRequests(
    double driverLat,
    double driverLng,
  ) {
    final nearby = <(RideRequestModel, double)>[];
    for (final req in availableRequests) {
      final dist = GeoUtils.calculateDistanceMeters(
        driverLat,
        driverLng,
        req.pickupLatitude,
        req.pickupLongitude,
      );
      if (dist <= nearbyRequestRadiusMeters) {
        nearby.add((req, dist));
      }
    }
    nearby.sort((a, b) => a.$2.compareTo(b.$2));
    return nearby;
  }

  void _triggerLocalProximityAlert({
    required String stageKey,
    required String title,
    required String message,
  }) {
    if (_alertedStages.contains(stageKey)) return;
    _alertedStages.add(stageKey);

    // تنبيه صوتي + اهتزاز فوري
    HapticFeedback.heavyImpact();
    SystemSound.play(SystemSoundType.alert);

    Get.snackbar(
      title,
      message,
      snackPosition: SnackPosition.TOP,
      duration: const Duration(seconds: 5),
      backgroundColor: const Color(0xFFD97706),
      colorText: Colors.white,
      margin: const EdgeInsets.all(14),
      borderRadius: 14,
      icon: const Icon(Icons.notifications_active_rounded, color: Colors.white),
    );
  }

  void _bindSocketCallbacks() {
    _socketService.onNewRideRequest = (data) async {
      final requestId = int.tryParse(data['request_id'].toString());
      if (requestId == null ||
          !_canReceiveRequests ||
          availableRequests.any((request) => request.requestId == requestId)) {
        return;
      }
      await fetchAvailableRequests(background: true);
      if (requestsLoadState.value != RideRequestsLoadState.ready) return;
      for (final request in availableRequests) {
        if (request.requestId == requestId) {
          _showIncomingRequestBanner(request);
          break;
        }
      }
    };

    _socketService.onRideRequestTaken = (data) {
      final takenId = int.tryParse((data['request_id'] ?? '').toString());
      if (takenId != null) {
        availableRequests.removeWhere((r) => r.requestId == takenId);
      }
    };

    _socketService.onRideRequestCancelled = (data) {
      final cancelledId = int.tryParse(data['request_id'].toString());
      if (cancelledId != null) {
        availableRequests.removeWhere(
          (request) => request.requestId == cancelledId,
        );
      }
    };

    _socketService.onRideStatusUpdated = (data) {
      try {
        final updated = ActiveRideModel.fromJson(data);
        if (activeRide.value?.rideId != updated.rideId) return;

        if (updated.rideStatus == 'cancelled') {
          unawaited(
            _handleRideCancelled(
              message: updated.cancelledBy == 'passenger'
                  ? 'قام الراكب بإلغاء الرحلة، عادت حالتك إلى متصل'
                  : 'تم إلغاء الرحلة',
            ),
          );
        } else if (updated.rideStatus == 'completed') {
          // يتم التعامل معها غالباً من استجابة REST، هنا نحمي من التحديث المزدوج
          if (activeRide.value != null) {
            unawaited(_handleRideCompleted(updated));
          }
        } else {
          activeRide.value = updated;
        }
      } catch (_) {}
    };

    _socketService.onRideUpdated = (data) {
      try {
        final updated = ActiveRideModel.fromJson(data);
        if (activeRide.value?.rideId != updated.rideId) return;
        activeRide.value = updated;
        Get.snackbar(
          'تم تعديل مسار الرحلة',
          'الوجهة الجديدة: ${updated.dropoffAddress} • الأجرة: ${updated.estimatedFare.toStringAsFixed(0)} ر.ي',
          snackPosition: SnackPosition.TOP,
          backgroundColor: const Color(0xFF0F766E),
          colorText: Colors.white,
          margin: const EdgeInsets.all(14),
          duration: const Duration(seconds: 5),
        );
      } catch (_) {}
    };

    _socketService.onRideCancelled = (data) {
      try {
        final updated = ActiveRideModel.fromJson(data);
        if (activeRide.value?.rideId != updated.rideId) return;
        unawaited(
          _handleRideCancelled(
            message: 'قام الراكب بإلغاء الرحلة، عادت حالتك إلى متصل',
          ),
        );
      } catch (_) {}
    };

    _socketService.onDriverNearPickup = (data) {
      final meters = (data['distance_meters'] ?? 0).toString();
      final rideId = data['ride_id']?.toString() ?? '0';
      isNearPickup.value = true;
      _triggerLocalProximityAlert(
        stageKey: '$rideId:pickup',
        title: 'أنت قريب جداً من موقع الراكب',
        message: 'أنت قريب جداً من موقع الراكب - تبعد $meters متر',
      );
    };

    _socketService.onDriverNearDropoff = (data) {
      final meters = (data['distance_meters'] ?? 0).toString();
      final rideId = data['ride_id']?.toString() ?? '0';
      isNearDropoff.value = true;
      _triggerLocalProximityAlert(
        stageKey: '$rideId:dropoff',
        title: 'أوشكت على الوصول للوجهة',
        message: 'أنت قريب جداً من الوجهة - تبعد $meters متر',
      );
    };
  }

  void _startActiveRideLocationBroadcast() {
    _stopActiveRideLocationBroadcast();
    _statusUncertain = false;
    rideLocationBroadcastCount.value = 0;
    emitActiveRideLocationNow();
    // بث دوري حقيقي كل 3 ثوانٍ بالإضافة للبث الفوري عند حركة GPS كل 5 أمتار
    _rideLocationTimer = Timer.periodic(const Duration(seconds: 3), (_) {
      if (activeRide.value != null && activeRide.value!.isActive) {
        emitActiveRideLocationNow();
      } else {
        _stopActiveRideLocationBroadcast();
      }
    });
  }

  void _stopActiveRideLocationBroadcast() {
    _rideLocationTimer?.cancel();
    _rideLocationTimer = null;
  }

  Future<void> _handleRideCompleted(ActiveRideModel completedRide) async {
    if (activeRide.value?.rideId != completedRide.rideId || isClosed) return;
    _statusUncertain = false;
    _stopActiveRideLocationBroadcast();
    activeRide.value = null;
    _socketService.clearActiveRideRoom();

    // تحديث إحصائيات السائق وحالته (total_completed_rides + online) من السيرفر
    await _authController.refreshDriverStatus(showFeedback: false);
    _socketService.joinDriversOnline();
    unawaited(fetchAvailableRequests());

    Get.offAll(() => const DriverHomeScreen());

    // عرض ملخص الأجرة النهائية وتحصيلها
    final finalFare = completedRide.finalFare ?? completedRide.estimatedFare;
    final actualDist =
        completedRide.actualDistanceKm ?? completedRide.estimatedDistanceKm;
    final actualDur =
        completedRide.actualDurationMinutes ??
        completedRide.estimatedDurationMinutes;

    Get.dialog(
      AlertDialog(
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(22)),
        icon: Container(
          width: 64,
          height: 64,
          decoration: const BoxDecoration(
            color: Color(0xFFD1FAE5),
            shape: BoxShape.circle,
          ),
          child: const Icon(
            Icons.check_circle_rounded,
            color: Color(0xFF059669),
            size: 38,
          ),
        ),
        title: const Text(
          'تم إنهاء الرحلة بنجاح',
          textAlign: TextAlign.center,
          style: TextStyle(fontWeight: FontWeight.bold, fontSize: 19),
        ),
        content: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            const Text(
              'المبلغ المطلوب تحصيله نقداً من الراكب:',
              textAlign: TextAlign.center,
              style: TextStyle(fontSize: 13.5, color: Color(0xFF64748B)),
            ),
            const SizedBox(height: 10),
            Container(
              padding: const EdgeInsets.symmetric(horizontal: 20, vertical: 12),
              decoration: BoxDecoration(
                color: const Color(0xFFF0FDFA),
                borderRadius: BorderRadius.circular(14),
                border: Border.all(color: const Color(0xFF99F6E4)),
              ),
              child: Text(
                '${finalFare.toStringAsFixed(0)} ريال يمني',
                style: const TextStyle(
                  fontSize: 24,
                  fontWeight: FontWeight.bold,
                  color: Color(0xFF0F766E),
                ),
              ),
            ),
            const SizedBox(height: 14),
            Text(
              'المسافة الفعلية: ${actualDist.toStringAsFixed(2)} كم  •  المدة: $actualDur دقيقة',
              textAlign: TextAlign.center,
              style: const TextStyle(fontSize: 12.5, color: Color(0xFF475569)),
            ),
          ],
        ),
        actionsAlignment: MainAxisAlignment.center,
        actions: [
          FilledButton(
            onPressed: () => Get.back(),
            style: FilledButton.styleFrom(
              minimumSize: const Size(160, 44),
              shape: RoundedRectangleBorder(
                borderRadius: BorderRadius.circular(12),
              ),
            ),
            child: const Text('تم التحصيل'),
          ),
        ],
      ),
      barrierDismissible: false,
    );
  }

  Future<void> _handleRideCancelled({required String message}) async {
    _stopActiveRideLocationBroadcast();
    activeRide.value = null;
    _socketService.clearActiveRideRoom();

    await _authController.refreshDriverStatus(showFeedback: false);
    _socketService.joinDriversOnline();
    unawaited(fetchAvailableRequests());

    Get.offAll(() => const DriverHomeScreen());
    _showInfoSnackbar(message);
  }

  void _showIncomingRequestBanner(RideRequestModel req) {
    double driverLat = DriverHomeController.defaultIbbLat;
    double driverLng = DriverHomeController.defaultIbbLng;
    if (Get.isRegistered<DriverHomeController>()) {
      final homeCtrl = Get.find<DriverHomeController>();
      driverLat = homeCtrl.currentLat.value;
      driverLng = homeCtrl.currentLng.value;
    }

    final distToPickup = GeoUtils.calculateDistanceMeters(
      driverLat,
      driverLng,
      req.pickupLatitude,
      req.pickupLongitude,
    );
    final isNearby = distToPickup <= nearbyRequestRadiusMeters;

    if (isNearby) {
      HapticFeedback.heavyImpact();
      SystemSound.play(SystemSoundType.alert);
    }

    Get.snackbar(
      isNearby
          ? 'طلب رحلة قريب منك على بُعد ${GeoUtils.formatDistanceArabic(distToPickup)}'
          : 'طلب رحلة جديد من ${req.passengerName}',
      'الراكب: ${req.passengerName} • من: ${req.pickupAddress} ← إلى: ${req.dropoffAddress}\n'
      'المسافة: ${req.estimatedDistanceKm.toStringAsFixed(1)} كم • الأجرة: ${req.estimatedFare.toStringAsFixed(0)} ريال',
      snackPosition: SnackPosition.TOP,
      duration: const Duration(seconds: 6),
      backgroundColor: isNearby
          ? const Color(0xFF0F766E)
          : const Color(0xFF0F172A),
      colorText: Colors.white,
      margin: const EdgeInsets.all(14),
      borderRadius: 14,
      icon: const Icon(
        Icons.notifications_active_rounded,
        color: Color(0xFF34D399),
      ),
    );
  }

  String _statusTransitionMessage(String status) {
    switch (status) {
      case 'arriving':
        return 'تم إشعار الراكب بوصولك إلى نقطة الانطلاق';
      case 'in_progress':
        return 'بدأت الرحلة! نتمنى لك قيادة آمنة';
      default:
        return 'تم تحديث حالة الرحلة بنجاح';
    }
  }

  void _showSuccessSnackbar(String message) {
    Get.snackbar(
      'نجاح',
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
      'إشعار الرحلة',
      message,
      snackPosition: SnackPosition.TOP,
      backgroundColor: const Color(0xFF1D4ED8),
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
