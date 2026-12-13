/// نموذج ملف السائق المطابق لكائن data.user.driver_profile العائد من الخادم
class DriverProfileModel {
  final String licenseNumber;
  final String licenseExpiry;
  final String approvalStatus;
  final String availabilityStatus;
  final double ratingAvg;
  final int totalRatings;
  final int totalCompletedRides;

  const DriverProfileModel({
    required this.licenseNumber,
    required this.licenseExpiry,
    required this.approvalStatus,
    required this.availabilityStatus,
    required this.ratingAvg,
    required this.totalRatings,
    required this.totalCompletedRides,
  });

  factory DriverProfileModel.fromJson(Map<String, dynamic> json) {
    return DriverProfileModel(
      licenseNumber: (json['license_number'] ?? '').toString(),
      licenseExpiry: _normalizeDate(json['license_expiry']),
      approvalStatus: (json['approval_status'] ?? 'pending').toString(),
      availabilityStatus: (json['availability_status'] ?? 'offline').toString(),
      ratingAvg: _parseDouble(json['rating_avg']),
      totalRatings: _parseInt(json['total_ratings']),
      totalCompletedRides: _parseInt(json['total_completed_rides']),
    );
  }

  Map<String, dynamic> toJson() {
    return {
      'license_number': licenseNumber,
      'license_expiry': licenseExpiry,
      'approval_status': approvalStatus,
      'availability_status': availabilityStatus,
      'rating_avg': ratingAvg,
      'total_ratings': totalRatings,
      'total_completed_rides': totalCompletedRides,
    };
  }

  DriverProfileModel copyWith({
    String? licenseNumber,
    String? licenseExpiry,
    String? approvalStatus,
    String? availabilityStatus,
    double? ratingAvg,
    int? totalRatings,
    int? totalCompletedRides,
  }) {
    return DriverProfileModel(
      licenseNumber: licenseNumber ?? this.licenseNumber,
      licenseExpiry: licenseExpiry ?? this.licenseExpiry,
      approvalStatus: approvalStatus ?? this.approvalStatus,
      availabilityStatus: availabilityStatus ?? this.availabilityStatus,
      ratingAvg: ratingAvg ?? this.ratingAvg,
      totalRatings: totalRatings ?? this.totalRatings,
      totalCompletedRides: totalCompletedRides ?? this.totalCompletedRides,
    );
  }

  static double _parseDouble(dynamic value) {
    if (value == null) return 0.0;
    if (value is num) return value.toDouble();
    return double.tryParse(value.toString()) ?? 0.0;
  }

  static int _parseInt(dynamic value) {
    if (value == null) return 0;
    if (value is int) return value;
    if (value is num) return value.toInt();
    return int.tryParse(value.toString()) ?? 0;
  }

  static String _normalizeDate(dynamic value) {
    if (value == null) return '';
    final str = value.toString();
    return str.length >= 10 ? str.substring(0, 10) : str;
  }
}

/// نموذج مستخدم السائق المطابق لكائن data.user العائد من الخادم
class DriverUserModel {
  final int userId;
  final String fullName;
  final String phone;
  final String email;
  final String status;
  final String? avatarUrl;
  final List<String> roles;
  final List<String> permissions;
  final DriverProfileModel? driverProfile;

  const DriverUserModel({
    required this.userId,
    required this.fullName,
    required this.phone,
    required this.email,
    required this.status,
    this.avatarUrl,
    required this.roles,
    this.permissions = const [],
    this.driverProfile,
  });

  bool get isDriver => roles.contains('driver') || driverProfile != null;

  String get approvalStatus => driverProfile?.approvalStatus ?? 'pending';

  String get availabilityStatus => driverProfile?.availabilityStatus ?? 'offline';

  factory DriverUserModel.fromJson(Map<String, dynamic> json) {
    final rawDriverProfile = json['driver_profile'];
    return DriverUserModel(
      userId: json['user_id'] is int
          ? json['user_id'] as int
          : int.tryParse((json['user_id'] ?? '0').toString()) ?? 0,
      fullName: (json['full_name'] ?? '').toString(),
      phone: (json['phone'] ?? '').toString(),
      email: (json['email'] ?? '').toString(),
      status: (json['status'] ?? 'active').toString(),
      avatarUrl: json['avatar_url']?.toString(),
      roles: (json['roles'] as List<dynamic>? ?? const [])
          .map((e) => e.toString())
          .toList(),
      permissions: (json['permissions'] as List<dynamic>? ?? const [])
          .map((e) => e.toString())
          .toList(),
      driverProfile: rawDriverProfile is Map<String, dynamic>
          ? DriverProfileModel.fromJson(rawDriverProfile)
          : null,
    );
  }

  Map<String, dynamic> toJson() {
    return {
      'user_id': userId,
      'full_name': fullName,
      'phone': phone,
      'email': email,
      'status': status,
      'avatar_url': avatarUrl,
      'roles': roles,
      'permissions': permissions,
      'driver_profile': driverProfile?.toJson(),
    };
  }

  DriverUserModel copyWith({
    int? userId,
    String? fullName,
    String? phone,
    String? email,
    String? status,
    String? avatarUrl,
    List<String>? roles,
    List<String>? permissions,
    DriverProfileModel? driverProfile,
  }) {
    return DriverUserModel(
      userId: userId ?? this.userId,
      fullName: fullName ?? this.fullName,
      phone: phone ?? this.phone,
      email: email ?? this.email,
      status: status ?? this.status,
      avatarUrl: avatarUrl ?? this.avatarUrl,
      roles: roles ?? this.roles,
      permissions: permissions ?? this.permissions,
      driverProfile: driverProfile ?? this.driverProfile,
    );
  }
}
