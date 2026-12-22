import '../constants/api_endpoints.dart';
import '../network/dio_client.dart';

/// خدمة استخراج اسم المنشأة أو الشارع أو الحي الحقيقي عبر السيرفر الخلفي (/api/v1/geo/reverse)
class ReverseGeocodingService {
  ReverseGeocodingService._();

  static final DioClient _dioClient = DioClient();
  static final Map<String, String> _cache = <String, String>{};

  /// جلب الاسم الحقيقي الدقيق لأي مبنى أو شركة أو شارع عبر السيرفر (Nominatim + Photon)
  static Future<String> resolveAddress(double lat, double lng) async {
    final key = '${lat.toStringAsFixed(5)},${lng.toStringAsFixed(5)}';
    final cached = _cache[key];
    if (cached != null) return cached;

    try {
      final res = await _dioClient.get(
        ApiEndpoints.geoReverse,
        queryParameters: {
          'lat': lat.toStringAsFixed(6),
          'lng': lng.toStringAsFixed(6),
        },
      );
      final body = res.data;
      if (body is Map<String, dynamic> && body['success'] == true) {
        final addr = (body['address'] ?? body['short_name'] ?? '')
            .toString()
            .trim();
        if (addr.isNotEmpty) {
          if (body['source'] == 'external' || body['source'] == 'cache') {
            _cache[key] = addr;
          }
          return addr;
        }
      }
    } catch (_) {}

    return 'مدينة إب';
  }
}
