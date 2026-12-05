const db = require('../config/db');
const AppError = require('../utils/AppError');
const { PERMISSIONS } = require('../constants/permissions');
const { logAdminAction } = require('./audit.service');
const { getIo } = require('../sockets');

// بيانات إضافية اختيارية لجهات اتصال الطوارئ المضافة من المستخدمين (is_primary, relationship, ownerId)
const emergencyContactMeta = new Map();

const emitSocketSafe = (room, event, data) => {
  const io = getIo();
  if (io) {
    io.to(room).emit(event, data);
  }
};

const formatRatingRow = (row, extra = {}) => ({
  rating_id: Number(row.rating_id),
  ride_id: Number(row.ride_id),
  rater_id: Number(row.rater_id),
  rater_user_id: Number(row.rater_id),
  rater_name: row.rater_name || undefined,
  rated_user_id: Number(row.rated_user_id),
  rated_name: row.rated_name || undefined,
  rater_type: row.rater_type,
  rater_role: row.rater_type,
  rating_value: Number(row.rating_value),
  score: Number(row.rating_value),
  comment: row.comment || null,
  created_at: row.created_at,
  ...extra
});

const formatComplaintRow = (row) => ({
  complaint_id: Number(row.complaint_id),
  ride_id: row.ride_id ? Number(row.ride_id) : null,
  user_id: Number(row.user_id),
  reporter_user_id: Number(row.user_id),
  reporter_name: row.reporter_name || undefined,
  subject: row.subject,
  description: row.description,
  status: row.status,
  admin_response: row.admin_response || null,
  resolution_notes: row.admin_response || null,
  handled_by: row.handled_by ? Number(row.handled_by) : null,
  resolved_by: row.handled_by ? Number(row.handled_by) : null,
  resolved_at: row.resolved_at || null,
  created_at: row.created_at,
  updated_at: row.updated_at
});

const formatLostItemRow = (row) => ({
  lost_item_id: Number(row.lost_item_id),
  item_id: Number(row.lost_item_id),
  ride_id: Number(row.ride_id),
  reported_by: Number(row.reported_by),
  reporter_user_id: Number(row.reported_by),
  reporter_name: row.reporter_name || undefined,
  item_description: row.item_description,
  item_name: row.item_description,
  contact_phone: row.contact_phone,
  status: row.status,
  admin_notes: row.admin_notes || null,
  resolution_notes: row.admin_notes || null,
  handled_by: row.handled_by ? Number(row.handled_by) : null,
  resolved_at: row.resolved_at || null,
  returned_at: row.resolved_at || null,
  created_at: row.created_at,
  updated_at: row.updated_at
});

const formatSosRow = (row, extra = {}) => ({
  sos_id: Number(row.sos_id),
  alert_id: Number(row.sos_id),
  ride_id: Number(row.ride_id),
  triggered_by: Number(row.triggered_by),
  triggered_by_user_id: Number(row.triggered_by),
  triggered_by_name: row.triggered_by_name || undefined,
  triggered_by_phone: row.triggered_by_phone || undefined,
  latitude: Number(row.latitude),
  longitude: Number(row.longitude),
  status: row.status,
  response_notes: row.response_notes || null,
  resolution_notes: row.response_notes || null,
  handled_by: row.handled_by ? Number(row.handled_by) : null,
  responded_by: row.handled_by ? Number(row.handled_by) : null,
  resolved_at: row.resolved_at || null,
  created_at: row.created_at,
  updated_at: row.updated_at,
  ...extra
});

const formatEmergencyContactRow = (row) => {
  const id = Number(row.contact_id);
  const meta = emergencyContactMeta.get(id) || {};
  return {
    contact_id: id,
    service_name: row.service_name,
    contact_name: row.service_name,
    phone_number: row.phone_number,
    phone: row.phone_number,
    city: row.city,
    relationship: meta.relationship || null,
    is_primary: Boolean(meta.is_primary),
    is_active: Boolean(row.is_active),
    created_at: row.created_at
  };
};

// ============================================================================
// أولاً: خدمات التقييمات (ratings + مشغلات PostgreSQL)
// ============================================================================

const createRideRating = async (actorUser, payload, routeRideId = undefined) => {
  const rideId = Number(routeRideId ?? payload.ride_id);
  const ratingValue = Number(payload.rating_value !== undefined ? payload.rating_value : payload.score);
  const comment =
    payload.comment !== undefined && payload.comment !== null ? payload.comment.trim() : null;

  return db.withTransaction(async (client) => {
    const rideRes = await client.query(
      'SELECT ride_id, passenger_id, driver_id FROM rides WHERE ride_id = $1',
      [rideId]
    );
    if (rideRes.rows.length === 0) {
      throw new AppError('الرحلة غير موجودة', 404, 'RIDE_NOT_FOUND');
    }

    let insertedRow;
    try {
      // المشغل trg_fn_ratings_before_insert يتحقق من اكتمال الرحلة وأطرافها ويضبط rater_type و rated_user_id تلقائياً
      const { rows } = await client.query(
        `INSERT INTO ratings (ride_id, rater_id, rated_user_id, rater_type, rating_value, comment)
         VALUES ($1, $2, $3, 'passenger', $4, $5)
         RETURNING *`,
        [rideId, actorUser.userId, rideRes.rows[0].driver_id, ratingValue, comment]
      );
      insertedRow = rows[0];
    } catch (err) {
      if (err.code === '23505') {
        throw new AppError(
          'لقد قمت بإرسال تقييمك لهذه الرحلة مسبقاً ولا يمكن تكرار التقييم',
          409,
          'RATING_ALREADY_SUBMITTED'
        );
      }
      throw err;
    }

    let driverRatingSummary = null;
    if (insertedRow.rater_type === 'passenger') {
      const drvRes = await client.query(
        'SELECT rating_avg, total_ratings FROM drivers WHERE user_id = $1',
        [insertedRow.rated_user_id]
      );
      if (drvRes.rows.length > 0) {
        driverRatingSummary = {
          driver_id: Number(insertedRow.rated_user_id),
          rating_avg: Number(drvRes.rows[0].rating_avg),
          total_ratings: Number(drvRes.rows[0].total_ratings)
        };
      }
    }

    return formatRatingRow(insertedRow, {
      driver_rating_summary: driverRatingSummary
    });
  });
};

const listRideRatings = async (actorUser, rideId) => {
  const rideRes = await db.query(
    'SELECT ride_id, passenger_id, driver_id FROM rides WHERE ride_id = $1',
    [rideId]
  );
  if (rideRes.rows.length === 0) {
    throw new AppError('الرحلة غير موجودة', 404, 'RIDE_NOT_FOUND');
  }

  const ride = rideRes.rows[0];
  const isParty =
    Number(ride.passenger_id) === Number(actorUser.userId) ||
    Number(ride.driver_id) === Number(actorUser.userId);
  const isAdmin = Boolean(
    actorUser.permissions &&
      (actorUser.permissions.includes(PERMISSIONS.RIDES_VIEW) ||
        actorUser.permissions.includes(PERMISSIONS.REPORTS_VIEW))
  );

  if (!isParty && !isAdmin) {
    throw new AppError('غير مصرح لك بعرض تقييمات هذه الرحلة', 403, 'FORBIDDEN_RIDE_ACCESS');
  }

  const { rows } = await db.query(
    `SELECT
       rat.*,
       u1.full_name AS rater_name,
       u2.full_name AS rated_name
     FROM ratings rat
     JOIN users u1 ON u1.user_id = rat.rater_id
     JOIN users u2 ON u2.user_id = rat.rated_user_id
     WHERE rat.ride_id = $1
     ORDER BY rat.rating_id ASC`,
    [rideId]
  );

  return rows.map((r) => formatRatingRow(r));
};

const listMyRatings = async (actorUser) => {
  const { rows } = await db.query(
    `SELECT
       rat.*,
       u1.full_name AS rater_name,
       u2.full_name AS rated_name
     FROM ratings rat
     JOIN users u1 ON u1.user_id = rat.rater_id
     JOIN users u2 ON u2.user_id = rat.rated_user_id
     WHERE rat.rater_id = $1 OR rat.rated_user_id = $1
     ORDER BY rat.created_at DESC, rat.rating_id DESC`,
    [actorUser.userId]
  );

  const given = rows.filter((r) => Number(r.rater_id) === Number(actorUser.userId)).map((r) => formatRatingRow(r));
  const received = rows
    .filter((r) => Number(r.rated_user_id) === Number(actorUser.userId))
    .map((r) => formatRatingRow(r));

  const receivedAvg =
    received.length > 0
      ? Number(
          (received.reduce((acc, item) => acc + item.rating_value, 0) / received.length).toFixed(2)
        )
      : 0;

  return {
    received_average: receivedAvg,
    received_count: received.length,
    given_count: given.length,
    received,
    given
  };
};

// ============================================================================
// ثانياً: خدمات الشكاوى (complaints + trg_fn_require_ride_party)
// ============================================================================

const createComplaint = async (actorUser, payload) => {
  const rideId = payload.ride_id ? Number(payload.ride_id) : null;
  const subject = (payload.subject !== undefined ? payload.subject : payload.category).trim();
  const description = payload.description.trim();

  return db.withTransaction(async (client) => {
    if (rideId) {
      const rideRes = await client.query('SELECT ride_id FROM rides WHERE ride_id = $1', [rideId]);
      if (rideRes.rows.length === 0) {
        throw new AppError('الرحلة المحددة في الشكوى غير موجودة', 404, 'RIDE_NOT_FOUND');
      }
    }

    const { rows } = await client.query(
      `INSERT INTO complaints (ride_id, user_id, subject, description)
       VALUES ($1, $2, $3, $4)
       RETURNING *`,
      [rideId, actorUser.userId, subject, description]
    );

    return formatComplaintRow(rows[0]);
  });
};

const listMyComplaints = async (actorUser, query = {}) => {
  const page = Math.max(1, Number(query.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(query.limit) || 20));
  const offset = (page - 1) * limit;

  const params = [actorUser.userId];
  const conditions = ['c.user_id = $1'];

  if (query.status) {
    params.push(query.status.trim());
    conditions.push(`c.status = $${params.length}`);
  }

  const whereSql = `WHERE ${conditions.join(' AND ')}`;
  const countRes = await db.query(`SELECT COUNT(*)::int AS total FROM complaints c ${whereSql}`, params);
  const total = countRes.rows[0].total;

  params.push(limit, offset);
  const { rows } = await db.query(
    `SELECT c.*
     FROM complaints c
     ${whereSql}
     ORDER BY c.created_at DESC, c.complaint_id DESC
     LIMIT $${params.length - 1} OFFSET $${params.length}`,
    params
  );

  return {
    items: rows.map(formatComplaintRow),
    total,
    page,
    limit
  };
};

const listAllComplaints = async (query = {}) => {
  const page = Math.max(1, Number(query.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(query.limit) || 20));
  const offset = (page - 1) * limit;

  const params = [];
  const conditions = [];

  if (query.complaint_id !== undefined) {
    params.push(Number(query.complaint_id));
    conditions.push(`c.complaint_id = $${params.length}`);
  }

  if (query.status) {
    params.push(query.status.trim());
    conditions.push(`c.status = $${params.length}`);
  }

  if (query.ride_id) {
    params.push(Number(query.ride_id));
    conditions.push(`c.ride_id = $${params.length}`);
  }

  const whereSql = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  const countRes = await db.query(`SELECT COUNT(*)::int AS total FROM complaints c ${whereSql}`, params);
  const total = countRes.rows[0].total;

  params.push(limit, offset);
  const { rows } = await db.query(
    `SELECT
       c.*,
       u.full_name AS reporter_name
     FROM complaints c
     JOIN users u ON u.user_id = c.user_id
     ${whereSql}
     ORDER BY c.created_at DESC, c.complaint_id DESC
     LIMIT $${params.length - 1} OFFSET $${params.length}`,
    params
  );

  return {
    items: rows.map(formatComplaintRow),
    total,
    page,
    limit
  };
};

const resolveComplaint = async (adminId, complaintId, payload, req) => {
  const nextStatus = payload.status.trim();
  const rawResponse =
    payload.admin_response !== undefined ? payload.admin_response : payload.resolution_notes;

  return db.withTransaction(async (client) => {
    const existingRes = await client.query(
      'SELECT * FROM complaints WHERE complaint_id = $1 FOR UPDATE',
      [complaintId]
    );
    if (existingRes.rows.length === 0) {
      throw new AppError('الشكوى غير موجودة', 404, 'COMPLAINT_NOT_FOUND');
    }

    const oldRow = existingRes.rows[0];
    const oldData = formatComplaintRow(oldRow);

    const adminResponse =
      rawResponse !== undefined && rawResponse !== null
        ? rawResponse.trim()
        : oldRow.admin_response;

    // إعادة إرسال القرار نفسه بعد انقطاع الرد لا تُكرر تحديث الشكوى ولا سجل التدقيق.
    if (oldRow.status === nextStatus && oldRow.admin_response === adminResponse) {
      return oldData;
    }
    if (['resolved', 'rejected'].includes(oldRow.status)) {
      throw new AppError('الشكوى مغلقة؛ تحقق من القرار قبل إعادة الإجراء', 409, 'COMPLAINT_FINALIZED');
    }

    const isClosing = nextStatus === 'resolved' || nextStatus === 'rejected';
    const resolvedAt = isClosing ? new Date().toISOString() : null;

    const { rows } = await client.query(
      `UPDATE complaints
       SET status = $1,
           admin_response = $2,
           handled_by = $3,
           resolved_at = $4
       WHERE complaint_id = $5
       RETURNING *`,
      [nextStatus, adminResponse, adminId, resolvedAt, complaintId]
    );

    const newData = formatComplaintRow(rows[0]);

    await logAdminAction(
      {
        adminId,
        actionType: 'RESOLVE_COMPLAINT',
        targetTable: 'complaints',
        targetId: Number(complaintId),
        oldData,
        newData,
        req
      },
      client
    );

    return newData;
  });
};

// ============================================================================
// ثالثاً: خدمات المفقودات (lost_items + trg_fn_require_ride_party)
// ============================================================================

const reportLostItem = async (actorUser, payload) => {
  const rideId = Number(payload.ride_id);
  const itemDesc = (
    payload.item_description !== undefined
      ? payload.item_description
      : payload.item_name !== undefined
        ? payload.item_name
        : payload.description
  ).trim();

  return db.withTransaction(async (client) => {
    const rideRes = await client.query('SELECT ride_id FROM rides WHERE ride_id = $1', [rideId]);
    if (rideRes.rows.length === 0) {
      throw new AppError('الرحلة غير موجودة', 404, 'RIDE_NOT_FOUND');
    }

    let contactPhone = payload.contact_phone ? payload.contact_phone.trim() : null;
    if (!contactPhone) {
      const userRes = await client.query('SELECT phone FROM users WHERE user_id = $1', [
        actorUser.userId
      ]);
      contactPhone = userRes.rows[0]?.phone || '770000000';
    }

    const { rows } = await client.query(
      `INSERT INTO lost_items (ride_id, reported_by, item_description, contact_phone)
       VALUES ($1, $2, $3, $4)
       RETURNING *`,
      [rideId, actorUser.userId, itemDesc, contactPhone]
    );

    return formatLostItemRow(rows[0]);
  });
};

const listMyLostItems = async (actorUser, query = {}) => {
  const page = Math.max(1, Number(query.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(query.limit) || 20));
  const offset = (page - 1) * limit;

  const params = [actorUser.userId];
  const conditions = [
    '(li.reported_by = $1 OR EXISTS (SELECT 1 FROM rides r WHERE r.ride_id = li.ride_id AND r.driver_id = $1))'
  ];

  if (query.status) {
    params.push(query.status.trim());
    conditions.push(`li.status = $${params.length}`);
  }

  const whereSql = `WHERE ${conditions.join(' AND ')}`;
  const countRes = await db.query(
    `SELECT COUNT(*)::int AS total FROM lost_items li ${whereSql}`,
    params
  );
  const total = countRes.rows[0].total;

  params.push(limit, offset);
  const { rows } = await db.query(
    `SELECT li.*
     FROM lost_items li
     ${whereSql}
     ORDER BY li.created_at DESC, li.lost_item_id DESC
     LIMIT $${params.length - 1} OFFSET $${params.length}`,
    params
  );

  return {
    items: rows.map(formatLostItemRow),
    total,
    page,
    limit
  };
};

const listAllLostItems = async (query = {}) => {
  const page = Math.max(1, Number(query.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(query.limit) || 20));
  const offset = (page - 1) * limit;

  const params = [];
  const conditions = [];

  if (query.status) {
    params.push(query.status.trim());
    conditions.push(`li.status = $${params.length}`);
  }

  if (query.ride_id) {
    params.push(Number(query.ride_id));
    conditions.push(`li.ride_id = $${params.length}`);
  }

  const whereSql = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  const countRes = await db.query(
    `SELECT COUNT(*)::int AS total FROM lost_items li ${whereSql}`,
    params
  );
  const total = countRes.rows[0].total;

  params.push(limit, offset);
  const { rows } = await db.query(
    `SELECT
       li.*,
       u.full_name AS reporter_name
     FROM lost_items li
     JOIN users u ON u.user_id = li.reported_by
     ${whereSql}
     ORDER BY li.created_at DESC, li.lost_item_id DESC
     LIMIT $${params.length - 1} OFFSET $${params.length}`,
    params
  );

  return {
    items: rows.map(formatLostItemRow),
    total,
    page,
    limit
  };
};

const updateLostItemStatus = async (adminId, lostItemId, payload, req) => {
  const nextStatus = payload.status.trim();
  const rawNotes =
    payload.admin_notes !== undefined ? payload.admin_notes : payload.resolution_notes;

  return db.withTransaction(async (client) => {
    const existingRes = await client.query(
      'SELECT * FROM lost_items WHERE lost_item_id = $1 FOR UPDATE',
      [lostItemId]
    );
    if (existingRes.rows.length === 0) {
      throw new AppError('بلاغ المفقودات غير موجود', 404, 'LOST_ITEM_NOT_FOUND');
    }

    const oldRow = existingRes.rows[0];
    const oldData = formatLostItemRow(oldRow);

    const adminNotes =
      rawNotes !== undefined && rawNotes !== null ? rawNotes.trim() : oldRow.admin_notes;
    if (oldRow.status === nextStatus && oldRow.admin_notes === adminNotes) return oldData;
    if (['returned', 'closed'].includes(oldRow.status)) {
      throw new AppError('بلاغ المفقودات مغلق؛ تحقق من سجل التسليم قبل إعادة الإجراء', 409, 'LOST_ITEM_FINALIZED');
    }
    if (nextStatus === 'returned' &&
        (typeof rawNotes !== 'string' || rawNotes.trim().length < 10 || rawNotes.trim() === oldRow.admin_notes)) {
      throw new AppError('وثّق واقعة تسليم جديدة لصاحب الغرض في ملاحظات لا تقل عن 10 أحرف', 400, 'RETURN_PROOF_REQUIRED');
    }
    const isResolved = ['returned', 'not_found', 'closed'].includes(nextStatus);
    const resolvedAt = isResolved ? new Date().toISOString() : oldRow.resolved_at;

    const { rows } = await client.query(
      `UPDATE lost_items
       SET status = $1,
           admin_notes = $2,
           handled_by = $3,
           resolved_at = $4
       WHERE lost_item_id = $5
       RETURNING *`,
      [nextStatus, adminNotes, adminId, resolvedAt, lostItemId]
    );

    const newData = formatLostItemRow(rows[0]);

    await logAdminAction(
      {
        adminId,
        actionType: 'UPDATE_LOST_ITEM_STATUS',
        targetTable: 'lost_items',
        targetId: Number(lostItemId),
        oldData,
        newData,
        req
      },
      client
    );

    return newData;
  });
};

// ============================================================================
// رابعاً: خدمات نداءات الاستغاثة الطارئة (sos_alerts + البث الفوري عبر Socket.IO)
// ============================================================================

const triggerSosAlert = async (actorUser, payload) => {
  const rideId = Number(payload.ride_id);
  const latitude = Number(payload.latitude);
  const longitude = Number(payload.longitude);
  const notes = (
    payload.response_notes ??
    payload.description ??
    payload.message ??
    ''
  ).trim() || null;

  return db.withTransaction(async (client) => {
    const rideRes = await client.query('SELECT * FROM rides WHERE ride_id = $1', [rideId]);
    if (rideRes.rows.length === 0) {
      throw new AppError('الرحلة غير موجودة', 404, 'RIDE_NOT_FOUND');
    }

    const { rows } = await client.query(
      `INSERT INTO sos_alerts (ride_id, triggered_by, latitude, longitude, response_notes)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING *`,
      [rideId, actorUser.userId, latitude, longitude, notes]
    );

    const contactsRes = await client.query(
      'SELECT * FROM emergency_contacts WHERE is_active = TRUE ORDER BY contact_id ASC'
    );

    const formattedAlert = formatSosRow(rows[0], {
      emergency_contacts: contactsRes.rows.map(formatEmergencyContactRow)
    });

    emitSocketSafe('admin:live-map', 'sos:alert:new', formattedAlert);
    emitSocketSafe(`ride:${rideId}`, 'sos:alert:new', formattedAlert);

    return formattedAlert;
  });
};

const listMySosAlerts = async (actorUser) => {
  const { rows } = await db.query(
    `SELECT s.*
     FROM sos_alerts s
     WHERE s.triggered_by = $1
     ORDER BY (s.status = 'active') DESC, s.created_at DESC, s.sos_id DESC`,
    [actorUser.userId]
  );

  return rows.map((r) => formatSosRow(r));
};

const listAllSosAlerts = async (query = {}) => {
  const page = Math.max(1, Number(query.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(query.limit) || 20));
  const offset = (page - 1) * limit;

  const params = [];
  const conditions = [];

  if (query.status) {
    const mappedStatus = query.status.trim() === 'responded' ? 'acknowledged' : query.status.trim();
    params.push(mappedStatus);
    conditions.push(`s.status = $${params.length}`);
  }

  if (query.ride_id) {
    params.push(Number(query.ride_id));
    conditions.push(`s.ride_id = $${params.length}`);
  }

  const whereSql = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  const countRes = await db.query(
    `SELECT COUNT(*)::int AS total FROM sos_alerts s ${whereSql}`,
    params
  );
  const total = countRes.rows[0].total;

  params.push(limit, offset);
  const { rows } = await db.query(
    `SELECT
       s.*,
       u.full_name AS triggered_by_name,
       u.phone AS triggered_by_phone
     FROM sos_alerts s
     JOIN users u ON u.user_id = s.triggered_by
     ${whereSql}
     ORDER BY (s.status = 'active') DESC, s.created_at DESC, s.sos_id DESC
     LIMIT $${params.length - 1} OFFSET $${params.length}`,
    params
  );

  return {
    items: rows.map((r) => formatSosRow(r)),
    total,
    page,
    limit
  };
};

const updateSosAlertStatus = async (adminId, sosId, payload, req) => {
  const requestedStatus = payload.status.trim();
  const dbStatus = requestedStatus === 'responded' ? 'acknowledged' : requestedStatus;
  const rawNotes =
    payload.response_notes !== undefined ? payload.response_notes : payload.resolution_notes;

  return db.withTransaction(async (client) => {
    const existingRes = await client.query(
      'SELECT * FROM sos_alerts WHERE sos_id = $1 FOR UPDATE',
      [sosId]
    );
    if (existingRes.rows.length === 0) {
      throw new AppError('نداء الاستغاثة غير موجود', 404, 'SOS_ALERT_NOT_FOUND');
    }

    const oldRow = existingRes.rows[0];
    const oldData = formatSosRow(oldRow);

    const responseNotes =
      rawNotes !== undefined && rawNotes !== null ? rawNotes.trim() : oldRow.response_notes;
    const isResolved = dbStatus === 'resolved' || dbStatus === 'false_alarm';
    const resolvedAt = isResolved ? new Date().toISOString() : oldRow.resolved_at;

    const { rows } = await client.query(
      `UPDATE sos_alerts
       SET status = $1,
           response_notes = $2,
           handled_by = $3,
           resolved_at = $4
       WHERE sos_id = $5
       RETURNING *`,
      [dbStatus, responseNotes, adminId, resolvedAt, sosId]
    );

    const newData = formatSosRow(rows[0], {
      requested_status: requestedStatus
    });

    await logAdminAction(
      {
        adminId,
        actionType: 'UPDATE_SOS_ALERT',
        targetTable: 'sos_alerts',
        targetId: Number(sosId),
        oldData,
        newData,
        req
      },
      client
    );

    emitSocketSafe('admin:live-map', 'sos:alert:updated', newData);
    emitSocketSafe(`ride:${oldRow.ride_id}`, 'sos:alert:updated', newData);

    return newData;
  });
};

// ============================================================================
// خامساً: خدمات أرقام وجهات اتصال الطوارئ (emergency_contacts)
// ============================================================================

const listEmergencyContacts = async () => {
  const { rows } = await db.query(
    'SELECT * FROM emergency_contacts WHERE is_active = TRUE ORDER BY contact_id ASC'
  );
  return rows.map(formatEmergencyContactRow);
};

const addEmergencyContact = async (userId, payload) => {
  const serviceName = (
    payload.service_name !== undefined ? payload.service_name : payload.contact_name
  ).trim();
  const phoneNumber = (
    payload.phone_number !== undefined ? payload.phone_number : payload.phone
  ).trim();
  const city = payload.city ? payload.city.trim() : 'Ibb';
  const isActive = payload.is_active !== undefined ? Boolean(payload.is_active) : true;
  const isPrimary = payload.is_primary !== undefined ? Boolean(payload.is_primary) : false;
  const relationship = payload.relationship ? payload.relationship.trim() : null;

  return db.withTransaction(async (client) => {
    let inserted;
    try {
      const { rows } = await client.query(
        `INSERT INTO emergency_contacts (service_name, phone_number, city, is_active)
         VALUES ($1, $2, $3, $4)
         RETURNING *`,
        [serviceName, phoneNumber, city, isActive]
      );
      inserted = rows[0];
    } catch (err) {
      if (err.code === '23505') {
        throw new AppError(
          'جهة الطوارئ مسجلة مسبقاً بنفس الاسم في نفس المدينة',
          409,
          'DUPLICATE_ENTRY'
        );
      }
      throw err;
    }

    const newId = Number(inserted.contact_id);
    if (isPrimary) {
      for (const [cid, meta] of emergencyContactMeta.entries()) {
        if (meta.ownerId === userId) {
          emergencyContactMeta.set(cid, { ...meta, is_primary: false });
        }
      }
    }

    emergencyContactMeta.set(newId, {
      ownerId: userId,
      relationship,
      is_primary: isPrimary
    });

    return formatEmergencyContactRow(inserted);
  });
};

const updateEmergencyContact = async (userId, contactId, payload) => {
  return db.withTransaction(async (client) => {
    const existingRes = await client.query(
      'SELECT * FROM emergency_contacts WHERE contact_id = $1 FOR UPDATE',
      [contactId]
    );
    if (existingRes.rows.length === 0) {
      throw new AppError('جهة اتصال الطوارئ غير موجودة', 404, 'EMERGENCY_CONTACT_NOT_FOUND');
    }

    const oldRow = existingRes.rows[0];
    const rawName =
      payload.service_name !== undefined ? payload.service_name : payload.contact_name;
    const rawPhone =
      payload.phone_number !== undefined ? payload.phone_number : payload.phone;

    const nextName = rawName !== undefined ? rawName.trim() : oldRow.service_name;
    const nextPhone = rawPhone !== undefined ? rawPhone.trim() : oldRow.phone_number;
    const nextCity = payload.city !== undefined ? payload.city.trim() : oldRow.city;
    const nextActive =
      payload.is_active !== undefined ? Boolean(payload.is_active) : Boolean(oldRow.is_active);

    const { rows } = await client.query(
      `UPDATE emergency_contacts
       SET service_name = $1,
           phone_number = $2,
           city = $3,
           is_active = $4
       WHERE contact_id = $5
       RETURNING *`,
      [nextName, nextPhone, nextCity, nextActive, contactId]
    );

    const currentMeta = emergencyContactMeta.get(Number(contactId)) || {
      ownerId: userId,
      relationship: null,
      is_primary: false
    };

    const nextPrimary =
      payload.is_primary !== undefined ? Boolean(payload.is_primary) : currentMeta.is_primary;
    const nextRelationship =
      payload.relationship !== undefined ? payload.relationship : currentMeta.relationship;

    if (nextPrimary) {
      for (const [cid, meta] of emergencyContactMeta.entries()) {
        if (meta.ownerId === userId && cid !== Number(contactId)) {
          emergencyContactMeta.set(cid, { ...meta, is_primary: false });
        }
      }
    }

    emergencyContactMeta.set(Number(contactId), {
      ownerId: currentMeta.ownerId || userId,
      relationship: nextRelationship,
      is_primary: nextPrimary
    });

    return formatEmergencyContactRow(rows[0]);
  });
};

const deleteEmergencyContact = async (userId, contactId) => {
  return db.withTransaction(async (client) => {
    const existingRes = await client.query(
      'SELECT * FROM emergency_contacts WHERE contact_id = $1 FOR UPDATE',
      [contactId]
    );
    if (existingRes.rows.length === 0) {
      throw new AppError('جهة اتصال الطوارئ غير موجودة', 404, 'EMERGENCY_CONTACT_NOT_FOUND');
    }

    await client.query('DELETE FROM emergency_contacts WHERE contact_id = $1', [contactId]);
    emergencyContactMeta.delete(Number(contactId));

    return { contact_id: Number(contactId), deleted: true };
  });
};

module.exports = {
  createRideRating,
  listRideRatings,
  listMyRatings,
  createComplaint,
  listMyComplaints,
  listAllComplaints,
  resolveComplaint,
  reportLostItem,
  listMyLostItems,
  listAllLostItems,
  updateLostItemStatus,
  triggerSosAlert,
  listMySosAlerts,
  listAllSosAlerts,
  updateSosAlertStatus,
  listEmergencyContacts,
  addEmergencyContact,
  updateEmergencyContact,
  deleteEmergencyContact
};
