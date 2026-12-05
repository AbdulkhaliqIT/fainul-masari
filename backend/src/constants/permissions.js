/**
 * ثوابت الأدوار (7 أدوار) والصلاحيات (41 صلاحية) المطابقة تماماً لجدولي roles و permissions في database/schema.sql
 */

const ROLES = Object.freeze({
  SUPER_ADMIN: 'super_admin',
  USERS_MANAGER: 'users_manager',
  DRIVERS_MANAGER: 'drivers_manager',
  RIDES_MANAGER: 'rides_manager',
  REPORTS_VIEWER: 'reports_viewer',
  PASSENGER: 'passenger',
  DRIVER: 'driver'
});

const PERMISSIONS = Object.freeze({
  // صلاحيات لوحة الإدارة (24 صلاحية)
  DASHBOARD_ACCESS: 'dashboard.access',
  USERS_VIEW: 'users.view',
  USERS_CREATE: 'users.create',
  USERS_UPDATE: 'users.update',
  USERS_SUSPEND: 'users.suspend',
  USERS_DELETE: 'users.delete',
  ROLES_MANAGE: 'roles.manage',
  DRIVERS_VIEW: 'drivers.view',
  DRIVERS_APPROVE: 'drivers.approve',
  DRIVERS_SUSPEND: 'drivers.suspend',
  DOCUMENTS_REVIEW: 'documents.review',
  VEHICLES_MANAGE: 'vehicles.manage',
  RIDES_VIEW: 'rides.view',
  RIDES_MANAGE: 'rides.manage',
  RIDES_TRACK: 'rides.track',
  BUS_ROUTES_MANAGE: 'bus_routes.manage',
  VIOLATIONS_MANAGE: 'violations.manage',
  COMPLAINTS_MANAGE: 'complaints.manage',
  LOST_ITEMS_MANAGE: 'lost_items.manage',
  SOS_MANAGE: 'sos.manage',
  LOYALTY_MANAGE: 'loyalty.manage',
  NOTIFICATIONS_SEND: 'notifications.send',
  PRICING_MANAGE: 'pricing.manage',
  REPORTS_VIEW: 'reports.view',
  SETTINGS_MANAGE: 'settings.manage',
  AUDIT_LOGS_VIEW: 'audit_logs.view',

  // صلاحيات تطبيق الراكب (7 صلاحيات)
  PASSENGER_RIDES_REQUEST: 'passenger.rides.request',
  PASSENGER_RIDES_CANCEL: 'passenger.rides.cancel',
  PASSENGER_RATINGS_CREATE: 'passenger.ratings.create',
  PASSENGER_COMPLAINTS_CREATE: 'passenger.complaints.create',
  PASSENGER_LOST_ITEMS_REPORT: 'passenger.lost_items.report',
  PASSENGER_SOS_TRIGGER: 'passenger.sos.trigger',
  PASSENGER_LOYALTY_REDEEM: 'passenger.loyalty.redeem',

  // صلاحيات تطبيق السائق (10 صلاحيات)
  DRIVER_AVAILABILITY_UPDATE: 'driver.availability.update',
  DRIVER_RIDES_ACCEPT: 'driver.rides.accept',
  DRIVER_RIDES_UPDATE_STATUS: 'driver.rides.update_status',
  DRIVER_LOCATION_UPDATE: 'driver.location.update',
  DRIVER_VEHICLES_MANAGE: 'driver.vehicles.manage',
  DRIVER_DOCUMENTS_UPLOAD: 'driver.documents.upload',
  DRIVER_RATINGS_CREATE: 'driver.ratings.create',
  DRIVER_COMPLAINTS_CREATE: 'driver.complaints.create',
  DRIVER_LOST_ITEMS_RESPOND: 'driver.lost_items.respond',
  DRIVER_SOS_TRIGGER: 'driver.sos.trigger'
});

module.exports = Object.freeze({
  ROLES,
  PERMISSIONS
});
