const db = require('../config/db');
const AppError = require('../utils/AppError');
const { RIDE_STATUS } = require('../constants/enums');

// سجل إضافي مؤقت لتحويل الفكة الزائدة لمحفظة الراكب (يُدمج مع معاملات الرحلات الفعلية في PostgreSQL)
const walletChangeTransfers = new Map();

/**
 * 1. المحفظة المالية والأرباح للسائق (مبنية مباشرة على الرحلات المكتملة في PostgreSQL)
 */
const getDriverWalletSummary = async (driverId) => {
  const numericDriverId = Number(driverId);

  const [settingsRes, ridesRes] = await Promise.all([
    db.query(
      "SELECT setting_value FROM system_settings WHERE setting_key = 'platform_commission_rate' LIMIT 1"
    ),
    db.query(
      `
      SELECT
        r.ride_id,
        r.final_fare,
        r.payment_method,
        r.actual_distance_km,
        r.actual_duration_minutes,
        r.completed_at,
        rq.pickup_address,
        rq.dropoff_address,
        pu.full_name AS passenger_name
      FROM rides r
      JOIN ride_requests rq ON rq.request_id = r.request_id
      JOIN users pu ON pu.user_id = r.passenger_id
      WHERE r.driver_id = $1
        AND r.ride_status = $2
      ORDER BY r.completed_at DESC
      LIMIT 100
      `,
      [numericDriverId, RIDE_STATUS.COMPLETED]
    )
  ]);

  const commissionRate =
    settingsRes.rows.length > 0 && Number.isFinite(Number(settingsRes.rows[0].setting_value))
      ? Number(settingsRes.rows[0].setting_value)
      : 0.15;

  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const startOfWeek = new Date(startOfToday.getTime() - 6 * 24 * 60 * 60 * 1000);

  let totalGross = 0;
  let todayGross = 0;
  let weekGross = 0;
  let totalCommission = 0;

  const transactions = [];

  for (const row of ridesRes.rows) {
    const fare = Number(row.final_fare || 0);
    const commission = Number((fare * commissionRate).toFixed(2));
    const completedAt = row.completed_at ? new Date(row.completed_at) : now;

    totalGross += fare;
    totalCommission += commission;
    if (completedAt >= startOfToday) todayGross += fare;
    if (completedAt >= startOfWeek) weekGross += fare;

    transactions.push({
      transaction_id: `ride-cash-${row.ride_id}`,
      ride_id: Number(row.ride_id),
      type: 'cash_collection',
      type_label: 'تحصيل نقدي لرحلة',
      amount: fare,
      direction: 'credit',
      description: `رحلة #${row.ride_id} (${row.passenger_name}) — ${row.pickup_address} ← ${row.dropoff_address}`,
      created_at: row.completed_at
    });

    if (commission > 0) {
      transactions.push({
        transaction_id: `ride-comm-${row.ride_id}`,
        ride_id: Number(row.ride_id),
        type: 'platform_commission',
        type_label: 'خصم عمولة المنصة',
        amount: -commission,
        direction: 'debit',
        description: `عمولة المنصة (${Math.round(commissionRate * 100)}%) للرحلة #${row.ride_id}`,
        created_at: row.completed_at
      });
    }
  }

  const extraTransfers = walletChangeTransfers.get(numericDriverId) || [];
  let totalChangeTransferred = 0;
  for (const tr of extraTransfers) {
    totalChangeTransferred += tr.amount;
    transactions.push({
      transaction_id: tr.transaction_id,
      ride_id: tr.ride_id,
      type: 'passenger_change_deposit',
      type_label: 'إيداع فكة في محفظة الراكب',
      amount: -tr.amount,
      direction: 'debit',
      description: tr.description,
      created_at: tr.created_at
    });
  }

  transactions.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());

  const netEarningsTotal = Number((totalGross - totalCommission).toFixed(2));
  const netEarningsToday = Number((todayGross * (1 - commissionRate)).toFixed(2));
  const netEarningsWeek = Number((weekGross * (1 - commissionRate)).toFixed(2));
  const currentBalance = Number((netEarningsTotal - totalChangeTransferred).toFixed(2));

  return {
    currency: 'YER',
    current_balance: currentBalance,
    platform_commission_percent: Math.round(commissionRate * 100),
    total_completed_rides: ridesRes.rows.length,
    earnings: {
      today: netEarningsToday,
      week: netEarningsWeek,
      total: netEarningsTotal,
      gross_total: Number(totalGross.toFixed(2)),
      commission_total: Number(totalCommission.toFixed(2))
    },
    transactions
  };
};

/**
 * إيداع الفكة الزائدة من الدفع النقدي في محفظة الراكب
 */
const transferChangeToPassengerWallet = async (driverId, { ride_id: rideId, amount, notes }) => {
  const numericDriverId = Number(driverId);
  const numericAmount = Number(amount);

  if (!Number.isFinite(numericAmount) || numericAmount <= 0 || numericAmount > 100000) {
    throw new AppError('يرجى إدخال مبلغ صالح أكبر من صفر', 400, 'VALIDATION_ERROR');
  }

  let description = notes?.trim() || 'إيداع مبلغ فائض في محفظة الراكب';
  let numericRideId = null;

  if (rideId !== undefined && rideId !== null && String(rideId).trim() !== '') {
    numericRideId = Number(rideId);
    const { rows } = await db.query(
      `
      SELECT r.ride_id, u.full_name AS passenger_name
      FROM rides r
      JOIN users u ON u.user_id = r.passenger_id
      WHERE r.ride_id = $1 AND r.driver_id = $2
      `,
      [numericRideId, numericDriverId]
    );
    if (rows.length === 0) {
      throw new AppError('الرحلة غير موجودة أو لا تتبع هذا السائق', 404, 'RIDE_NOT_FOUND');
    }
    description = notes?.trim() || `إيداع فكة للراكب ${rows[0].passenger_name} (رحلة #${numericRideId})`;
  }

  const entry = {
    transaction_id: `chg-${Date.now()}`,
    ride_id: numericRideId,
    amount: Number(numericAmount.toFixed(2)),
    description,
    created_at: new Date().toISOString()
  };

  const list = walletChangeTransfers.get(numericDriverId) || [];
  list.unshift(entry);
  walletChangeTransfers.set(numericDriverId, list);

  return entry;
};

/**
 * 2. تقييمات العملاء للسائق من جدول ratings
 */
const getDriverRatings = async (driverId) => {
  const numericDriverId = Number(driverId);

  const [driverRes, ratingsRes] = await Promise.all([
    db.query(
      'SELECT rating_avg, total_ratings FROM drivers WHERE user_id = $1',
      [numericDriverId]
    ),
    db.query(
      `
      SELECT
        rt.rating_id,
        rt.ride_id,
        rt.rater_id,
        u.full_name AS rater_name,
        rt.rating_value,
        rt.comment,
        rt.created_at,
        rq.pickup_address,
        rq.dropoff_address
      FROM ratings rt
      JOIN users u ON u.user_id = rt.rater_id
      JOIN rides r ON r.ride_id = rt.ride_id
      JOIN ride_requests rq ON rq.request_id = r.request_id
      WHERE rt.rated_user_id = $1
      ORDER BY rt.created_at DESC
      LIMIT 100
      `,
      [numericDriverId]
    )
  ]);

  const distribution = { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 };
  const items = ratingsRes.rows.map((row) => {
    const val = Number(row.rating_value);
    if (distribution[val] !== undefined) {
      distribution[val] += 1;
    }
    return {
      rating_id: Number(row.rating_id),
      ride_id: Number(row.ride_id),
      rater_id: Number(row.rater_id),
      rater_name: row.rater_name,
      rating_value: val,
      comment: row.comment || null,
      pickup_address: row.pickup_address || null,
      dropoff_address: row.dropoff_address || null,
      created_at: row.created_at
    };
  });

  const driverRow = driverRes.rows[0];
  return {
    rating_avg: driverRow?.rating_avg !== null && driverRow?.rating_avg !== undefined
      ? Number(driverRow.rating_avg)
      : 0,
    total_ratings: Number(driverRow?.total_ratings ?? items.length),
    distribution,
    items
  };
};

/**
 * 3. إشعارات المستخدم من جدول notifications
 */
const listUserNotifications = async (userId) => {
  const numericUserId = Number(userId);
  const { rows } = await db.query(
    `
    SELECT
      notification_id,
      user_id,
      ride_id,
      title,
      message,
      notification_type,
      data,
      is_read,
      read_at,
      created_at
    FROM notifications
    WHERE user_id = $1
    ORDER BY created_at DESC
    LIMIT 100
    `,
    [numericUserId]
  );

  const items = rows.map((row) => ({
    notification_id: Number(row.notification_id),
    user_id: Number(row.user_id),
    ride_id: row.ride_id !== null ? Number(row.ride_id) : null,
    title: row.title,
    message: row.message,
    notification_type: row.notification_type,
    data: row.data || null,
    is_read: Boolean(row.is_read),
    read_at: row.read_at,
    created_at: row.created_at
  }));

  const unreadCount = items.filter((n) => !n.is_read).length;
  return { unread_count: unreadCount, items };
};

const markNotificationRead = async (userId, notificationId) => {
  const { rows } = await db.query(
    `
    UPDATE notifications
    SET is_read = TRUE,
        read_at = COALESCE(read_at, now())
    WHERE notification_id = $1
      AND user_id = $2
    RETURNING notification_id, is_read, read_at
    `,
    [Number(notificationId), Number(userId)]
  );

  if (rows.length === 0) {
    throw new AppError('الإشعار غير موجود', 404, 'NOTIFICATION_NOT_FOUND');
  }

  return {
    notification_id: Number(rows[0].notification_id),
    is_read: Boolean(rows[0].is_read),
    read_at: rows[0].read_at
  };
};

const markAllNotificationsRead = async (userId) => {
  const { rowCount } = await db.query(
    `
    UPDATE notifications
    SET is_read = TRUE,
        read_at = COALESCE(read_at, now())
    WHERE user_id = $1
      AND is_read = FALSE
    `,
    [Number(userId)]
  );

  return { updated_count: rowCount };
};

/**
 * 4. الشكاوى والدعم الفني من جدول complaints
 */
const listUserComplaints = async (userId) => {
  const { rows } = await db.query(
    `
    SELECT
      c.complaint_id,
      c.ride_id,
      c.user_id,
      c.subject,
      c.description,
      c.status,
      c.admin_response,
      c.resolved_at,
      c.created_at,
      c.updated_at
    FROM complaints c
    WHERE c.user_id = $1
    ORDER BY c.created_at DESC
    LIMIT 100
    `,
    [Number(userId)]
  );

  return rows.map((row) => ({
    complaint_id: Number(row.complaint_id),
    ride_id: row.ride_id !== null ? Number(row.ride_id) : null,
    user_id: Number(row.user_id),
    subject: row.subject,
    description: row.description,
    status: row.status,
    admin_response: row.admin_response || null,
    resolved_at: row.resolved_at,
    created_at: row.created_at,
    updated_at: row.updated_at
  }));
};

const createComplaint = async (userId, { ride_id: rideId = null, subject, description }) => {
  if (!subject || typeof subject !== 'string' || subject.trim().length < 3 || subject.trim().length > 150) {
    throw new AppError('عنوان البلاغ مطلوب ويجب أن يكون بين 3 و 150 حرفاً', 400, 'VALIDATION_ERROR');
  }
  if (!description || typeof description !== 'string' || description.trim().length < 5) {
    throw new AppError('تفاصيل البلاغ مطلوبة ويجب أن لا تقل عن 5 أحرف', 400, 'VALIDATION_ERROR');
  }

  const numericRideId =
    rideId !== undefined && rideId !== null && String(rideId).trim() !== ''
      ? Number(rideId)
      : null;

  if (numericRideId !== null && (!Number.isInteger(numericRideId) || numericRideId <= 0)) {
    throw new AppError('معرّف الرحلة يجب أن يكون رقماً صحيحاً موجباً', 400, 'VALIDATION_ERROR');
  }

  const { rows } = await db.query(
    `
    INSERT INTO complaints (ride_id, user_id, subject, description)
    VALUES ($1, $2, $3, $4)
    RETURNING complaint_id, ride_id, user_id, subject, description, status, admin_response, resolved_at, created_at, updated_at
    `,
    [numericRideId, Number(userId), subject.trim(), description.trim()]
  );

  const row = rows[0];
  return {
    complaint_id: Number(row.complaint_id),
    ride_id: row.ride_id !== null ? Number(row.ride_id) : null,
    user_id: Number(row.user_id),
    subject: row.subject,
    description: row.description,
    status: row.status,
    admin_response: row.admin_response || null,
    resolved_at: row.resolved_at,
    created_at: row.created_at,
    updated_at: row.updated_at
  };
};

/**
 * 5. جلب مواقع السائقين المتصلين حالياً لعرضهم مباشرة على الخريطة الحية
 */
const listOnlineDriversLocations = async (excludeUserId = null) => {
  const { rows } = await db.query(
    `
    SELECT
      d.user_id AS driver_id,
      u.full_name,
      d.availability_status,
      loc.current_latitude AS latitude,
      loc.current_longitude AS longitude,
      loc.heading,
      loc.updated_at,
      v.plate_number,
      v.make,
      v.model
    FROM driver_realtime_locations loc
    JOIN drivers d ON d.user_id = loc.driver_id
    JOIN users u ON u.user_id = d.user_id
    LEFT JOIN LATERAL (
      SELECT plate_number, make, model
      FROM vehicles
      WHERE driver_id = d.user_id AND status = 'active'
      ORDER BY vehicle_id ASC
      LIMIT 1
    ) v ON TRUE
    WHERE d.approval_status = 'approved'
      AND d.availability_status IN ('online', 'on_trip')
      AND ($1::BIGINT IS NULL OR d.user_id <> $1::BIGINT)
    ORDER BY loc.updated_at DESC
    LIMIT 100
    `,
    [excludeUserId ? Number(excludeUserId) : null]
  );

  return rows.map((row) => ({
    driver_id: Number(row.driver_id),
    full_name: row.full_name,
    availability_status: row.availability_status,
    latitude: Number(row.latitude),
    longitude: Number(row.longitude),
    heading: row.heading !== null ? Number(row.heading) : 0,
    plate_number: row.plate_number || null,
    vehicle_label: row.make && row.model ? `${row.make} ${row.model}` : null,
    updated_at: row.updated_at
  }));
};

module.exports = {
  getDriverWalletSummary,
  transferChangeToPassengerWallet,
  getDriverRatings,
  listUserNotifications,
  markNotificationRead,
  markAllNotificationsRead,
  listUserComplaints,
  createComplaint,
  listOnlineDriversLocations
};
