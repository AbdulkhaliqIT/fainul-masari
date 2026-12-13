import 'package:dio/dio.dart';

import '../utils/geo_utils.dart';

/// خدمة جلب اسم الشارع والحي الفعلي عبر Nominatim API مع خطة بديلة محلية لأحياء إب
class ReverseGeocodingService {
  ReverseGeocodingService._();

  static final Dio _dio = Dio(
    BaseOptions(
      connectTimeout: const Duration(seconds: 4),
      receiveTimeout: const Duration(seconds: 4),
      headers: const {
        'User-Agent': 'MasariPassengerApp/1.0 (contact@masari.ye)',
        'Accept-Language': 'ar',
      },
    ),
  );

  static final Map<String, String> _cache = <String, String>{};

  static const List<_LocalPlace> _ibbPlaces = [
    _LocalPlace('جامعة إب — البوابة الرئيسية', 13.9785, 44.1755),
    _LocalPlace('شارع تعز — جولة العدين', 13.9630, 44.1850),
    _LocalPlace('جولة العدين — وسط إب', 13.9690, 44.1780),
    _LocalPlace('شارع الدائري الغربي — إب', 13.9720, 44.1690),
    _LocalPlace('شارع الثلاثين — إب', 13.9810, 44.1750),
    _LocalPlace('مستشفى الثورة العام — إب', 13.9721, 44.1783),
    _LocalPlace('حي الظهار — إب', 13.9770, 44.1910),
    _LocalPlace('حي المشنة — إب', 13.9580, 44.1920),
    _LocalPlace('السبل — إب', 13.9845, 44.1810),
    _LocalPlace('المعاين — إب', 13.9660, 44.1710),
    _LocalPlace('وسط مدينة إب', 13.9667, 44.1833),
  ];

  static Future<String> resolveAddress(double lat, double lng) async {
    final key = '${lat.toStringAsFixed(4)},${lng.toStringAsFixed(4)}';
    final cached = _cache[key];
    if (cached != null) return cached;

    try {
      final response = await _dio.get<Map<String, dynamic>>(
        'https://nominatim.openstreetmap.org/reverse',
        queryParameters: {
          'format': 'jsonv2',
          'lat': lat.toStringAsFixed(6),
          'lon': lng.toStringAsFixed(6),
          'accept-language': 'ar',
          'zoom': 17,
        },
      );

      final data = response.data;
      if (data != null) {
        final addr = data['address'] as Map<String, dynamic>?;
        final parts = <String>[];
        if (addr != null) {
          for (final field in [
            'road',
            'pedestrian',
            'neighbourhood',
            'suburb',
            'city_district',
            'city',
            'town',
          ]) {
            final val = addr[field]?.toString().trim();
            if (val != null && val.isNotEmpty && !parts.contains(val)) {
              parts.add(val);
              if (parts.length >= 2) break;
            }
          }
        }
        if (parts.isNotEmpty) {
          final label = parts.join(' — ');
          _cache[key] = label;
          return label;
        }
      }
    } catch (_) {}

    final fallback = _resolveLocalIbbFallback(lat, lng);
    _cache[key] = fallback;
    return fallback;
  }

  static String _resolveLocalIbbFallback(double lat, double lng) {
    _LocalPlace nearest = _ibbPlaces.last;
    double bestDist = double.infinity;

    for (final p in _ibbPlaces) {
      final d = GeoUtils.calculateDistanceMeters(lat, lng, p.lat, p.lng);
      if (d < bestDist) {
        bestDist = d;
        nearest = p;
      }
    }
    return bestDist <= 600 ? nearest.name : 'بالقرب من ${nearest.name}';
  }
}

class _LocalPlace {
  final String name;
  final double lat;
  final double lng;

  const _LocalPlace(this.name, this.lat, this.lng);
}
