/**
 * ثوابت الأنواع المخصصة (ENUM Types) المطابقة تماماً لقاعدة البيانات في database/schema.sql (16 نوعاً)
 */

const freezeEnum = (obj) => Object.freeze(obj);

const ACCOUNT_STATUS = freezeEnum({
  PENDING: 'pending',
  ACTIVE: 'active',
  SUSPENDED: 'suspended',
  BANNED: 'banned'
});

const DRIVER_APPROVAL = freezeEnum({
  PENDING: 'pending',
  APPROVED: 'approved',
  REJECTED: 'rejected',
  SUSPENDED: 'suspended'
});

const DRIVER_AVAILABILITY = freezeEnum({
  OFFLINE: 'offline',
  ONLINE: 'online',
  ON_TRIP: 'on_trip'
});

const VEHICLE_STATUS = freezeEnum({
  ACTIVE: 'active',
  INACTIVE: 'inactive',
  UNDER_MAINTENANCE: 'under_maintenance',
  SUSPENDED: 'suspended'
});

const DOCUMENT_TYPE = freezeEnum({
  DRIVING_LICENSE: 'driving_license',
  IDENTITY_CARD: 'identity_card',
  CAR_REGISTRATION: 'car_registration',
  INSURANCE: 'insurance'
});

const DOCUMENT_STATUS = freezeEnum({
  PENDING: 'pending',
  APPROVED: 'approved',
  REJECTED: 'rejected'
});

const RIDE_REQUEST_STATUS = freezeEnum({
  PENDING: 'pending',
  ACCEPTED: 'accepted',
  CANCELLED: 'cancelled',
  EXPIRED: 'expired'
});

const RIDE_STATUS = freezeEnum({
  ACCEPTED: 'accepted',
  ARRIVING: 'arriving',
  IN_PROGRESS: 'in_progress',
  COMPLETED: 'completed',
  CANCELLED: 'cancelled'
});

const RIDE_PARTY = freezeEnum({
  PASSENGER: 'passenger',
  DRIVER: 'driver'
});

const CANCELLATION_PARTY = freezeEnum({
  PASSENGER: 'passenger',
  DRIVER: 'driver',
  SYSTEM: 'system',
  ADMIN: 'admin'
});

const COMPLAINT_STATUS = freezeEnum({
  OPEN: 'open',
  UNDER_REVIEW: 'under_review',
  RESOLVED: 'resolved',
  REJECTED: 'rejected'
});

const LOST_ITEM_STATUS = freezeEnum({
  REPORTED: 'reported',
  DRIVER_CONTACTED: 'driver_contacted',
  FOUND: 'found',
  RETURNED: 'returned',
  NOT_FOUND: 'not_found',
  CLOSED: 'closed'
});

const SOS_STATUS = freezeEnum({
  ACTIVE: 'active',
  ACKNOWLEDGED: 'acknowledged',
  RESOLVED: 'resolved',
  FALSE_ALARM: 'false_alarm'
});

const LOYALTY_TRANSACTION_TYPE = freezeEnum({
  EARNED: 'earned',
  REDEEMED: 'redeemed',
  ADJUSTED: 'adjusted',
  EXPIRED: 'expired'
});

const NOTIFICATION_TYPE = freezeEnum({
  TRIP_UPDATE: 'trip_update',
  SYSTEM_ALERT: 'system_alert',
  PROMOTIONAL: 'promotional',
  SOS_ALERT: 'sos_alert'
});

const PERMISSION_SCOPE = freezeEnum({
  ADMIN: 'admin',
  PASSENGER: 'passenger',
  DRIVER: 'driver'
});

module.exports = Object.freeze({
  ACCOUNT_STATUS,
  DRIVER_APPROVAL,
  DRIVER_AVAILABILITY,
  VEHICLE_STATUS,
  DOCUMENT_TYPE,
  DOCUMENT_STATUS,
  RIDE_REQUEST_STATUS,
  RIDE_STATUS,
  RIDE_PARTY,
  CANCELLATION_PARTY,
  COMPLAINT_STATUS,
  LOST_ITEM_STATUS,
  SOS_STATUS,
  LOYALTY_TRANSACTION_TYPE,
  NOTIFICATION_TYPE,
  PERMISSION_SCOPE
});

