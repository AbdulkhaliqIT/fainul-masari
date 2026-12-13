const db = require('../config/db');
const AppError = require('../utils/AppError');
const { hashPassword } = require('../utils/password');
const { revokeSession } = require('../utils/jwt');
const { ACCOUNT_STATUS } = require('../constants/enums');
const { ROLES } = require('../constants/permissions');
const { getUserAuthProfileById, rethrowDuplicateConstraint } = require('./auth.service');
const { logAdminAction } = require('./audit.service');

/**
 * تحديث الملف الشخصي للمستخدم الحالي (بيانات الحساب الأساسية + جهة الطوارئ إن كان راكباً)
 */
const updateMyProfile = async (userId, payload) => {
  return db.withTransaction(async (client) => {
    const { rows: userRows } = await client.query(
      `
      SELECT u.user_id, (p.user_id IS NOT NULL) AS has_passenger
      FROM users u
      LEFT JOIN passengers p ON p.user_id = u.user_id
      WHERE u.user_id = $1
      FOR UPDATE OF u
      `,
      [userId]
    );

    if (userRows.length === 0) {
      throw new AppError('المستخدم غير موجود', 404, 'NOT_FOUND');
    }

    const { has_passenger: hasPassenger } = userRows[0];

    const userSetClauses = [];
    const userParams = [];

    if (Object.prototype.hasOwnProperty.call(payload, 'full_name')) {
      userParams.push(payload.full_name.trim());
      userSetClauses.push(`full_name = $${userParams.length}`);
    }

    if (Object.prototype.hasOwnProperty.call(payload, 'avatar_url')) {
      const cleanAvatar =
        payload.avatar_url === null || payload.avatar_url.trim() === ''
          ? null
          : payload.avatar_url.trim();
      userParams.push(cleanAvatar);
      userSetClauses.push(`avatar_url = $${userParams.length}`);
    }

    if (userSetClauses.length > 0) {
      userParams.push(userId);
      await client.query(
        `UPDATE users SET ${userSetClauses.join(', ')} WHERE user_id = $${userParams.length}`,
        userParams
      );
    }

    const hasEmergencyName = Object.prototype.hasOwnProperty.call(
      payload,
      'emergency_contact_name'
    );
    const hasEmergencyPhone = Object.prototype.hasOwnProperty.call(
      payload,
      'emergency_contact_phone'
    );

    if (hasEmergencyName || hasEmergencyPhone) {
      if (!hasPassenger) {
        throw new AppError(
          'حقول جهة الاتصال للطوارئ متاحة لحسابات الركاب فقط',
          400,
          'EMERGENCY_CONTACT_PASSENGER_ONLY'
        );
      }

      const passengerSetClauses = [];
      const passengerParams = [];

      if (hasEmergencyName) {
        const cleanName =
          payload.emergency_contact_name === null ||
          String(payload.emergency_contact_name).trim() === ''
            ? null
            : String(payload.emergency_contact_name).trim();
        passengerParams.push(cleanName);
        passengerSetClauses.push(`emergency_contact_name = $${passengerParams.length}`);
      }

      if (hasEmergencyPhone) {
        const cleanPhone =
          payload.emergency_contact_phone === null ||
          String(payload.emergency_contact_phone).trim() === ''
            ? null
            : String(payload.emergency_contact_phone).trim();
        passengerParams.push(cleanPhone);
        passengerSetClauses.push(`emergency_contact_phone = $${passengerParams.length}`);
      }

      passengerParams.push(userId);
      await client.query(
        `UPDATE passengers SET ${passengerSetClauses.join(', ')} WHERE user_id = $${passengerParams.length}`,
        passengerParams
      );
    }

    return getUserAuthProfileById(userId, client);
  });
};

/**
 * جلب قائمة المستخدمين مع الفلترة والتقسيم إلى صفحات (متوافق مع الاستعلام #3 في queries.sql)
 */
const listUsers = async ({
  page = 1,
  limit = 20,
  role = null,
  status = null,
  search = null
} = {}) => {
  const safePage = Math.max(1, Number.parseInt(page, 10) || 1);
  const safeLimit = Math.min(100, Math.max(1, Number.parseInt(limit, 10) || 20));
  const offset = (safePage - 1) * safeLimit;

  const conditions = [];
  const params = [];

  if (typeof status === 'string' && status.trim() !== '') {
    params.push(status.trim());
    conditions.push(`u.status = $${params.length}`);
  }

  if (typeof role === 'string' && role.trim() !== '') {
    params.push(role.trim());
    conditions.push(
      `EXISTS (
        SELECT 1
        FROM user_roles ur_f
        JOIN roles r_f ON r_f.role_id = ur_f.role_id
        WHERE ur_f.user_id = u.user_id AND r_f.role_code = $${params.length}
      )`
    );
  }

  if (typeof search === 'string' && search.trim() !== '') {
    params.push(`%${search.trim()}%`);
    conditions.push(
      `(u.full_name ILIKE $${params.length} OR u.email ILIKE $${params.length} OR u.phone ILIKE $${params.length})`
    );
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

  const countResult = await db.query(
    `SELECT COUNT(*)::int AS total FROM users u ${whereClause}`,
    params
  );
  const total = countResult.rows[0]?.total || 0;

  const listParams = [...params, safeLimit, offset];
  const { rows } = await db.query(
    `
    SELECT
      u.user_id,
      u.full_name,
      u.phone,
      u.email,
      u.status,
      u.avatar_url,
      u.last_login_at,
      u.created_at,
      COALESCE(
        ARRAY_AGG(r.role_code ORDER BY r.role_code) FILTER (WHERE r.role_code IS NOT NULL),
        '{}'
      ) AS roles,
      p.loyalty_points_balance,
      p.total_completed_rides AS passenger_trips,
      d.approval_status AS driver_approval,
      d.availability_status AS driver_availability,
      d.rating_avg AS driver_rating
    FROM users u
    LEFT JOIN user_roles ur ON u.user_id = ur.user_id
    LEFT JOIN roles r       ON r.role_id = ur.role_id
    LEFT JOIN passengers p  ON u.user_id = p.user_id
    LEFT JOIN drivers d     ON u.user_id = d.user_id
    ${whereClause}
    GROUP BY u.user_id, p.loyalty_points_balance, p.total_completed_rides,
             d.approval_status, d.availability_status, d.rating_avg
    ORDER BY u.user_id DESC
    LIMIT $${listParams.length - 1} OFFSET $${listParams.length}
    `,
    listParams
  );

  const items = rows.map((row) => ({
    user_id: Number(row.user_id),
    full_name: row.full_name,
    phone: row.phone,
    email: row.email,
    status: row.status,
    avatar_url: row.avatar_url,
    last_login_at: row.last_login_at,
    created_at: row.created_at,
    roles: row.roles || [],
    loyalty_points_balance:
      row.loyalty_points_balance !== null ? Number(row.loyalty_points_balance) : null,
    passenger_trips: row.passenger_trips !== null ? Number(row.passenger_trips) : null,
    driver_approval: row.driver_approval,
    driver_availability: row.driver_availability,
    driver_rating: row.driver_rating !== null ? Number(row.driver_rating) : null
  }));

  return {
    items,
    total,
    page: safePage,
    limit: safeLimit
  };
};

/**
 * جلب تفاصيل مستخدم محدد بالمعرف
 */
const getUserById = async (userId) => {
  return getUserAuthProfileById(userId);
};

/**
 * إنشاء مستخدم أو موظف إداري من لوحة الإدارة داخل معاملة ذرية مع توثيق العملية في admin_audit_logs
 */
const createAdminUser = async (adminId, payload, req = null) => {
  const {
    full_name: fullName,
    phone,
    email,
    password,
    role_code: roleCode,
    status = ACCOUNT_STATUS.ACTIVE,
    emergency_contact_name: emergencyContactName = null,
    emergency_contact_phone: emergencyContactPhone = null
  } = payload;

  try {
    return await db.withTransaction(async (client) => {
      const { rows: roleRows } = await client.query(
        'SELECT role_id FROM roles WHERE role_code = $1',
        [roleCode.trim()]
      );

      if (roleRows.length === 0) {
        throw new AppError(`الدور "${roleCode}" غير موجود في النظام`, 404, 'ROLE_NOT_FOUND');
      }

      const passwordHash = await hashPassword(password);
      const cleanStatus = status.trim();
      const cleanName = fullName.trim();
      const cleanPhone = phone.trim();
      const cleanEmail = email.trim();

      const { rows: insertedUsers } = await client.query(
        `
        INSERT INTO users (full_name, phone, email, password_hash, status)
        VALUES ($1, $2, $3, $4, $5)
        RETURNING user_id
        `,
        [cleanName, cleanPhone, cleanEmail, passwordHash, cleanStatus]
      );

      const newUserId = Number(insertedUsers[0].user_id);

      await client.query(
        `
        INSERT INTO user_roles (user_id, role_id, assigned_by)
        VALUES ($1, $2, $3)
        `,
        [newUserId, roleRows[0].role_id, adminId]
      );

      if (roleCode.trim() === ROLES.PASSENGER) {
        const cleanEmergencyName = emergencyContactName ? emergencyContactName.trim() : null;
        const cleanEmergencyPhone =
          emergencyContactPhone && String(emergencyContactPhone).trim() !== ''
            ? String(emergencyContactPhone).trim()
            : null;

        await client.query(
          `
          INSERT INTO passengers (user_id, emergency_contact_name, emergency_contact_phone)
          VALUES ($1, $2, $3)
          `,
          [newUserId, cleanEmergencyName, cleanEmergencyPhone]
        );
      }

      await logAdminAction(
        {
          adminId,
          actionType: 'CREATE_USER',
          targetTable: 'users',
          targetId: newUserId,
          oldData: null,
          newData: {
            user_id: newUserId,
            full_name: cleanName,
            phone: cleanPhone,
            email: cleanEmail,
            status: cleanStatus,
            role_code: roleCode.trim()
          },
          req
        },
        client
      );

      return getUserAuthProfileById(newUserId, client);
    });
  } catch (error) {
    rethrowDuplicateConstraint(error);
  }
};

/**
 * تحديث حالة حساب مستخدم (تعليق / تفعيل / حظر) مع تسجيل العملية في سجل التدقيق وإبطال الجلسات عند عدم التفعيل
 */
const updateUserStatus = async (adminId, targetUserId, { status }, req = null) => {
  const numericAdminId = Number(adminId);
  const numericTargetId = Number(targetUserId);

  if (numericAdminId === numericTargetId) {
    throw new AppError(
      'لا يمكنك تعديل حالة حسابك الشخصي من لوحة الإدارة',
      400,
      'SELF_STATUS_CHANGE_FORBIDDEN'
    );
  }

  const nextStatus = status.trim();

  const updatedProfile = await db.withTransaction(async (client) => {
    const { rows } = await client.query(
      'SELECT user_id, status FROM users WHERE user_id = $1 FOR UPDATE',
      [numericTargetId]
    );

    if (rows.length === 0) {
      throw new AppError('المستخدم غير موجود', 404, 'NOT_FOUND');
    }

    const oldStatus = rows[0].status;

    await client.query('UPDATE users SET status = $1 WHERE user_id = $2', [
      nextStatus,
      numericTargetId
    ]);

    await logAdminAction(
      {
        adminId: numericAdminId,
        actionType: 'UPDATE_USER_STATUS',
        targetTable: 'users',
        targetId: numericTargetId,
        oldData: { status: oldStatus },
        newData: { status: nextStatus },
        req
      },
      client
    );

    return getUserAuthProfileById(numericTargetId, client);
  });

  if (nextStatus !== ACCOUNT_STATUS.ACTIVE) {
    revokeSession({ userId: numericTargetId, revokeAllForUser: true });
  }

  return updatedProfile;
};

/**
 * جلب كافة الأدوار الـ 7 مع الصلاحيات المرتبطة بكل دور بالإضافة إلى قائمة الصلاحيات الـ 41
 */
const listRolesAndPermissions = async () => {
  const [rolesRes, permissionsRes] = await Promise.all([
    db.query(
      `
      SELECT
        r.role_id,
        r.role_code,
        r.role_name,
        r.description,
        r.is_system,
        r.created_at,
        COALESCE(
          ARRAY_AGG(p.permission_key ORDER BY p.permission_key)
          FILTER (WHERE p.permission_key IS NOT NULL),
          '{}'
        ) AS permissions
      FROM roles r
      LEFT JOIN role_permissions rp ON rp.role_id = r.role_id
      LEFT JOIN permissions p       ON p.permission_id = rp.permission_id
      GROUP BY r.role_id
      ORDER BY r.role_id ASC
      `
    ),
    db.query(
      `
      SELECT
        permission_id,
        permission_key,
        permission_name,
        module,
        scope,
        description
      FROM permissions
      ORDER BY permission_id ASC
      `
    )
  ]);

  return {
    roles: rolesRes.rows.map((row) => ({
      role_id: Number(row.role_id),
      role_code: row.role_code,
      role_name: row.role_name,
      description: row.description,
      is_system: row.is_system,
      created_at: row.created_at,
      permissions: row.permissions || []
    })),
    permissions: permissionsRes.rows.map((row) => ({
      permission_id: Number(row.permission_id),
      permission_key: row.permission_key,
      permission_name: row.permission_name,
      module: row.module,
      scope: row.scope,
      description: row.description
    }))
  };
};

/**
 * تحديث أدوار المستخدم مع ضمان التوافق مع مشغل fn_check_user_profile وتوثيق التغيير في admin_audit_logs
 */
const updateUserRoles = async (adminId, targetUserId, { role_codes: roleCodes }, req = null) => {
  const numericAdminId = Number(adminId);
  const numericTargetId = Number(targetUserId);
  const uniqueRoles = [...new Set(roleCodes.map((r) => r.trim()))].sort();

  const updatedProfile = await db.withTransaction(async (client) => {
    const { rows: targetRows } = await client.query(
      `
      SELECT
        u.user_id,
        (p.user_id IS NOT NULL) AS has_passenger,
        (d.user_id IS NOT NULL) AS has_driver
      FROM users u
      LEFT JOIN passengers p ON p.user_id = u.user_id
      LEFT JOIN drivers d ON d.user_id = u.user_id
      WHERE u.user_id = $1
      FOR UPDATE OF u
      `,
      [numericTargetId]
    );

    if (targetRows.length === 0) {
      throw new AppError('المستخدم غير موجود', 404, 'NOT_FOUND');
    }

    const { has_passenger: hasPassenger, has_driver: hasDriver } = targetRows[0];

    const wantsPassenger = uniqueRoles.includes(ROLES.PASSENGER);
    const wantsDriver = uniqueRoles.includes(ROLES.DRIVER);

    if (wantsDriver && !hasDriver) {
      throw new AppError(
        'لا يمكن إسناد دور السائق لمستخدم لا يمتلك ملف سائق وبيانات رخصة في النظام',
        422,
        'ROLE_PROFILE_CONFLICT'
      );
    }

    if (!wantsDriver && hasDriver) {
      throw new AppError(
        'لا يمكن سحب دور السائق من مستخدم يمتلك ملف سائق مسجلاً في النظام',
        422,
        'ROLE_PROFILE_CONFLICT'
      );
    }

    if (!wantsPassenger && hasPassenger) {
      throw new AppError(
        'لا يمكن سحب دور الراكب من مستخدم يمتلك ملف راكب مسجلاً في النظام',
        422,
        'ROLE_PROFILE_CONFLICT'
      );
    }

    const { rows: currentRolesRows } = await client.query(
      `
      SELECT r.role_id, r.role_code
      FROM user_roles ur
      JOIN roles r ON r.role_id = ur.role_id
      WHERE ur.user_id = $1
      ORDER BY r.role_code ASC
      `,
      [numericTargetId]
    );
    const oldRoles = currentRolesRows.map((row) => row.role_code);

    const { rows: targetRoleRows } = await client.query(
      'SELECT role_id, role_code FROM roles WHERE role_code = ANY($1::varchar[])',
      [uniqueRoles]
    );

    if (targetRoleRows.length !== uniqueRoles.length) {
      throw new AppError('أحد الأدوار المطلوبة غير موجود في النظام', 404, 'ROLE_NOT_FOUND');
    }

    const targetRoleIds = targetRoleRows.map((row) => row.role_id);

    await client.query(
      `
      DELETE FROM user_roles
      WHERE user_id = $1
        AND role_id <> ALL($2::bigint[])
      `,
      [numericTargetId, targetRoleIds]
    );

    await client.query(
      `
      INSERT INTO user_roles (user_id, role_id, assigned_by)
      SELECT $1, rid, $2
      FROM UNNEST($3::bigint[]) AS rid
      ON CONFLICT (user_id, role_id) DO NOTHING
      `,
      [numericTargetId, numericAdminId, targetRoleIds]
    );

    if (wantsPassenger && !hasPassenger) {
      await client.query('INSERT INTO passengers (user_id) VALUES ($1)', [numericTargetId]);
    }

    await logAdminAction(
      {
        adminId: numericAdminId,
        actionType: 'UPDATE_USER_ROLES',
        targetTable: 'user_roles',
        targetId: numericTargetId,
        oldData: { roles: oldRoles },
        newData: { roles: uniqueRoles },
        req
      },
      client
    );

    return getUserAuthProfileById(numericTargetId, client);
  });

  return updatedProfile;
};

module.exports = {
  updateMyProfile,
  listUsers,
  getUserById,
  createAdminUser,
  updateUserStatus,
  listRolesAndPermissions,
  updateUserRoles
};

