import '../../models/passenger_ride_models.dart';
import '../constants/api_endpoints.dart';
import '../network/dio_client.dart';

/// خدمة جلب الاسم الحقيقي الدقيق للمكان والبحث في معالم إب عبر السيرفر الخلفي (/api/v1/geo/*)
/// دالة واحدة مشتركة لكلٍ من نقطة الانطلاق والوجهة
class ReverseGeocodingService {
  ReverseGeocodingService._();

  static final DioClient _dioClient = DioClient();
  static final Map<String, String> _cache = <String, String>{};

  /// قاموس اقتراحات سريعة لمعالم مدينة إب (للبحث السريع والأزرار فقط)
  static const List<ReferenceLocationModel> ibbCatalog = [
    ReferenceLocationModel(
      locationId: 0,
      title: 'جامعة إب',
      addressText: 'جامعة إب — طريق صنعاء تعز، إب',
      latitude: 13.9895,
      longitude: 44.1704,
      city: 'Ibb',
      isActive: true,
    ),
    ReferenceLocationModel(
      locationId: 0,
      title: 'مطعم عبده علي',
      addressText: 'مطعم عبده علي — شارع تعز، إب',
      latitude: 13.9662,
      longitude: 44.1846,
      city: 'Ibb',
      isActive: true,
    ),
    ReferenceLocationModel(
      locationId: 0,
      title: 'جولة العدين',
      addressText: 'جولة العدين — وسط مدينة إب',
      latitude: 13.9782,
      longitude: 44.1842,
      city: 'Ibb',
      isActive: true,
    ),
    ReferenceLocationModel(
      locationId: 0,
      title: 'شارع تعز',
      addressText: 'شارع تعز — إب',
      latitude: 13.9635,
      longitude: 44.1855,
      city: 'Ibb',
      isActive: true,
    ),
    ReferenceLocationModel(
      locationId: 0,
      title: 'السبل',
      addressText: 'حي السبل — إب',
      latitude: 13.9548,
      longitude: 44.1872,
      city: 'Ibb',
      isActive: true,
    ),
    ReferenceLocationModel(
      locationId: 0,
      title: 'المعاين',
      addressText: 'المعاين — مدخل إب الجنوبي',
      latitude: 13.9450,
      longitude: 44.1920,
      city: 'Ibb',
      isActive: true,
    ),
    ReferenceLocationModel(
      locationId: 0,
      title: 'مستشفى الثورة العام',
      addressText: 'مستشفى الثورة العام — طلعة الثورة، إب',
      latitude: 13.9721,
      longitude: 44.1783,
      city: 'Ibb',
      isActive: true,
    ),
    ReferenceLocationModel(
      locationId: 0,
      title: 'مستشفى ناصر',
      addressText: 'مستشفى ناصر العام — إب',
      latitude: 13.9695,
      longitude: 44.1802,
      city: 'Ibb',
      isActive: true,
    ),
    ReferenceLocationModel(
      locationId: 0,
      title: 'السوق المركزي',
      addressText: 'السوق المركزي — وسط إب',
      latitude: 13.9688,
      longitude: 44.1825,
      city: 'Ibb',
      isActive: true,
    ),
    ReferenceLocationModel(
      locationId: 0,
      title: 'منتزه جبل ربي',
      addressText: 'منتزه جبل ربي — إب',
      latitude: 13.9765,
      longitude: 44.1610,
      city: 'Ibb',
      isActive: true,
    ),
    ReferenceLocationModel(
      locationId: 0,
      title: 'حي الظهار',
      addressText: 'حي الظهار — إب',
      latitude: 13.9770,
      longitude: 44.1910,
      city: 'Ibb',
      isActive: true,
    ),
    ReferenceLocationModel(
      locationId: 0,
      title: 'دار الشرف',
      addressText: 'دار الشرف — إب',
      latitude: 13.9612,
      longitude: 44.1790,
      city: 'Ibb',
      isActive: true,
    ),
    ReferenceLocationModel(
      locationId: 0,
      title: 'جامعة الجزيرة',
      addressText: 'جامعة الجزيرة — خط الجامعة، إب',
      latitude: 13.9825,
      longitude: 44.1730,
      city: 'Ibb',
      isActive: true,
    ),
    ReferenceLocationModel(
      locationId: 0,
      title: 'شارع الثلاثين',
      addressText: 'شارع الثلاثين — إب',
      latitude: 13.9810,
      longitude: 44.1750,
      city: 'Ibb',
      isActive: true,
    ),
  ];

  /// الدالة الموحدة لجلب الاسم الحقيقي لأي معلم أو مبنى أو شارع من السيرفر (/api/v1/geo/reverse)
  static Future<String> fetchRealAddress(double lat, double lng) async {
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

  /// اسم بديل متوافق مع الاستدعاءات السابقة
  static Future<String> resolveAddress(double lat, double lng) =>
      fetchRealAddress(lat, lng);

  /// بحث نصي مباشر في معالم وشوارع إب عبر السيرفر (/api/v1/geo/search) + الاقتراحات المحلية
  static Future<List<ReferenceLocationModel>> searchPlacesInIbb(
    String query, {
    List<ReferenceLocationModel> extraLocations = const [],
  }) async {
    final trimmed = query.trim();
    final q = trimmed.toLowerCase();
    if (q.isEmpty) return const [];

    final results = <ReferenceLocationModel>[];
    final seen = <String>{};

    if (trimmed.length >= 2) {
      try {
        final res = await _dioClient.get(
          ApiEndpoints.geoSearch,
          queryParameters: {'q': trimmed},
        );
        final body = res.data;
        if (body is Map<String, dynamic> && body['data'] is List) {
          for (final item
              in (body['data'] as List).whereType<Map<String, dynamic>>()) {
            final loc = ReferenceLocationModel.fromJson(item);
            final key =
                '${loc.title.toLowerCase()}-${loc.latitude.toStringAsFixed(3)}';
            if (seen.add(key)) {
              results.add(loc);
            }
          }
        }
      } catch (_) {}
    }

    for (final loc in [...extraLocations, ...ibbCatalog]) {
      if (loc.title.toLowerCase().contains(q) ||
          loc.addressText.toLowerCase().contains(q)) {
        final dup = results.any(
          (r) => r.title.trim().toLowerCase() == loc.title.trim().toLowerCase(),
        );
        if (!dup) {
          results.add(loc);
        }
      }
    }

    return results;
  }
}
