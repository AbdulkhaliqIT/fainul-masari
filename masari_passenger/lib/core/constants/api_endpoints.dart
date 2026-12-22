import 'package:flutter/foundation.dart';

/// ثوابت روابط ومسارات الخادم الخلفي لتطبيق عميل مساري (الراكب)
class ApiEndpoints {
  ApiEndpoints._();

  static const String _configuredOrigin = String.fromEnvironment(
    'MASARI_API_ORIGIN',
  );

  static final String baseUrl = '$socketUrl/api/v1';
  static final String socketUrl = _resolveOrigin();

  static String _resolveOrigin() {
    if (_configuredOrigin.isNotEmpty) {
      return Uri.parse(_configuredOrigin).origin;
    }
    if (kIsWeb) return Uri.base.origin;

    final host = defaultTargetPlatform == TargetPlatform.android
        ? '10.0.2.2'
        : 'localhost';
    return 'http://$host:5000';
  }

  // مسارات المصادقة (users, roles, user_roles, passengers)
  static const String login = '/auth/login';
  static const String registerPassenger = '/auth/register/passenger';
  static const String refresh = '/auth/refresh';
  static const String logout = '/auth/logout';
  static const String authMe = '/auth/me';
  static const String changePassword = '/auth/password';

  // الملف الشخصي، المحفظة، الولاء، والتقييمات
  static const String userProfile = '/users/profile';
  static const String passengerWallet = '/passengers/me/wallet';
  static String redeemReward(int rewardId) =>
      '/passengers/me/rewards/$rewardId/redeem';
  static const String passengerRatings = '/passengers/me/ratings';

  // الكتالوج، المعالم المرجعية، التسعير المسبق، الخرائط (Geo)، والسائقين المتصلين
  static const String vehicleCategories = '/vehicle-categories';
  static const String locations = '/locations';
  static const String geoReverse = '/geo/reverse';
  static const String geoSearch = '/geo/search';
  static const String estimateFare = '/pricing/estimate';
  static const String onlineDriversLocations = '/drivers/online-locations';

  // الرحلات وطلبات الرحلات والتقييم
  static const String createRideRequest = '/ride-requests';
  static const String activeRideRequest = '/ride-requests/active';
  static String cancelRideRequest(int requestId) =>
      '/ride-requests/$requestId/cancel';
  static const String activeRide = '/rides/active';
  static const String rideHistory = '/rides/history';
  static String rideById(int rideId) => '/rides/$rideId';
  static String rideStatus(int rideId) => '/rides/$rideId/status';
  static String cancelRide(int rideId) => '/rides/$rideId/cancel';
  static String updateRideDestination(int rideId) =>
      '/rides/$rideId/update-destination';
  static String rateRide(int rideId) => '/rides/$rideId/ratings';

  // الإشعارات والشكاوى والطوارئ والمفقودات والاستغاثة
  static const String notifications = '/notifications';
  static const String notificationsReadAll = '/notifications/read-all';
  static String notificationRead(int id) => '/notifications/$id/read';
  static String notificationDelete(int id) => '/notifications/$id';
  static const String complaints = '/complaints';
  static const String emergencyContacts = '/emergency-contacts';
  static const String lostItems = '/lost-items';
  static const String sosAlerts = '/sos';
}

/// مفاتيح التخزين المحلي في SharedPreferences
class StorageKeys {
  StorageKeys._();

  static const String accessToken = 'masari_passenger_access_token';
  static const String refreshToken = 'masari_passenger_refresh_token';
  static const String userData = 'masari_passenger_user_data';
}
