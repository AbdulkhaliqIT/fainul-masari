// ثوابت حالات قاعدة البيانات (PostgreSQL ENUMs) مطابقة حرفياً لملف database/schema.sql

class AccountStatusEnum {
  AccountStatusEnum._();
  static const String pending = 'pending';
  static const String active = 'active';
  static const String suspended = 'suspended';
  static const String banned = 'banned';
}

class RideRequestStatusEnum {
  RideRequestStatusEnum._();
  static const String pending = 'pending';
  static const String accepted = 'accepted';
  static const String cancelled = 'cancelled';
  static const String expired = 'expired';
}

class RideStatusEnum {
  RideStatusEnum._();
  static const String accepted = 'accepted';
  static const String arriving = 'arriving';
  static const String inProgress = 'in_progress';
  static const String completed = 'completed';
  static const String cancelled = 'cancelled';
}

class RidePartyEnum {
  RidePartyEnum._();
  static const String passenger = 'passenger';
  static const String driver = 'driver';
}

class CancellationPartyEnum {
  CancellationPartyEnum._();
  static const String passenger = 'passenger';
  static const String driver = 'driver';
  static const String system = 'system';
  static const String admin = 'admin';
}

class ComplaintStatusEnum {
  ComplaintStatusEnum._();
  static const String open = 'open';
  static const String underReview = 'under_review';
  static const String resolved = 'resolved';
  static const String rejected = 'rejected';
}

class LostItemStatusEnum {
  LostItemStatusEnum._();
  static const String reported = 'reported';
  static const String driverContacted = 'driver_contacted';
  static const String found = 'found';
  static const String returned = 'returned';
  static const String notFound = 'not_found';
  static const String closed = 'closed';
}

class SosStatusEnum {
  SosStatusEnum._();
  static const String active = 'active';
  static const String acknowledged = 'acknowledged';
  static const String resolved = 'resolved';
  static const String falseAlarm = 'false_alarm';
}

class LoyaltyTransactionEnum {
  LoyaltyTransactionEnum._();
  static const String earned = 'earned';
  static const String redeemed = 'redeemed';
  static const String adjusted = 'adjusted';
  static const String expired = 'expired';
}

class NotificationTypeEnum {
  NotificationTypeEnum._();
  static const String tripUpdate = 'trip_update';
  static const String systemAlert = 'system_alert';
  static const String promotional = 'promotional';
  static const String sosAlert = 'sos_alert';
}
