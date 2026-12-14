/// ثوابت روابط ومسارات الخادم الخلفي لتطبيق سائق مساري
class ApiEndpoints {
  ApiEndpoints._();

  static const String _host = '192.168.43.33';
  static const int _port = 5001;

  /// العنوان الأساسي للـ REST API (127.0.0.1 للويب و 10.0.2.2 لمحاكي أندرويد)
  static const String baseUrl = 'http://$_host:$_port/api/v1';

  /// عنوان خادم Socket.IO للتتبع اللحظي
  static const String socketUrl = 'http://$_host:$_port';

  // مسارات المصادقة
  static const String login = '/auth/login';
  static const String registerDriver = '/auth/register/driver';
  static const String refresh = '/auth/refresh';
  static const String logout = '/auth/logout';
  static const String authMe = '/auth/me';

  // مسارات الملف الشخصي والمستخدم
  static const String userProfile = '/users/profile';

  // مسارات السائق
  static const String driverMe = '/drivers/me';
  static const String driverAvailability = '/drivers/me/availability';
  static const String driverLocation = '/drivers/me/location';
  static const String driverVehicles = '/drivers/me/vehicles';
  static const String driverDocuments = '/drivers/me/documents';
  static const String driverWallet = '/drivers/me/wallet';
  static const String driverWalletTransferChange =
      '/drivers/me/wallet/transfer-change';
  static const String driverRatings = '/drivers/me/ratings';
  static const String onlineDriversLocations = '/drivers/online-locations';

  // مسارات الكتالوج والخرائط (Geo)
  static const String vehicleCategories = '/vehicle-categories';
  static const String geoReverse = '/geo/reverse';
  static const String geoSearch = '/geo/search';

  // مسارات طلبات الرحلات والرحلات النشطة والسجل
  static const String availableRideRequests = '/ride-requests/available';
  static const String scheduledRideRequests = '/ride-requests/scheduled';
  static String acceptRideRequest(int requestId) =>
      '/ride-requests/$requestId/accept';
  static const String activeRide = '/rides/active';
  static const String rideHistory = '/rides/history';
  static String rideById(int rideId) => '/rides/$rideId';
  static String rideStatus(int rideId) => '/rides/$rideId/status';

  // مسارات الإشعارات والشكاوى
  static const String notifications = '/notifications';
  static const String notificationsReadAll = '/notifications/read-all';
  static String notificationRead(int id) => '/notifications/$id/read';
  static const String complaints = '/complaints';
}

/// مفاتيح التخزين المحلي في SharedPreferences
class StorageKeys {
  StorageKeys._();

  static const String accessToken = 'masari_driver_access_token';
  static const String refreshToken = 'masari_driver_refresh_token';
  static const String userData = 'masari_driver_user_data';
  static const String defaultVehicleId = 'masari_driver_default_vehicle_id';
}
