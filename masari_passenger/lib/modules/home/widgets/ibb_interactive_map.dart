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
  final List<OnlineDriverPin> onlineDrivers;
  final String? topPlaceLabel;
  final Color? topLabelColor;
  final IconData? topLabelIcon;
  final String? bottomHudText;
  final void Function(double lat, double lng)? onTapMap;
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
    this.onlineDrivers = const [],
    this.topPlaceLabel,
    this.topLabelColor,
    this.topLabelIcon,
    this.bottomHudText,
    this.onTapMap,
    this.onRecenter,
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
  double _currentZoom = 15.8;
  bool _mapReady = false;

  bool get _isNightActive {
    if (_themeMode == _MapThemeMode.night) return true;
    if (_themeMode == _MapThemeMode.day) return false;
    final h = DateTime.now().hour;
    return h >= 18 || h < 6;
  }

  static const ColorFilter _satelliteNightFilter = ColorFilter.matrix(<double>[
    0.58, 0, 0, 0, -18,
    0, 0.62, 0, 0, -12,
    0, 0, 0.78, 0, 12,
    0, 0, 0, 1, 0,
  ]);

  static const ColorFilter _streetsNightFilter = ColorFilter.matrix(<double>[
    -0.85, 0, 0, 0, 230,
    0, -0.82, 0, 0, 232,
    0, 0, -0.75, 0, 240,
    0, 0, 0, 1, 0,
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
    _currentZoom = 16.0;
    if (_mapReady) {
      _mapController.move(
        LatLng(widget.centerLatitude, widget.centerLongitude),
        _currentZoom,
      );
    }
    widget.onRecenter?.call();
    setState(() {});
  }

  @override
  Widget build(BuildContext context) {
    final tileRevision = _tileRevision;
    final center = LatLng(widget.centerLatitude, widget.centerLongitude);
    final pickup =
        (widget.pickupLatitude != null && widget.pickupLongitude != null)
            ? LatLng(widget.pickupLatitude!, widget.pickupLongitude!)
            : null;
    final dropoff =
        (widget.dropoffLatitude != null && widget.dropoffLongitude != null)
            ? LatLng(widget.dropoffLatitude!, widget.dropoffLongitude!)
            : null;
    final driver =
        (widget.driverLatitude != null && widget.driverLongitude != null)
            ? LatLng(widget.driverLatitude!, widget.driverLongitude!)
            : null;

    final polylines = <Polyline>[];
    if (pickup != null && dropoff != null) {
      polylines.add(
        Polyline(
          points: [pickup, dropoff],
          strokeWidth: 4.5,
          color: const Color(0xFF0F766E),
          borderStrokeWidth: 2,
          borderColor: Colors.white,
        ),
      );
    }
    if (driver != null && pickup != null) {
      polylines.add(
        Polyline(
          points: [driver, pickup],
          strokeWidth: 4.0,
          color: const Color(0xFF38BDF8),
          pattern: const StrokePattern.dotted(),
        ),
      );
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
          child: const _PinTag(
            icon: Icons.trip_origin_rounded,
            color: Color(0xFF059669),
            label: 'الانطلاق',
          ),
        ),
      if (dropoff != null)
        Marker(
          point: dropoff,
          width: 110,
          height: 56,
          alignment: Alignment.topCenter,
          child: const _PinTag(
            icon: Icons.location_on_rounded,
            color: Color(0xFFEA580C),
            label: 'الوجهة',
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
              angle: widget.driverHeading * math.pi / 180,
              child: const Icon(
                Icons.navigation_rounded,
                color: Colors.white,
                size: 20,
              ),
            ),
          ),
        ),
    ];

    return ClipRRect(
      borderRadius: BorderRadius.circular(20),
      child: Container(
        height: 320,
        decoration: BoxDecoration(
          color: const Color(0xFF1E293B),
          borderRadius: BorderRadius.circular(20),
          border: Border.all(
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
                  },
                  onPositionChanged: (cam, _) => _currentZoom = cam.zoom,
                  onTap: (_, latLng) =>
                      widget.onTapMap?.call(latLng.latitude, latLng.longitude),
                ),
                children: [
                  TileLayer(
                    key: ValueKey('$_tileStyle-$_isNightActive-$tileRevision'),
                    urlTemplate: _tileUrl,
                    userAgentPackageName: 'com.masari.passenger',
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
                  SimpleAttributionWidget(
                    alignment: Alignment.bottomLeft,
                    source: Text(_isSatellite ? _satelliteAttribution : 'OpenStreetMap contributors'),
                  ),
                ],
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
                  child: Container(
                    padding: const EdgeInsets.symmetric(
                      horizontal: 10,
                      vertical: 6,
                    ),
                    decoration: BoxDecoration(
                      color: (widget.topLabelColor ?? const Color(0xFF0F172A))
                          .withValues(alpha: 0.92),
                      borderRadius: BorderRadius.circular(12),
                      boxShadow: [
                        BoxShadow(
                          color: Colors.black.withValues(alpha: 0.22),
                          blurRadius: 6,
                        ),
                      ],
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

            // أزرار التحكم يسار الخريطة
            Positioned(
              top: 10,
              left: 10,
              child: Column(
                children: [
                  _CtrlBtn(icon: Icons.add_rounded, onTap: () => _zoomBy(1.0)),
                  const SizedBox(height: 6),
                  _CtrlBtn(
                      icon: Icons.remove_rounded, onTap: () => _zoomBy(-1.0)),
                  const SizedBox(height: 6),
                  _CtrlBtn(icon: Icons.my_location_rounded, onTap: _recenter),
                  const SizedBox(height: 6),
                  if (_hasSatellite) _CtrlBtn(
                    icon: Icons.layers_outlined,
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
                  _CtrlBtn(
                    icon: _isNightActive
                        ? Icons.dark_mode_rounded
                        : Icons.light_mode_rounded,
                    active: _isNightActive,
                    onTap: () => setState(() {
                      _themeMode = switch (_themeMode) {
                        _MapThemeMode.auto => _MapThemeMode.day,
                        _MapThemeMode.day => _MapThemeMode.night,
                        _MapThemeMode.night => _MapThemeMode.auto,
                      };
                    }),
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
                bottom: 10,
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

  const _PinTag({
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

class _CtrlBtn extends StatelessWidget {
  final IconData icon;
  final VoidCallback onTap;
  final bool active;

  const _CtrlBtn({
    required this.icon,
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
    );
  }
}
