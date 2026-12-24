const db = require('../config/db');
const AppError = require('../utils/AppError');
const { hashPassword, verifyPassword } = require('../utils/password');
const { generateTokenPair, consumeRefreshToken, revokeSession } = require('../utils/jwt');
const { ACCOUNT_STATUS, DRIVER_APPROVAL, DRIVER_AVAILABILITY } = require('../constants/enums');
const { ROLES } = require('../constants/permissions');

const DUPLICATE_CONSTRAINT_MESSAGES = {
  users_phone_key: 'رقم الهاتف مسجل مسبقاً في النظام',
  ux_users_email_lower: 'البريد الإلكتروني مسجل مسبقاً في النظام',
  drivers_license_number_key: 'رقم رخصة القيادة مسجل مسبقاً في النظام',
  vehicles_plate_number_key: 'رقم لوحة المركبة مسجل مسبقاً في النظام'
};

const rethrowDuplicateConstraint = (error) => {
  if (error?.code === '23505') {
    const message =
      DUPLICATE_CONSTRAINT_MESSAGES[error.constraint] ||
      'البيانات المدخلة مسجلة مسبقاً في النظام';
    throw new AppError(message, 409, 'DUPLICATE_ENTRY', {
      constraint: error.constraint
    });
  }
  throw error;
};

const formatUserProfile = (row) => ({
  user_id: Number(row.user_id),
  full_name: row.full_name,
  phone: row.phone,
  email: row.email,
  status: row.status,
  avatar_url: row.avatar_url,
  email_verified_at: row.email_verified_at,
  phone_verified_at: row.phone_verified_at,
  last_login_at: row.last_login_at,
  created_at: row.created_at,
  roles: row.roles || [],
  permissions: row.permissions || [],
  passenger_profile: row.has_passenger
    ? {
        emergency_contact_name: row.emergency_contact_name,
        emergency_contact_phone: row.emergency_contact_phone,
        loyalty_points_balance: row.loyalty_points_balance,
        total_completed_rides: row.passenger_completed_rides
      }
    : null,
  driver_profile: row.has_driver
    ? {
        license_number: row.license_number,
        license_expiry: row.license_expiry,
        approval_status: row.driver_approval_status,
        availability_status: row.driver_availability_status,
        rating_avg: row.driver_rating_avg !== null ? Number(row.driver_rating_avg) : null,
        total_ratings: row.driver_total_ratings,
        total_completed_rides: row.driver_completed_rides
      }
    : null
});

/**
 * جلب الملف الشخصي الكامل للمستخدم مع أدواره وصلاحياته من vw_user_permissions
 * @param {number | string} userId
 * @param {import('pg').Pool | import('pg').PoolClient} [executor=db]
 */
const getUserAuthProfileById = async (userId, executor = db) => {
  const { rows } = await executor.query(
    `
    SELECT
      u.user_id,
      u.full_name,
      u.phone,
      u.email,
      u.status,
      u.avatar_url,
      u.email_verified_at,
      u.phone_verified_at,
      u.last_login_at,
      u.created_at,
      (p.user_id IS NOT NULL) AS has_passenger,
      p.emergency_contact_name,
      p.emergency_contact_phone,
      p.loyalty_points_balance,
      p.total_completed_rides AS passenger_completed_rides,
      (d.user_id IS NOT NULL) AS has_driver,
      d.license_number,
      d.license_expiry::text AS license_expiry,
      d.approval_status AS driver_approval_status,
      d.availability_status AS driver_availability_status,
      d.rating_avg AS driver_rating_avg,
      d.total_ratings AS driver_total_ratings,
      d.total_completed_rides AS driver_completed_rides,
      ARRAY(
        SELECT DISTINCT r.role_code
        FROM user_roles ur
        JOIN roles r ON r.role_id = ur.role_id
        WHERE ur.user_id = u.user_id
        ORDER BY r.role_code
      ) AS roles,
      ARRAY(
        SELECT DISTINCT vp.permission_key
        FROM vw_user_permissions vp
        WHERE vp.user_id = u.user_id
        ORDER BY vp.permission_key
      ) AS permissions
    FROM users u
    LEFT JOIN passengers p ON p.user_id = u.user_id
    LEFT JOIN drivers d ON d.user_id = u.user_id
    WHERE u.user_id = $1
    `,
    [userId]
  );

  if (rows.length === 0) {
    throw new AppError('المستخدم غير موجود', 404, 'NOT_FOUND');
  }

  return formatUserProfile(rows[0]);
};

/**
 * إنشاء مستخدم أساسي وإسناد دوره داخل معاملة واحدة (لتلبية المشغل المؤجل trg_fn_check_user_profile)
 */
const createUserWithRole = async (client, { fullName, phone, email, password, roleCode }) => {
  const passwordHash = await hashPassword(password);

  const userResult = await client.query(
    `
    INSERT INTO users (full_name, phone, email, password_hash, status)
    VALUES ($1, $2, $3, $4, $5)
    RETURNING user_id
    `,
    [fullName.trim(), phone.trim(), email.trim().toLowerCase(), passwordHash, ACCOUNT_STATUS.ACTIVE]
  );

  const userId = Number(userResult.rows[0].user_id);

  const roleResult = await client.query(
    `
    INSERT INTO user_roles (user_id, role_id)
    SELECT $1, role_id FROM roles WHERE role_code = $2
    RETURNING role_id
    `,
    [userId, roleCode]
  );

  if (roleResult.rowCount === 0) {
    throw new AppError(`الدور المطلوب (${roleCode}) غير موجود في النظام`, 500, 'ROLE_NOT_FOUND');
  }

  return userId;
};

/**
 * تسجيل راكب جديد (users + user_roles + passengers داخل معاملة ذرية)
 */
const registerPassenger = async ({
  full_name: fullName,
  phone,
  email,
  password,
  emergency_contact_name: emergencyContactName = null,
  emergency_contact_phone: emergencyContactPhone = null
}) => {
  let profile;
  try {
    profile = await db.withTransaction(async (client) => {
      const userId = await createUserWithRole(client, {
        fullName,
        phone,
        email,
        password,
        roleCode: ROLES.PASSENGER
      });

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
        [userId, cleanEmergencyName, cleanEmergencyPhone]
      );

      return getUserAuthProfileById(userId, client);
    });
  } catch (error) {
    rethrowDuplicateConstraint(error);
  }

  const tokens = generateTokenPair({ userId: profile.user_id, roles: profile.roles });
  return { user: profile, tokens };
};

/**
 * تسجيل سائق جديد (users + user_roles + drivers بحالة pending/offline داخل معاملة ذرية)
 */
const registerDriver = async ({
  full_name: fullName,
  phone,
  email,
  password,
  license_number: licenseNumber,
  license_expiry: licenseExpiry
}) => {
  let profile;
  try {
    profile = await db.withTransaction(async (client) => {
      const userId = await createUserWithRole(client, {
        fullName,
        phone,
        email,
        password,
        roleCode: ROLES.DRIVER
      });

      await client.query(
        `
        INSERT INTO drivers (user_id, license_number, license_expiry, approval_status, availability_status)
        VALUES ($1, $2, $3, $4, $5)
        `,
        [
          userId,
          licenseNumber.trim(),
          licenseExpiry.trim(),
          DRIVER_APPROVAL.PENDING,
          DRIVER_AVAILABILITY.OFFLINE
        ]
      );

      return getUserAuthProfileById(userId, client);
    });
  } catch (error) {
    rethrowDuplicateConstraint(error);
  }

  const tokens = generateTokenPair({ userId: profile.user_id, roles: profile.roles });
  return { user: profile, tokens };
};

/**
 * تسجيل الدخول بالبريد الإلكتروني أو رقم الهاتف مع التوافق التام مع تجزئة pgcrypto ($2a$10$)
 */
const login = async ({ identifier, password }) => {
  const cleanIdentifier = identifier.trim();

  const { rows } = await db.query(
    `
    SELECT user_id, password_hash, status
    FROM users
    WHERE phone = $1 OR LOWER(email) = LOWER($1)
    LIMIT 1
    `,
    [cleanIdentifier]
  );

  if (rows.length === 0) {
    throw new AppError('بيانات الدخول غير صحيحة', 401, 'INVALID_CREDENTIALS');
  }

  const userRow = rows[0];
  const isPasswordValid = await verifyPassword(password, userRow.password_hash);
  if (!isPasswordValid) {
    throw new AppError('بيانات الدخول غير صحيحة', 401, 'INVALID_CREDENTIALS');
  }

  if (userRow.status !== ACCOUNT_STATUS.ACTIVE) {
    throw new AppError(
      `حسابك غير نشط حالياً (الحالة: ${userRow.status})، يرجى التواصل مع الإدارة`,
      403,
      'ACCOUNT_NOT_ACTIVE'
    );
  }

  await db.query('UPDATE users SET last_login_at = now() WHERE user_id = $1', [userRow.user_id]);

  const profile = await getUserAuthProfileById(userRow.user_id);
  const tokens = generateTokenPair({ userId: profile.user_id, roles: profile.roles });

  return { user: profile, tokens };
};

/**
 * تجديد وتدوير رمز الوصول عبر رمز التحديث (Refresh Token Rotation)
 */
const refreshSession = async (refreshToken) => {
  const decoded = consumeRefreshToken(refreshToken);

  const { rows } = await db.query('SELECT status FROM users WHERE user_id = $1', [decoded.sub]);
  if (rows.length === 0) {
    throw new AppError('المستخدم غير موجود', 401, 'UNAUTHORIZED');
  }
  if (rows[0].status !== ACCOUNT_STATUS.ACTIVE) {
    throw new AppError(
      `حسابك غير نشط حالياً (الحالة: ${rows[0].status})، يرجى التواصل مع الإدارة`,
      403,
      'ACCOUNT_NOT_ACTIVE'
    );
  }

  const profile = await getUserAuthProfileById(decoded.sub);
  const tokens = generateTokenPair({ userId: profile.user_id, roles: profile.roles });

  return { user: profile, tokens };
};

/**
 * تسجيل الخروج وإبطال الجلسة الحالية
 */
const logout = async ({ userId, tokenJti, tokenExp, refreshToken = null }) => {
  revokeSession({
    refreshToken,
    accessJti: tokenJti,
    accessExp: tokenExp,
    userId
  });
  return { logged_out: true };
};

/**
 * جلب بيانات المستخدم الحالي وأدواره وصلاحياته
 */
const getMe = async (userId) => {
  return getUserAuthProfileById(userId);
};

/**
 * تغيير كلمة المرور وإبطال كافة الجلسات السابقة للمستخدم
 */
const changePassword = async (userId, { currentPassword, newPassword }) => {
  const { rows } = await db.query(
    'SELECT user_id, password_hash FROM users WHERE user_id = $1',
    [userId]
  );

  if (rows.length === 0) {
    throw new AppError('المستخدم غير موجود', 404, 'NOT_FOUND');
  }

  const isCurrentValid = await verifyPassword(currentPassword, rows[0].password_hash);
  if (!isCurrentValid) {
    throw new AppError('كلمة المرور الحالية غير صحيحة', 401, 'INVALID_CURRENT_PASSWORD');
  }

  const newHash = await hashPassword(newPassword);
  await db.query('UPDATE users SET password_hash = $1 WHERE user_id = $2', [newHash, userId]);

  revokeSession({ userId, revokeAllForUser: true });

  return { password_updated: true };
};

module.exports = {
  getUserAuthProfileById,
  rethrowDuplicateConstraint,
  registerPassenger,
  registerDriver,
  login,
  refreshSession,
  logout,
  getMe,
  changePassword
};

