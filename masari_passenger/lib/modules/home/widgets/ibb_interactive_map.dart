import 'dart:math' as math;

import 'package:flutter/material.dart';
import 'package:flutter_map/flutter_map.dart';
import 'package:latlong2/latlong.dart';

import '../../../models/passenger_ride_models.dart';

enum _MapTileStyle { satellite, streets }

enum _MapThemeMode { auto, night, day }

/// خريطة مدينة إب التفاعلية لتطبيق العميل (نفس هوية تطبيق السائق: قمر صناعي هجين عربي + شوارع + وضع ليلي تلقائي)
/// تدعم اختيار نقطة الانطلاق والوجهة بالنقر، عرض السائقين المتصلين حولك، وتتبع السائق لحظياً أثناء الرحلة
class IbbInteractiveMap extends StatefulWidget {
  final double centerLatitude;
  final double centerLongitude;
  final double? pickupLatitude;
  final double? pickupLongitude;
  final double? dropoffLatitude;
  final double? dropoffLongitude;
  final double? driverLatitude;
  final double? driverLongitude;
  final double driverHeading;
  final String? activeRideStatus;
  final List<OnlineDriverPin> onlineDrivers;
  final String? topPlaceLabel;
  final Color? topLabelColor;
  final IconData? topLabelIcon;
  final String? bottomHudText;
  final bool isFullScreen;
  final int cameraMoveTrigger;
  final bool showCenterPinSelector;
  final String? centerPinButtonLabel;
  final bool hidePickupMarker;
  final bool hideDropoffMarker;
  final VoidCallback? onTapTopLabel;
  final void Function(double lat, double lng)? onTapMap;
  final void Function(double lat, double lng)? onPickupDragged;
  final void Function(double lat, double lng)? onDropoffDragged;
  final VoidCallback? onRecenter;

  const IbbInteractiveMap({
    super.key,
    required this.centerLatitude,
    required this.centerLongitude,
    this.pickupLatitude,
    this.pickupLongitude,
    this.dropoffLatitude,
    this.dropoffLongitude,
    this.driverLatitude,
    this.driverLongitude,
    this.driverHeading = 0.0,
    this.activeRideStatus,
    this.onlineDrivers = const [],
    this.topPlaceLabel,
    this.topLabelColor,
    this.topLabelIcon,
    this.bottomHudText,
    this.isFullScreen = false,
    this.cameraMoveTrigger = 0,
    this.showCenterPinSelector = false,
    this.centerPinButtonLabel,
    this.hidePickupMarker = false,
    this.hideDropoffMarker = false,
    this.onTapTopLabel,
    this.onTapMap,
    this.onPickupDragged,
    this.onDropoffDragged,
    this.onRecenter,
  });

  @override
  State<IbbInteractiveMap> createState() => _IbbInteractiveMapState();
}

class _IbbInteractiveMapState extends State<IbbInteractiveMap>
    with SingleTickerProviderStateMixin {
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
  double _currentZoom = 15.8;
  double _mapRotation = 0.0;
  bool _mapReady = false;
  bool _hasPanned = false;
  LatLng? _draggingPickup;
  LatLng? _draggingDropoff;

  LatLng _offsetLatLngByScreenDelta(LatLng current, Offset delta) {
    final cam = _mapController.camera;
    final pt = cam.latLngToScreenOffset(current);
    return cam.screenOffsetToLatLng(pt + delta);
  }

  // تحريك سلس لأيقونة سيارة السائق دون قفز مفاجئ (آمن مع Hot Reload)
  AnimationController? _carAnimCtrl;
  double? _fromDriverLat;
  double? _fromDriverLng;
  double _fromDriverHeading = 0.0;
  double? _toDriverLat;
  double? _toDriverLng;
  double _toDriverHeading = 0.0;

  AnimationController _ensureAnimCtrl() {
    return _carAnimCtrl ??=
        AnimationController(
          vsync: this,
          duration: const Duration(milliseconds: 700),
        )..addListener(() {
          if (mounted) setState(() {});
        });
  }

  @override
  void initState() {
    super.initState();
    _ensureAnimCtrl();

    _fromDriverLat = widget.driverLatitude;
    _fromDriverLng = widget.driverLongitude;
    _toDriverLat = widget.driverLatitude;
    _toDriverLng = widget.driverLongitude;
    _fromDriverHeading = widget.driverHeading;
    _toDriverHeading = widget.driverHeading;
  }

  @override
  void didUpdateWidget(covariant IbbInteractiveMap oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (widget.cameraMoveTrigger != oldWidget.cameraMoveTrigger && _mapReady) {
      _currentZoom = 15.5;
      _hasPanned = false;
      _mapController.move(
        LatLng(widget.centerLatitude, widget.centerLongitude),
        _currentZoom,
      );
    }
    final ctrl = _ensureAnimCtrl();
    final newLat = widget.driverLatitude;
    final newLng = widget.driverLongitude;
    if (newLat != null && newLng != null) {
      if (_toDriverLat == null || _toDriverLng == null) {
        _fromDriverLat = newLat;
        _fromDriverLng = newLng;
        _toDriverLat = newLat;
        _toDriverLng = newLng;
        _fromDriverHeading = widget.driverHeading;
        _toDriverHeading = widget.driverHeading;
      } else if ((newLat - _toDriverLat!).abs() > 0.000001 ||
          (newLng - _toDriverLng!).abs() > 0.000001 ||
          (widget.driverHeading - _toDriverHeading).abs() > 1.0) {
        final t = Curves.easeInOut.transform(ctrl.value);
        _fromDriverLat = _lerp(
          _fromDriverLat ?? _toDriverLat!,
          _toDriverLat!,
          t,
        );
        _fromDriverLng = _lerp(
          _fromDriverLng ?? _toDriverLng!,
          _toDriverLng!,
          t,
        );
        _fromDriverHeading = _lerpAngle(
          _fromDriverHeading,
          _toDriverHeading,
          t,
        );
        _toDriverLat = newLat;
        _toDriverLng = newLng;
        _toDriverHeading = widget.driverHeading;
        ctrl.forward(from: 0.0);
      }
    } else {
      _fromDriverLat = null;
      _fromDriverLng = null;
      _toDriverLat = null;
      _toDriverLng = null;
    }
  }

  @override
  void dispose() {
    _carAnimCtrl?.dispose();
    super.dispose();
  }

  double _lerp(double a, double b, double t) => a + (b - a) * t;

  double _lerpAngle(double a, double b, double t) {
    var diff = ((b - a + 540) % 360) - 180;
    return (a + diff * t + 360) % 360;
  }

  bool get _isNightActive {
    if (_themeMode == _MapThemeMode.night) return true;
    if (_themeMode == _MapThemeMode.day) return false;
    final h = DateTime.now().hour;
    return h >= 18 || h < 6;
  }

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

  bool get _isSatellite => _tileStyle == _MapTileStyle.satellite;
  String get _tileUrl => _isSatellite ? _satelliteTileUrl : _streetTileUrl;

  void _zoomBy(double delta) {
    final nextZoom = (_currentZoom + delta).clamp(10.0, 21.0);
    _currentZoom = nextZoom;
    if (_mapReady) {
      _mapController.move(_mapController.camera.center, nextZoom);
    }
    setState(() {});
  }

  void _recenter() {
    _currentZoom = 15.5;
    if (_mapReady) {
      _mapController.move(
        LatLng(
          widget.pickupLatitude ?? widget.centerLatitude,
          widget.pickupLongitude ?? widget.centerLongitude,
        ),
        _currentZoom,
      );
    }
    widget.onRecenter?.call();
    setState(() {});
  }

  void _resetNorthCompass() {
    if (_mapReady) {
      _mapController.rotate(0.0);
    }
    setState(() => _mapRotation = 0.0);
  }

  void _fitRouteBoundsIfPossible() {
    if (!_mapReady) return;
    final pts = <LatLng>[];
    if (widget.pickupLatitude != null && widget.pickupLongitude != null) {
      pts.add(LatLng(widget.pickupLatitude!, widget.pickupLongitude!));
    }
    if (widget.dropoffLatitude != null && widget.dropoffLongitude != null) {
      pts.add(LatLng(widget.dropoffLatitude!, widget.dropoffLongitude!));
    }
    if (widget.driverLatitude != null && widget.driverLongitude != null) {
      pts.add(LatLng(widget.driverLatitude!, widget.driverLongitude!));
    }
    if (pts.length >= 2) {
      _mapController.fitCamera(
        CameraFit.bounds(
          bounds: LatLngBounds.fromPoints(pts),
          padding: const EdgeInsets.all(64),
          maxZoom: 17.5,
        ),
      );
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
              centerLatitude: widget.centerLatitude,
              centerLongitude: widget.centerLongitude,
              pickupLatitude: widget.pickupLatitude,
              pickupLongitude: widget.pickupLongitude,
              dropoffLatitude: widget.dropoffLatitude,
              dropoffLongitude: widget.dropoffLongitude,
              driverLatitude: widget.driverLatitude,
              driverLongitude: widget.driverLongitude,
              driverHeading: widget.driverHeading,
              activeRideStatus: widget.activeRideStatus,
              onlineDrivers: widget.onlineDrivers,
              topPlaceLabel: widget.topPlaceLabel,
              topLabelColor: widget.topLabelColor,
              topLabelIcon: widget.topLabelIcon,
              bottomHudText: widget.bottomHudText,
              isFullScreen: true,
              showCenterPinSelector: widget.showCenterPinSelector,
              centerPinButtonLabel: widget.centerPinButtonLabel,
              hidePickupMarker: widget.hidePickupMarker,
              hideDropoffMarker: widget.hideDropoffMarker,
              onTapMap: widget.onTapMap,
              onRecenter: widget.onRecenter,
            ),
          ),
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final tileRevision = _tileRevision;
    final center = LatLng(widget.centerLatitude, widget.centerLongitude);
    // في وضع التحديد يمثّل المؤشر المركزي النقطة الجاري تحديدها، فلا نرسم دبوساً مكرراً لها
    final pickup = widget.hidePickupMarker
        ? null
        : _draggingPickup ??
            ((widget.pickupLatitude != null && widget.pickupLongitude != null)
                ? LatLng(widget.pickupLatitude!, widget.pickupLongitude!)
                : null);
    final dropoff = widget.hideDropoffMarker
        ? null
        : _draggingDropoff ??
            ((widget.dropoffLatitude != null && widget.dropoffLongitude != null)
                ? LatLng(widget.dropoffLatitude!, widget.dropoffLongitude!)
                : null);
    final animT = Curves.easeInOut.transform(_carAnimCtrl?.value ?? 1.0);
    final driver = (_toDriverLat != null && _toDriverLng != null)
        ? LatLng(
            _lerp(_fromDriverLat ?? _toDriverLat!, _toDriverLat!, animT),
            _lerp(_fromDriverLng ?? _toDriverLng!, _toDriverLng!, animT),
          )
        : null;
    final animatedHeading = _lerpAngle(
      _fromDriverHeading,
      _toDriverHeading,
      animT,
    );

    final polylines = <Polyline>[];
    final isInProgress = widget.activeRideStatus == 'in_progress';
    if (driver != null && isInProgress && dropoff != null) {
      // أثناء الرحلة: خط المسار الحي من موقع السائق الحالي إلى الوجهة
      polylines.add(
        Polyline(
          points: [driver, dropoff],
          strokeWidth: 5.0,
          color: const Color(0xFF0F766E),
          borderStrokeWidth: 2,
          borderColor: Colors.white,
        ),
      );
    } else {
      if (pickup != null && dropoff != null) {
        polylines.add(
          Polyline(
            points: [pickup, dropoff],
            strokeWidth: 4.0,
            color: driver != null
                ? const Color(0xFF94A3B8)
                : const Color(0xFF0F766E),
            borderStrokeWidth: 1.5,
            borderColor: Colors.white,
          ),
        );
      }
      if (driver != null && pickup != null) {
        // قبل الانطلاق: خط المسار الحي من موقع السائق الحالي إلى نقطة التقاء العميل
        polylines.add(
          Polyline(
            points: [driver, pickup],
            strokeWidth: 5.0,
            color: const Color(0xFF0284C7),
            borderStrokeWidth: 2,
            borderColor: Colors.white,
          ),
        );
      }
    }

    final markers = <Marker>[
      ...widget.onlineDrivers.map(
        (d) => Marker(
          point: LatLng(d.latitude, d.longitude),
          width: 32,
          height: 32,
          child: Container(
            decoration: BoxDecoration(
              color: const Color(0xFF14B8A6),
              shape: BoxShape.circle,
              border: Border.all(color: Colors.white, width: 2),
            ),
            child: const Icon(
              Icons.directions_car_filled_rounded,
              color: Colors.white,
              size: 16,
            ),
          ),
        ),
      ),
      if (pickup != null)
        Marker(
          point: pickup,
          width: 110,
          height: 56,
          alignment: Alignment.topCenter,
          child: GestureDetector(
            onPanStart: widget.onPickupDragged != null
                ? (_) => setState(() => _draggingPickup = pickup)
                : null,
            onPanUpdate: widget.onPickupDragged != null
                ? (d) {
                    if (!_mapReady) return;
                    final next = _offsetLatLngByScreenDelta(
                      _draggingPickup ?? pickup,
                      d.delta,
                    );
                    setState(() => _draggingPickup = next);
                  }
                : null,
            onPanEnd: widget.onPickupDragged != null
                ? (_) {
                    final finalPt = _draggingPickup;
                    setState(() => _draggingPickup = null);
                    if (finalPt != null) {
                      widget.onPickupDragged!(
                        finalPt.latitude,
                        finalPt.longitude,
                      );
                    }
                  }
                : null,
            child: const _PinTag(
              icon: Icons.trip_origin_rounded,
              color: Color(0xFF059669),
              label: 'الانطلاق',
            ),
          ),
        ),
      if (dropoff != null)
        Marker(
          point: dropoff,
          width: 110,
          height: 56,
          alignment: Alignment.topCenter,
          child: GestureDetector(
            onPanStart: widget.onDropoffDragged != null
                ? (_) => setState(() => _draggingDropoff = dropoff)
                : null,
            onPanUpdate: widget.onDropoffDragged != null
                ? (d) {
                    if (!_mapReady) return;
                    final next = _offsetLatLngByScreenDelta(
                      _draggingDropoff ?? dropoff,
                      d.delta,
                    );
                    setState(() => _draggingDropoff = next);
                  }
                : null,
            onPanEnd: widget.onDropoffDragged != null
                ? (_) {
                    final finalPt = _draggingDropoff;
                    setState(() => _draggingDropoff = null);
                    if (finalPt != null) {
                      widget.onDropoffDragged!(
                        finalPt.latitude,
                        finalPt.longitude,
                      );
                    }
                  }
                : null,
            child: const _PinTag(
              icon: Icons.location_on_rounded,
              color: Color(0xFFEA580C),
              label: 'الوجهة',
            ),
          ),
        ),
      if (driver != null)
        Marker(
          point: driver,
          width: 44,
          height: 44,
          child: Container(
            decoration: BoxDecoration(
              color: const Color(0xFF0F766E),
              shape: BoxShape.circle,
              border: Border.all(color: Colors.white, width: 3),
              boxShadow: [
                BoxShadow(
                  color: Colors.black.withValues(alpha: 0.35),
                  blurRadius: 8,
                ),
              ],
            ),
            child: Transform.rotate(
              angle: animatedHeading * math.pi / 180,
              child: const Icon(
                Icons.directions_car_filled_rounded,
                color: Colors.white,
                size: 22,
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
                  color: widget.topLabelColor ?? const Color(0xFFCBD5E1),
                  width: widget.topLabelColor != null ? 2 : 1,
                ),
        ),
        child: Stack(
          children: [
            Directionality(
              textDirection: TextDirection.ltr,
              child: FlutterMap(
                mapController: _mapController,
                options: MapOptions(
                  initialCenter: center,
                  initialZoom: _currentZoom,
                  minZoom: 10.0,
                  maxZoom: 21.0,
                  onMapReady: () {
                    _mapReady = true;
                    _mapController.move(center, _currentZoom);
                    if (widget.isFullScreen) {
                      _fitRouteBoundsIfPossible();
                    }
                  },
                  onPositionChanged: (cam, hasGesture) {
                    _currentZoom = cam.zoom;
                    final rotChanged =
                        (cam.rotation - _mapRotation).abs() > 0.5;
                    if (rotChanged || (hasGesture && !_hasPanned)) {
                      setState(() {
                        _mapRotation = cam.rotation;
                        if (hasGesture) _hasPanned = true;
                      });
                    }
                  },
                  onTap: (_, latLng) {
                    if (_hasPanned) setState(() => _hasPanned = false);
                    widget.onTapMap?.call(latLng.latitude, latLng.longitude);
                  },
                ),
                children: [
                  TileLayer(
                    key: ValueKey('$_tileStyle-$_isNightActive-$tileRevision'),
                    urlTemplate: _tileUrl,
                    userAgentPackageName: 'com.masari.masari_passenger',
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

            // دبوس مركزي اختياري لضبط الموقع بدقة عند سحب الخريطة باليد
            if (widget.showCenterPinSelector && widget.onTapMap != null)
              IgnorePointer(
                child: Center(
                  child: Column(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      Icon(
                        widget.topLabelIcon ?? Icons.add_location_alt_rounded,
                        color: widget.topLabelColor ?? const Color(0xFF0F766E),
                        size: 32,
                        shadows: const [
                          Shadow(color: Colors.black54, blurRadius: 6),
                        ],
                      ),
                      const SizedBox(height: 16),
                    ],
                  ),
                ),
              ),

            if (widget.showCenterPinSelector && widget.onTapMap != null)
              Positioned(
                bottom: 46,
                left: 56,
                right: 56,
                child: Center(
                  child: Material(
                    color: (widget.topLabelColor ?? const Color(0xFF0F766E))
                        .withValues(alpha: 0.95),
                    borderRadius: BorderRadius.circular(999),
                    elevation: 4,
                    child: InkWell(
                      borderRadius: BorderRadius.circular(999),
                      onTap: () {
                        final c = _mapController.camera.center;
                        setState(() => _hasPanned = false);
                        widget.onTapMap?.call(c.latitude, c.longitude);
                      },
                      child: Padding(
                        padding: const EdgeInsets.symmetric(
                          horizontal: 14,
                          vertical: 7,
                        ),
                        child: Row(
                          mainAxisSize: MainAxisSize.min,
                          children: [
                            const Icon(
                              Icons.push_pin_rounded,
                              color: Colors.white,
                              size: 15,
                            ),
                            const SizedBox(width: 6),
                            Text(
                              widget.centerPinButtonLabel ??
                                  'تثبيت مركز الخريطة هنا',
                              style: const TextStyle(
                                color: Colors.white,
                                fontSize: 12,
                                fontWeight: FontWeight.bold,
                              ),
                            ),
                          ],
                        ),
                      ),
                    ),
                  ),
                ),
              ),

            if (widget.topPlaceLabel != null &&
                widget.topPlaceLabel!.isNotEmpty)
              Positioned(
                top: 10,
                right: 10,
                left: 56,
                child: Align(
                  alignment: Alignment.topRight,
                  child: Material(
                    color: (widget.topLabelColor ?? const Color(0xFF0F172A))
                        .withValues(alpha: 0.94),
                    borderRadius: BorderRadius.circular(12),
                    elevation: 3,
                    child: InkWell(
                      onTap: widget.onTapTopLabel,
                      borderRadius: BorderRadius.circular(12),
                      child: Padding(
                        padding: const EdgeInsets.symmetric(
                          horizontal: 10,
                          vertical: 7,
                        ),
                        child: Row(
                          mainAxisSize: MainAxisSize.min,
                          children: [
                            if (widget.topLabelIcon != null) ...[
                              Icon(
                                widget.topLabelIcon,
                                color: Colors.white,
                                size: 15,
                              ),
                              const SizedBox(width: 6),
                            ],
                            Flexible(
                              child: Text(
                                widget.topPlaceLabel!,
                                maxLines: 2,
                                overflow: TextOverflow.ellipsis,
                                style: const TextStyle(
                                  color: Colors.white,
                                  fontSize: 11.5,
                                  fontWeight: FontWeight.bold,
                                ),
                              ),
                            ),
                            if (widget.onTapTopLabel != null) ...[
                              const SizedBox(width: 6),
                              const Icon(
                                Icons.swap_horiz_rounded,
                                color: Colors.white,
                                size: 16,
                              ),
                            ],
                          ],
                        ),
                      ),
                    ),
                  ),
                ),
              ),

            // أزرار التحكم السبعة يسار الخريطة (مطابقة تماماً لتطبيق السائق)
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
                    tooltip: 'تحديد موقعي الحالي (GPS)',
                    onTap: _recenter,
                  ),
                  const SizedBox(height: 6),
                  if (_hasSatellite)
                    _MapControlButton(
                      icon: Icons.layers_outlined,
                      tooltip: _tileStyle == _MapTileStyle.satellite
                          ? 'التبديل إلى خريطة الشوارع العادية'
                          : 'التبديل إلى القمر الصناعي الهجين',
                      active: _tileStyle == _MapTileStyle.satellite,
                    onTap: () => setState(() {
                      _tileStyle = _tileStyle == _MapTileStyle.satellite
                          ? _MapTileStyle.streets
                          : _MapTileStyle.satellite;
      _tileError = false;
      _tileRevision++;
                    }),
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
                    onTap: () => setState(() {
                      _themeMode = switch (_themeMode) {
                        _MapThemeMode.auto => _MapThemeMode.day,
                        _MapThemeMode.day => _MapThemeMode.night,
                        _MapThemeMode.night => _MapThemeMode.auto,
                      };
                    }),
                  ),
                  const SizedBox(height: 6),
                  _MapControlButton(
                    icon: Icons.explore_outlined,
                    tooltip: 'إعادة توجيه البوصلة للشمال',
                    active: _mapRotation.abs() > 1.0,
                    rotationAngle: _mapRotation * math.pi / 180,
                    onTap: _resetNorthCompass,
                  ),
                  const SizedBox(height: 6),
                  _MapControlButton(
                    icon: widget.isFullScreen
                        ? Icons.fullscreen_exit_rounded
                        : Icons.fullscreen_rounded,
                    tooltip: widget.isFullScreen
                        ? 'تصغير الخريطة'
                        : 'ملء الشاشة واحتواء المسار',
                    active: widget.isFullScreen,
                    onTap: _openFullScreenMap,
                  ),
                ],
              ),
            ),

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
            if (widget.bottomHudText != null &&
                widget.bottomHudText!.isNotEmpty)
              Positioned(
                bottom: 34,
                left: 10,
                right: 10,
                child: Center(
                  child: Container(
                    padding: const EdgeInsets.symmetric(
                      horizontal: 12,
                      vertical: 6,
                    ),
                    decoration: BoxDecoration(
                      color: const Color(0xFF0F172A).withValues(alpha: 0.88),
                      borderRadius: BorderRadius.circular(999),
                    ),
                    child: Text(
                      widget.bottomHudText!,
                      style: const TextStyle(
                        color: Colors.white,
                        fontSize: 11.5,
                        fontWeight: FontWeight.bold,
                      ),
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

class _PinTag extends StatelessWidget {
  final IconData icon;
  final Color color;
  final String label;

  const _PinTag({required this.icon, required this.color, required this.label});

  @override
  Widget build(BuildContext context) {
    return Column(
      mainAxisSize: MainAxisSize.min,
      children: [
        Container(
          padding: const EdgeInsets.symmetric(horizontal: 7, vertical: 2.5),
          decoration: BoxDecoration(
            color: color,
            borderRadius: BorderRadius.circular(8),
          ),
          child: Text(
            label,
            style: const TextStyle(
              color: Colors.white,
              fontSize: 10,
              fontWeight: FontWeight.bold,
            ),
          ),
        ),
        Icon(icon, color: color, size: 28),
      ],
    );
  }
}

class _MapControlButton extends StatelessWidget {
  final IconData icon;
  final String tooltip;
  final VoidCallback onTap;
  final bool active;
  final double rotationAngle;

  const _MapControlButton({
    required this.icon,
    required this.tooltip,
    required this.onTap,
    this.active = false,
    this.rotationAngle = 0.0,
  });

  @override
  Widget build(BuildContext context) {
    final iconWidget = Icon(
      icon,
      size: 18,
      color: active ? Colors.white : const Color(0xFF0F172A),
    );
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
            child: rotationAngle != 0.0
                ? Transform.rotate(angle: rotationAngle, child: iconWidget)
                : iconWidget,
          ),
        ),
      ),
    );
  }
}
