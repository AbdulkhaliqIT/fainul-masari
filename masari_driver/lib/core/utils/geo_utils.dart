import 'dart:math' as math;

/// أدوات حساب المسافات الجغرافية (معادلة Haversine) والوقت التقديري للوصول (ETA)
class GeoUtils {
  GeoUtils._();

  static const double _earthRadiusMeters = 6371000.0;

  /// حساب المسافة الحقيقية بين نقطتين جغرافيتين بالأمتار (Haversine)
  static double calculateDistanceMeters(
    double lat1,
    double lng1,
    double lat2,
    double lng2,
  ) {
    final dLat = _toRad(lat2 - lat1);
    final dLng = _toRad(lng2 - lng1);
    final rLat1 = _toRad(lat1);
    final rLat2 = _toRad(lat2);

    final a = math.sin(dLat / 2) * math.sin(dLat / 2) +
        math.cos(rLat1) *
            math.cos(rLat2) *
            math.sin(dLng / 2) *
            math.sin(dLng / 2);
    final c = 2 * math.atan2(math.sqrt(a), math.sqrt(1 - a));
    return _earthRadiusMeters * c;
  }

  /// تقدير زمن الوصول بالدقائق بناءً على المسافة بالأمتار وسرعة متوسطة (كم/س)
  static int estimateEtaMinutes(double distanceMeters, {double speedKmh = 30}) {
    if (distanceMeters <= 40) return 1;
    final km = distanceMeters / 1000.0;
    final speed = speedKmh >= 5 ? speedKmh : 30.0;
    return math.max(1, (km / speed * 60).ceil());
  }

  /// تنسيق المسافة بشكل واضح باللغة العربية (أمتار أو كيلومترات)
  static String formatDistanceArabic(double distanceMeters) {
    if (distanceMeters < 1000) {
      return '${distanceMeters.round()} متر';
    }
    return '${(distanceMeters / 1000.0).toStringAsFixed(2)} كم';
  }

  static double _toRad(double deg) => deg * math.pi / 180.0;
}
