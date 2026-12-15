const db = require('../config/db');
const AppError = require('../utils/AppError');
const {
  VEHICLE_STATUS,
  RIDE_REQUEST_STATUS,
  RIDE_STATUS,
} = require('../constants/enums');

const ACTIVE_RIDE_STATUSES = [
  RIDE_STATUS.ACCEPTED,
  RIDE_STATUS.ARRIVING,
  RIDE_STATUS.IN_PROGRESS
];

const formatRideRequestRow = (row) => ({
  request_id: Number(row.request_id),
  passenger_id: Number(row.passenger_id),
  passenger_name: row.passenger_name || null,
  passenger_phone: row.passenger_phone || null,
  category_id: Number(row.category_id),
  category_code: row.category_code || null,
  category_name: row.category_name || null,
  pricing_id: Number(row.pricing_id),
  pickup_location_id: row.pickup_location_id !== null ? Number(row.pickup_location_id) : null,
  pickup_address: row.pickup_address,
  pickup_latitude: Number(row.pickup_latitude),
  pickup_longitude: Number(row.pickup_longitude),
  dropoff_location_id: row.dropoff_location_id !== null ? Number(row.dropoff_location_id) : null,
  dropoff_address: row.dropoff_address,
  dropoff_latitude: Number(row.dropoff_latitude),
  dropoff_longitude: Number(row.dropoff_longitude),
  estimated_distance_km: Number(row.estimated_distance_km),
  estimated_duration_minutes: Number(row.estimated_duration_minutes),
  estimated_fare: Number(row.estimated_fare),
  request_status: row.request_status,
  requested_at: row.requested_at,
  expires_at: row.expires_at,
  cancelled_at: row.cancelled_at
});

const formatRideRow = (row) => ({
  ride_id: Number(row.ride_id),
  request_id: Number(row.request_id),
  passenger_id: Number(row.passenger_id),
  passenger_name: row.passenger_name || null,
  passenger_phone: row.passenger_phone || null,
  driver_id: Number(row.driver_id),
  driver_name: row.driver_name || null,
  driver_phone: row.driver_phone || null,
  vehicle_id: Number(row.vehicle_id),
  plate_number: row.plate_number || null,
  vehicle_make: row.vehicle_make || null,
  vehicle_model: row.vehicle_model || null,
  vehicle_color: row.vehicle_color || null,
  category_id: row.category_id !== undefined ? Number(row.category_id) : null,
  category_code: row.category_code || null,
  category_name: row.category_name || null,
  pickup_address: row.pickup_address || null,
  pickup_latitude: row.pickup_latitude !== undefined ? Number(row.pickup_latitude) : null,
  pickup_longitude: row.pickup_longitude !== undefined ? Number(row.pickup_longitude) : null,
  dropoff_address: row.dropoff_address || null,
  dropoff_latitude: row.dropoff_latitude !== undefined ? Number(row.dropoff_latitude) : null,
  dropoff_longitude: row.dropoff_longitude !== undefined ? Number(row.dropoff_longitude) : null,
  estimated_distance_km:
    row.estimated_distance_km !== undefined && row.estimated_distance_km !== null
      ? Number(row.estimated_distance_km)
      : null,
  estimated_duration_minutes:
    row.estimated_duration_minutes !== undefined && row.estimated_duration_minutes !== null
      ? Number(row.estimated_duration_minutes)
      : null,
  estimated_fare:
    row.estimated_fare !== undefined && row.estimated_fare !== null
      ? Number(row.estimated_fare)
      : null,
  ride_status: row.ride_status,
  accepted_at: row.accepted_at,
  arrived_at: row.arrived_at,
  started_at: row.started_at,
  completed_at: row.completed_at,
  cancelled_at: row.cancelled_at,
  actual_distance_km:
    row.actual_distance_km !== null && row.actual_distance_km !== undefined
      ? Number(row.actual_distance_km)
      : null,
  actual_duration_minutes:
    row.actual_duration_minutes !== null && row.actual_duration_minutes !== undefined
      ? Number(row.actual_duration_minutes)
      : null,
  final_fare:
    row.final_fare !== null && row.final_fare !== undefined ? Number(row.final_fare) : null,
  payment_method: row.payment_method,
  cancelled_by: row.cancelled_by,
  cancellation_reason: row.cancellation_reason,
  created_at: row.created_at,
  updated_at: row.updated_at
});

const RIDE_DETAIL_SELECT = `
  SELECT
    r.ride_id,
    r.request_id,
    r.passenger_id,
    pu.full_name AS passenger_name,
    pu.phone AS passenger_phone,
    r.driver_id,
    du.full_name AS driver_name,
    du.phone AS driver_phone,
    r.vehicle_id,
    v.plate_number,
    v.make AS vehicle_make,
    v.model AS vehicle_model,
    v.color AS vehicle_color,
    rq.category_id,
    vc.category_code,
    vc.category_name,
    rq.pickup_address,
    rq.pickup_latitude,
    rq.pickup_longitude,
    rq.dropoff_address,
    rq.dropoff_latitude,
    rq.dropoff_longitude,
    rq.estimated_distance_km,
    rq.estimated_duration_minutes,
    rq.estimated_fare,
    r.ride_status,
    r.accepted_at,
    r.arrived_at,
    r.started_at,
    r.completed_at,
    r.cancelled_at,
    r.actual_distance_km,
    r.actual_duration_minutes,
    r.final_fare,
    r.payment_method,
    r.cancelled_by,
    r.cancellation_reason,
    r.created_at,
    r.updated_at
  FROM rides r
  JOIN ride_requests rq ON rq.request_id = r.request_id
  JOIN users pu ON pu.user_id = r.passenger_id
  JOIN users du ON du.user_id = r.driver_id
  JOIN vehicles v ON v.vehicle_id = r.vehicle_id
  JOIN vehicle_categories vc ON vc.category_id = rq.category_id
`;

/**
 * 5. جلب الرحلة النشطة الحالية للمستخدم (سائقاً كان أو راكباً)
 */
const getActiveRideForUser = async (userId) => {
  const numericUserId = Number(userId);
  const { rows } = await db.query(
    `
    ${RIDE_DETAIL_SELECT}
    WHERE (r.driver_id = $1 OR r.passenger_id = $1)
      AND r.ride_status = ANY($2::ride_status_enum[])
    ORDER BY r.accepted_at DESC
    LIMIT 1
    `,
    [numericUserId, ACTIVE_RIDE_STATUSES]
  );

  return rows.length > 0 ? formatRideRow(rows[0]) : null;
};

/**
 * 6. جلب تفاصيل رحلة محددة بالمعرّف مع التحقق من صلاحية الوصول
 */
const listRideHistoryForUser = async (userId, { status = null } = {}) => {
  const numericUserId = Number(userId);
  const params = [numericUserId];
  let statusFilter = '';

  if (status && ['completed', 'cancelled', 'accepted', 'arriving', 'in_progress'].includes(String(status).trim())) {
    params.push(String(status).trim());
    statusFilter = ` AND r.ride_status = $${params.length}`;
  }

  const { rows } = await db.query(
    `
    ${RIDE_DETAIL_SELECT}
    WHERE (r.driver_id = $1 OR r.passenger_id = $1)
      ${statusFilter}
    ORDER BY r.created_at DESC
    LIMIT 100
    `,
    params
  );

  return rows.map(formatRideRow);
};

/**
 * 8. جلب طلبات الرحلات المجدولة / القادمة المتاحة للسائق
 */
const listScheduledRideRequests = async (driverId) => {
  const numericDriverId = Number(driverId);

  const { rows } = await db.query(
    `
    SELECT
      rq.*,
      u.full_name AS passenger_name,
      u.phone AS passenger_phone,
      vc.category_code,
      vc.category_name
    FROM ride_requests rq
    JOIN users u ON u.user_id = rq.passenger_id
    JOIN vehicle_categories vc ON vc.category_id = rq.category_id
    WHERE rq.request_status = $1
      AND rq.expires_at > now()
      AND rq.passenger_id <> $2
      AND EXISTS (
        SELECT 1
        FROM vehicles v
        WHERE v.driver_id = $2
          AND v.status = $3
          AND v.category_id = rq.category_id
      )
    ORDER BY rq.expires_at ASC
    LIMIT 50
    `,
    [RIDE_REQUEST_STATUS.PENDING, numericDriverId, VEHICLE_STATUS.ACTIVE]
  );

  return rows.map((row) => ({
    ...formatRideRequestRow(row),
    is_scheduled: new Date(row.expires_at).getTime() - new Date(row.requested_at).getTime() > 10 * 60 * 1000,
    scheduled_at: row.expires_at
  }));
};

/**
 * 9. إلغاء طلب رحلة معلّق من قِبل الراكب (تطبيق قيد chk_requests_cancelled_at)
 */
module.exports = {
  listScheduledRideRequests,
  getActiveRideForUser,
  listRideHistoryForUser
};
