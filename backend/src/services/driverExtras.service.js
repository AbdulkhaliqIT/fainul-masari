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
  let totalCommission = 0;
  let netEarningsTotal = 0;
  let netEarningsToday = 0;
  let netEarningsWeek = 0;

  const transactions = [];
  const commissionPercent = Math.round(commissionRate * 100);

  for (const row of ridesRes.rows) {
    // حساب دقيق بالريال اليمني دون أي فرق تقريب: صافي الربح = الأجرة المحصّلة - عمولة المنصة
    const fare = Math.round(Number(row.final_fare || 0));
    const commission = Math.round(fare * commissionRate);
    const netProfit = fare - commission;
    const completedAt = row.completed_at ? new Date(row.completed_at) : now;

    totalGross += fare;
    totalCommission += commission;
    netEarningsTotal += netProfit;
    if (completedAt >= startOfToday) netEarningsToday += netProfit;
    if (completedAt >= startOfWeek) netEarningsWeek += netProfit;

    transactions.push({
      transaction_id: `ride-cash-${row.ride_id}`,
      ride_id: Number(row.ride_id),
      type: 'cash_collection',
      type_label: 'تحصيل نقدي لرحلة',
      amount: fare,
      gross_fare: fare,
      commission_amount: commission,
      net_profit: netProfit,
      direction: 'credit',
      description: `رحلة #${row.ride_id} (${row.passenger_name}) — إجمالي الأجرة: ${fare} ر.ي • عمولة (${commissionPercent}%): -${commission} ر.ي • صافي ربحك: ${netProfit} ر.ي`,
      created_at: row.completed_at
    });

    if (commission > 0) {
      transactions.push({
        transaction_id: `ride-comm-${row.ride_id}`,
        ride_id: Number(row.ride_id),
        type: 'platform_commission',
        type_label: `خصم عمولة المنصة (${commissionPercent}%)`,
        amount: -commission,
        gross_fare: fare,
        commission_amount: commission,
        net_profit: netProfit,
        direction: 'debit',
        description: `عمولة المنصة للرحلة #${row.ride_id} • صافي الربح المضاف للرصيد: ${netProfit} ر.ي`,
        created_at: row.completed_at
      });
    }
  }

  const extraTransfers = walletChangeTransfers.get(numericDriverId) || [];
  let totalChangeTransferred = 0;
  for (const tr of extraTransfers) {
    const trAmount = Math.round(Number(tr.amount || 0));
    totalChangeTransferred += trAmount;
    transactions.push({
      transaction_id: tr.transaction_id,
      ride_id: tr.ride_id,
      type: 'passenger_change_deposit',
      type_label: 'إيداع فكة في محفظة الراكب',
      amount: -trAmount,
      direction: 'debit',
      description: tr.description,
      created_at: tr.created_at
    });
  }

  transactions.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());

  const currentBalance = netEarningsTotal - totalChangeTransferred;

  return {
    currency: 'YER',
    current_balance: currentBalance,
    platform_commission_percent: commissionPercent,
    total_completed_rides: ridesRes.rows.length,
    earnings: {
      today: netEarningsToday,
      week: netEarningsWeek,
      total: netEarningsTotal,
      gross_total: totalGross,
      commission_total: totalCommission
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

const deleteNotification = async (userId, notificationId) => {
  const { rows } = await db.query(
    `
    DELETE FROM notifications
    WHERE notification_id = $1
      AND user_id = $2
    RETURNING notification_id
    `,
    [Number(notificationId), Number(userId)]
  );

  if (rows.length === 0) {
    throw new AppError('الإشعار غير موجود', 404, 'NOTIFICATION_NOT_FOUND');
  }

  return { notification_id: Number(rows[0].notification_id), deleted: true };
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

/**
 * 6. تقييم السائق/الراكب بعد اكتمال الرحلة (جدول ratings — المشغل يحدّث drivers.rating_avg تلقائياً)
 */
const createRideRating = async (raterId, rideId, { rating_value: ratingValue, comment = null }) => {
  const numericRaterId = Number(raterId);
  const numericRideId = Number(rideId);
  const numericRating = Number(ratingValue);

  if (!Number.isInteger(numericRating) || numericRating < 1 || numericRating > 5) {
    throw new AppError('التقييم يجب أن يكون عدداً صحيحاً بين 1 و 5 نجوم', 400, 'VALIDATION_ERROR');
  }

  const { rows: rideRows } = await db.query(
    'SELECT ride_id, passenger_id, driver_id, ride_status FROM rides WHERE ride_id = $1',
    [numericRideId]
  );

  if (rideRows.length === 0) {
    throw new AppError('الرحلة غير موجودة', 404, 'RIDE_NOT_FOUND');
  }

  const ride = rideRows[0];
  if (ride.ride_status !== RIDE_STATUS.COMPLETED) {
    throw new AppError('لا يمكن تقييم الرحلة إلا بعد اكتمالها', 422, 'RIDE_NOT_COMPLETED');
  }

  const isPassenger = Number(ride.passenger_id) === numericRaterId;
  const isDriver = Number(ride.driver_id) === numericRaterId;
  if (!isPassenger && !isDriver) {
    throw new AppError('غير مصرح لك بتقييم هذه الرحلة', 403, 'FORBIDDEN_RATING');
  }

  const ratedUserId = isPassenger ? Number(ride.driver_id) : Number(ride.passenger_id);
  const raterType = isPassenger ? 'passenger' : 'driver';

  try {
    const { rows } = await db.query(
      `
      INSERT INTO ratings (ride_id, rater_id, rated_user_id, rater_type, rating_value, comment)
      VALUES ($1, $2, $3, $4, $5, $6)
      RETURNING rating_id, ride_id, rater_id, rated_user_id, rater_type, rating_value, comment, created_at
      `,
      [
        numericRideId,
        numericRaterId,
        ratedUserId,
        raterType,
        numericRating,
        comment && String(comment).trim().length > 0 ? String(comment).trim() : null
      ]
    );
    const row = rows[0];
    return {
      rating_id: Number(row.rating_id),
      ride_id: Number(row.ride_id),
      rater_id: Number(row.rater_id),
      rated_user_id: Number(row.rated_user_id),
      rater_type: row.rater_type,
      rating_value: Number(row.rating_value),
      comment: row.comment || null,
      created_at: row.created_at
    };
  } catch (error) {
    if (error?.code === '23505') {
      throw new AppError('لقد قمت بتقييم هذه الرحلة مسبقاً', 409, 'ALREADY_RATED');
    }
    throw error;
  }
};

/**
 * 7. المحفظة الإلكترونية ونقاط الولاء للراكب
 */
const getPassengerWalletSummary = async (passengerId) => {
  const numericPassengerId = Number(passengerId);

  const [passRes, ridesRes, loyaltyRes, rewardsRes] = await Promise.all([
    db.query(
      'SELECT loyalty_points_balance, total_completed_rides FROM passengers WHERE user_id = $1',
      [numericPassengerId]
    ),
    db.query(
      `
      SELECT
        r.ride_id,
        r.final_fare,
        r.payment_method,
        r.completed_at,
        rq.pickup_address,
        rq.dropoff_address
      FROM rides r
      JOIN ride_requests rq ON rq.request_id = r.request_id
      WHERE r.passenger_id = $1
        AND r.ride_status = $2
      ORDER BY r.completed_at DESC
      LIMIT 50
      `,
      [numericPassengerId, RIDE_STATUS.COMPLETED]
    ),
    db.query(
      `
      SELECT transaction_id, ride_id, reward_id, transaction_type, points, balance_after, description, created_at
      FROM loyalty_transactions
      WHERE passenger_id = $1
      ORDER BY created_at DESC
      LIMIT 50
      `,
      [numericPassengerId]
    ),
    db.query(
      `
      SELECT reward_id, title, description, points_required, discount_amount, is_active
      FROM loyalty_rewards
      WHERE is_active = TRUE
      ORDER BY points_required ASC
      `
    )
  ]);

  const passenger = passRes.rows[0] || { loyalty_points_balance: 0, total_completed_rides: 0 };
  const pointsBalance = Number(passenger.loyalty_points_balance || 0);
  // كل 10 نقاط ولاء = 100 ريال رصيد مكافآت في المحفظة
  const walletBalance = pointsBalance * 10;

  let totalSpent = 0;
  const transactions = [];

  for (const row of ridesRes.rows) {
    const fare = Number(row.final_fare || 0);
    totalSpent += fare;
    transactions.push({
      transaction_id: `ride-pay-${row.ride_id}`,
      ride_id: Number(row.ride_id),
      type: 'ride_payment',
      type_label: row.payment_method === 'wallet' ? 'دفع رحلة بالمحفظة' : 'دفع رحلة نقداً',
      amount: -fare,
      direction: 'debit',
      description: `رحلة #${row.ride_id}: ${row.pickup_address} ← ${row.dropoff_address}`,
      created_at: row.completed_at
    });
  }

  for (const lt of loyaltyRes.rows) {
    const pts = Number(lt.points || 0);
    transactions.push({
      transaction_id: `loy-${lt.transaction_id}`,
      ride_id: lt.ride_id !== null ? Number(lt.ride_id) : null,
      reward_id: lt.reward_id !== null ? Number(lt.reward_id) : null,
      type: `loyalty_${lt.transaction_type}`,
      type_label: pts >= 0 ? 'مكافأة نقاط ولاء' : 'استبدال نقاط ولاء',
      amount: pts * 10,
      points: pts,
      balance_after: Number(lt.balance_after || 0),
      direction: pts >= 0 ? 'credit' : 'debit',
      description: lt.description || `حركة ولاء (${pts} نقطة)`,
      created_at: lt.created_at
    });
  }

  transactions.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());

  const availableRewards = rewardsRes.rows.map((r) => ({
    reward_id: Number(r.reward_id),
    title: r.title,
    description: r.description || null,
    points_required: Number(r.points_required),
    discount_amount: Number(r.discount_amount),
    is_active: Boolean(r.is_active)
  }));

  return {
    currency: 'YER',
    wallet_balance: walletBalance,
    loyalty_points_balance: pointsBalance,
    total_completed_rides: Number(passenger.total_completed_rides || 0),
    total_spent: Number(totalSpent.toFixed(2)),
    available_rewards: availableRewards,
    transactions
  };
};

/**
 * 8. استبدال مكافأة ولاء عبر الدالة الذرية في PostgreSQL (fn_redeem_reward)
 */
const redeemPassengerReward = async (passengerId, rewardId) => {
  const numericPassengerId = Number(passengerId);
  const numericRewardId = Number(rewardId);

  if (!Number.isInteger(numericRewardId) || numericRewardId <= 0) {
    throw new AppError('معرّف المكافأة غير صالح', 400, 'VALIDATION_ERROR');
  }

  try {
    const { rows } = await db.query(
      'SELECT fn_redeem_reward($1, $2) AS transaction_id',
      [numericPassengerId, numericRewardId]
    );
    const txId = Number(rows[0].transaction_id);
    const { rows: txRows } = await db.query(
      `
      SELECT transaction_id, passenger_id, reward_id, transaction_type, points, balance_after, description, created_at
      FROM loyalty_transactions
      WHERE transaction_id = $1
      `,
      [txId]
    );
    return txRows[0] || { transaction_id: txId };
  } catch (error) {
    if (error?.message) {
      throw new AppError(error.message, 422, 'LOYALTY_REDEEM_FAILED');
    }
    throw error;
  }
};

/**
 * 9. تقييمات الراكب (التقييمات التي أرسلها للسائقين من جدول ratings)
 */
const getPassengerRatings = async (passengerId) => {
  const numericPassengerId = Number(passengerId);
  const { rows } = await db.query(
    `
    SELECT
      rt.rating_id,
      rt.ride_id,
      rt.rater_id,
      rt.rated_user_id,
      rt.rater_type,
      du.full_name AS driver_name,
      rt.rating_value,
      rt.comment,
      rt.created_at,
      rq.pickup_address,
      rq.dropoff_address
    FROM ratings rt
    JOIN users du ON du.user_id = rt.rated_user_id
    JOIN rides r ON r.ride_id = rt.ride_id
    JOIN ride_requests rq ON rq.request_id = r.request_id
    WHERE rt.rater_id = $1
    ORDER BY rt.created_at DESC
    LIMIT 100
    `,
    [numericPassengerId]
  );

  return rows.map((row) => ({
    rating_id: Number(row.rating_id),
    ride_id: Number(row.ride_id),
    rater_id: Number(row.rater_id),
    rated_user_id: Number(row.rated_user_id),
    rater_type: row.rater_type,
    driver_name: row.driver_name,
    rating_value: Number(row.rating_value),
    comment: row.comment || null,
    pickup_address: row.pickup_address || null,
    dropoff_address: row.dropoff_address || null,
    created_at: row.created_at
  }));
};

/**
 * 10. أرقام الطوارئ العامة من جدول emergency_contacts
 */
const listEmergencyContacts = async () => {
  const { rows } = await db.query(
    `
    SELECT contact_id, service_name, phone_number, city, is_active, created_at
    FROM emergency_contacts
    WHERE is_active = TRUE
    ORDER BY contact_id ASC
    `
  );
  return rows.map((row) => ({
    contact_id: Number(row.contact_id),
    service_name: row.service_name,
    phone_number: row.phone_number,
    city: row.city,
    is_active: Boolean(row.is_active),
    created_at: row.created_at
  }));
};

/**
 * 11. المفقودات من جدول lost_items
 */
const listLostItems = async (userId) => {
  const { rows } = await db.query(
    `
    SELECT lost_item_id, ride_id, reported_by, item_description, contact_phone, status, admin_notes, resolved_at, created_at, updated_at
    FROM lost_items
    WHERE reported_by = $1
    ORDER BY created_at DESC
    LIMIT 100
    `,
    [Number(userId)]
  );
  return rows.map((row) => ({
    lost_item_id: Number(row.lost_item_id),
    ride_id: Number(row.ride_id),
    reported_by: Number(row.reported_by),
    item_description: row.item_description,
    contact_phone: row.contact_phone,
    status: row.status,
    admin_notes: row.admin_notes || null,
    resolved_at: row.resolved_at,
    created_at: row.created_at,
    updated_at: row.updated_at
  }));
};

const createLostItem = async (userId, { ride_id: rideId, item_description: itemDescription, contact_phone: contactPhone }) => {
  const numericRideId = Number(rideId);
  if (!Number.isInteger(numericRideId) || numericRideId <= 0) {
    throw new AppError('رقم الرحلة مطلوب للإبلاغ عن مفقود', 400, 'VALIDATION_ERROR');
  }
  if (!itemDescription || String(itemDescription).trim().length < 4) {
    throw new AppError('يرجى كتابة وصف واضح للمفقود', 400, 'VALIDATION_ERROR');
  }
  if (!contactPhone || String(contactPhone).trim().length < 7) {
    throw new AppError('يرجى إدخال رقم هاتف للتواصل', 400, 'VALIDATION_ERROR');
  }

  const { rows } = await db.query(
    `
    INSERT INTO lost_items (ride_id, reported_by, item_description, contact_phone)
    VALUES ($1, $2, $3, $4)
    RETURNING lost_item_id, ride_id, reported_by, item_description, contact_phone, status, admin_notes, resolved_at, created_at, updated_at
    `,
    [numericRideId, Number(userId), String(itemDescription).trim(), String(contactPhone).trim()]
  );

  const row = rows[0];
  return {
    lost_item_id: Number(row.lost_item_id),
    ride_id: Number(row.ride_id),
    reported_by: Number(row.reported_by),
    item_description: row.item_description,
    contact_phone: row.contact_phone,
    status: row.status,
    admin_notes: row.admin_notes || null,
    resolved_at: row.resolved_at,
    created_at: row.created_at,
    updated_at: row.updated_at
  };
};

/**
 * 12. نداءات الاستغاثة SOS (جدول sos_alerts — المشغل trg_sos_party يشترط أن تكون الرحلة نشطة)
 */
const createSosAlert = async (userId, { ride_id: rideId, latitude, longitude }) => {
  const numericRideId = Number(rideId);
  const lat = Number(latitude);
  const lng = Number(longitude);

  if (!Number.isInteger(numericRideId) || numericRideId <= 0) {
    throw new AppError('رقم الرحلة النشطة مطلوب لإرسال نداء الاستغاثة', 400, 'VALIDATION_ERROR');
  }
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
    throw new AppError('إحداثيات الموقع غير صالحة', 400, 'VALIDATION_ERROR');
  }

  const { rows } = await db.query(
    `
    INSERT INTO sos_alerts (ride_id, triggered_by, latitude, longitude)
    VALUES ($1, $2, $3, $4)
    RETURNING sos_id, ride_id, triggered_by, latitude, longitude, status, response_notes, resolved_at, created_at, updated_at
    `,
    [numericRideId, Number(userId), lat, lng]
  );

  const row = rows[0];
  return {
    sos_id: Number(row.sos_id),
    ride_id: Number(row.ride_id),
    triggered_by: Number(row.triggered_by),
    latitude: Number(row.latitude),
    longitude: Number(row.longitude),
    status: row.status,
    response_notes: row.response_notes || null,
    resolved_at: row.resolved_at,
    created_at: row.created_at,
    updated_at: row.updated_at
  };
};

module.exports = {
  getDriverWalletSummary,
  transferChangeToPassengerWallet,
  getDriverRatings,
  listUserNotifications,
  markNotificationRead,
  markAllNotificationsRead,
  deleteNotification,
  listUserComplaints,
  createComplaint,
  listOnlineDriversLocations,
  createRideRating,
  getPassengerWalletSummary,
  redeemPassengerReward,
  getPassengerRatings,
  listEmergencyContacts,
  listLostItems,
  createLostItem,
  createSosAlert
};
