const db = require('../config/db');
const AppError = require('../utils/AppError');
const { logAdminAction } = require('./audit.service');
const { getIo } = require('../sockets');

// إعدادات رقمية يقرؤها النظام (ومنها مشغل نقاط الولاء كـ NUMERIC) فيجب أن تبقى أرقاماً موجبة
const NUMERIC_SETTING_KEYS = new Set([
  'max_search_radius_km',
  'ride_request_timeout_minutes',
  'free_cancellation_minutes',
  'loyalty_points_per_100_yer',
  'location_update_seconds'
]);

const emitSocketSafe = (room, event, data) => {
  const io = getIo();
  if (io) {
    io.to(room).emit(event, data);
  }
};

const parsePaging = (query = {}) => {
  const page = Math.max(1, Number(query.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(query.limit) || 20));
  return { page, limit, offset: (page - 1) * limit };
};

const buildPaginationMeta = (page, limit, total) => {
  const totalPages = Math.ceil(total / limit);
  return {
    page,
    limit,
    total,
    total_pages: totalPages,
    pagination: { page, limit, total, total_pages: totalPages }
  };
};

// ============================================================================
// المنسّقات (Formatters)
// ============================================================================

const formatRewardRow = (row) => ({
  reward_id: Number(row.reward_id),
  title: row.title,
  description: row.description || null,
  points_required: Number(row.points_required),
  discount_amount: Number(row.discount_amount),
  is_active: Boolean(row.is_active),
  redeemed_count: row.redeemed_count !== undefined ? Number(row.redeemed_count) : undefined,
  created_at: row.created_at,
  updated_at: row.updated_at
});

const formatLoyaltyTransactionRow = (row) => ({
  transaction_id: Number(row.transaction_id),
  passenger_id: Number(row.passenger_id),
  passenger_name: row.passenger_name || undefined,
  ride_id: row.ride_id ? Number(row.ride_id) : null,
  reward_id: row.reward_id ? Number(row.reward_id) : null,
  reward_title: row.reward_title || undefined,
  transaction_type: row.transaction_type,
  points: Number(row.points),
  balance_after: Number(row.balance_after),
  description: row.description || null,
  created_by: row.created_by ? Number(row.created_by) : null,
  created_at: row.created_at
});

const formatNotificationRow = (row) => ({
  notification_id: Number(row.notification_id),
  user_id: Number(row.user_id),
  ride_id: row.ride_id ? Number(row.ride_id) : null,
  title: row.title,
  message: row.message,
  body: row.message,
  notification_type: row.notification_type,
  data: row.data || null,
  is_read: Boolean(row.is_read),
  read_at: row.read_at || null,
  created_at: row.created_at
});

const formatSettingRow = (row) => ({
  setting_key: row.setting_key,
  setting_value: row.setting_value,
  description: row.description || null,
  updated_by: row.updated_by ? Number(row.updated_by) : null,
  updated_at: row.updated_at
});

// ============================================================================
// أولاً: خدمات برنامج الولاء والمكافآت (loyalty_rewards + loyalty_transactions + fn_redeem_reward)
// ============================================================================

const listActiveLoyaltyRewards = async () => {
  const { rows } = await db.query(
    'SELECT * FROM loyalty_rewards WHERE is_active = TRUE ORDER BY points_required ASC, reward_id ASC'
  );
  return rows.map(formatRewardRow);
};

const getPassengerProfileOrThrow = async (executor, passengerUserId, { lock = false } = {}) => {
  const { rows } = await executor.query(
    `SELECT user_id, loyalty_points_balance, total_completed_rides
     FROM passengers
     WHERE user_id = $1 ${lock ? 'FOR UPDATE' : ''}`,
    [passengerUserId]
  );
  if (rows.length === 0) {
    throw new AppError(
      'هذا الحساب لا يملك ملف راكب لاستخدام برنامج الولاء',
      403,
      'PASSENGER_PROFILE_REQUIRED'
    );
  }
  return rows[0];
};

const getMyLoyaltySummaryAndHistory = async (passengerUserId, query = {}) => {
  const { page, limit, offset } = parsePaging(query);
  const passenger = await getPassengerProfileOrThrow(db, passengerUserId);
  const balance = Number(passenger.loyalty_points_balance);

  const totalsRes = await db.query(
    `SELECT
       COALESCE(SUM(points) FILTER (WHERE transaction_type = 'earned'), 0) AS total_earned,
       COALESCE(-SUM(points) FILTER (WHERE transaction_type = 'redeemed'), 0) AS total_redeemed
     FROM loyalty_transactions
     WHERE passenger_id = $1`,
    [passengerUserId]
  );

  const availableRes = await db.query(
    `SELECT * FROM loyalty_rewards
     WHERE is_active = TRUE AND points_required <= $1
     ORDER BY points_required ASC, reward_id ASC`,
    [balance]
  );

  const params = [passengerUserId];
  const conditions = ['lt.passenger_id = $1'];
  if (query.transaction_type) {
    params.push(query.transaction_type.trim());
    conditions.push(`lt.transaction_type = $${params.length}`);
  }
  const whereSql = `WHERE ${conditions.join(' AND ')}`;

  const countRes = await db.query(
    `SELECT COUNT(*)::int AS total FROM loyalty_transactions lt ${whereSql}`,
    params
  );
  const total = countRes.rows[0].total;

  params.push(limit, offset);
  const { rows } = await db.query(
    `SELECT lt.*, lr.title AS reward_title
     FROM loyalty_transactions lt
     LEFT JOIN loyalty_rewards lr ON lr.reward_id = lt.reward_id
     ${whereSql}
     ORDER BY lt.created_at DESC, lt.transaction_id DESC
     LIMIT $${params.length - 1} OFFSET $${params.length}`,
    params
  );

  return {
    summary: {
      current_balance: balance,
      total_earned: Number(totalsRes.rows[0].total_earned),
      total_redeemed: Number(totalsRes.rows[0].total_redeemed),
      total_completed_rides: Number(passenger.total_completed_rides)
    },
    available_rewards: availableRes.rows.map(formatRewardRow),
    transactions: rows.map(formatLoyaltyTransactionRow),
    meta: buildPaginationMeta(page, limit, total)
  };
};

/**
 * استبدال مكافأة ولاء عبر دالة PostgreSQL fn_redeem_reward (القفل FOR UPDATE والفحص والخصم والإدراج ذرياً)
 */
const redeemLoyaltyReward = async (passengerUserId, rewardId) => {
  const result = await db.withTransaction(async (client) => {
    await getPassengerProfileOrThrow(client, passengerUserId);

    // أخطاء الدالة (P0001: مكافأة غير متاحة / رصيد غير كافٍ) تُترجم مركزياً إلى 422 BUSINESS_RULE_VIOLATION
    const redeemRes = await client.query('SELECT fn_redeem_reward($1, $2) AS transaction_id', [
      passengerUserId,
      rewardId
    ]);
    const transactionId = Number(redeemRes.rows[0].transaction_id);

    const txRes = await client.query(
      `SELECT lt.*, lr.title AS reward_title, lr.discount_amount
       FROM loyalty_transactions lt
       JOIN loyalty_rewards lr ON lr.reward_id = lt.reward_id
       WHERE lt.transaction_id = $1`,
      [transactionId]
    );
    const tx = txRes.rows[0];

    const notifRes = await client.query(
      `INSERT INTO notifications (user_id, title, message, notification_type, data)
       VALUES ($1, $2, $3, 'promotional', $4::jsonb)
       RETURNING *`,
      [
        passengerUserId,
        'تم استبدال مكافأة الولاء بنجاح',
        `تم خصم ${Math.abs(Number(tx.points))} نقطة مقابل المكافأة: ${tx.reward_title}. رصيدك الحالي ${Number(tx.balance_after)} نقطة.`,
        JSON.stringify({
          reward_id: Number(tx.reward_id),
          transaction_id: transactionId,
          points_spent: Math.abs(Number(tx.points))
        })
      ]
    );

    return {
      redemption: {
        transaction_id: transactionId,
        reward_id: Number(tx.reward_id),
        reward_title: tx.reward_title,
        discount_amount: Number(tx.discount_amount),
        points_spent: Math.abs(Number(tx.points)),
        balance_after: Number(tx.balance_after),
        redeemed_at: tx.created_at
      },
      notification: formatNotificationRow(notifRes.rows[0])
    };
  });

  // البث اللحظي بعد نجاح المعاملة فقط
  emitSocketSafe(`user:${passengerUserId}`, 'notification:new', result.notification);

  return { ...result.redemption, notification: result.notification };
};

const listAllLoyaltyRewardsAdmin = async (query = {}) => {
  const params = [];
  const conditions = [];

  if (query.is_active !== undefined) {
    params.push(String(query.is_active) === 'true');
    conditions.push(`lr.is_active = $${params.length}`);
  }

  const whereSql = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  const { rows } = await db.query(
    `SELECT
       lr.*,
       (SELECT COUNT(*)::int
        FROM loyalty_transactions lt
        WHERE lt.reward_id = lr.reward_id AND lt.transaction_type = 'redeemed') AS redeemed_count
     FROM loyalty_rewards lr
     ${whereSql}
     ORDER BY lr.points_required ASC, lr.reward_id ASC`,
    params
  );
  return rows.map(formatRewardRow);
};

const createLoyaltyReward = async (adminId, payload, req) => {
  return db.withTransaction(async (client) => {
    let inserted;
    try {
      const { rows } = await client.query(
        `INSERT INTO loyalty_rewards (title, description, points_required, discount_amount, is_active)
         VALUES ($1, $2, $3, $4, $5)
         RETURNING *`,
        [
          payload.title.trim(),
          payload.description ? payload.description.trim() : null,
          Number(payload.points_required),
          Number(payload.discount_amount),
          payload.is_active !== undefined ? Boolean(payload.is_active) : true
        ]
      );
      inserted = rows[0];
    } catch (err) {
      if (err.code === '23505') {
        throw new AppError('مكافأة الولاء مسجلة مسبقاً', 409, 'DUPLICATE_ENTRY');
      }
      throw err;
    }

    const formatted = formatRewardRow(inserted);

    await logAdminAction(
      {
        adminId,
        actionType: 'CREATE_LOYALTY_REWARD',
        targetTable: 'loyalty_rewards',
        targetId: formatted.reward_id,
        oldData: null,
        newData: formatted,
        req
      },
      client
    );

    return formatted;
  });
};

const updateLoyaltyReward = async (adminId, rewardId, payload, req) => {
  return db.withTransaction(async (client) => {
    const existingRes = await client.query(
      'SELECT * FROM loyalty_rewards WHERE reward_id = $1 FOR UPDATE',
      [rewardId]
    );
    if (existingRes.rows.length === 0) {
      throw new AppError('مكافأة الولاء غير موجودة', 404, 'REWARD_NOT_FOUND');
    }

    const oldRow = existingRes.rows[0];
    const nextTitle = payload.title !== undefined ? payload.title.trim() : oldRow.title;
    const nextDescription =
      payload.description !== undefined
        ? payload.description === null
          ? null
          : payload.description.trim()
        : oldRow.description;
    const nextPoints =
      payload.points_required !== undefined
        ? Number(payload.points_required)
        : Number(oldRow.points_required);
    const nextDiscount =
      payload.discount_amount !== undefined
        ? Number(payload.discount_amount)
        : Number(oldRow.discount_amount);
    const nextActive =
      payload.is_active !== undefined ? Boolean(payload.is_active) : Boolean(oldRow.is_active);

    let updatedRow;
    try {
      const { rows } = await client.query(
        `UPDATE loyalty_rewards
         SET title = $1,
             description = $2,
             points_required = $3,
             discount_amount = $4,
             is_active = $5
         WHERE reward_id = $6
         RETURNING *`,
        [nextTitle, nextDescription, nextPoints, nextDiscount, nextActive, rewardId]
      );
      updatedRow = rows[0];
    } catch (err) {
      if (err.code === '23505') {
        throw new AppError('مكافأة الولاء مسجلة مسبقاً', 409, 'DUPLICATE_ENTRY');
      }
      throw err;
    }

    const oldData = formatRewardRow(oldRow);
    const newData = formatRewardRow(updatedRow);

    await logAdminAction(
      {
        adminId,
        actionType: 'UPDATE_LOYALTY_REWARD',
        targetTable: 'loyalty_rewards',
        targetId: Number(rewardId),
        oldData,
        newData,
        req
      },
      client
    );

    return newData;
  });
};

const listAllLoyaltyTransactionsAdmin = async (query = {}) => {
  const { page, limit, offset } = parsePaging(query);

  const params = [];
  const conditions = [];

  if (query.transaction_type) {
    params.push(query.transaction_type.trim());
    conditions.push(`lt.transaction_type = $${params.length}`);
  }

  if (query.passenger_id) {
    params.push(Number(query.passenger_id));
    conditions.push(`lt.passenger_id = $${params.length}`);
  }

  const whereSql = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

  const countRes = await db.query(
    `SELECT COUNT(*)::int AS total FROM loyalty_transactions lt ${whereSql}`,
    params
  );
  const total = countRes.rows[0].total;

  params.push(limit, offset);
  const { rows } = await db.query(
    `SELECT lt.*, u.full_name AS passenger_name, lr.title AS reward_title
     FROM loyalty_transactions lt
     JOIN users u ON u.user_id = lt.passenger_id
     LEFT JOIN loyalty_rewards lr ON lr.reward_id = lt.reward_id
     ${whereSql}
     ORDER BY lt.created_at DESC, lt.transaction_id DESC
     LIMIT $${params.length - 1} OFFSET $${params.length}`,
    params
  );

  return {
    items: rows.map(formatLoyaltyTransactionRow),
    total,
    page,
    limit
  };
};

// ============================================================================
// ثانياً: خدمات نظام الإشعارات (notifications + البث اللحظي عبر Socket.IO)
// ============================================================================

const listMyNotifications = async (userId, query = {}) => {
  const { page, limit, offset } = parsePaging(query);

  const params = [userId];
  const conditions = ['user_id = $1'];

  if (query.is_read !== undefined) {
    params.push(String(query.is_read) === 'true');
    conditions.push(`is_read = $${params.length}`);
  }

  const type = query.type !== undefined ? query.type : query.notification_type;
  if (type) {
    params.push(type.trim());
    conditions.push(`notification_type = $${params.length}`);
  }

  const whereSql = `WHERE ${conditions.join(' AND ')}`;

  const [countRes, unreadRes] = await Promise.all([
    db.query(`SELECT COUNT(*)::int AS total FROM notifications ${whereSql}`, params),
    db.query(
      'SELECT COUNT(*)::int AS unread_count FROM notifications WHERE user_id = $1 AND is_read = FALSE',
      [userId]
    )
  ]);

  const total = countRes.rows[0].total;

  params.push(limit, offset);
  const { rows } = await db.query(
    `SELECT * FROM notifications
     ${whereSql}
     ORDER BY created_at DESC, notification_id DESC
     LIMIT $${params.length - 1} OFFSET $${params.length}`,
    params
  );

  return {
    items: rows.map(formatNotificationRow),
    unread_count: unreadRes.rows[0].unread_count,
    meta: buildPaginationMeta(page, limit, total)
  };
};

const markNotificationAsRead = async (userId, notificationId) => {
  // read_at يُضبط مع is_read معاً لتحقيق القيد chk_notifications_read: is_read = (read_at IS NOT NULL)
  const { rows } = await db.query(
    `UPDATE notifications
     SET is_read = TRUE,
         read_at = COALESCE(read_at, now())
     WHERE notification_id = $1 AND user_id = $2
     RETURNING *`,
    [notificationId, userId]
  );

  if (rows.length === 0) {
    throw new AppError('الإشعار غير موجود', 404, 'NOTIFICATION_NOT_FOUND');
  }

  return formatNotificationRow(rows[0]);
};

const markAllMyNotificationsAsRead = async (userId) => {
  const { rows } = await db.query(
    `UPDATE notifications
     SET is_read = TRUE,
         read_at = now()
     WHERE user_id = $1 AND is_read = FALSE
     RETURNING notification_id`,
    [userId]
  );

  return { updated_count: rows.length };
};

const sendAdminNotification = async (adminId, payload, req) => {
  const notificationType = payload.notification_type ? payload.notification_type.trim() : 'system_alert';
  const title = payload.title.trim();
  const message = (payload.message !== undefined ? payload.message : payload.body).trim();
  const dataJson = payload.data ? JSON.stringify(payload.data) : null;

  const created = await db.withTransaction(async (client) => {
    const params = [title, message, notificationType, dataJson];
    let recipientsSql;
    let targetDescription;

    if (payload.user_id !== undefined && payload.user_id !== null) {
      const userRes = await client.query('SELECT user_id, status FROM users WHERE user_id = $1', [
        Number(payload.user_id)
      ]);
      if (userRes.rows.length === 0) {
        throw new AppError('المستخدم المستهدف غير موجود', 404, 'USER_NOT_FOUND');
      }
      if (userRes.rows[0].status !== 'active') {
        throw new AppError('حساب المستخدم المستهدف غير نشط', 422, 'USER_NOT_ACTIVE');
      }
      params.push(Number(payload.user_id));
      recipientsSql = 'SELECT user_id FROM users WHERE user_id = $5';
      targetDescription = { type: 'user', user_id: Number(payload.user_id) };
    } else if (payload.role_code !== undefined && payload.role_code !== null) {
      params.push(payload.role_code.trim());
      recipientsSql = `SELECT DISTINCT u.user_id
                       FROM users u
                       JOIN user_roles ur ON ur.user_id = u.user_id
                       JOIN roles r ON r.role_id = ur.role_id
                       WHERE r.role_code = $5 AND u.status = 'active'`;
      targetDescription = { type: 'role', role_code: payload.role_code.trim() };
    } else {
      recipientsSql = "SELECT user_id FROM users WHERE status = 'active'";
      targetDescription = { type: 'broadcast' };
    }

    const { rows } = await client.query(
      `INSERT INTO notifications (user_id, title, message, notification_type, data)
       SELECT rec.user_id, $1, $2, $3::notification_type_enum, $4::jsonb
       FROM (${recipientsSql}) rec
       RETURNING *`,
      params
    );

    if (rows.length === 0) {
      throw new AppError('لا يوجد مستخدمون نشطون مطابقون للهدف المحدد', 404, 'NO_RECIPIENTS_FOUND');
    }

    const notifications = rows.map(formatNotificationRow);

    await logAdminAction(
      {
        adminId,
        actionType: 'SEND_NOTIFICATION',
        targetTable: 'notifications',
        targetId: notifications[0].notification_id,
        oldData: null,
        newData: {
          target: targetDescription,
          notification_type: notificationType,
          title,
          recipients_count: notifications.length
        },
        req
      },
      client
    );

    return { notifications, target: targetDescription };
  });

  // البث اللحظي لكل مستخدم مستهدف بعد نجاح المعاملة
  for (const notification of created.notifications) {
    emitSocketSafe(`user:${notification.user_id}`, 'notification:new', notification);
  }

  return {
    target: created.target,
    created_count: created.notifications.length,
    notifications: created.notifications
  };
};

// ============================================================================
// ثالثاً: خدمات لوحة مؤشرات الإدارة والتقارير (vw_admin_dashboard_kpis)
// ============================================================================

const getAdminDashboardKpisAndAnalytics = async () => {
  const [
    kpisRes,
    ridesByStatusRes,
    requestsByStatusRes,
    driversByApprovalRes,
    driversByAvailabilityRes,
    categoryPerformanceRes,
    recentRidesRes,
    recentActivityRes
  ] = await Promise.all([
      db.query(`SELECT k.*,
        (SELECT COUNT(*) FROM users) AS total_users,
        (SELECT COUNT(*) FROM drivers) AS total_drivers,
        (SELECT COUNT(*) FROM drivers WHERE availability_status = 'on_trip') AS on_trip_drivers,
        (SELECT COUNT(*) FROM drivers WHERE availability_status = 'offline') AS offline_drivers,
        (SELECT COUNT(*) FROM rides WHERE ride_status = 'cancelled') AS cancelled_rides
        FROM vw_admin_dashboard_kpis k`),
    db.query('SELECT ride_status AS status, COUNT(*)::int AS count FROM rides GROUP BY ride_status ORDER BY ride_status'),
    db.query(
      'SELECT request_status AS status, COUNT(*)::int AS count FROM ride_requests GROUP BY request_status ORDER BY request_status'
    ),
    db.query(
      'SELECT approval_status AS status, COUNT(*)::int AS count FROM drivers GROUP BY approval_status ORDER BY approval_status'
    ),
    db.query(
      'SELECT availability_status AS status, COUNT(*)::int AS count FROM drivers GROUP BY availability_status ORDER BY availability_status'
    ),
    db.query(
      `SELECT
         vc.category_id,
         vc.category_code,
         vc.category_name,
         COUNT(r.ride_id)::int AS total_rides,
         COUNT(r.ride_id) FILTER (WHERE r.ride_status = 'completed')::int AS completed_rides,
         COALESCE(SUM(r.final_fare) FILTER (WHERE r.ride_status = 'completed'), 0) AS revenue_yer
       FROM vehicle_categories vc
       LEFT JOIN ride_requests rq ON rq.category_id = vc.category_id
       LEFT JOIN rides r ON r.request_id = rq.request_id
       GROUP BY vc.category_id, vc.category_code, vc.category_name
       ORDER BY vc.category_id ASC`
    ),
    db.query(
      `SELECT r.ride_id, r.ride_status, r.created_at, pu.full_name AS passenger_name, du.full_name AS driver_name
       FROM rides r
       JOIN users pu ON pu.user_id = r.passenger_id
       JOIN users du ON du.user_id = r.driver_id
       ORDER BY r.created_at DESC, r.ride_id DESC
       LIMIT 5`
    ),
    db.query(
      `SELECT l.log_id, l.action_type, l.target_table, l.target_id, l.created_at, u.full_name AS admin_name
       FROM admin_audit_logs l
       JOIN users u ON u.user_id = l.admin_id
       ORDER BY l.created_at DESC, l.log_id DESC
       LIMIT 5`
    )
  ]);

  const rawKpis = kpisRes.rows[0];
  const kpis = Object.fromEntries(Object.entries(rawKpis).map(([k, v]) => [k, Number(v)]));

  return {
    kpis,
    analytics: {
      rides_by_status: ridesByStatusRes.rows,
      requests_by_status: requestsByStatusRes.rows,
      drivers_by_approval_status: driversByApprovalRes.rows,
      drivers_by_availability_status: driversByAvailabilityRes.rows,
      category_performance: categoryPerformanceRes.rows.map((row) => ({
        category_id: Number(row.category_id),
        category_code: row.category_code,
        category_name: row.category_name,
        total_rides: row.total_rides,
        completed_rides: row.completed_rides,
        revenue_yer: Number(row.revenue_yer)
      })),
      recent_rides: recentRidesRes.rows.map((row) => ({
        ride_id: Number(row.ride_id),
        ride_status: row.ride_status,
        passenger_name: row.passenger_name,
        driver_name: row.driver_name,
        created_at: row.created_at
      })),
      recent_admin_activity: recentActivityRes.rows.map((row) => ({
        log_id: Number(row.log_id),
        action_type: row.action_type,
        target_table: row.target_table,
        target_id: row.target_id ? Number(row.target_id) : null,
        admin_name: row.admin_name,
        created_at: row.created_at
      }))
    },
    generated_at: new Date().toISOString()
  };
};

// ============================================================================
// رابعاً: خدمات إعدادات النظام العامة (system_settings)
// ============================================================================

const listPublicSettings = async () => {
  const { rows } = await db.query(
    'SELECT setting_key, setting_value, description FROM system_settings ORDER BY setting_key ASC'
  );
  return rows.map((row) => ({
    setting_key: row.setting_key,
    setting_value: row.setting_value,
    description: row.description || null
  }));
};

const listAllSystemSettingsAdmin = async () => {
  const { rows } = await db.query('SELECT * FROM system_settings ORDER BY setting_key ASC');
  return rows.map(formatSettingRow);
};

const updateSystemSetting = async (adminId, settingKey, payload, req) => {
  const key = settingKey.trim();
  const rawValue = payload.setting_value !== undefined ? payload.setting_value : payload.value;
  const nextValue = String(rawValue).trim();

  if (NUMERIC_SETTING_KEYS.has(key)) {
    const numeric = Number(nextValue);
    if (!Number.isFinite(numeric) || numeric <= 0) {
      throw new AppError(
        `قيمة الإعداد (${key}) يجب أن تكون رقماً موجباً`,
        400,
        'VALIDATION_ERROR',
        [{ field: 'setting_value', message: `الإعداد ${key} يقبل أرقاماً موجبة فقط` }]
      );
    }
  }

  return db.withTransaction(async (client) => {
    const existingRes = await client.query(
      'SELECT * FROM system_settings WHERE setting_key = $1 FOR UPDATE',
      [key]
    );
    if (existingRes.rows.length === 0) {
      throw new AppError('إعداد النظام غير موجود', 404, 'SETTING_NOT_FOUND');
    }

    const oldRow = existingRes.rows[0];
    const nextDescription =
      payload.description !== undefined && payload.description !== null
        ? payload.description.trim()
        : oldRow.description;

    // جدول system_settings لا يملك مشغل updated_at؛ لذا يُضبط updated_at و updated_by صراحةً
    const { rows } = await client.query(
      `UPDATE system_settings
       SET setting_value = $1,
           description = $2,
           updated_by = $3,
           updated_at = now()
       WHERE setting_key = $4
       RETURNING *`,
      [nextValue, nextDescription, adminId, key]
    );

    const oldData = formatSettingRow(oldRow);
    const newData = formatSettingRow(rows[0]);

    // target_id من نوع BIGINT ولا ينطبق على مفتاح نصي؛ يُحفظ المفتاح داخل old_data / new_data
    await logAdminAction(
      {
        adminId,
        actionType: 'UPDATE_SYSTEM_SETTING',
        targetTable: 'system_settings',
        targetId: null,
        oldData,
        newData,
        req
      },
      client
    );

    return newData;
  });
};

module.exports = {
  listActiveLoyaltyRewards,
  getMyLoyaltySummaryAndHistory,
  redeemLoyaltyReward,
  listAllLoyaltyRewardsAdmin,
  createLoyaltyReward,
  updateLoyaltyReward,
  listAllLoyaltyTransactionsAdmin,
  listMyNotifications,
  markNotificationAsRead,
  markAllMyNotificationsAsRead,
  sendAdminNotification,
  getAdminDashboardKpisAndAnalytics,
  listPublicSettings,
  listAllSystemSettingsAdmin,
  updateSystemSetting
};

