// نموذج بيانات المستخدم والراكب المطابق حرفياً لجدولي users و passengers في schema.sql

import '../core/constants/db_enums.dart';

class PassengerProfileModel {
  final int? userId;
  final String? emergencyContactName;
  final String? emergencyContactPhone;
  final int loyaltyPointsBalance;
  final int totalCompletedRides;
  final String? createdAt;
  final String? updatedAt;

  const PassengerProfileModel({
    this.userId,
    this.emergencyContactName,
    this.emergencyContactPhone,
    required this.loyaltyPointsBalance,
    required this.totalCompletedRides,
    this.createdAt,
    this.updatedAt,
  });

  factory PassengerProfileModel.fromJson(Map<String, dynamic> json) {
    return PassengerProfileModel(
      userId: json['user_id'] != null ? _toInt(json['user_id']) : null,
      emergencyContactName: json['emergency_contact_name']?.toString(),
      emergencyContactPhone: json['emergency_contact_phone']?.toString(),
      loyaltyPointsBalance: _toInt(json['loyalty_points_balance']),
      totalCompletedRides: _toInt(json['total_completed_rides']),
      createdAt: json['created_at']?.toString(),
      updatedAt: json['updated_at']?.toString(),
    );
  }

  Map<String, dynamic> toJson() => {
        'user_id': userId,
        'emergency_contact_name': emergencyContactName,
        'emergency_contact_phone': emergencyContactPhone,
        'loyalty_points_balance': loyaltyPointsBalance,
        'total_completed_rides': totalCompletedRides,
        'created_at': createdAt,
        'updated_at': updatedAt,
      };
}

class PassengerUserModel {
  final int userId;
  final String fullName;
  final String phone;
  final String email;
  final String status; // account_status_enum: pending | active | suspended | banned
  final String? avatarUrl;
  final String? emailVerifiedAt;
  final String? phoneVerifiedAt;
  final String? lastLoginAt;
  final String? createdAt;
  final String? updatedAt;
  final List<String> roles;
  final PassengerProfileModel? passengerProfile;

  const PassengerUserModel({
    required this.userId,
    required this.fullName,
    required this.phone,
    required this.email,
    required this.status,
    this.avatarUrl,
    this.emailVerifiedAt,
    this.phoneVerifiedAt,
    this.lastLoginAt,
    this.createdAt,
    this.updatedAt,
    required this.roles,
    this.passengerProfile,
  });

  bool get isPassenger =>
      roles.contains('passenger') || passengerProfile != null;

  bool get isActiveAccount => status == AccountStatusEnum.active;

  factory PassengerUserModel.fromJson(Map<String, dynamic> json) {
    final rawProfile = json['passenger_profile'];
    return PassengerUserModel(
      userId: _toInt(json['user_id']),
      fullName: (json['full_name'] ?? '').toString(),
      phone: (json['phone'] ?? '').toString(),
      email: (json['email'] ?? '').toString(),
      status: (json['status'] ?? AccountStatusEnum.active).toString(),
      avatarUrl: json['avatar_url']?.toString(),
      emailVerifiedAt: json['email_verified_at']?.toString(),
      phoneVerifiedAt: json['phone_verified_at']?.toString(),
      lastLoginAt: json['last_login_at']?.toString(),
      createdAt: json['created_at']?.toString(),
      updatedAt: json['updated_at']?.toString(),
      roles: (json['roles'] as List<dynamic>? ?? const [])
          .map((e) => e.toString())
          .toList(),
      passengerProfile: rawProfile is Map<String, dynamic>
          ? PassengerProfileModel.fromJson(rawProfile)
          : null,
    );
  }

  Map<String, dynamic> toJson() => {
        'user_id': userId,
        'full_name': fullName,
        'phone': phone,
        'email': email,
        'status': status,
        'avatar_url': avatarUrl,
        'email_verified_at': emailVerifiedAt,
        'phone_verified_at': phoneVerifiedAt,
        'last_login_at': lastLoginAt,
        'created_at': createdAt,
        'updated_at': updatedAt,
        'roles': roles,
        'passenger_profile': passengerProfile?.toJson(),
      };
}

int _toInt(dynamic val, [int fallback = 0]) {
  if (val is int) return val;
  if (val is num) return val.toInt();
  return int.tryParse(val?.toString() ?? '') ?? fallback;
}
