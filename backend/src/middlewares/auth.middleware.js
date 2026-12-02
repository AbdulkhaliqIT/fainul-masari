const db = require('../config/db');
const AppError = require('../utils/AppError');
const asyncHandler = require('../utils/asyncHandler');
const { verifyAccessToken } = require('../utils/jwt');
const { ACCOUNT_STATUS } = require('../constants/enums');

/**
 * استخراج Bearer Token من ترويسة Authorization
 * @param {import('express').Request} req
 * @returns {string | null}
 */
const extractBearerToken = (req) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || typeof authHeader !== 'string') {
    return null;
  }

  const parts = authHeader.trim().split(/\s+/);
  if (parts.length !== 2 || parts[0].toLowerCase() !== 'bearer' || !parts[1]) {
    return null;
  }

  return parts[1];
};

/**
 * وسيط المصادقة الأساسي:
 * 1. التحقق من صحة Bearer Access Token
 * 2. التأكد من وجود المستخدم وحالة حسابه ('active') في PostgreSQL
 * 3. جلب أدوار المستخدم وصلاحياته الفعلية من vw_user_permissions
 */
const authenticate = asyncHandler(async (req, res, next) => {
  const token = extractBearerToken(req);
  if (!token) {
    throw new AppError('يرجى تسجيل الدخول للمتابعة (رمز الدخول مفقود)', 401, 'UNAUTHORIZED');
  }

  const decoded = verifyAccessToken(token);

  const { rows } = await db.query(
    `
    SELECT
      u.user_id,
      u.full_name,
      u.phone,
      u.email,
      u.status,
      u.avatar_url,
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
    WHERE u.user_id = $1
    `,
    [decoded.sub]
  );

  if (rows.length === 0) {
    throw new AppError('المستخدم المرتبط بالجلسة غير موجود', 401, 'UNAUTHORIZED');
  }

  const user = rows[0];
  if (user.status !== ACCOUNT_STATUS.ACTIVE) {
    throw new AppError(
      `حسابك غير نشط حالياً (الحالة: ${user.status})، يرجى التواصل مع الإدارة`,
      403,
      'ACCOUNT_NOT_ACTIVE'
    );
  }

  req.user = {
    userId: Number(user.user_id),
    fullName: user.full_name,
    phone: user.phone,
    email: user.email,
    status: user.status,
    avatarUrl: user.avatar_url,
    roles: user.roles || [],
    permissions: user.permissions || [],
    tokenJti: decoded.jti,
    tokenExp: decoded.exp
  };

  next();
});

/**
 * وسيط التفويض حسب الأدوار (يسمح بالمرور إذا امتلك المستخدم أحد الأدوار المحددة)
 * @param {...string} allowedRoles
 */
const authorizeRoles = (...allowedRoles) =>
  asyncHandler(async (req, res, next) => {
    if (!req.user) {
      throw new AppError('يرجى تسجيل الدخول للمتابعة', 401, 'UNAUTHORIZED');
    }

    if (allowedRoles.length === 0) {
      return next();
    }

    const hasInContext = allowedRoles.some((role) => req.user.roles.includes(role));
    if (!hasInContext) {
      throw new AppError(
        'غير مصرح لك بالوصول إلى هذا المورد (الدور غير مطابق)',
        403,
        'FORBIDDEN_ROLE'
      );
    }

    // التحقق عبر دالة قاعدة البيانات fn_user_has_role كمصدر حقيقة مركزي
    const { rows } = await db.query(
      'SELECT EXISTS (SELECT 1 FROM UNNEST($2::text[]) AS r WHERE fn_user_has_role($1, r)) AS allowed',
      [req.user.userId, allowedRoles]
    );

    if (!rows[0]?.allowed) {
      throw new AppError(
        'غير مصرح لك بالوصول إلى هذا المورد (الدور غير مطابق)',
        403,
        'FORBIDDEN_ROLE'
      );
    }

    return next();
  });

/**
 * وسيط التفويض الدقيق حسب الصلاحيات (يتحقق من امتلاك كافة الصلاحيات الممررة عبر vw_user_permissions و fn_user_has_permission)
 * @param {...string} requiredPermissions
 */
const requirePermission = (...requiredPermissions) =>
  asyncHandler(async (req, res, next) => {
    if (!req.user) {
      throw new AppError('يرجى تسجيل الدخول للمتابعة', 401, 'UNAUTHORIZED');
    }

    if (requiredPermissions.length === 0) {
      return next();
    }

    const hasAllInView = requiredPermissions.every((perm) =>
      req.user.permissions.includes(perm)
    );
    if (!hasAllInView) {
      throw new AppError(
        'لا تملك الصلاحية اللازمة لتنفيذ هذه العملية',
        403,
        'INSUFFICIENT_PERMISSIONS'
      );
    }

    // التحقق اللحظي عبر دالة PostgreSQL fn_user_has_permission
    const { rows } = await db.query(
      'SELECT BOOL_AND(fn_user_has_permission($1, perm)) AS allowed FROM UNNEST($2::text[]) AS perm',
      [req.user.userId, requiredPermissions]
    );

    if (!rows[0]?.allowed) {
      throw new AppError(
        'لا تملك الصلاحية اللازمة لتنفيذ هذه العملية',
        403,
        'INSUFFICIENT_PERMISSIONS'
      );
    }

    return next();
  });

module.exports = {
  authenticate,
  authorizeRoles,
  requirePermission
};

