// النماذج المساندة لتطبيق العميل المطابقة لجداول:
// loyalty_rewards, loyalty_transactions, ratings, notifications, complaints, lost_items, emergency_contacts, sos_alerts

import '../core/constants/db_enums.dart';

class LoyaltyRewardModel {
  final int rewardId;
  final String title;
  final String? description;
  final int pointsRequired;
  final double discountAmount;
  final bool isActive;

  const LoyaltyRewardModel({
    required this.rewardId,
    required this.title,
    this.description,
    required this.pointsRequired,
    required this.discountAmount,
    required this.isActive,
  });

  factory LoyaltyRewardModel.fromJson(Map<String, dynamic> json) {
    return LoyaltyRewardModel(
      rewardId: _toInt(json['reward_id']),
      title: (json['title'] ?? '').toString(),
      description: json['description']?.toString(),
      pointsRequired: _toInt(json['points_required']),
      discountAmount: _toDouble(json['discount_amount']),
      isActive: json['is_active'] != false,
    );
  }
}

class WalletTxModel {
  final String transactionId;
  final int? rideId;
  final int? rewardId;
  final String type;
  final String typeLabel;
  final double amount;
  final int? points;
  final int? balanceAfter;
  final String direction;
  final String description;
  final String? createdAt;

  const WalletTxModel({
    required this.transactionId,
    this.rideId,
    this.rewardId,
    required this.type,
    required this.typeLabel,
    required this.amount,
    this.points,
    this.balanceAfter,
    required this.direction,
    required this.description,
    this.createdAt,
  });

  bool get isCredit => direction == 'credit';

  factory WalletTxModel.fromJson(Map<String, dynamic> json) {
    return WalletTxModel(
      transactionId: (json['transaction_id'] ?? '').toString(),
      rideId: json['ride_id'] != null ? _toInt(json['ride_id']) : null,
      rewardId: json['reward_id'] != null ? _toInt(json['reward_id']) : null,
      type: (json['type'] ?? json['transaction_type'] ?? '').toString(),
      typeLabel: (json['type_label'] ?? '').toString(),
      amount: _toDouble(json['amount']),
      points: json['points'] != null ? _toInt(json['points']) : null,
      balanceAfter:
          json['balance_after'] != null ? _toInt(json['balance_after']) : null,
      direction: (json['direction'] ?? 'debit').toString(),
      description: (json['description'] ?? '').toString(),
      createdAt: json['created_at']?.toString(),
    );
  }
}

class PassengerWalletModel {
  final String currency;
  final double walletBalance;
  final int loyaltyPointsBalance;
  final int totalCompletedRides;
  final double totalSpent;
  final List<LoyaltyRewardModel> availableRewards;
  final List<WalletTxModel> transactions;

  const PassengerWalletModel({
    required this.currency,
    required this.walletBalance,
    required this.loyaltyPointsBalance,
    required this.totalCompletedRides,
    required this.totalSpent,
    required this.availableRewards,
    required this.transactions,
  });

  factory PassengerWalletModel.fromJson(Map<String, dynamic> json) {
    final rawTx = json['transactions'] as List<dynamic>? ?? const [];
    final rawRewards = json['available_rewards'] as List<dynamic>? ?? const [];
    return PassengerWalletModel(
      currency: (json['currency'] ?? 'YER').toString(),
      walletBalance: _toDouble(json['wallet_balance']),
      loyaltyPointsBalance: _toInt(json['loyalty_points_balance']),
      totalCompletedRides: _toInt(json['total_completed_rides']),
      totalSpent: _toDouble(json['total_spent']),
      availableRewards: rawRewards
          .whereType<Map<String, dynamic>>()
          .map(LoyaltyRewardModel.fromJson)
          .toList(),
      transactions: rawTx
          .whereType<Map<String, dynamic>>()
          .map(WalletTxModel.fromJson)
          .toList(),
    );
  }
}

class PassengerRatingModel {
  final int ratingId;
  final int rideId;
  final int raterId;
  final int ratedUserId;
  final String raterType; // ride_party_enum: passenger | driver
  final String? driverName;
  final int ratingValue; // SMALLINT 1..5
  final String? comment;
  final String? pickupAddress;
  final String? dropoffAddress;
  final String? createdAt;

  const PassengerRatingModel({
    required this.ratingId,
    required this.rideId,
    required this.raterId,
    required this.ratedUserId,
    required this.raterType,
    this.driverName,
    required this.ratingValue,
    this.comment,
    this.pickupAddress,
    this.dropoffAddress,
    this.createdAt,
  });

  factory PassengerRatingModel.fromJson(Map<String, dynamic> json) {
    return PassengerRatingModel(
      ratingId: _toInt(json['rating_id']),
      rideId: _toInt(json['ride_id']),
      raterId: _toInt(json['rater_id']),
      ratedUserId: _toInt(json['rated_user_id']),
      raterType: (json['rater_type'] ?? RidePartyEnum.passenger).toString(),
      driverName: json['driver_name']?.toString(),
      ratingValue: _toInt(json['rating_value'], 5),
      comment: json['comment']?.toString(),
      pickupAddress: json['pickup_address']?.toString(),
      dropoffAddress: json['dropoff_address']?.toString(),
      createdAt: json['created_at']?.toString(),
    );
  }
}

class AppNotificationModel {
  final int notificationId;
  final int userId;
  final int? rideId;
  final String title;
  final String message;
  final String notificationType; // notification_type_enum
  final Map<String, dynamic>? data;
  final bool isRead;
  final String? readAt;
  final String? createdAt;

  const AppNotificationModel({
    required this.notificationId,
    required this.userId,
    this.rideId,
    required this.title,
    required this.message,
    required this.notificationType,
    this.data,
    required this.isRead,
    this.readAt,
    this.createdAt,
  });

  factory AppNotificationModel.fromJson(Map<String, dynamic> json) {
    return AppNotificationModel(
      notificationId: _toInt(json['notification_id']),
      userId: _toInt(json['user_id']),
      rideId: json['ride_id'] != null ? _toInt(json['ride_id']) : null,
      title: (json['title'] ?? '').toString(),
      message: (json['message'] ?? '').toString(),
      notificationType:
          (json['notification_type'] ?? NotificationTypeEnum.tripUpdate)
              .toString(),
      data: json['data'] is Map<String, dynamic>
          ? json['data'] as Map<String, dynamic>
          : null,
      isRead: json['is_read'] == true,
      readAt: json['read_at']?.toString(),
      createdAt: json['created_at']?.toString(),
    );
  }

  AppNotificationModel copyWith({bool? isRead, String? readAt}) =>
      AppNotificationModel(
        notificationId: notificationId,
        userId: userId,
        rideId: rideId,
        title: title,
        message: message,
        notificationType: notificationType,
        data: data,
        isRead: isRead ?? this.isRead,
        readAt: readAt ?? this.readAt,
        createdAt: createdAt,
      );
}

class ComplaintModel {
  final int complaintId;
  final int? rideId;
  final int userId;
  final String subject;
  final String description;
  final String status; // complaint_status_enum: open | under_review | resolved | rejected
  final String? adminResponse;
  final String? resolvedAt;
  final String? createdAt;
  final String? updatedAt;

  const ComplaintModel({
    required this.complaintId,
    this.rideId,
    required this.userId,
    required this.subject,
    required this.description,
    required this.status,
    this.adminResponse,
    this.resolvedAt,
    this.createdAt,
    this.updatedAt,
  });

  factory ComplaintModel.fromJson(Map<String, dynamic> json) {
    return ComplaintModel(
      complaintId: _toInt(json['complaint_id']),
      rideId: json['ride_id'] != null ? _toInt(json['ride_id']) : null,
      userId: _toInt(json['user_id']),
      subject: (json['subject'] ?? '').toString(),
      description: (json['description'] ?? '').toString(),
      status: (json['status'] ?? ComplaintStatusEnum.open).toString(),
      adminResponse: json['admin_response']?.toString(),
      resolvedAt: json['resolved_at']?.toString(),
      createdAt: json['created_at']?.toString(),
      updatedAt: json['updated_at']?.toString(),
    );
  }
}

class LostItemModel {
  final int lostItemId;
  final int rideId;
  final int reportedBy;
  final String itemDescription;
  final String contactPhone;
  final String status; // lost_item_status_enum
  final String? adminNotes;
  final String? resolvedAt;
  final String? createdAt;

  const LostItemModel({
    required this.lostItemId,
    required this.rideId,
    required this.reportedBy,
    required this.itemDescription,
    required this.contactPhone,
    required this.status,
    this.adminNotes,
    this.resolvedAt,
    this.createdAt,
  });

  factory LostItemModel.fromJson(Map<String, dynamic> json) {
    return LostItemModel(
      lostItemId: _toInt(json['lost_item_id']),
      rideId: _toInt(json['ride_id']),
      reportedBy: _toInt(json['reported_by']),
      itemDescription: (json['item_description'] ?? '').toString(),
      contactPhone: (json['contact_phone'] ?? '').toString(),
      status: (json['status'] ?? LostItemStatusEnum.reported).toString(),
      adminNotes: json['admin_notes']?.toString(),
      resolvedAt: json['resolved_at']?.toString(),
      createdAt: json['created_at']?.toString(),
    );
  }
}

class EmergencyContactModel {
  final int contactId;
  final String serviceName;
  final String phoneNumber;
  final String city;
  final bool isActive;

  const EmergencyContactModel({
    required this.contactId,
    required this.serviceName,
    required this.phoneNumber,
    required this.city,
    required this.isActive,
  });

  factory EmergencyContactModel.fromJson(Map<String, dynamic> json) {
    return EmergencyContactModel(
      contactId: _toInt(json['contact_id']),
      serviceName: (json['service_name'] ?? '').toString(),
      phoneNumber: (json['phone_number'] ?? '').toString(),
      city: (json['city'] ?? 'Ibb').toString(),
      isActive: json['is_active'] != false,
    );
  }
}

class SosAlertModel {
  final int sosId;
  final int rideId;
  final int triggeredBy;
  final double latitude;
  final double longitude;
  final String status; // sos_status_enum
  final String? responseNotes;
  final String? createdAt;

  const SosAlertModel({
    required this.sosId,
    required this.rideId,
    required this.triggeredBy,
    required this.latitude,
    required this.longitude,
    required this.status,
    this.responseNotes,
    this.createdAt,
  });

  factory SosAlertModel.fromJson(Map<String, dynamic> json) {
    return SosAlertModel(
      sosId: _toInt(json['sos_id']),
      rideId: _toInt(json['ride_id']),
      triggeredBy: _toInt(json['triggered_by']),
      latitude: _toDouble(json['latitude']),
      longitude: _toDouble(json['longitude']),
      status: (json['status'] ?? SosStatusEnum.active).toString(),
      responseNotes: json['response_notes']?.toString(),
      createdAt: json['created_at']?.toString(),
    );
  }
}

int _toInt(dynamic val, [int fallback = 0]) {
  if (val is int) return val;
  if (val is num) return val.toInt();
  return int.tryParse(val?.toString() ?? '') ?? fallback;
}

double _toDouble(dynamic val, [double fallback = 0.0]) {
  if (val is double) return val;
  if (val is num) return val.toDouble();
  return double.tryParse(val?.toString() ?? '') ?? fallback;
}
