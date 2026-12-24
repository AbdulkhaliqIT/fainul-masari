// نماذج الوثائق، المحفظة، التقييمات، الإشعارات، والشكاوى لتطبيق سائق مساري

class DriverDocumentModel {
  final int documentId;
  final bool isCurrent;
  final int driverId;
  final int? vehicleId;
  final String? plateNumber;
  final String documentType;
  final String? documentNumber;
  final String fileUrl;
  final String verificationStatus;
  final String? rejectionReason;
  final String? expiryDate;
  final String? createdAt;

  const DriverDocumentModel({
    required this.documentId,
    this.isCurrent = true,
    required this.driverId,
    this.vehicleId,
    this.plateNumber,
    required this.documentType,
    this.documentNumber,
    required this.fileUrl,
    required this.verificationStatus,
    this.rejectionReason,
    this.expiryDate,
    this.createdAt,
  });

  factory DriverDocumentModel.fromJson(Map<String, dynamic> json) {
    return DriverDocumentModel(
      documentId: _toInt(json['document_id']),
      isCurrent: json['is_current'] != false,
      driverId: _toInt(json['driver_id']),
      vehicleId: json['vehicle_id'] != null ? _toInt(json['vehicle_id']) : null,
      plateNumber: json['plate_number']?.toString(),
      documentType: (json['document_type'] ?? '').toString(),
      documentNumber: json['document_number']?.toString(),
      fileUrl: (json['file_url'] ?? '').toString(),
      verificationStatus: (json['verification_status'] ?? 'pending').toString(),
      rejectionReason: json['rejection_reason']?.toString(),
      expiryDate: _shortDate(json['expiry_date']),
      createdAt: _shortDate(json['created_at']),
    );
  }
}

class WalletTransactionModel {
  final String transactionId;
  final int? rideId;
  final String type;
  final String typeLabel;
  final double amount;
  final String direction;
  final String description;
  final String? createdAt;

  const WalletTransactionModel({
    required this.transactionId,
    this.rideId,
    required this.type,
    required this.typeLabel,
    required this.amount,
    required this.direction,
    required this.description,
    this.createdAt,
  });

  bool get isCredit => direction == 'credit';

  factory WalletTransactionModel.fromJson(Map<String, dynamic> json) {
    return WalletTransactionModel(
      transactionId: (json['transaction_id'] ?? '').toString(),
      rideId: json['ride_id'] != null ? _toInt(json['ride_id']) : null,
      type: (json['type'] ?? '').toString(),
      typeLabel: (json['type_label'] ?? '').toString(),
      amount: _toDouble(json['amount']),
      direction: (json['direction'] ?? 'credit').toString(),
      description: (json['description'] ?? '').toString(),
      createdAt: json['created_at']?.toString(),
    );
  }
}

class DriverWalletModel {
  final String currency;
  final double currentBalance;
  final int platformCommissionPercent;
  final int totalCompletedRides;
  final double todayEarnings;
  final double weekEarnings;
  final double totalEarnings;
  final double grossTotal;
  final double commissionTotal;
  final List<WalletTransactionModel> transactions;

  const DriverWalletModel({
    required this.currency,
    required this.currentBalance,
    required this.platformCommissionPercent,
    required this.totalCompletedRides,
    required this.todayEarnings,
    required this.weekEarnings,
    required this.totalEarnings,
    required this.grossTotal,
    required this.commissionTotal,
    required this.transactions,
  });

  factory DriverWalletModel.fromJson(Map<String, dynamic> json) {
    final earnings = json['earnings'] as Map<String, dynamic>? ?? const {};
    final rawTx = json['transactions'] as List<dynamic>? ?? const [];
    return DriverWalletModel(
      currency: (json['currency'] ?? 'YER').toString(),
      currentBalance: _toDouble(json['current_balance']),
      platformCommissionPercent: _toInt(json['platform_commission_percent'], 15),
      totalCompletedRides: _toInt(json['total_completed_rides']),
      todayEarnings: _toDouble(earnings['today']),
      weekEarnings: _toDouble(earnings['week']),
      totalEarnings: _toDouble(earnings['total']),
      grossTotal: _toDouble(earnings['gross_total']),
      commissionTotal: _toDouble(earnings['commission_total']),
      transactions: rawTx
          .whereType<Map<String, dynamic>>()
          .map(WalletTransactionModel.fromJson)
          .toList(),
    );
  }
}

class DriverRatingModel {
  final int ratingId;
  final int rideId;
  final String raterName;
  final int ratingValue;
  final String? comment;
  final String? pickupAddress;
  final String? dropoffAddress;
  final String? createdAt;

  const DriverRatingModel({
    required this.ratingId,
    required this.rideId,
    required this.raterName,
    required this.ratingValue,
    this.comment,
    this.pickupAddress,
    this.dropoffAddress,
    this.createdAt,
  });

  factory DriverRatingModel.fromJson(Map<String, dynamic> json) {
    return DriverRatingModel(
      ratingId: _toInt(json['rating_id']),
      rideId: _toInt(json['ride_id']),
      raterName: (json['rater_name'] ?? 'عميل مساري').toString(),
      ratingValue: _toInt(json['rating_value'], 5),
      comment: json['comment']?.toString(),
      pickupAddress: json['pickup_address']?.toString(),
      dropoffAddress: json['dropoff_address']?.toString(),
      createdAt: _shortDate(json['created_at']),
    );
  }
}

class DriverRatingsSummaryModel {
  final double ratingAvg;
  final int totalRatings;
  final Map<int, int> distribution;
  final List<DriverRatingModel> items;

  const DriverRatingsSummaryModel({
    required this.ratingAvg,
    required this.totalRatings,
    required this.distribution,
    required this.items,
  });

  factory DriverRatingsSummaryModel.fromJson(Map<String, dynamic> json) {
    final rawDist = json['distribution'] as Map<String, dynamic>? ?? const {};
    final dist = <int, int>{
      5: _toInt(rawDist['5']),
      4: _toInt(rawDist['4']),
      3: _toInt(rawDist['3']),
      2: _toInt(rawDist['2']),
      1: _toInt(rawDist['1']),
    };
    final rawItems = json['items'] as List<dynamic>? ?? const [];
    return DriverRatingsSummaryModel(
      ratingAvg: _toDouble(json['rating_avg']),
      totalRatings: _toInt(json['total_ratings']),
      distribution: dist,
      items: rawItems
          .whereType<Map<String, dynamic>>()
          .map(DriverRatingModel.fromJson)
          .toList(),
    );
  }
}

class AppNotificationModel {
  final int notificationId;
  final int? rideId;
  final String title;
  final String message;
  final String notificationType;
  final bool isRead;
  final String? createdAt;

  const AppNotificationModel({
    required this.notificationId,
    this.rideId,
    required this.title,
    required this.message,
    required this.notificationType,
    required this.isRead,
    this.createdAt,
  });

  factory AppNotificationModel.fromJson(Map<String, dynamic> json) {
    return AppNotificationModel(
      notificationId: _toInt(json['notification_id']),
      rideId: json['ride_id'] != null ? _toInt(json['ride_id']) : null,
      title: (json['title'] ?? '').toString(),
      message: (json['message'] ?? '').toString(),
      notificationType: (json['notification_type'] ?? 'trip_update').toString(),
      isRead: json['is_read'] == true,
      createdAt: _shortDate(json['created_at']),
    );
  }

  AppNotificationModel copyWith({bool? isRead}) {
    return AppNotificationModel(
      notificationId: notificationId,
      rideId: rideId,
      title: title,
      message: message,
      notificationType: notificationType,
      isRead: isRead ?? this.isRead,
      createdAt: createdAt,
    );
  }
}

class ComplaintModel {
  final int complaintId;
  final int? rideId;
  final String subject;
  final String description;
  final String status;
  final String? adminResponse;
  final String? createdAt;

  const ComplaintModel({
    required this.complaintId,
    this.rideId,
    required this.subject,
    required this.description,
    required this.status,
    this.adminResponse,
    this.createdAt,
  });

  factory ComplaintModel.fromJson(Map<String, dynamic> json) {
    return ComplaintModel(
      complaintId: _toInt(json['complaint_id']),
      rideId: json['ride_id'] != null ? _toInt(json['ride_id']) : null,
      subject: (json['subject'] ?? '').toString(),
      description: (json['description'] ?? '').toString(),
      status: (json['status'] ?? 'open').toString(),
      adminResponse: json['admin_response']?.toString(),
      createdAt: _shortDate(json['created_at']),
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

String? _shortDate(dynamic val) {
  if (val == null) return null;
  final s = val.toString();
  return s.length >= 10 ? s.substring(0, 10) : s;
}
