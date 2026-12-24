const db = require('../config/db');
const AppError = require('../utils/AppError');
const { decodeDocumentAttachment } = require('../utils/documentAttachment');
const {
  DRIVER_APPROVAL,
  DRIVER_AVAILABILITY,
  VEHICLE_STATUS,
  DOCUMENT_STATUS,
  NOTIFICATION_TYPE
} = require('../constants/enums');
const { rethrowDuplicateConstraint } = require('./auth.service');
const { logAdminAction } = require('./audit.service');
const { evaluateRideProximity } = require('./proximity.service');
const { getIo } = require('../sockets');

// The notification row is committed alongside the decision. The socket is
// only a hint to reload the authoritative profile after the commit.
const onboardingNotification = async (client, driverId, title, message, data) => {
  const { rows } = await client.query(
    `INSERT INTO notifications (user_id, title, message, notification_type, data)
     VALUES ($1, $2, $3, $4, $5::jsonb) RETURNING *`,
    [driverId, title, message, NOTIFICATION_TYPE.SYSTEM_ALERT,
      JSON.stringify({ kind: 'driver_onboarding', driver_id: Number(driverId), ...data })]
  );
  return rows[0];
};

const emitOnboarding = notification => {
  if (!notification) return;
  const io = getIo();
  io?.to(`user:${notification.user_id}`).emit('notification:new', notification);
  // Admins need a refresh hint, not a copy of the driver's private message.
  io?.to('admin:drivers').emit('notification:new', {
    data: notification.data
  });
};

const formatVehicleRow = (row) => ({
  vehicle_id: Number(row.vehicle_id),
  driver_id: Number(row.driver_id),
  category_id: Number(row.category_id),
  category_code: row.category_code,
  category_name: row.category_name,
  plate_number: row.plate_number,
  make: row.make,
  model: row.model,
  manufacture_year: Number(row.manufacture_year),
  color: row.color,
  capacity: Number(row.capacity),
  status: row.status,
  created_at: row.created_at,
  updated_at: row.updated_at
});

// A new submission replaces the same type for the same owner and vehicle only.
// Compare against all rows even when the admin list is filtered by status.
const currentDocumentSql = `NOT EXISTS (
  SELECT 1 FROM driver_documents newer
  WHERE newer.driver_id = dd.driver_id AND newer.document_type = dd.document_type
    AND newer.vehicle_id IS NOT DISTINCT FROM dd.vehicle_id
    AND newer.document_id > dd.document_id
) AS is_current`;

const formatDocumentRow = (row) => ({
  document_id: Number(row.document_id),
  is_current: row.is_current,
  driver_id: Number(row.driver_id),
  vehicle_id: row.vehicle_id !== null ? Number(row.vehicle_id) : null,
  plate_number: row.plate_number || null,
  document_type: row.document_type,
  document_number: row.document_number,
  file_url: row.file_url,
  verification_status: row.verification_status,
  rejection_reason: row.rejection_reason,
  verified_by: row.verified_by !== null ? Number(row.verified_by) : null,
  verifier_name: row.verifier_name || null,
  verified_at: row.verified_at,
  expiry_date: row.expiry_date,
  created_at: row.created_at,
  updated_at: row.updated_at
});

/**
 * جلب الملف التفصيلي للسائق مع حسابه وموقعه اللحظي ومركباته ووثائقه
 */
const getDriverDetailedProfile = async (driverId, executor = db) => {
  const numericDriverId = Number(driverId);

  const { rows: driverRows } = await executor.query(
    `
    SELECT
      d.user_id,
      u.full_name,
      u.phone,
      u.email,
      u.status AS account_status,
      u.avatar_url,
      d.license_number,
      d.license_expiry::text AS license_expiry,
      d.approval_status,
      d.availability_status,
      d.rating_avg,
      d.total_ratings,
      d.total_completed_rides,
      d.approved_by,
      ap.full_name AS approved_by_name,
      d.approved_at,
      (SELECT a.new_data->>'reason' FROM admin_audit_logs a
       WHERE a.target_table = 'drivers' AND a.target_id = d.user_id
       AND a.action_type IN ('APPROVE_DRIVER','REJECT_DRIVER','SUSPEND_DRIVER')
       ORDER BY a.log_id DESC LIMIT 1) AS approval_reason,
      d.created_at,
      d.updated_at,
      loc.current_latitude,
      loc.current_longitude,
      loc.heading,
      loc.updated_at AS location_updated_at
    FROM drivers d
    JOIN users u ON u.user_id = d.user_id
    LEFT JOIN users ap ON ap.user_id = d.approved_by
    LEFT JOIN driver_realtime_locations loc ON loc.driver_id = d.user_id
    WHERE d.user_id = $1
    `,
    [numericDriverId]
  );

  if (driverRows.length === 0) {
    throw new AppError('ملف السائق غير موجود', 404, 'DRIVER_NOT_FOUND');
  }

  const [vehiclesRes, documentsRes] = await Promise.all([
    executor.query(
      `
      SELECT
        v.vehicle_id,
        v.driver_id,
        v.category_id,
        vc.category_code,
        vc.category_name,
        v.plate_number,
        v.make,
        v.model,
        v.manufacture_year,
        v.color,
        v.capacity,
        v.status,
        v.created_at,
        v.updated_at
      FROM vehicles v
      JOIN vehicle_categories vc ON vc.category_id = v.category_id
      WHERE v.driver_id = $1
      ORDER BY v.vehicle_id ASC
      `,
      [numericDriverId]
    ),
    executor.query(
      `
      SELECT
        dd.document_id, ${currentDocumentSql},
        dd.driver_id,
        dd.vehicle_id,
        v.plate_number,
        dd.document_type,
        dd.document_number,
        dd.file_url,
        dd.verification_status,
        dd.rejection_reason,
        dd.verified_by,
        vu.full_name AS verifier_name,
        dd.verified_at,
        dd.expiry_date::text AS expiry_date,
        dd.created_at,
        dd.updated_at
      FROM driver_documents dd
      LEFT JOIN vehicles v ON v.vehicle_id = dd.vehicle_id
      LEFT JOIN users vu ON vu.user_id = dd.verified_by
      WHERE dd.driver_id = $1
      ORDER BY dd.document_id ASC
      `,
      [numericDriverId]
    )
  ]);

  const row = driverRows[0];
  return {
    user_id: Number(row.user_id),
    full_name: row.full_name,
    phone: row.phone,
    email: row.email,
    account_status: row.account_status,
    avatar_url: row.avatar_url,
    license_number: row.license_number,
    license_expiry: row.license_expiry,
    approval_status: row.approval_status,
    availability_status: row.availability_status,
    rating_avg: row.rating_avg !== null ? Number(row.rating_avg) : null,
    total_ratings: Number(row.total_ratings),
    total_completed_rides: Number(row.total_completed_rides),
    approved_by: row.approved_by !== null ? Number(row.approved_by) : null,
    approved_by_name: row.approved_by_name || null,
    approved_at: row.approved_at,
    approval_reason: row.approval_reason || null,
    created_at: row.created_at,
    updated_at: row.updated_at,
    realtime_location:
      row.current_latitude !== null && row.current_longitude !== null
        ? {
            current_latitude: Number(row.current_latitude),
            current_longitude: Number(row.current_longitude),
            heading: row.heading !== null ? Number(row.heading) : null,
            updated_at: row.location_updated_at
          }
        : null,
    vehicles: vehiclesRes.rows.map(formatVehicleRow),
    documents: documentsRes.rows.map(formatDocumentRow)
  };
};

const getMyDriverProfile = async (driverId) => {
  return getDriverDetailedProfile(driverId);
};

/**
 * تحديث بيانات رخصة القيادة للسائق الحالي
 */
const updateMyDriverProfile = async (driverId, payload) => {
  const numericDriverId = Number(driverId);

  try {
    return await db.withTransaction(async (client) => {
      const { rows } = await client.query(
        'SELECT user_id FROM drivers WHERE user_id = $1 FOR UPDATE',
        [numericDriverId]
      );
      if (rows.length === 0) {
        throw new AppError('ملف السائق غير موجود', 404, 'DRIVER_NOT_FOUND');
      }

      const setClauses = [];
      const params = [];

      if (Object.prototype.hasOwnProperty.call(payload, 'license_number')) {
        params.push(payload.license_number.trim());
        setClauses.push(`license_number = $${params.length}`);
      }

      if (Object.prototype.hasOwnProperty.call(payload, 'license_expiry')) {
        params.push(payload.license_expiry.trim());
        setClauses.push(`license_expiry = $${params.length}`);
      }

      if (setClauses.length > 0) {
        params.push(numericDriverId);
        await client.query(
          `UPDATE drivers SET ${setClauses.join(', ')} WHERE user_id = $${params.length}`,
          params
        );
      }

      return getDriverDetailedProfile(numericDriverId, client);
    });
  } catch (error) {
    rethrowDuplicateConstraint(error);
  }
};

/**
 * تحديد معرّف فئة المركبة (category_id) من خلال الرقم أو الرمز
 */
const resolveVehicleCategoryId = async (client, { category_id: categoryId, category_code: categoryCode }) => {
  if (categoryId !== undefined && categoryId !== null) {
    const { rows } = await client.query(
      'SELECT category_id, max_capacity, is_active FROM vehicle_categories WHERE category_id = $1',
      [Number(categoryId)]
    );
    if (rows.length === 0 || !rows[0].is_active) {
      throw new AppError('فئة المركبة المحددة غير موجودة أو غير مفعّلة', 404, 'CATEGORY_NOT_FOUND');
    }
    return rows[0];
  }

  const { rows } = await client.query(
    'SELECT category_id, max_capacity, is_active FROM vehicle_categories WHERE category_code = $1',
    [String(categoryCode).trim().toLowerCase()]
  );
  if (rows.length === 0 || !rows[0].is_active) {
    throw new AppError('فئة المركبة المحددة غير موجودة أو غير مفعّلة', 404, 'CATEGORY_NOT_FOUND');
  }
  return rows[0];
};

const validateVehicleCapacity = (capacity, category) => {
  if (Number(capacity) > Number(category.max_capacity)) {
    throw new AppError(`سعة المركبة تتجاوز حد الفئة (${category.max_capacity} ركاب)`, 422, 'VEHICLE_CAPACITY_EXCEEDED');
  }
};

const listMyVehicles = async (driverId) => {
  const { rows } = await db.query(
    `
    SELECT
      v.vehicle_id,
      v.driver_id,
      v.category_id,
      vc.category_code,
      vc.category_name,
      v.plate_number,
      v.make,
      v.model,
      v.manufacture_year,
      v.color,
      v.capacity,
      v.status,
      v.created_at,
      v.updated_at
    FROM vehicles v
    JOIN vehicle_categories vc ON vc.category_id = v.category_id
    WHERE v.driver_id = $1
    ORDER BY v.vehicle_id ASC
    `,
    [Number(driverId)]
  );
  return rows.map(formatVehicleRow);
};

/**
 * إضافة مركبة جديدة للسائق (تبدأ بالحالة inactive لحين تفعيلها من الإدارة)
 */
const addMyVehicle = async (driverId, payload) => {
  const numericDriverId = Number(driverId);

  try {
    const result = await db.withTransaction(async (client) => {
      const category = await resolveVehicleCategoryId(client, payload);
      const capacity =
        payload.capacity !== undefined && payload.capacity !== null
          ? Number(payload.capacity)
          : Number(category.max_capacity) || 4;
      validateVehicleCapacity(capacity, category);

      const { rows } = await client.query(
        `
        INSERT INTO vehicles (
          driver_id,
          category_id,
          plate_number,
          make,
          model,
          manufacture_year,
          color,
          capacity,
          status
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
        RETURNING vehicle_id
        `,
        [
          numericDriverId,
          category.category_id,
          payload.plate_number.trim(),
          payload.make.trim(),
          payload.model.trim(),
          Number(payload.manufacture_year),
          payload.color.trim(),
          capacity,
          VEHICLE_STATUS.INACTIVE
        ]
      );

      const newVehicleId = rows[0].vehicle_id;
      const { rows: fullRows } = await client.query(
        `
        SELECT
          v.vehicle_id,
          v.driver_id,
          v.category_id,
          vc.category_code,
          vc.category_name,
          v.plate_number,
          v.make,
          v.model,
          v.manufacture_year,
          v.color,
          v.capacity,
          v.status,
          v.created_at,
          v.updated_at
        FROM vehicles v
        JOIN vehicle_categories vc ON vc.category_id = v.category_id
        WHERE v.vehicle_id = $1
        `,
        [newVehicleId]
      );

      const notification = await onboardingNotification(client, numericDriverId,
        'تم تسجيل المركبة', 'المركبة بانتظار التفعيل من الإدارة.',
        { action: 'vehicle_added', vehicle_id: Number(newVehicleId) });
      return { vehicle: formatVehicleRow(fullRows[0]), notification };
    });
    emitOnboarding(result.notification);
    return result.vehicle;
  } catch (error) {
    rethrowDuplicateConstraint(error);
  }
};

/**
 * تحديث بيانات مركبة يملكها السائق
 */
const updateMyVehicle = async (driverId, vehicleId, payload) => {
  const numericDriverId = Number(driverId);
  const numericVehicleId = Number(vehicleId);

  try {
    const result = await db.withTransaction(async (client) => {
      const { rows: existing } = await client.query(
        'SELECT vehicle_id, driver_id, category_id, capacity FROM vehicles WHERE vehicle_id = $1 FOR UPDATE',
        [numericVehicleId]
      );

      if (existing.length === 0) {
        throw new AppError('المركبة غير موجودة', 404, 'VEHICLE_NOT_FOUND');
      }

      if (Number(existing[0].driver_id) !== numericDriverId) {
        throw new AppError('غير مصرح لك بتعديل مركبة لا تملكها', 403, 'FORBIDDEN_VEHICLE_OWNER');
      }

      const setClauses = [];
      const params = [];

      const changeCategory = payload.category_id !== undefined || payload.category_code !== undefined;
      const category = await resolveVehicleCategoryId(client, changeCategory ? payload : existing[0]);
      validateVehicleCapacity(payload.capacity ?? existing[0].capacity, category);
      if (changeCategory) {
        params.push(category.category_id);
        setClauses.push(`category_id = $${params.length}`);
      }

      if (Object.prototype.hasOwnProperty.call(payload, 'plate_number')) {
        params.push(payload.plate_number.trim());
        setClauses.push(`plate_number = $${params.length}`);
      }

      if (Object.prototype.hasOwnProperty.call(payload, 'make')) {
        params.push(payload.make.trim());
        setClauses.push(`make = $${params.length}`);
      }

      if (Object.prototype.hasOwnProperty.call(payload, 'model')) {
        params.push(payload.model.trim());
        setClauses.push(`model = $${params.length}`);
      }

      if (Object.prototype.hasOwnProperty.call(payload, 'manufacture_year')) {
        params.push(Number(payload.manufacture_year));
        setClauses.push(`manufacture_year = $${params.length}`);
      }

      if (Object.prototype.hasOwnProperty.call(payload, 'color')) {
        params.push(payload.color.trim());
        setClauses.push(`color = $${params.length}`);
      }

      if (Object.prototype.hasOwnProperty.call(payload, 'capacity')) {
        params.push(Number(payload.capacity));
        setClauses.push(`capacity = $${params.length}`);
      }

      if (setClauses.length > 0) {
        params.push(numericVehicleId);
        await client.query(
          `UPDATE vehicles SET ${setClauses.join(', ')} WHERE vehicle_id = $${params.length}`,
          params
        );
      }

      const { rows: fullRows } = await client.query(
        `
        SELECT
          v.vehicle_id,
          v.driver_id,
          v.category_id,
          vc.category_code,
          vc.category_name,
          v.plate_number,
          v.make,
          v.model,
          v.manufacture_year,
          v.color,
          v.capacity,
          v.status,
          v.created_at,
          v.updated_at
        FROM vehicles v
        JOIN vehicle_categories vc ON vc.category_id = v.category_id
        WHERE v.vehicle_id = $1
        `,
        [numericVehicleId]
      );

      return formatVehicleRow(fullRows[0]);
    });
    getIo()?.to('admin:drivers').emit('notification:new', {
      data: { kind: 'driver_onboarding', driver_id: numericDriverId, action: 'vehicle_updated', vehicle_id: numericVehicleId }
    });
    return result;
  } catch (error) {
    rethrowDuplicateConstraint(error);
  }
};

const listMyDocuments = async (driverId) => {
  const { rows } = await db.query(
    `
    SELECT
      dd.document_id, ${currentDocumentSql},
      dd.driver_id,
      dd.vehicle_id,
      v.plate_number,
      dd.document_type,
      dd.document_number,
      dd.file_url,
      dd.verification_status,
      dd.rejection_reason,
      dd.verified_by,
      vu.full_name AS verifier_name,
      dd.verified_at,
      dd.expiry_date::text AS expiry_date,
      dd.created_at,
      dd.updated_at
    FROM driver_documents dd
    LEFT JOIN vehicles v ON v.vehicle_id = dd.vehicle_id
    LEFT JOIN users vu ON vu.user_id = dd.verified_by
    WHERE dd.driver_id = $1
    ORDER BY dd.document_id ASC
    `,
    [Number(driverId)]
  );
  return rows.map(formatDocumentRow);
};

/**
 * رفع وثيقة جديدة للسائق أو لإحدى مركباته بحالة pending
 */
const uploadDriverDocument = async (driverId, payload) => {
  const numericDriverId = Number(driverId);
  const attachment = payload.file_base64 === undefined ? null : decodeDocumentAttachment(payload);

  const result = await db.withTransaction(async (client) => {
    // Serialize submissions by owner, including retries after a lost response.
    await client.query('SELECT user_id FROM drivers WHERE user_id = $1 FOR UPDATE', [numericDriverId]);
    let vehicleId = null;

    if (payload.vehicle_id !== undefined && payload.vehicle_id !== null && String(payload.vehicle_id).trim() !== '') {
      vehicleId = Number(payload.vehicle_id);
      const { rows: vehRows } = await client.query(
        'SELECT vehicle_id, driver_id FROM vehicles WHERE vehicle_id = $1',
        [vehicleId]
      );
      if (vehRows.length === 0) {
        throw new AppError('المركبة المرتبطة بالوثيقة غير موجودة', 404, 'VEHICLE_NOT_FOUND');
      }
      if (Number(vehRows[0].driver_id) !== numericDriverId) {
        throw new AppError(
          'لا يمكنك رفع وثيقة لمركبة لا تملكها',
          403,
          'FORBIDDEN_VEHICLE_OWNER'
        );
      }
    }

    const docNumber =
      payload.document_number && String(payload.document_number).trim() !== ''
        ? String(payload.document_number).trim()
        : null;
    const expiryDate =
      payload.expiry_date && String(payload.expiry_date).trim() !== ''
        ? String(payload.expiry_date).trim()
        : null;

    const docType = payload.document_type.trim();
    let documentId;
    let notification = null;
    if (attachment) {
      const { rows: duplicates } = await client.query(
        `SELECT dd.document_id FROM driver_documents dd
         JOIN driver_document_attachments da USING (document_id)
         WHERE dd.driver_id = $1 AND dd.vehicle_id IS NOT DISTINCT FROM $2::bigint
           AND dd.document_type = $3 AND dd.document_number IS NOT DISTINCT FROM $4
           AND dd.expiry_date IS NOT DISTINCT FROM $5::date
           AND da.content_type = $6 AND da.content = $7
         ORDER BY dd.document_id DESC LIMIT 1`,
        [numericDriverId, vehicleId, docType, docNumber, expiryDate,
          attachment.contentType, attachment.content]
      );
      documentId = duplicates[0]?.document_id;
    }
    if (!documentId) {
      const { rows: inserted } = await client.query(
      `
      INSERT INTO driver_documents (
        driver_id,
        vehicle_id,
        document_type,
        document_number,
        file_url,
        verification_status,
        expiry_date
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7)
      RETURNING document_id
      `,
      [
        numericDriverId,
        vehicleId,
        docType,
        docNumber,
        attachment ? '' : payload.file_url.trim(),
        DOCUMENT_STATUS.PENDING,
        expiryDate
      ]
    );

      documentId = inserted[0].document_id;
      if (attachment) {
        await client.query(
          'INSERT INTO driver_document_attachments (document_id, content_type, content) VALUES ($1, $2, $3)',
          [documentId, attachment.contentType, attachment.content]
        );
        await client.query('UPDATE driver_documents SET file_url = $1 WHERE document_id = $2', [
          `/api/v1/admin/documents/${documentId}/attachment`, documentId
        ]);
      }
      notification = await onboardingNotification(client, numericDriverId,
        'تم استلام الوثيقة', 'وثيقتك قيد مراجعة الإدارة.',
        { action: 'document_uploaded', document_id: Number(documentId), document_type: docType });
    }

    const { rows: fullRows } = await client.query(
      `
      SELECT
        dd.document_id, ${currentDocumentSql},
        dd.driver_id,
        dd.vehicle_id,
        v.plate_number,
        dd.document_type,
        dd.document_number,
        dd.file_url,
        dd.verification_status,
        dd.rejection_reason,
        dd.verified_by,
        vu.full_name AS verifier_name,
        dd.verified_at,
        dd.expiry_date::text AS expiry_date,
        dd.created_at,
        dd.updated_at
      FROM driver_documents dd
      LEFT JOIN vehicles v ON v.vehicle_id = dd.vehicle_id
      LEFT JOIN users vu ON vu.user_id = dd.verified_by
      WHERE dd.document_id = $1
      `,
      [documentId]
    );

    return { document: formatDocumentRow(fullRows[0]), notification };
  });
  emitOnboarding(result.notification);
  return result.document;
};

const getDocumentAttachment = async documentId => {
  const { rows } = await db.query(
    'SELECT content_type, content FROM driver_document_attachments WHERE document_id = $1',
    [documentId]
  );
  if (!rows.length) throw new AppError('مرفق الوثيقة المحفوظ غير موجود', 404, 'DOCUMENT_ATTACHMENT_NOT_FOUND');
  return rows[0];
};

/**
 * تحديث حالة توفر السائق (online / offline) مع التحقق من اعتماد الحساب ووجود مركبة نشطة وعدم وجود رحلة جارية
 */
const updateMyAvailability = async (driverId, { availability_status: targetAvailability }) => {
  const numericDriverId = Number(driverId);
  const nextStatus = targetAvailability.trim();

  return db.withTransaction(async (client) => {
    const { rows } = await client.query(
      `
      SELECT user_id, approval_status, availability_status
      FROM drivers
      WHERE user_id = $1
      FOR UPDATE
      `,
      [numericDriverId]
    );

    if (rows.length === 0) {
      throw new AppError('ملف السائق غير موجود', 404, 'DRIVER_NOT_FOUND');
    }

    const current = rows[0];

    if (current.availability_status === DRIVER_AVAILABILITY.ON_TRIP) {
      throw new AppError(
        'لا يمكن تغيير حالة التوفر يدوياً أثناء وجود رحلة نشطة',
        422,
        'DRIVER_ON_ACTIVE_TRIP'
      );
    }

    if (nextStatus === DRIVER_AVAILABILITY.ONLINE) {
      if (current.approval_status !== DRIVER_APPROVAL.APPROVED) {
        throw new AppError(
          `لا يمكن التحول إلى حالة متصل قبل اعتماد حساب السائق من الإدارة (الحالة الحالية: ${current.approval_status})`,
          422,
          'DRIVER_NOT_APPROVED'
        );
      }

      const { rows: vehCheck } = await client.query(
        'SELECT EXISTS (SELECT 1 FROM vehicles WHERE driver_id = $1 AND status = $2) AS has_active_vehicle',
        [numericDriverId, VEHICLE_STATUS.ACTIVE]
      );

      if (!vehCheck[0]?.has_active_vehicle) {
        throw new AppError(
          'لا يمكن التحول إلى حالة متصل بدون وجود مركبة نشطة ومفعّلة في حسابك',
          422,
          'NO_ACTIVE_VEHICLE'
        );
      }
    }

    const { rows: updated } = await client.query(
      `
      UPDATE drivers
      SET availability_status = $1
      WHERE user_id = $2
      RETURNING user_id, approval_status, availability_status, updated_at
      `,
      [nextStatus, numericDriverId]
    );

    return {
      user_id: Number(updated[0].user_id),
      approval_status: updated[0].approval_status,
      availability_status: updated[0].availability_status,
      updated_at: updated[0].updated_at
    };
  });
};

/**
 * تحديث الموقع اللحظي للسائق (Realtime Ping مطابق للاستعلام #8 في queries.sql)
 */
const updateMyLocation = async (driverId, { latitude, longitude, heading = null, observed_at: observedAt }) => {
  const numericDriverId = Number(driverId);
  const cleanLat = Number(latitude);
  const cleanLng = Number(longitude);
  const cleanHeading = heading !== undefined && heading !== null ? Number(heading) : null;

  const { rows: driverRows } = await db.query(
    'SELECT user_id, approval_status, availability_status FROM drivers WHERE user_id = $1',
    [numericDriverId]
  );

  if (driverRows.length === 0) {
    throw new AppError('ملف السائق غير موجود', 404, 'DRIVER_NOT_FOUND');
  }

  if (driverRows[0].approval_status !== DRIVER_APPROVAL.APPROVED) {
    throw new AppError(
      'لا يمكن بث الموقع الجغرافي قبل اعتماد حساب السائق من الإدارة',
      422,
      'DRIVER_NOT_APPROVED'
    );
  }

  if (driverRows[0].availability_status === DRIVER_AVAILABILITY.OFFLINE) {
    throw new AppError('السائق غير متاح لبث الموقع', 422, 'DRIVER_OFFLINE');
  }
  if (observedAt && Date.parse(observedAt) < Date.now() - 60000) {
    throw new AppError('انتهت صلاحية رصد الموقع', 409, 'STALE_LOCATION');
  }

  const { rows } = await db.query(
    `
    INSERT INTO driver_realtime_locations (
      driver_id,
      current_latitude,
      current_longitude,
      heading,
      updated_at
    )
    VALUES ($1, $2, $3, $4, $5)
    ON CONFLICT (driver_id) DO UPDATE
    SET current_latitude  = EXCLUDED.current_latitude,
        current_longitude = EXCLUDED.current_longitude,
        heading           = EXCLUDED.heading,
        updated_at        = EXCLUDED.updated_at
    WHERE driver_realtime_locations.updated_at < EXCLUDED.updated_at
    RETURNING driver_id, current_latitude, current_longitude, heading, updated_at
    `,
    [numericDriverId, cleanLat, cleanLng, cleanHeading, observedAt || new Date().toISOString()]
  );

  if (!rows.length) {
    throw new AppError('موقع أقدم أو مكرر؛ احتُفظ بآخر موقع معروف', 409, 'STALE_LOCATION');
  }
  const row = rows[0];

  // فحص الاقتراب التلقائي إذا كان السائق في رحلة نشطة (accepted / arriving / in_progress)
  let proximity = null;
  try {
    const { rows: activeRideRows } = await db.query(
      `
      SELECT
        r.ride_id,
        r.passenger_id,
        r.driver_id,
        r.ride_status,
        rq.pickup_latitude,
        rq.pickup_longitude,
        rq.dropoff_latitude,
        rq.dropoff_longitude
      FROM rides r
      JOIN ride_requests rq ON rq.request_id = r.request_id
      WHERE r.driver_id = $1
        AND r.ride_status IN ('accepted', 'arriving', 'in_progress')
      LIMIT 1
      `,
      [numericDriverId]
    );
    if (activeRideRows.length > 0) {
      const activeRide = activeRideRows[0];
      const io = getIo();
      proximity = await evaluateRideProximity(io, activeRide, cleanLat, cleanLng);

      // حفظ النقطة في سجل مسار الرحلة وبثها فوراً للعميل عبر Socket.IO
      await db.query(
        'INSERT INTO ride_tracking (ride_id, latitude, longitude, heading) VALUES ($1, $2, $3, $4)',
        [activeRide.ride_id, cleanLat, cleanLng, cleanHeading]
      );

      if (io && proximity) {
        const updatePayload = {
          ride_id: Number(activeRide.ride_id),
          driver_id: numericDriverId,
          lat: cleanLat,
          lng: cleanLng,
          heading: cleanHeading ?? 0,
          speed: 0,
          speed_kmh: 0,
          ride_status: activeRide.ride_status,
          distance_km: Number(proximity.distance_km.toFixed(3)),
          remaining_distance_km: Number(proximity.distance_km.toFixed(3)),
          distance_meters: proximity.distance_meters,
          remaining_distance_meters: proximity.distance_meters,
          eta_minutes: proximity.eta_minutes,
          timestamp: row.updated_at
        };
        const rooms = io
          .to(`ride_${activeRide.ride_id}`)
          .to(`ride:${activeRide.ride_id}`)
          .to(`user:${activeRide.passenger_id}`)
          .to('admin:live-map');
        rooms.emit('driver_location_changed', updatePayload);
        rooms.emit('ride:location:update', updatePayload);
      }
    }
  } catch (_) {
    proximity = null;
  }

  return {
    driver_id: Number(row.driver_id),
    current_latitude: Number(row.current_latitude),
    current_longitude: Number(row.current_longitude),
    heading: row.heading !== null ? Number(row.heading) : null,
    updated_at: row.updated_at,
    proximity
  };
};

// قائمة مواقع مستقلة عن صفحة اعتماد السائق؛ صلاحيتها rides.track وليس drivers.view.
const listLiveLocations = async () => {
  const { rows } = await db.query(`
    SELECT d.user_id AS driver_id, u.full_name, d.availability_status,
           loc.current_latitude, loc.current_longitude, loc.updated_at,
           v.vehicle_id, v.plate_number, trip.ride_id
    FROM driver_realtime_locations loc
    JOIN drivers d ON d.user_id = loc.driver_id
    JOIN users u ON u.user_id = d.user_id
    LEFT JOIN LATERAL (
      SELECT ride_id, vehicle_id FROM rides WHERE driver_id = d.user_id
      AND ride_status IN ('accepted','arriving','in_progress') ORDER BY ride_id DESC LIMIT 1
    ) trip ON true
    LEFT JOIN LATERAL (
      SELECT vehicle_id, plate_number FROM vehicles
      WHERE driver_id = d.user_id AND ((trip.ride_id IS NULL AND status = 'active') OR vehicle_id = trip.vehicle_id)
      ORDER BY vehicle_id DESC LIMIT 1
    ) v ON true
    WHERE u.status = 'active'
    ORDER BY loc.updated_at DESC
  `);
  return rows.map(row => ({
    driver_id: Number(row.driver_id), full_name: row.full_name,
    ride_id: row.ride_id == null ? null : Number(row.ride_id),
    availability_status: row.availability_status,
    vehicle_id: row.vehicle_id == null ? null : Number(row.vehicle_id),
    plate_number: row.plate_number,
    current_latitude: Number(row.current_latitude),
    current_longitude: Number(row.current_longitude), updated_at: row.updated_at
  }));
};

/**
 * استعراض قائمة السائقين للإدارة مع الفلترة والتقسيم لصفحات
 */
const listDrivers = async ({
  page = 1,
  limit = 20,
  approval_status: approvalStatus = null,
  availability_status: availabilityStatus = null,
  search = null
} = {}) => {
  const safePage = Math.max(1, Number.parseInt(page, 10) || 1);
  const safeLimit = Math.min(100, Math.max(1, Number.parseInt(limit, 10) || 20));
  const offset = (safePage - 1) * safeLimit;

  const conditions = [];
  const params = [];

  if (typeof approvalStatus === 'string' && approvalStatus.trim() !== '') {
    params.push(approvalStatus.trim());
    conditions.push(`d.approval_status = $${params.length}`);
  }

  if (typeof availabilityStatus === 'string' && availabilityStatus.trim() !== '') {
    params.push(availabilityStatus.trim());
    conditions.push(`d.availability_status = $${params.length}`);
  }

  if (typeof search === 'string' && search.trim() !== '') {
    params.push(`%${search.trim()}%`);
    conditions.push(
      `(u.full_name ILIKE $${params.length} OR u.phone ILIKE $${params.length} OR u.email ILIKE $${params.length} OR d.license_number ILIKE $${params.length})`
    );
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

  const countResult = await db.query(
    `
    SELECT COUNT(*)::int AS total
    FROM drivers d
    JOIN users u ON u.user_id = d.user_id
    ${whereClause}
    `,
    params
  );
  const total = countResult.rows[0]?.total || 0;

  const listParams = [...params, safeLimit, offset];
  const { rows } = await db.query(
    `
    SELECT
      d.user_id,
      u.full_name,
      u.phone,
      u.email,
      u.status AS account_status,
      d.license_number,
      d.license_expiry::text AS license_expiry,
      d.approval_status,
      d.availability_status,
      d.rating_avg,
      d.total_ratings,
      d.total_completed_rides,
      d.approved_by,
      d.approved_at,
      d.created_at,
      loc.current_latitude,
      loc.current_longitude,
      loc.updated_at AS location_updated_at,
      (SELECT COUNT(*)::int FROM vehicles v WHERE v.driver_id = d.user_id) AS vehicles_count,
      (SELECT COUNT(*)::int FROM vehicles v WHERE v.driver_id = d.user_id AND v.status = 'active') AS active_vehicles_count,
      (SELECT COUNT(*)::int FROM driver_documents dd WHERE dd.driver_id = d.user_id) AS documents_count
    FROM drivers d
    JOIN users u ON u.user_id = d.user_id
    LEFT JOIN driver_realtime_locations loc ON loc.driver_id = d.user_id
    ${whereClause}
    ORDER BY d.created_at DESC, d.user_id DESC
    LIMIT $${listParams.length - 1} OFFSET $${listParams.length}
    `,
    listParams
  );

  const items = rows.map((row) => ({
    user_id: Number(row.user_id),
    full_name: row.full_name,
    phone: row.phone,
    email: row.email,
    account_status: row.account_status,
    license_number: row.license_number,
    license_expiry: row.license_expiry,
    approval_status: row.approval_status,
    availability_status: row.availability_status,
    rating_avg: row.rating_avg !== null ? Number(row.rating_avg) : null,
    total_ratings: Number(row.total_ratings),
    total_completed_rides: Number(row.total_completed_rides),
    approved_by: row.approved_by !== null ? Number(row.approved_by) : null,
    approved_at: row.approved_at,
    created_at: row.created_at,
    vehicles_count: row.vehicles_count,
    active_vehicles_count: row.active_vehicles_count,
    documents_count: row.documents_count,
    realtime_location:
      row.current_latitude !== null && row.current_longitude !== null
        ? {
            current_latitude: Number(row.current_latitude),
            current_longitude: Number(row.current_longitude),
            updated_at: row.location_updated_at
          }
        : null
  }));

  return {
    items,
    total,
    page: safePage,
    limit: safeLimit
  };
};

const getDriverById = async (driverId) => {
  const driver = await getDriverDetailedProfile(driverId);
  const { rows } = await db.query(
    `SELECT a.log_id, a.admin_id, u.full_name AS admin_name, a.action_type,
            a.target_table, a.target_id, a.old_data, a.new_data, a.created_at
     FROM admin_audit_logs a JOIN users u ON u.user_id = a.admin_id
     WHERE (a.target_table = 'drivers' AND a.target_id = $1)
        OR (a.target_table = 'vehicles' AND a.target_id IN (SELECT vehicle_id FROM vehicles WHERE driver_id = $1))
        OR (a.target_table = 'driver_documents' AND a.target_id IN (SELECT document_id FROM driver_documents WHERE driver_id = $1))
     ORDER BY a.log_id DESC LIMIT 100`,
    [driver.user_id]
  );
  return { ...driver, audit_history: rows };
};

/**
 * اعتماد / رفض / تعليق السائق من الإدارة داخل معاملة ذرية مع إجبار التحول إلى offline عند التعليق/الرفض
 */
const updateDriverApprovalStatus = async (
  adminId,
  driverId,
  { approval_status: approvalStatus, reason = null },
  req = null
) => {
  const numericAdminId = Number(adminId);
  const numericDriverId = Number(driverId);
  const nextApproval = approvalStatus.trim();
  const cleanReason = reason && String(reason).trim() !== '' ? String(reason).trim() : null;

  const result = await db.withTransaction(async (client) => {
    const { rows } = await client.query(
      `
      SELECT user_id, approval_status, availability_status, approved_by, approved_at
      FROM drivers
      WHERE user_id = $1
      FOR UPDATE
      `,
      [numericDriverId]
    );

    if (rows.length === 0) {
      throw new AppError('ملف السائق غير موجود', 404, 'DRIVER_NOT_FOUND');
    }

    const oldRow = rows[0];
    if (oldRow.approval_status === nextApproval) {
      const driver = await getDriverDetailedProfile(numericDriverId, client);
      if (driver.approval_reason === cleanReason || nextApproval === DRIVER_APPROVAL.APPROVED) {
        return { driver, notification: null };
      }
    }

    if (
      oldRow.availability_status === DRIVER_AVAILABILITY.ON_TRIP &&
      nextApproval !== DRIVER_APPROVAL.APPROVED
    ) {
      throw new AppError(
        'لا يمكن تعليق أو رفض السائق أثناء تنفيذه لرحلة جارية حالياً',
        422,
        'DRIVER_ON_ACTIVE_TRIP'
      );
    }

    let nextAvailability = oldRow.availability_status;

    if (nextApproval === DRIVER_APPROVAL.APPROVED) {
      await client.query(
        `
        UPDATE drivers
        SET approval_status = $1,
            approved_by = $2,
            approved_at = now()
        WHERE user_id = $3
        `,
        [nextApproval, numericAdminId, numericDriverId]
      );
    } else {
      nextAvailability = DRIVER_AVAILABILITY.OFFLINE;
      await client.query(
        `
        UPDATE drivers
        SET approval_status = $1,
            availability_status = $2
        WHERE user_id = $3
        `,
        [nextApproval, nextAvailability, numericDriverId]
      );
    }

    const actionTypeMap = {
      [DRIVER_APPROVAL.APPROVED]: 'APPROVE_DRIVER',
      [DRIVER_APPROVAL.REJECTED]: 'REJECT_DRIVER',
      [DRIVER_APPROVAL.SUSPENDED]: 'SUSPEND_DRIVER'
    };

    await logAdminAction(
      {
        adminId: numericAdminId,
        actionType: actionTypeMap[nextApproval] || 'UPDATE_DRIVER_APPROVAL',
        targetTable: 'drivers',
        targetId: numericDriverId,
        oldData: {
          approval_status: oldRow.approval_status,
          availability_status: oldRow.availability_status
        },
        newData: {
          approval_status: nextApproval,
          availability_status: nextAvailability,
          ...(cleanReason ? { reason: cleanReason } : {})
        },
        req
      },
      client
    );

    const notification = await onboardingNotification(client, numericDriverId, 'قرار اعتماد الحساب',
      nextApproval === DRIVER_APPROVAL.APPROVED
        ? 'تم اعتماد حسابك من الإدارة.'
        : `حالة اعتماد حسابك: ${nextApproval === DRIVER_APPROVAL.REJECTED ? 'مرفوض' : 'معلّق'}.${cleanReason ? ' ' + cleanReason : ''}`,
      { action: 'approval_changed', approval_status: nextApproval });
    return { driver: await getDriverDetailedProfile(numericDriverId, client), notification };
  });
  emitOnboarding(result.notification);
  return result.driver;
};

/**
 * استعراض وثائق السائقين للإدارة مع الفلترة
 */
const listDriverDocuments = async ({
  page = 1,
  limit = 20,
  verification_status: verificationStatus = null,
  document_type: documentType = null,
  driver_id: driverId = null
} = {}) => {
  const safePage = Math.max(1, Number.parseInt(page, 10) || 1);
  const safeLimit = Math.min(100, Math.max(1, Number.parseInt(limit, 10) || 20));
  const offset = (safePage - 1) * safeLimit;

  const conditions = [];
  const params = [];

  if (typeof verificationStatus === 'string' && verificationStatus.trim() !== '') {
    params.push(verificationStatus.trim());
    conditions.push(`dd.verification_status = $${params.length}`);
  }

  if (typeof documentType === 'string' && documentType.trim() !== '') {
    params.push(documentType.trim());
    conditions.push(`dd.document_type = $${params.length}`);
  }

  if (driverId !== null && driverId !== undefined && String(driverId).trim() !== '') {
    params.push(Number(driverId));
    conditions.push(`dd.driver_id = $${params.length}`);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

  const countResult = await db.query(
    `SELECT COUNT(*)::int AS total FROM driver_documents dd ${whereClause}`,
    params
  );
  const total = countResult.rows[0]?.total || 0;

  const listParams = [...params, safeLimit, offset];
  const { rows } = await db.query(
    `
    SELECT
      dd.document_id, ${currentDocumentSql},
      dd.driver_id,
      du.full_name AS driver_name,
      du.phone AS driver_phone,
      dd.vehicle_id,
      v.plate_number,
      dd.document_type,
      dd.document_number,
      dd.file_url,
      dd.verification_status,
      dd.rejection_reason,
      dd.verified_by,
      vu.full_name AS verifier_name,
      dd.verified_at,
      dd.expiry_date::text AS expiry_date,
      dd.created_at,
      dd.updated_at
    FROM driver_documents dd
    JOIN users du ON du.user_id = dd.driver_id
    LEFT JOIN vehicles v ON v.vehicle_id = dd.vehicle_id
    LEFT JOIN users vu ON vu.user_id = dd.verified_by
    ${whereClause}
    ORDER BY dd.created_at DESC, dd.document_id DESC
    LIMIT $${listParams.length - 1} OFFSET $${listParams.length}
    `,
    listParams
  );

  const items = rows.map((row) => ({
    ...formatDocumentRow(row),
    driver_name: row.driver_name,
    driver_phone: row.driver_phone
  }));

  return {
    items,
    total,
    page: safePage,
    limit: safeLimit
  };
};

/**
 * مراجعة وثيقة سائق (اعتماد أو رفض مع سبب الرفض) وتوثيقها في admin_audit_logs
 */
const reviewDriverDocument = async (
  adminId,
  documentId,
  { verification_status: verificationStatus, rejection_reason: rejectionReason = null },
  req = null
) => {
  const numericAdminId = Number(adminId);
  const numericDocId = Number(documentId);
  const nextStatus = verificationStatus.trim();
  const cleanRejectionReason =
    nextStatus === DOCUMENT_STATUS.REJECTED ? String(rejectionReason).trim() : null;

  const result = await db.withTransaction(async (client) => {
    // Match the upload lock before checking for a more recent version.
    await client.query(
      'SELECT user_id FROM drivers WHERE user_id = (SELECT driver_id FROM driver_documents WHERE document_id = $1) FOR UPDATE',
      [numericDocId]
    );
    const { rows: existing } = await client.query(
      `
      SELECT dd.document_id, dd.driver_id, dd.document_type, dd.verification_status,
             dd.rejection_reason, ${currentDocumentSql}
      FROM driver_documents dd
      WHERE dd.document_id = $1
      FOR UPDATE
      `,
      [numericDocId]
    );

    if (existing.length === 0) {
      throw new AppError('الوثيقة المطلوبة غير موجودة', 404, 'DOCUMENT_NOT_FOUND');
    }

    const oldDoc = existing[0];
    if (!oldDoc.is_current) {
      throw new AppError('توجد نسخة أحدث من الوثيقة. افتح النسخة الحالية للمراجعة.', 409, 'DOCUMENT_SUPERSEDED');
    }
    let notification = null;

    // Check under the row lock so a repeated decision keeps the original reviewer and audit entry.
    if (oldDoc.verification_status !== nextStatus || oldDoc.rejection_reason !== cleanRejectionReason) {
      await client.query(
        `
        UPDATE driver_documents
        SET verification_status = $1,
            rejection_reason = $2,
            verified_by = $3,
            verified_at = now()
        WHERE document_id = $4
        `,
        [nextStatus, cleanRejectionReason, numericAdminId, numericDocId]
      );

      await logAdminAction(
        {
          adminId: numericAdminId,
          actionType: 'REVIEW_DRIVER_DOCUMENT',
          targetTable: 'driver_documents',
          targetId: numericDocId,
          oldData: {
            verification_status: oldDoc.verification_status,
            rejection_reason: oldDoc.rejection_reason
          },
          newData: {
            driver_id: Number(oldDoc.driver_id),
            document_type: oldDoc.document_type,
            verification_status: nextStatus,
            rejection_reason: cleanRejectionReason
          },
          req
        },
        client
      );
      notification = await onboardingNotification(client, Number(oldDoc.driver_id),
        'قرار مراجعة الوثيقة',
        nextStatus === DOCUMENT_STATUS.APPROVED
          ? 'تم اعتماد وثيقتك.'
          : `تم رفض وثيقتك. السبب: ${cleanRejectionReason}`,
        { action: 'document_reviewed', document_id: numericDocId, verification_status: nextStatus });
    }

    const { rows: fullRows } = await client.query(
      `
      SELECT
        dd.document_id, ${currentDocumentSql},
        dd.driver_id,
        dd.vehicle_id,
        v.plate_number,
        dd.document_type,
        dd.document_number,
        dd.file_url,
        dd.verification_status,
        dd.rejection_reason,
        dd.verified_by,
        vu.full_name AS verifier_name,
        dd.verified_at,
        dd.expiry_date::text AS expiry_date,
        dd.created_at,
        dd.updated_at
      FROM driver_documents dd
      LEFT JOIN vehicles v ON v.vehicle_id = dd.vehicle_id
      LEFT JOIN users vu ON vu.user_id = dd.verified_by
      WHERE dd.document_id = $1
      `,
      [numericDocId]
    );

    return { document: formatDocumentRow(fullRows[0]), notification };
  });
  emitOnboarding(result.notification);
  return result.document;
};

/**
 * استعراض جميع المركبات للإدارة مع الفلترة
 */
const listAllVehicles = async ({
  page = 1,
  limit = 20,
  status = null,
  category_code: categoryCode = null,
  driver_id: driverId = null,
  search = null
} = {}) => {
  const safePage = Math.max(1, Number.parseInt(page, 10) || 1);
  const safeLimit = Math.min(100, Math.max(1, Number.parseInt(limit, 10) || 20));
  const offset = (safePage - 1) * safeLimit;

  const conditions = [];
  const params = [];

  if (typeof status === 'string' && status.trim() !== '') {
    params.push(status.trim());
    conditions.push(`v.status = $${params.length}`);
  }

  if (typeof categoryCode === 'string' && categoryCode.trim() !== '') {
    params.push(categoryCode.trim().toLowerCase());
    conditions.push(`vc.category_code = $${params.length}`);
  }

  if (driverId !== null && driverId !== undefined && String(driverId).trim() !== '') {
    params.push(Number(driverId));
    conditions.push(`v.driver_id = $${params.length}`);
  }

  if (typeof search === 'string' && search.trim() !== '') {
    params.push(`%${search.trim()}%`);
    conditions.push(
      `(v.plate_number ILIKE $${params.length} OR v.make ILIKE $${params.length} OR v.model ILIKE $${params.length} OR du.full_name ILIKE $${params.length})`
    );
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

  const countResult = await db.query(
    `
    SELECT COUNT(*)::int AS total
    FROM vehicles v
    JOIN vehicle_categories vc ON vc.category_id = v.category_id
    JOIN users du ON du.user_id = v.driver_id
    ${whereClause}
    `,
    params
  );
  const total = countResult.rows[0]?.total || 0;

  const listParams = [...params, safeLimit, offset];
  const { rows } = await db.query(
    `
    SELECT
      v.vehicle_id,
      v.driver_id,
      du.full_name AS driver_name,
      du.phone AS driver_phone,
      v.category_id,
      vc.category_code,
      vc.category_name,
      v.plate_number,
      v.make,
      v.model,
      v.manufacture_year,
      v.color,
      v.capacity,
      v.status,
      v.created_at,
      v.updated_at
    FROM vehicles v
    JOIN vehicle_categories vc ON vc.category_id = v.category_id
    JOIN users du ON du.user_id = v.driver_id
    ${whereClause}
    ORDER BY v.vehicle_id DESC
    LIMIT $${listParams.length - 1} OFFSET $${listParams.length}
    `,
    listParams
  );

  const items = rows.map((row) => ({
    ...formatVehicleRow(row),
    driver_name: row.driver_name,
    driver_phone: row.driver_phone
  }));

  return {
    items,
    total,
    page: safePage,
    limit: safeLimit
  };
};

/**
 * تحديث حالة المركبة من الإدارة (active / inactive / under_maintenance / suspended) مع توثيقها في admin_audit_logs
 */
const updateVehicleStatus = async (adminId, vehicleId, { status }, req = null) => {
  const numericAdminId = Number(adminId);
  const numericVehicleId = Number(vehicleId);
  const nextStatus = status.trim();

  const result = await db.withTransaction(async (client) => {
    const { rows: existing } = await client.query(
      'SELECT vehicle_id, driver_id, status FROM vehicles WHERE vehicle_id = $1 FOR UPDATE',
      [numericVehicleId]
    );

    if (existing.length === 0) {
      throw new AppError('المركبة غير موجودة', 404, 'VEHICLE_NOT_FOUND');
    }

    const oldVehicle = existing[0];
    const ownerDriverId = Number(oldVehicle.driver_id);

    if (nextStatus !== VEHICLE_STATUS.ACTIVE) {
      const { rows: activeRideCheck } = await client.query(
        `
        SELECT EXISTS (
          SELECT 1 FROM rides
          WHERE vehicle_id = $1
            AND ride_status IN ('accepted', 'arriving', 'in_progress')
        ) AS in_active_ride
        `,
        [numericVehicleId]
      );

      if (activeRideCheck[0]?.in_active_ride) {
        throw new AppError(
          'لا يمكن إيقاف المركبة أثناء استخدامها في رحلة نشطة حالياً',
          422,
          'VEHICLE_IN_ACTIVE_RIDE'
        );
      }
    }

    if (oldVehicle.status !== nextStatus) {
      await client.query('UPDATE vehicles SET status = $1 WHERE vehicle_id = $2', [
        nextStatus,
        numericVehicleId
      ]);

      // إذا لم يعد لدى السائق أي مركبة نشطة وكان في حالة online نحوله تلقائياً إلى offline
      if (nextStatus !== VEHICLE_STATUS.ACTIVE) {
        const { rows: remainingActive } = await client.query(
          'SELECT EXISTS (SELECT 1 FROM vehicles WHERE driver_id = $1 AND status = $2) AS has_active',
          [ownerDriverId, VEHICLE_STATUS.ACTIVE]
        );

        if (!remainingActive[0]?.has_active) {
          await client.query(
            `
            UPDATE drivers
            SET availability_status = $1
            WHERE user_id = $2 AND availability_status = $3
            `,
            [DRIVER_AVAILABILITY.OFFLINE, ownerDriverId, DRIVER_AVAILABILITY.ONLINE]
          );
        }
      }

      await logAdminAction(
        {
          adminId: numericAdminId,
          actionType: 'UPDATE_VEHICLE_STATUS',
          targetTable: 'vehicles',
          targetId: numericVehicleId,
          oldData: { status: oldVehicle.status },
          newData: { driver_id: ownerDriverId, status: nextStatus },
          req
        },
        client
      );
    }

    const { rows: fullRows } = await client.query(
      `
      SELECT v.*, vc.category_code, vc.category_name
      FROM vehicles v
      JOIN vehicle_categories vc ON vc.category_id = v.category_id
      WHERE v.vehicle_id = $1
      `,
      [numericVehicleId]
    );

    const notification = oldVehicle.status !== nextStatus
      ? await onboardingNotification(client, ownerDriverId, 'تحديث حالة المركبة',
          nextStatus === VEHICLE_STATUS.ACTIVE ? 'تم تفعيل مركبتك من الإدارة.' : 'تغيرت حالة مركبتك. راجع قائمة المركبات.',
          { action: 'vehicle_status_changed', vehicle_id: numericVehicleId, status: nextStatus })
      : null;
    return { vehicle: formatVehicleRow(fullRows[0]), notification };
  });
  emitOnboarding(result.notification);
  return result.vehicle;
};

const updateVehicleAsAdmin = async (adminId, vehicleId, payload, req = null) => {
  return db.withTransaction(async client => {
    const { rows: found } = await client.query('SELECT * FROM vehicles WHERE vehicle_id = $1 FOR UPDATE', [Number(vehicleId)]);
    if (!found.length) throw new AppError('المركبة غير موجودة', 404, 'VEHICLE_NOT_FOUND');
    const old = found[0];
    const changes = [];
    const values = [];
    const changeCategory = payload.category_id !== undefined || payload.category_code !== undefined;
    const category = await resolveVehicleCategoryId(client, changeCategory ? payload : old);
    validateVehicleCapacity(payload.capacity ?? old.capacity, category);
    if (changeCategory) {
      values.push(category.category_id);
      changes.push(`category_id = $${values.length}`);
    }
    for (const field of ['plate_number', 'make', 'model', 'manufacture_year', 'color', 'capacity']) {
      if (payload[field] === undefined) continue;
      values.push(['capacity', 'manufacture_year'].includes(field) ? Number(payload[field]) : payload[field].trim());
      changes.push(`${field} = $${values.length}`);
    }
    values.push(Number(vehicleId));
    await client.query(`UPDATE vehicles SET ${changes.join(', ')}, updated_at = now() WHERE vehicle_id = $${values.length}`, values);
    const { rows } = await client.query(`SELECT v.*, vc.category_code, vc.category_name
      FROM vehicles v JOIN vehicle_categories vc ON vc.category_id = v.category_id WHERE v.vehicle_id = $1`, [Number(vehicleId)]);
    const updated = formatVehicleRow(rows[0]);
    await logAdminAction({ adminId, actionType: 'UPDATE_VEHICLE_DETAILS', targetTable: 'vehicles',
      targetId: vehicleId, oldData: old, newData: updated, req }, client);
    return updated;
  });
};

module.exports = {
  getMyDriverProfile,
  updateMyDriverProfile,
  listMyVehicles,
  addMyVehicle,
  updateMyVehicle,
  listMyDocuments,
  uploadDriverDocument,
  getDocumentAttachment,
  updateMyAvailability,
  updateMyLocation,
  listLiveLocations,
  listDrivers,
  getDriverById,
  updateDriverApprovalStatus,
  listDriverDocuments,
  reviewDriverDocument,
  listAllVehicles,
  updateVehicleStatus,
  updateVehicleAsAdmin
};
