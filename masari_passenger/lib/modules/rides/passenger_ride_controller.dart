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
import '../../models/passenger_ride_models.dart';
import '../auth/passenger_auth_controller.dart';
import '../home/screens/passenger_home_screen.dart';
import '../ratings/screens/rate_driver_screen.dart';
import 'screens/passenger_active_ride_screen.dart';

/// حالات تحديد المسار على الخريطة
/// - pickup: المؤشر المركزي الأخضر لتحديد نقطة الانطلاق
/// - dropoff: المؤشر المركزي البرتقالي لتحديد الوجهة
/// - locked: المسار مكتمل (دبوسان + خط) ولا يتغير شيء إلا بالتعديل
enum SelectionMode { pickup, dropoff, locked }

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
  final RxString pickupAddress = 'جاري تحديد اسم المعلم...'.obs;
  final RxnInt pickupLocationId = RxnInt();
  final RxBool isPickupManuallySet = false.obs;
  final RxBool pickupNeedsConfirmation = false.obs;
  final RxBool isResolvingPickup = false.obs;
  final RxBool isResolvingDropoff = false.obs;
  final RxInt cameraRecenterTrigger = 0.obs;
  final RxDouble focusLat = defaultIbbLat.obs;
  final RxDouble focusLng = defaultIbbLng.obs;

  final RxnDouble dropoffLat = RxnDouble();
  final RxnDouble dropoffLng = RxnDouble();
  final RxString dropoffAddress = ''.obs;
  final RxnInt dropoffLocationId = RxnInt();

  final RxList<ReferenceLocationModel> referenceLocations =
      <ReferenceLocationModel>[...ReverseGeocodingService.ibbCatalog].obs;
  final RxString searchQuery = ''.obs;
  final RxList<ReferenceLocationModel> searchResults =
      <ReferenceLocationModel>[].obs;
  final RxBool isSearchingPlaces = false.obs;

  List<ReferenceLocationModel> get filteredLocations {
    final q = searchQuery.value.trim().toLowerCase();
    if (q.isEmpty) return referenceLocations;
    if (searchResults.isNotEmpty) return searchResults;
    return referenceLocations
        .where(
          (loc) =>
              loc.title.toLowerCase().contains(q) ||
              loc.addressText.toLowerCase().contains(q),
        )
        .toList();
  }

  /// بحث ذكي في قاموس معالم إب + OpenStreetMap Nominatim
  Future<void> searchIbbPlaces(String query) async {
    searchQuery.value = query;
    final trimmed = query.trim();
    final revision = ++_searchRevision;
    searchResults.clear();
    if (trimmed.isEmpty) {
      isSearchingPlaces.value = false;
      return;
    }
    isSearchingPlaces.value = true;
    try {
      final results = await ReverseGeocodingService.searchPlacesInIbb(
        trimmed,
        extraLocations: referenceLocations.toList(),
      );
      if (!isClosed && revision == _searchRevision && searchQuery.value.trim() == trimmed) {
        searchResults.assignAll(results);
      }
    } finally {
      if (!isClosed && revision == _searchRevision) isSearchingPlaces.value = false;
    }
  }

  /// وضع تحديد المسار الحالي
  final Rx<SelectionMode> selectionMode = SelectionMode.pickup.obs;

  bool get isRouteLocked => selectionMode.value == SelectionMode.locked;
  bool get hasDropoff => dropoffLat.value != null && dropoffLng.value != null;

  /// الوضع التالي بعد تثبيت الانطلاق: الوجهة، أو الاكتمال إن كانت الوجهة محددة مسبقاً
  void _afterPickupFixed() {
    selectionMode.value =
        hasDropoff ? SelectionMode.locked : SelectionMode.dropoff;
  }

  /// الدخول في وضع تعديل نقطة محددة (من زر تعديل أو بطاقة الانطلاق/الوجهة)
  void startEditing(SelectionMode mode) {
    selectionMode.value = mode;
    if (mode == SelectionMode.pickup) {
      focusLat.value = pickupLat.value;
      focusLng.value = pickupLng.value;
      cameraRecenterTrigger.value += 1;
    } else if (mode == SelectionMode.dropoff && hasDropoff) {
      focusLat.value = dropoffLat.value!;
      focusLng.value = dropoffLng.value!;
      cameraRecenterTrigger.value += 1;
    }
  }

  // فئات المركبات والتسعير وخيارات الطلب
  final RxList<VehicleCategoryModel> categories = <VehicleCategoryModel>[
    ...VehicleCategoryModel.defaultCategories,
  ].obs;
  final RxInt selectedCategoryId = 1.obs;
  final RxString paymentMethod = 'cash'.obs; // 'cash' أو 'wallet'
  final RxBool isScheduled = false.obs;
  final Rxn<DateTime> scheduledDateTime = Rxn<DateTime>();

  final Rxn<FareEstimateModel> fareEstimate = Rxn<FareEstimateModel>();
  final RxBool isEstimating = false.obs;
  final RxBool fareEstimateFailed = false.obs;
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
  final RxnInt liveDistanceMeters = RxnInt();
  final RxnInt liveEtaMinutes = RxnInt();
  final RxBool isDriverArrivedNearby = false.obs;
  final RxBool isCancelling = false.obs;

  /// نص المسافة المتبقية الحقيقية بالعربية (مثلاً: "يبعد عنك 450 متر")
  String get formattedLiveDistanceArabic {
    final meters = liveDistanceMeters.value ??
        (liveRemainingDistanceKm.value != null
            ? (liveRemainingDistanceKm.value! * 1000).round()
            : null);
    if (meters == null) return '';
    if (meters < 1000) {
      return 'يبعد عنك $meters متر';
    }
    return 'يبعد عنك ${(meters / 1000).toStringAsFixed(1)} كم';
  }

  /// نص الوقت المتوقع للوصول بالعربية (مثلاً: "يصل خلال دقيقتين")
  String get formattedLiveEtaArabic {
    final mins = liveEtaMinutes.value;
    if (mins == null) return '';
    if (mins <= 0) return 'وصل تقريباً';
    if (mins == 1) return 'يصل خلال دقيقة واحدة';
    if (mins == 2) return 'يصل خلال دقيقتين';
    if (mins <= 10) return 'يصل خلال $mins دقائق';
    return 'يصل خلال $mins دقيقة';
  }

  Timer? _driversTimer;
  int _estimateRevision = 0;
  int _pickupRevision = 0;
  int _dropoffRevision = 0;
  int _searchRevision = 0;
  int _rideStateRevision = 0;
  final lastDriverLocationTime = Rxn<DateTime>();
  final _expired = false.obs;
  Timer? _locationExpiry;
  Worker? _connectionWorker;
  bool _disconnected = false;

  bool get trackingConnected => _socketService.isConnected.value;
  bool get hasLiveFix => lastDriverLocationTime.value != null &&
      trackingConnected && !_expired.value;

  static bool validReading(double lat, double lng, DateTime? at, DateTime now) =>
      at != null && lat.isFinite && lng.isFinite && lat.abs() <= 90 &&
      lng.abs() <= 180 && (lat != 0 || lng != 0) &&
      !at.isBefore(now.subtract(const Duration(minutes: 1))) &&
      !at.isAfter(now.add(const Duration(minutes: 1)));

  Future<void> _restoreAfterReconnect() async {
    final previous = activeRide.value;
    if (previous == null) {
      await checkActiveRide();
      return;
    }
    final revision = _rideStateRevision;
    try {
      final res = await _dioClient.get(ApiEndpoints.rideById(previous.rideId));
      if (isClosed || revision != _rideStateRevision ||
          activeRide.value?.rideId != previous.rideId) {
        return;
      }
      final data = res.data['data'] as Map<String, dynamic>;
      final saved = PassengerActiveRideModel.fromJson(data);
      if (saved.rideId != previous.rideId || saved.requestId != previous.requestId) return;
      if (saved.isActive) {
        activeRide.value = saved;
      } else {
        _socketService.onRideStatusUpdated?.call(data);
      }
    } catch (_) {
      if (!isClosed && revision == _rideStateRevision) {
        _showInfo('تعذر استعادة حالة الرحلة، اضغط تحديث الحالة');
      }
    }
  }

  @override
  void onInit() {
    super.onInit();
    _bindSocketListeners();
    _connectionWorker = ever(_socketService.isConnected, (connected) {
      if (!connected) {
        _disconnected = true;
      } else if (_disconnected) {
        _disconnected = false;
        unawaited(_restoreAfterReconnect());
      }
    });
    unawaited(_initialize());
  }

  @override
  void onClose() {
    _driversTimer?.cancel();
    _locationExpiry?.cancel();
    _connectionWorker?.dispose();
    _socketService.clearActiveRideRoom();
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
    if (isClosed) return;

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
        if (!fetched.any(
          (category) => category.categoryId == selectedCategoryId.value,
        )) {
          selectedCategoryId.value = fetched.first.categoryId;
          await estimateFare();
        }
      }
    } catch (_) {}
  }

  Future<void> fetchReferenceLocations() async {
    try {
      final res = await _dioClient.get(ApiEndpoints.locations);
      final body = res.data as Map<String, dynamic>;
      final raw = body['data'] as List<dynamic>? ?? const [];
      final dbLocations = raw
          .whereType<Map<String, dynamic>>()
          .map(ReferenceLocationModel.fromJson)
          .toList();
      final merged = <ReferenceLocationModel>[...dbLocations];
      for (final fallback in ReverseGeocodingService.ibbCatalog) {
        final exists = merged.any(
          (m) => m.title.trim() == fallback.title.trim(),
        );
        if (!exists) merged.add(fallback);
      }
      referenceLocations.assignAll(merged);
    } catch (_) {
      if (referenceLocations.isEmpty) {
        referenceLocations.assignAll(ReverseGeocodingService.ibbCatalog);
      }
    }
  }

  /// تبديل وضع التحديد على الخريطة بين نقطة الانطلاق والوجهة بضغطة واحدة
  void toggleSelectionMode() {
    switch (selectionMode.value) {
      case SelectionMode.pickup:
        startEditing(SelectionMode.dropoff);
      case SelectionMode.dropoff:
      case SelectionMode.locked:
        startEditing(SelectionMode.pickup);
    }
  }

  /// تبديل (Swap) نقطة الانطلاق مع الوجهة وإعادة حساب التسعيرة تلقائياً
  Future<void> swapPickupAndDropoff() async {
    if (isResolvingPickup.value || isResolvingDropoff.value) return;
    if (dropoffLat.value == null || dropoffLng.value == null) {
      _showInfo('يرجى تحديد الوجهة أولاً قبل التبديل');
      return;
    }
    final oldPickupLat = pickupLat.value;
    final oldPickupLng = pickupLng.value;
    final oldPickupAddr = pickupAddress.value;
    final oldPickupLocId = pickupLocationId.value;

    pickupLat.value = dropoffLat.value!;
    pickupLng.value = dropoffLng.value!;
    pickupAddress.value = dropoffAddress.value;
    pickupLocationId.value = dropoffLocationId.value;
    isPickupManuallySet.value = true;
    pickupNeedsConfirmation.value = false;

    dropoffLat.value = oldPickupLat;
    dropoffLng.value = oldPickupLng;
    dropoffAddress.value = oldPickupAddr;
    dropoffLocationId.value = oldPickupLocId;

    focusLat.value = pickupLat.value;
    focusLng.value = pickupLng.value;
    cameraRecenterTrigger.value += 1;

    await estimateFare();
  }

  /// اختيار معلم مرجعي من القائمة أو البحث كنقطة انطلاق أو وجهة مع تحريك الخريطة إليه فوراً
  Future<void> selectReferenceLocation(
    ReferenceLocationModel loc, {
    String? targetMode,
  }) async {
    final mode = targetMode ??
        (selectionMode.value == SelectionMode.pickup ? 'pickup' : 'dropoff');
    final validDbId = loc.locationId > 0 ? loc.locationId : null;
    final displayLabel =
        loc.addressText.trim().isNotEmpty ? loc.addressText : loc.title;
    if (mode == 'pickup') {
      _pickupRevision++;
      isResolvingPickup.value = false;
      pickupLat.value = loc.latitude;
      pickupLng.value = loc.longitude;
      pickupAddress.value = displayLabel;
      pickupLocationId.value = validDbId;
      isPickupManuallySet.value = true;
      pickupNeedsConfirmation.value = false;
      _afterPickupFixed();
    } else {
      _dropoffRevision++;
      isResolvingDropoff.value = false;
      dropoffLat.value = loc.latitude;
      dropoffLng.value = loc.longitude;
      dropoffAddress.value = displayLabel;
      dropoffLocationId.value = validDbId;
      selectionMode.value = SelectionMode.locked;
    }
    focusLat.value = loc.latitude;
    focusLng.value = loc.longitude;
    cameraRecenterTrigger.value += 1;
    searchQuery.value = '';
    _searchRevision++;
    isSearchingPlaces.value = false;
    searchResults.clear();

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

  /// التحقق من أن الإحداثيات داخل النطاق الجغرافي لليمن (لتفادي إحداثيات المحاكي الافتراضية في أمريكا)
  bool _isInsideYemen(double lat, double lng) {
    return lat >= 12.0 && lat <= 19.5 && lng >= 41.5 && lng <= 54.5;
  }

  /// تحديد نقطة الانطلاق تلقائياً عبر GPS (لا يُعيد تعيينها إذا اختارها العميل يدوياً إلا عند الضغط على زر GPS)
  Future<void> detectCurrentLocationAsPickup({bool forceManual = false}) async {
    if (isClosed || (!forceManual && isPickupManuallySet.value)) {
      return;
    }
    if (forceManual) {
      isPickupManuallySet.value = false;
    }

    final revision = ++_pickupRevision;
    double resolvedLat = defaultIbbLat;
    double resolvedLng = defaultIbbLng;
    bool gpsAvailable = false;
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
          if (_isInsideYemen(pos.latitude, pos.longitude) &&
              validReading(pos.latitude, pos.longitude, pos.timestamp, DateTime.now())) {
            resolvedLat = double.parse(pos.latitude.toStringAsFixed(6));
            resolvedLng = double.parse(pos.longitude.toStringAsFixed(6));
            gpsAvailable = true;
          }
        }
      }
    } catch (_) {
      // في المحاكي أو عند انتهاء المهلة (4 ثوانٍ) نستخدم إحداثيات وسط مدينة إب مباشرة
    }

    // حماية إضافية: إذا قام العميل بتحديد الانطلاق يدوياً أثناء انتظار GPS لا نستبدله
    if (isClosed || revision != _pickupRevision || (!forceManual && isPickupManuallySet.value)) {
      return;
    }

    pickupLat.value = resolvedLat;
    pickupLng.value = resolvedLng;
    pickupNeedsConfirmation.value = !gpsAvailable;
    pickupLocationId.value = null;
    focusLat.value = resolvedLat;
    focusLng.value = resolvedLng;
    cameraRecenterTrigger.value += 1;

    if (forceManual && gpsAvailable) _afterPickupFixed();
    if (!gpsAvailable) {
      selectionMode.value = SelectionMode.pickup;
      pickupAddress.value = 'حدد نقطة الانطلاق يدويًا (GPS غير متاح)';
      isResolvingPickup.value = false;
      return;
    }

    isResolvingPickup.value = true;
    pickupAddress.value = 'جاري تحديد اسم المعلم...';
    final quote = estimateFare();
    try {
      final resolvedAddr = await ReverseGeocodingService.fetchRealAddress(
        resolvedLat,
        resolvedLng,
      );
      if (!isClosed && revision == _pickupRevision) {
        pickupAddress.value = resolvedAddr;
      }
    } finally {
      if (!isClosed && revision == _pickupRevision) {
        isResolvingPickup.value = false;
      }
    }
    await quote;
  }

  /// تحديث نقطة الانطلاق مباشرة عبر السيرفر (/api/v1/geo/reverse) عند النقر أو سحب الدبوس الأخضر
  Future<void> updatePickupCoords(double lat, double lng) async {
    final revision = ++_pickupRevision;
    final cleanLat = double.parse(lat.toStringAsFixed(6));
    final cleanLng = double.parse(lng.toStringAsFixed(6));
    isPickupManuallySet.value = true;
    pickupNeedsConfirmation.value = false;
    pickupLat.value = cleanLat;
    pickupLng.value = cleanLng;
    pickupLocationId.value = null;
    // التبديل التلقائي إلى وضع الوجهة (أو الاكتمال إن كانت الوجهة محددة)
    _afterPickupFixed();

    isResolvingPickup.value = true;
    pickupAddress.value = 'جاري تحديد اسم المعلم...';
    final quote = estimateFare();

    try {
      final realName =
          await ReverseGeocodingService.fetchRealAddress(cleanLat, cleanLng);
      if (!isClosed &&
          revision == _pickupRevision &&
          pickupLat.value == cleanLat &&
          pickupLng.value == cleanLng) {
        pickupAddress.value = realName;
      }
    } finally {
      if (!isClosed && revision == _pickupRevision) {
        isResolvingPickup.value = false;
      }
    }
    await quote;
  }

  /// تحديث الوجهة مباشرة عبر السيرفر (/api/v1/geo/reverse) عند النقر أو سحب الدبوس البرتقالي
  Future<void> updateDropoffCoords(double lat, double lng) async {
    final revision = ++_dropoffRevision;
    final cleanLat = double.parse(lat.toStringAsFixed(6));
    final cleanLng = double.parse(lng.toStringAsFixed(6));
    dropoffLat.value = cleanLat;
    dropoffLng.value = cleanLng;
    dropoffLocationId.value = null;

    // تثبيت الوجهة يُكمل المسار ويُخفي المؤشر المركزي
    selectionMode.value = SelectionMode.locked;

    isResolvingDropoff.value = true;
    dropoffAddress.value = 'جاري تحديد اسم المعلم...';
    final quote = estimateFare();
    try {
      final realName =
          await ReverseGeocodingService.fetchRealAddress(cleanLat, cleanLng);
      if (!isClosed &&
          revision == _dropoffRevision &&
          dropoffLat.value == cleanLat &&
          dropoffLng.value == cleanLng) {
        dropoffAddress.value = realName;
      }
    } finally {
      if (!isClosed && revision == _dropoffRevision) {
        isResolvingDropoff.value = false;
      }
    }
    await quote;
  }

  /// جلب الاسم الحقيقي لنقطة الانطلاق فقط (لا يكتب أبداً في حقل الوجهة)
  Future<void> fetchPickupAddress(double lat, double lng) async {
    final revision = _pickupRevision;
    isResolvingPickup.value = true;
    pickupAddress.value = 'جاري تحديد اسم المعلم...';
    try {
      final realName = await ReverseGeocodingService.fetchRealAddress(lat, lng);
      if (!isClosed &&
          revision == _pickupRevision &&
          pickupLat.value == lat &&
          pickupLng.value == lng) {
        pickupAddress.value = realName;
      }
    } finally {
      if (!isClosed && revision == _pickupRevision) {
        isResolvingPickup.value = false;
      }
    }
  }

  /// جلب الاسم الحقيقي للوجهة فقط (لا يكتب أبداً في حقل الانطلاق)
  Future<void> fetchDropoffAddress(double lat, double lng) async {
    final revision = _dropoffRevision;
    isResolvingDropoff.value = true;
    dropoffAddress.value = 'جاري تحديد اسم المعلم...';
    try {
      final realName = await ReverseGeocodingService.fetchRealAddress(lat, lng);
      if (!isClosed &&
          revision == _dropoffRevision &&
          dropoffLat.value == lat &&
          dropoffLng.value == lng) {
        dropoffAddress.value = realName;
      }
    } finally {
      if (!isClosed && revision == _dropoffRevision) {
        isResolvingDropoff.value = false;
      }
    }
  }

  /// النقر على الخريطة: يُطبَّق فقط في وضعي الانطلاق والوجهة، ويُتجاهل بعد اكتمال المسار
  Future<void> onMapTapped(double lat, double lng) async {
    switch (selectionMode.value) {
      case SelectionMode.pickup:
        await updatePickupCoords(lat, lng);
      case SelectionMode.dropoff:
        await updateDropoffCoords(lat, lng);
      case SelectionMode.locked:
        return;
    }
  }

  /// حساب التسعيرة المسبقة عبر POST /api/v1/pricing/estimate
  Future<void> estimateFare() async {
    if (dropoffLat.value == null || dropoffLng.value == null) return;
    final revision = ++_estimateRevision;
    final categoryId = selectedCategoryId.value;
    fareEstimate.value = null;
    fareEstimateFailed.value = false;
    isEstimating.value = true;
    try {
      final res = await _dioClient.post(
        ApiEndpoints.estimateFare,
        data: {
          'category_id': categoryId,
          'pickup_lat': pickupLat.value,
          'pickup_lng': pickupLng.value,
          'dropoff_lat': dropoffLat.value,
          'dropoff_lng': dropoffLng.value,
        },
      );
      if (isClosed || revision != _estimateRevision) return;
      final body = res.data as Map<String, dynamic>;
      final data = body['data'];
      if (body['success'] != true || data is! Map<String, dynamic>) {
        throw const FormatException('استجابة التسعير غير صالحة');
      }
      final rawEstimates = data['estimates'];
      final quote = rawEstimates is List
          ? rawEstimates.whereType<Map<String, dynamic>>().firstWhere(
              (item) =>
                  (item['category_id'] ?? item['category']?['category_id']) ==
                  categoryId,
            )
          : data;
      final estimate = FareEstimateModel.fromJson({
        ...quote,
        'distance_km': data['distance_km'] ?? quote['distance_km'],
        'duration_minutes':
            data['duration_minutes'] ?? quote['duration_minutes'],
      });
      final rawFare = quote['estimated_fare'] ?? quote['fare'];
      if (estimate.categoryId != categoryId ||
          rawFare == null ||
          !estimate.estimatedFare.isFinite ||
          estimate.estimatedFare < 0) {
        throw const FormatException('تسعيرة الفئة المطلوبة غير متاحة');
      }
      fareEstimate.value = estimate;
    } catch (_) {
      if (!isClosed && revision == _estimateRevision) {
        fareEstimateFailed.value = true;
      }
    } finally {
      if (!isClosed && revision == _estimateRevision) {
        isEstimating.value = false;
      }
    }
  }

  /// إنشاء طلب رحلة (فورية أو مجدولة) عبر POST /api/v1/ride-requests
  Future<void> confirmAndRequestRide() async {
    if (pickupNeedsConfirmation.value) {
      _showInfo('حدد موقع الانطلاق على الخريطة أو اختر معلمًا قبل الطلب');
      return;
    }
    if (dropoffLat.value == null || dropoffLng.value == null) {
      _showError('يرجى تحديد الوجهة على الخريطة أولاً');
      return;
    }
    if (isResolvingPickup.value ||
        isResolvingDropoff.value ||
        pickupAddress.value == 'جاري تحديد اسم المعلم...' ||
        dropoffAddress.value == 'جاري تحديد اسم المعلم...') {
      _showInfo('انتظر لحظة ريثما يكتمل تحديد اسم المعلم الحقيقي...');
      return;
    }
    if (isScheduled.value && scheduledDateTime.value == null) {
      _showError('يرجى اختيار موعد الرحلة المجدولة');
      return;
    }
    if (isRequestingRide.value || isEstimating.value) return;
    if (fareEstimate.value == null) {
      _showError('يرجى الحصول على أجرة الرحلة أولًا');
      return;
    }
    isRequestingRide.value = true;

    try {
      final res = await _dioClient.post(
        ApiEndpoints.createRideRequest,
        data: {
          'category_id': selectedCategoryId.value,
          'pickup_location_id': ?pickupLocationId.value,
          'pickup_address': pickupAddress.value.trim(),
          'pickup_latitude': pickupLat.value,
          'pickup_longitude': pickupLng.value,
          'dropoff_location_id': ?dropoffLocationId.value,
          'dropoff_address': dropoffAddress.value.trim(),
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
      if (isClosed) return;
      _rideStateRevision++;
      if (activeRide.value?.requestId != req.requestId) {
        pendingRequest.value = req;
      }

      _showSuccess('تم إرسال طلبك بنجاح! جارٍ البحث عن أقرب سائق متاح...');
      Get.to(() => const PassengerActiveRideScreen());
    } catch (error) {
      if (isClosed) return;
      // A response can be lost after PostgreSQL has committed the request.
      await checkActiveRide(navigateIfFound: true);
      if (pendingRequest.value != null || activeRide.value != null) return;
      _showError(DioClient.extractErrorMessage(error));
    } finally {
      isRequestingRide.value = false;
    }
  }

  Future<PassengerActiveRideModel?> checkActiveRide({
    bool navigateIfFound = false,
  }) async {
    final revision = _rideStateRevision;
    try {
      final res = await _dioClient.get(ApiEndpoints.activeRide);
      if (isClosed || revision != _rideStateRevision) return activeRide.value;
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
      final response = await _dioClient.get(ApiEndpoints.activeRideRequest);
      if (isClosed || revision != _rideStateRevision) return activeRide.value;
      final requestData = (response.data as Map<String, dynamic>)['data'];
      if (requestData is Map<String, dynamic>) {
        final request = PassengerRideRequestModel.fromJson(requestData);
        if (request.requestStatus == RideRequestStatusEnum.pending) {
          activeRide.value = null;
          pendingRequest.value = request;
          if (navigateIfFound) Get.to(() => const PassengerActiveRideScreen());
          return null;
        }
      }
      if (requestData == null) {
        _resetLiveTrackingState();
        activeRide.value = null;
        pendingRequest.value = null;
        _socketService.clearActiveRideRoom();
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
        await _dioClient.patch(
          ApiEndpoints.cancelRideRequest(pending.requestId),
        );
        _rideStateRevision++;
        pendingRequest.value = null;
        _showInfo('تم إلغاء طلب الرحلة بنجاح');
        Get.offAll(() => const PassengerHomeScreen());
        return;
      }
      if (ride == null) {
        Get.offAll(() => const PassengerHomeScreen());
        return;
      }
      await _dioClient.put(
        ApiEndpoints.cancelRide(ride.rideId),
        data: {
          'ride_status': RideStatusEnum.cancelled,
          'cancellation_reason':
              reason.trim().isNotEmpty ? reason.trim() : 'إلغاء من قِبل العميل',
        },
      );
      _resetLiveTrackingState();
      _rideStateRevision++;
      activeRide.value = null;
      pendingRequest.value = null;
      _socketService.clearActiveRideRoom();
      _showInfo('تم إلغاء الرحلة بنجاح');
      Get.offAll(() => const PassengerHomeScreen());
    } catch (error) {
      _showError(DioClient.extractErrorMessage(error));
    } finally {
      isCancelling.value = false;
    }
  }

  /// تعديل الوجهة أو نقطة الالتقاء لرحلة نشطة وإعادة حساب الأجرة لحظياً
  final RxBool isUpdatingDestination = false.obs;

  Future<bool> updateActiveRideDestination({
    double? newPickupLat,
    double? newPickupLng,
    String? newPickupAddress,
    double? newDropoffLat,
    double? newDropoffLng,
    String? newDropoffAddress,
  }) async {
    final ride = activeRide.value;
    if (ride == null || isUpdatingDestination.value) return false;
    isUpdatingDestination.value = true;
    try {
      final payload = <String, dynamic>{};
      if (newPickupLat != null && newPickupLng != null) {
        payload['pickup_latitude'] = newPickupLat;
        payload['pickup_longitude'] = newPickupLng;
        if (newPickupAddress != null && newPickupAddress.trim().isNotEmpty) {
          payload['pickup_address'] = newPickupAddress.trim();
        }
      }
      if (newDropoffLat != null && newDropoffLng != null) {
        payload['dropoff_latitude'] = newDropoffLat;
        payload['dropoff_longitude'] = newDropoffLng;
        if (newDropoffAddress != null && newDropoffAddress.trim().isNotEmpty) {
          payload['dropoff_address'] = newDropoffAddress.trim();
        }
      }

      final res = await _dioClient.put(
        ApiEndpoints.updateRideDestination(ride.rideId),
        data: payload,
      );
      final body = res.data as Map<String, dynamic>;
      if (body['data'] is Map<String, dynamic>) {
        activeRide.value = PassengerActiveRideModel.fromJson(
          body['data'] as Map<String, dynamic>,
        );
      }
      _showInfo('تم تحديث المسار والأجرة التقديرية وإشعار السائق فوراً');
      return true;
    } catch (error) {
      _showError(DioClient.extractErrorMessage(error));
      return false;
    } finally {
      isUpdatingDestination.value = false;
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

  void _resetLiveTrackingState() {
    _locationExpiry?.cancel();
    _expired.value = false;
    lastDriverLocationTime.value = null;
    liveDriverLat.value = null;
    liveDriverLng.value = null;
    liveDriverHeading.value = 0.0;
    liveRemainingDistanceKm.value = null;
    liveDistanceMeters.value = null;
    liveEtaMinutes.value = null;
    isDriverArrivedNearby.value = false;
  }

  void _bindSocketListeners() {
    _socketService.onRideAccepted = (data) {
      try {
        final ride = PassengerActiveRideModel.fromJson(data);
        if (isClosed || activeRide.value?.rideId == ride.rideId) return;
        _rideStateRevision++;
        _resetLiveTrackingState();
        pendingRequest.value = null;
        activeRide.value = ride;
        _socketService.joinRideRoom(ride.rideId);
        HapticFeedback.heavyImpact();
        _showSuccess(
          'قبل الكابتن ${ride.driverName} رحلتك وهو في الطريق إليك!',
        );
      } catch (_) {}
    };

    _socketService.onRideStatusUpdated = (data) {
      try {
        final updated = PassengerActiveRideModel.fromJson(data);
        if (activeRide.value?.rideId != updated.rideId) return;
        _rideStateRevision++;

        if (updated.rideStatus == RideStatusEnum.completed) {
          _resetLiveTrackingState();
          _socketService.clearActiveRideRoom();
          activeRide.value = null;
          pendingRequest.value = null;
          unawaited(_authController.refreshProfile());
          Get.off(() => RateDriverScreen(completedRide: updated));
        } else if (updated.rideStatus == RideStatusEnum.cancelled) {
          _resetLiveTrackingState();
          _socketService.clearActiveRideRoom();
          activeRide.value = null;
          pendingRequest.value = null;
          _showInfo('تم إلغاء الرحلة');
          Get.offAll(() => const PassengerHomeScreen());
        } else {
          activeRide.value = updated;
          if (updated.rideStatus == RideStatusEnum.arriving) {
            isDriverArrivedNearby.value = true;
            HapticFeedback.heavyImpact();
            _showInfo('الكابتن وصل إلى نقطة الانطلاق بانتظارك!');
          } else if (updated.rideStatus == RideStatusEnum.inProgress) {
            isDriverArrivedNearby.value = false;
            _showSuccess('بدأت الرحلة — نتمنى لك رحلة سعيدة!');
          }
        }
      } catch (_) {}
    };

    _socketService.onDriverLocationUpdate = (data) {
      final ride = activeRide.value;
      if (isClosed || ride == null || data['ride_id'] != ride.rideId ||
          data['driver_id'] != ride.driverId) {
        return;
      }
      final timestamp = DateTime.tryParse(data['timestamp']?.toString() ?? '');
      final lat = data['lat'];
      final lng = data['lng'];
      final previous = lastDriverLocationTime.value;
      final now = DateTime.now();
      if (lat is! num || lng is! num || timestamp == null ||
          !validReading(lat.toDouble(), lng.toDouble(), timestamp, now) ||
          (previous != null && !timestamp.isAfter(previous))) {
          return;
        }
      lastDriverLocationTime.value = timestamp;
      _expired.value = false;
      _locationExpiry?.cancel();
      _locationExpiry = Timer(timestamp.add(const Duration(minutes: 1)).difference(now), () {
        _expired.value = true;
      });
      liveDriverLat.value = lat.toDouble();
      liveDriverLng.value = lng.toDouble();
      if (data['heading'] is num) {
        liveDriverHeading.value = (data['heading'] as num).toDouble();
      }
      final distKm = data['distance_km'] ?? data['remaining_distance_km'];
      if (distKm is num) {
        liveRemainingDistanceKm.value = distKm.toDouble();
      }
      final distM = data['distance_meters'] ?? data['remaining_distance_meters'];
      if (distM is num) {
        liveDistanceMeters.value = distM.toInt();
        if (distM <= 50 &&
            activeRide.value?.rideStatus != RideStatusEnum.inProgress) {
          isDriverArrivedNearby.value = true;
        }
      }
      if (data['eta_minutes'] is num) {
        liveEtaMinutes.value = (data['eta_minutes'] as num).toInt();
      }
    };

    _socketService.onDriverArrivedNearby = (data) {
      if (isClosed || data['ride_id'] != activeRide.value?.rideId) return;
      isDriverArrivedNearby.value = true;
      HapticFeedback.heavyImpact();
      final msg =
          (data['message'] ?? 'السائق وصل إلى موقعك تقريباً (أقل من 50 متراً)!')
              .toString();
      _showSuccess(msg);
    };

    _socketService.onDriverNearPickup = (data) {
      if (isClosed || data['ride_id'] != activeRide.value?.rideId) return;
      HapticFeedback.heavyImpact();
      final msg =
          (data['passenger_message'] ?? 'السائق قريب جداً من موقعك الآن')
              .toString();
      _showInfo(msg);
    };

    _socketService.onDriverNearDropoff = (data) {
      if (isClosed || data['ride_id'] != activeRide.value?.rideId) return;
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
