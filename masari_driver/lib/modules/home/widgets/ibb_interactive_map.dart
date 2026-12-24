import 'dart:math' as math;

import 'package:flutter/material.dart';
import 'package:flutter_map/flutter_map.dart';
import 'package:latlong2/latlong.dart';

import '../../../core/services/reverse_geocoding_service.dart';

/// نموذج دبوس طلب رحلة قريب من السائق (< 1.5 كم) يُعرض على الخريطة
class NearbyRequestPin {
  final int requestId;
  final String passengerName;
  final double latitude;
  final double longitude;
  final String distanceText;
  final double estimatedFare;

  const NearbyRequestPin({
    required this.requestId,
    required this.passengerName,
    required this.latitude,
    required this.longitude,
    required this.distanceText,
    required this.estimatedFare,
  });
}

/// نموذج سائق/مركبة متصلة حالياً حول السائق تُعرض مباشرة من قاعدة البيانات
class OnlineDriverPin {
  final int driverId;
  final String fullName;
  final String availabilityStatus;
  final double latitude;
  final double longitude;
  final double heading;
  final String? plateNumber;

  const OnlineDriverPin({
    required this.driverId,
    required this.fullName,
    required this.availabilityStatus,
    required this.latitude,
    required this.longitude,
    required this.heading,
    this.plateNumber,
  });

  factory OnlineDriverPin.fromJson(Map<String, dynamic> json) {
    return OnlineDriverPin(
      driverId: (json['driver_id'] is int)
          ? json['driver_id'] as int
          : int.tryParse((json['driver_id'] ?? '0').toString()) ?? 0,
      fullName: (json['full_name'] ?? 'سائق مساري').toString(),
      availabilityStatus: (json['availability_status'] ?? 'online').toString(),
      latitude: (json['latitude'] is num)
          ? (json['latitude'] as num).toDouble()
          : double.tryParse((json['latitude'] ?? '0').toString()) ?? 0.0,
      longitude: (json['longitude'] is num)
          ? (json['longitude'] as num).toDouble()
          : double.tryParse((json['longitude'] ?? '0').toString()) ?? 0.0,
      heading: (json['heading'] is num)
          ? (json['heading'] as num).toDouble()
          : double.tryParse((json['heading'] ?? '0').toString()) ?? 0.0,
      plateNumber: json['plate_number']?.toString(),
    );
  }
}

enum _MapTileStyle { satellite, streets }

enum _MapThemeMode { auto, night, day }

/// خريطة قمر صناعي هجينة عالية الوضوح بأسماء الشوارع العربية (Google Hybrid AR)
/// مع أيقونة سائق خضراء مستقرة وواضحة، وخط مسار حي وعلامات الراكب والوجهة
class IbbInteractiveMap extends StatefulWidget {
  final double latitude;
  final double longitude;
  final double heading;
  final bool isOnline;
  final void Function(double lat, double lng) onSelectLocation;
  final VoidCallback onRecenter;

  final double? pickupLatitude;
  final double? pickupLongitude;
  final String? pickupLabel;
  final double? dropoffLatitude;
  final double? dropoffLongitude;
  final String? dropoffLabel;

  /// الهدف الحالي لرسم خط المسار الحي: 'pickup' أو 'dropoff'
  final String? activeTarget;
  final String? remainingDistanceText;
  final int? etaMinutes;
  final bool isNearTarget;

  final List<NearbyRequestPin> nearbyRequests;
  final List<OnlineDriverPin> onlineDrivers;
  final bool isFullScreen;

  const IbbInteractiveMap({
    super.key,
    required this.latitude,
    required this.longitude,
    required this.heading,
    required this.isOnline,
    required this.onSelectLocation,
    required this.onRecenter,
    this.pickupLatitude,
    this.pickupLongitude,
    this.pickupLabel,
    this.dropoffLatitude,
    this.dropoffLongitude,
    this.dropoffLabel,
    this.activeTarget,
    this.remainingDistanceText,
    this.etaMinutes,
    this.isNearTarget = false,
    this.nearbyRequests = const [],
    this.onlineDrivers = const [],
    this.isFullScreen = false,
  });

  @override
  State<IbbInteractiveMap> createState() => _IbbInteractiveMapState();
}

class _IbbInteractiveMapState extends State<IbbInteractiveMap> {
  final MapController _mapController = MapController();

  static const _streetTileUrl = String.fromEnvironment(
    'MASARI_TILE_URL',
    defaultValue: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
  );
  static const _satelliteTileUrl = String.fromEnvironment('MASARI_SATELLITE_TILE_URL');
  static const _satelliteAttribution = String.fromEnvironment('MASARI_SATELLITE_ATTRIBUTION');
  static const _hasSatellite = _satelliteTileUrl != '' && _satelliteAttribution != '';
  _MapTileStyle _tileStyle = _MapTileStyle.streets;
  bool _tileError = false;
  int _tileRevision = 0;

  void _retryTiles() => setState(() {
    _tileError = false;
    _tileRevision++;
  });
  _MapThemeMode _themeMode = _MapThemeMode.auto;
  double _currentZoom = 17.0;

  /// تحديد ما إذا كان الوضع الليلي مفعّلاً (تلقائياً من 6 مساءً حتى 6 صباحاً)
  bool get _isNightActive {
    if (_themeMode == _MapThemeMode.night) return true;
    if (_themeMode == _MapThemeMode.day) return false;
    final hour = DateTime.now().hour;
    return hour >= 18 || hour < 6;
  }

  /// فلتر ليلي ناعم للقمر الصناعي (إضاءة ليلية زرقاء داكنة مريحة لعين السائق)
  static const ColorFilter _satelliteNightFilter = ColorFilter.matrix(<double>[
    0.58,
    0,
    0,
    0,
    -18,
    0,
    0.62,
    0,
    0,
    -12,
    0,
    0,
    0.78,
    0,
    12,
    0,
    0,
    0,
    1,
    0,
  ]);

  /// فلتر ليلي داكن لخريطة الشوارع العادية (مثل Google Maps Night Navigation)
  static const ColorFilter _streetsNightFilter = ColorFilter.matrix(<double>[
    -0.85,
    0,
    0,
    0,
    230,
    0,
    -0.82,
    0,
    0,
    232,
    0,
    0,
    -0.75,
    0,
    240,
    0,
    0,
    0,
    1,
    0,
  ]);
  bool _mapReady = false;
  String _currentPlaceName = 'جارٍ تحديد الشارع...';
  bool _resolvingAddress = true;
  int _geocodeReqId = 0;

  @override
  void initState() {
    super.initState();
    _resolvePlaceName(widget.latitude, widget.longitude);
  }

  @override
  void didUpdateWidget(covariant IbbInteractiveMap oldWidget) {
    super.didUpdateWidget(oldWidget);
    final moved =
        (oldWidget.latitude - widget.latitude).abs() > 0.00005 ||
        (oldWidget.longitude - widget.longitude).abs() > 0.00005;
    if (moved) {
      if (_mapReady) {
        _mapController.move(
          LatLng(widget.latitude, widget.longitude),
          _currentZoom,
        );
      }
      _resolvePlaceName(widget.latitude, widget.longitude);
    }
  }

  Future<void> _resolvePlaceName(double lat, double lng) async {
    final reqId = ++_geocodeReqId;
    if (mounted) {
      setState(() => _resolvingAddress = true);
    }
    final name = await ReverseGeocodingService.resolveAddress(lat, lng);
    if (!mounted || reqId != _geocodeReqId) return;
    setState(() {
      _currentPlaceName = name;
      _resolvingAddress = false;
    });
  }

  void _zoomBy(double delta) {
    final nextZoom = (_currentZoom + delta).clamp(10.0, 21.0);
    _currentZoom = nextZoom;
    if (_mapReady) {
      _mapController.move(_mapController.camera.center, nextZoom);
    }
    setState(() {});
  }

  void _recenterOnDriver() {
    _currentZoom = 17.0;
    if (_mapReady) {
      _mapController.move(
        LatLng(widget.latitude, widget.longitude),
        _currentZoom,
      );
    }
    widget.onRecenter();
    setState(() {});
  }

  void _toggleMapStyle() {
    setState(() {
      _tileStyle = _tileStyle == _MapTileStyle.satellite
          ? _MapTileStyle.streets
          : _MapTileStyle.satellite;
      _tileError = false;
      _tileRevision++;
    });
  }

  void _cycleThemeMode() {
    setState(() {
      _themeMode = switch (_themeMode) {
        _MapThemeMode.auto => _MapThemeMode.day,
        _MapThemeMode.day => _MapThemeMode.night,
        _MapThemeMode.night => _MapThemeMode.auto,
      };
    });
  }

  void _resetNorthCompass() {
    if (_mapReady) {
      _mapController.rotate(0.0);
    }
  }

  void _openFullScreenMap() {
    if (widget.isFullScreen) {
      Navigator.of(context).pop();
      return;
    }
    Navigator.of(context).push(
      MaterialPageRoute<void>(
        builder: (_) => Scaffold(
          backgroundColor: const Color(0xFF0F172A),
          body: SafeArea(
            child: IbbInteractiveMap(
              latitude: widget.latitude,
              longitude: widget.longitude,
              heading: widget.heading,
              isOnline: widget.isOnline,
              onSelectLocation: widget.onSelectLocation,
              onRecenter: widget.onRecenter,
              pickupLatitude: widget.pickupLatitude,
              pickupLongitude: widget.pickupLongitude,
              pickupLabel: widget.pickupLabel,
              dropoffLatitude: widget.dropoffLatitude,
              dropoffLongitude: widget.dropoffLongitude,
              dropoffLabel: widget.dropoffLabel,
              activeTarget: widget.activeTarget,
              remainingDistanceText: widget.remainingDistanceText,
              etaMinutes: widget.etaMinutes,
              isNearTarget: widget.isNearTarget,
              nearbyRequests: widget.nearbyRequests,
              onlineDrivers: widget.onlineDrivers,
              isFullScreen: true,
            ),
          ),
        ),
      ),
    );
  }

  bool get _isSatellite => _tileStyle == _MapTileStyle.satellite;
  String get _tileUrl => _isSatellite ? _satelliteTileUrl : _streetTileUrl;

  @override
  Widget build(BuildContext context) {
    final tileRevision = _tileRevision;
    final driverPoint = LatLng(widget.latitude, widget.longitude);
    final pickupPoint =
        (widget.pickupLatitude != null && widget.pickupLongitude != null)
        ? LatLng(widget.pickupLatitude!, widget.pickupLongitude!)
        : null;
    final dropoffPoint =
        (widget.dropoffLatitude != null && widget.dropoffLongitude != null)
        ? LatLng(widget.dropoffLatitude!, widget.dropoffLongitude!)
        : null;

    final activeTargetPoint = widget.activeTarget == 'dropoff'
        ? dropoffPoint
        : widget.activeTarget == 'pickup'
        ? pickupPoint
        : null;

    final polylines = <Polyline>[];
    if (pickupPoint != null && dropoffPoint != null) {
      polylines.add(
        Polyline(
          points: [pickupPoint, dropoffPoint],
          strokeWidth: 3.5,
          color: Colors.white.withValues(alpha: 0.75),
          pattern: const StrokePattern.dotted(),
        ),
      );
    }
    if (activeTargetPoint != null) {
      final routeColor = widget.isNearTarget
          ? const Color(0xFFD97706)
          : widget.activeTarget == 'dropoff'
          ? const Color(0xFFEA580C)
          : const Color(0xFF38BDF8);
      polylines.add(
        Polyline(
          points: [driverPoint, activeTargetPoint],
          strokeWidth: 5.0,
          color: routeColor,
          borderStrokeWidth: 2.0,
          borderColor: Colors.white,
        ),
      );
    }

    final driverColor = widget.isNearTarget
        ? const Color(0xFFD97706)
        : widget.isOnline
        ? const Color(0xFF059669)
        : const Color(0xFF475569);

    final markers = <Marker>[
      // 0. السائقون والمركبات المتصلة حولك مباشرة من قاعدة البيانات
      ...widget.onlineDrivers.map(
        (drv) => Marker(
          point: LatLng(drv.latitude, drv.longitude),
          width: 110,
          height: 52,
          alignment: Alignment.center,
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              Container(
                padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 2),
                decoration: BoxDecoration(
                  color: const Color(0xFF0F172A).withValues(alpha: 0.82),
                  borderRadius: BorderRadius.circular(6),
                ),
                child: Text(
                  drv.plateNumber ?? drv.fullName,
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: const TextStyle(
                    color: Colors.white,
                    fontSize: 9.5,
                    fontWeight: FontWeight.w600,
                  ),
                ),
              ),
              const SizedBox(height: 2),
              Container(
                width: 28,
                height: 28,
                decoration: BoxDecoration(
                  color: drv.availabilityStatus == 'on_trip'
                      ? const Color(0xFFF59E0B)
                      : const Color(0xFF14B8A6),
                  shape: BoxShape.circle,
                  border: Border.all(color: Colors.white, width: 2),
                ),
                child: const Icon(
                  Icons.directions_car_filled_rounded,
                  color: Colors.white,
                  size: 15,
                ),
              ),
            ],
          ),
        ),
      ),

      // 1. علامات طلبات الرحلات القريبة (< 1.5 كم)
      ...widget.nearbyRequests.map(
        (pin) => Marker(
          point: LatLng(pin.latitude, pin.longitude),
          width: 140,
          height: 58,
          alignment: Alignment.topCenter,
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              Container(
                padding: const EdgeInsets.symmetric(horizontal: 7, vertical: 3),
                decoration: BoxDecoration(
                  color: const Color(0xFF1D4ED8),
                  borderRadius: BorderRadius.circular(8),
                  boxShadow: [
                    BoxShadow(
                      color: Colors.black.withValues(alpha: 0.3),
                      blurRadius: 6,
                    ),
                  ],
                ),
                child: Text(
                  '${pin.passengerName} • ${pin.distanceText}',
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: const TextStyle(
                    color: Colors.white,
                    fontSize: 10,
                    fontWeight: FontWeight.bold,
                  ),
                ),
              ),
              const Icon(
                Icons.person_pin_circle_rounded,
                color: Color(0xFF38BDF8),
                size: 30,
              ),
            ],
          ),
        ),
      ),

      // 2. علامة موقع الراكب (Pickup)
      if (pickupPoint != null)
        Marker(
          point: pickupPoint,
          width: 130,
          height: 60,
          alignment: Alignment.topCenter,
          child: _MapPinWidget(
            icon: Icons.person_pin_circle_rounded,
            color: const Color(0xFF0284C7),
            label: widget.pickupLabel ?? 'موقع الراكب',
          ),
        ),

      // 3. علامة الوجهة (Dropoff)
      if (dropoffPoint != null)
        Marker(
          point: dropoffPoint,
          width: 120,
          height: 60,
          alignment: Alignment.topCenter,
          child: _MapPinWidget(
            icon: Icons.flag_circle_rounded,
            color: const Color(0xFFEA580C),
            label: widget.dropoffLabel ?? 'الوجهة',
          ),
        ),

      // 4. أيقونة مركبة السائق الخضراء مستقرة وواضحة بدون اهتزاز
      Marker(
        point: driverPoint,
        width: 44,
        height: 44,
        child: Container(
          decoration: BoxDecoration(
            color: driverColor,
            shape: BoxShape.circle,
            border: Border.all(color: Colors.white, width: 3),
            boxShadow: [
              BoxShadow(
                color: Colors.black.withValues(alpha: 0.38),
                blurRadius: 10,
                offset: const Offset(0, 3),
              ),
            ],
          ),
          child: Transform.rotate(
            angle: widget.heading * math.pi / 180,
            child: const Icon(
              Icons.navigation_rounded,
              color: Colors.white,
              size: 21,
            ),
          ),
        ),
      ),
    ];

    return ClipRRect(
      borderRadius: BorderRadius.circular(widget.isFullScreen ? 0 : 20),
      child: Container(
        height: widget.isFullScreen ? double.infinity : 360,
        decoration: BoxDecoration(
          color: const Color(0xFF1E293B),
          borderRadius: BorderRadius.circular(widget.isFullScreen ? 0 : 20),
          border: widget.isFullScreen
              ? null
              : Border.all(
                  color: widget.isNearTarget
                      ? const Color(0xFFD97706)
                      : const Color(0xFFCBD5E1),
                  width: widget.isNearTarget ? 2 : 1,
                ),
        ),
        child: Stack(
          children: [
            Directionality(
              textDirection: TextDirection.ltr,
              child: FlutterMap(
                mapController: _mapController,
                options: MapOptions(
                  initialCenter: driverPoint,
                  initialZoom: _currentZoom,
                  minZoom: 10.0,
                  maxZoom: 21.0,
                  onMapReady: () {
                    _mapReady = true;
                    _mapController.move(driverPoint, _currentZoom);
                  },
                  onPositionChanged: (camera, _) {
                    _currentZoom = camera.zoom;
                  },
                  onTap: (_, tappedLatLng) {
                    widget.onSelectLocation(
                      tappedLatLng.latitude,
                      tappedLatLng.longitude,
                    );
                  },
                ),
                children: [
                  TileLayer(
                    key: ValueKey('$_tileStyle-$_isNightActive-$tileRevision'),
                    urlTemplate: _tileUrl,
                    userAgentPackageName: 'com.example.masari_driver',
                    maxNativeZoom: _isSatellite ? 21 : 19,
                    maxZoom: 21.0,
                    tileDimension: 256,
                    tileBuilder: _isNightActive
                        ? (context, tileWidget, tile) => ColorFiltered(
                            colorFilter:
                                _tileStyle == _MapTileStyle.satellite
                                ? _satelliteNightFilter
                                : _streetsNightFilter,
                            child: tileWidget,
                          )
                        : null,
                    errorTileCallback: (_, _, _) {
                      if (_tileError) return;
                      WidgetsBinding.instance.addPostFrameCallback((_) {
                        if (mounted && tileRevision == _tileRevision && !_tileError) {
                          setState(() => _tileError = true);
                        }
                      });
                    },
                  ),
                  if (polylines.isNotEmpty) PolylineLayer(polylines: polylines),
                  MarkerLayer(markers: markers),
                  SafeArea(
                    child: SimpleAttributionLayer.singleLink(
                      alignment: Alignment.bottomLeft,
                      showFlutterMapPrefix: true,
                      backgroundColor: Theme.of(context).colorScheme.surface,
                      text: _isSatellite ? '© $_satelliteAttribution' : '© OpenStreetMap contributors',
                    ),
                  ),
                ],
              ),
            ),

            // شارة اسم الشارع والحي الفعلي (أعلى اليمين)
            Positioned(
              top: 10,
              right: 10,
              left: 56,
              child: Align(
                alignment: Alignment.topRight,
                child: Container(
                  padding: const EdgeInsets.symmetric(
                    horizontal: 10,
                    vertical: 6,
                  ),
                  decoration: BoxDecoration(
                    color: const Color(0xFF0F172A).withValues(alpha: 0.88),
                    borderRadius: BorderRadius.circular(12),
                  ),
                  child: Row(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      const Icon(
                        Icons.location_on_rounded,
                        size: 14,
                        color: Color(0xFF34D399),
                      ),
                      const SizedBox(width: 5),
                      Flexible(
                        child: Text(
                          _resolvingAddress
                              ? 'جارٍ تحديد الشارع...'
                              : _currentPlaceName,
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                          style: const TextStyle(
                            color: Colors.white,
                            fontSize: 11.5,
                            fontWeight: FontWeight.bold,
                          ),
                        ),
                      ),
                    ],
                  ),
                ),
              ),
            ),

            // أزرار التحكم: تكبير (+)، تصغير (-)، تمركز، وتبديل الطبقات
            Positioned(
              top: 10,
              left: 10,
              child: Column(
                children: [
                  _MapControlButton(
                    icon: Icons.add_rounded,
                    tooltip: 'تكبير (+1)',
                    onTap: () => _zoomBy(1.0),
                  ),
                  const SizedBox(height: 6),
                  _MapControlButton(
                    icon: Icons.remove_rounded,
                    tooltip: 'تصغير (-1)',
                    onTap: () => _zoomBy(-1.0),
                  ),
                  const SizedBox(height: 6),
                  _MapControlButton(
                    icon: Icons.my_location_rounded,
                    tooltip: 'التمركز على موقع السائق',
                    onTap: _recenterOnDriver,
                  ),
                  const SizedBox(height: 6),
                  if (_hasSatellite) _MapControlButton(
                    icon: Icons.layers_outlined,
                    tooltip: _tileStyle == _MapTileStyle.satellite
                        ? 'التبديل إلى خريطة الشوارع العادية'
                        : 'التبديل إلى القمر الصناعي الهجين',
                    active: _tileStyle == _MapTileStyle.satellite,
                    onTap: _toggleMapStyle,
                  ),
                  const SizedBox(height: 6),
                  _MapControlButton(
                    icon: _isNightActive
                        ? Icons.dark_mode_rounded
                        : Icons.light_mode_rounded,
                    tooltip: _themeMode == _MapThemeMode.auto
                        ? 'الوضع: تلقائي حسب الوقت (${_isNightActive ? 'ليلي' : 'نهاري'})'
                        : _themeMode == _MapThemeMode.night
                        ? 'الوضع: ليلي دائماً'
                        : 'الوضع: نهاري دائماً',
                    active: _isNightActive,
                    onTap: _cycleThemeMode,
                  ),
                  const SizedBox(height: 6),
                  _MapControlButton(
                    icon: Icons.explore_outlined,
                    tooltip: 'إعادة توجيه البوصلة للشمال',
                    onTap: _resetNorthCompass,
                  ),
                  const SizedBox(height: 6),
                  _MapControlButton(
                    icon: widget.isFullScreen
                        ? Icons.fullscreen_exit_rounded
                        : Icons.fullscreen_rounded,
                    tooltip: widget.isFullScreen
                        ? 'تصغير الخريطة'
                        : 'ملء الشاشة',
                    active: widget.isFullScreen,
                    onTap: _openFullScreenMap,
                  ),
                ],
              ),
            ),

            // العداد الحي للمسافة والـ ETA أثناء الرحلة
            if (_tileError)
              Positioned(
                left: 54, right: 12, top: 60,
                child: Material(
                  color: Theme.of(context).colorScheme.surface,
                  borderRadius: BorderRadius.circular(8),
                  child: TextButton.icon(
                    onPressed: _retryTiles,
                    icon: const Icon(Icons.refresh),
                    label: const Text('تعذّر تحميل الخريطة. إعادة المحاولة'),
                  ),
                ),
              ),
            if (widget.remainingDistanceText != null)
              Positioned(
                bottom: 34,
                left: 10,
                right: 10,
                child: Center(
                  child: Container(
                    padding: const EdgeInsets.symmetric(
                      horizontal: 14,
                      vertical: 7,
                    ),
                    decoration: BoxDecoration(
                      color: widget.isNearTarget
                          ? const Color(0xFFD97706)
                          : const Color(0xFF0F172A).withValues(alpha: 0.88),
                      borderRadius: BorderRadius.circular(999),
                      boxShadow: [
                        BoxShadow(
                          color: Colors.black.withValues(alpha: 0.25),
                          blurRadius: 8,
                        ),
                      ],
                    ),
                    child: Row(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        const Icon(
                          Icons.social_distance_rounded,
                          size: 16,
                          color: Color(0xFF34D399),
                        ),
                        const SizedBox(width: 6),
                        Text(
                          'المتبقي: ${widget.remainingDistanceText}',
                          style: const TextStyle(
                            color: Colors.white,
                            fontSize: 12,
                            fontWeight: FontWeight.bold,
                          ),
                        ),
                        if (widget.etaMinutes != null) ...[
                          const SizedBox(width: 10),
                          const Icon(
                            Icons.timer_outlined,
                            size: 15,
                            color: Color(0xFFFBBF24),
                          ),
                          const SizedBox(width: 4),
                          Text(
                            'الوصول: ${widget.etaMinutes} دقيقة',
                            style: const TextStyle(
                              color: Colors.white,
                              fontSize: 12,
                              fontWeight: FontWeight.bold,
                            ),
                          ),
                        ],
                      ],
                    ),
                  ),
                ),
              ),
          ],
        ),
      ),
    );
  }
}

class _MapPinWidget extends StatelessWidget {
  final IconData icon;
  final Color color;
  final String label;

  const _MapPinWidget({
    required this.icon,
    required this.color,
    required this.label,
  });

  @override
  Widget build(BuildContext context) {
    return Column(
      mainAxisSize: MainAxisSize.min,
      children: [
        Container(
          padding: const EdgeInsets.symmetric(horizontal: 7, vertical: 3),
          decoration: BoxDecoration(
            color: color,
            borderRadius: BorderRadius.circular(8),
            boxShadow: [
              BoxShadow(color: color.withValues(alpha: 0.35), blurRadius: 6),
            ],
          ),
          child: Text(
            label,
            maxLines: 1,
            overflow: TextOverflow.ellipsis,
            style: const TextStyle(
              color: Colors.white,
              fontSize: 10,
              fontWeight: FontWeight.bold,
            ),
          ),
        ),
        Icon(icon, color: color, size: 30),
      ],
    );
  }
}

class _MapControlButton extends StatelessWidget {
  final IconData icon;
  final String tooltip;
  final VoidCallback onTap;
  final bool active;

  const _MapControlButton({
    required this.icon,
    required this.tooltip,
    required this.onTap,
    this.active = false,
  });

  @override
  Widget build(BuildContext context) {
    return Material(
      color: active
          ? const Color(0xFF0F766E)
          : Colors.white.withValues(alpha: 0.96),
      borderRadius: BorderRadius.circular(10),
      elevation: 2,
      child: InkWell(
        onTap: onTap,
        borderRadius: BorderRadius.circular(10),
        child: Tooltip(
          message: tooltip,
          child: SizedBox(
            width: 34,
            height: 34,
            child: Icon(
              icon,
              size: 18,
              color: active ? Colors.white : const Color(0xFF0F172A),
            ),
          ),
        ),
      ),
    );
  }
}
