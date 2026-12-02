const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const env = require('../config/env');
const AppError = require('./AppError');

/**
 * مخزن بصمات رموز التحديث النشطة (SHA-256 فقط — لا تُخزن الرموز النصية مطلقاً)
 * @type {Map<string, { userId: string, jti: string, expiresAt: number }>}
 */
const refreshTokenStore = new Map();

/**
 * سجل معرفات رموز الوصول المبطلة قبل انتهاء مدتها (مثل تسجيل الخروج)
 * @type {Map<string, number>}
 */
const revokedAccessJtis = new Map();

/**
 * عداد إصدار الجلسات لكل مستخدم لإبطال كافة التوكنات فوراً عند تغيير كلمة المرور
 * @type {Map<string, number>}
 */
const userTokenVersions = new Map();

const CLEANUP_INTERVAL_MS = 10 * 60 * 1000;
const cleanupTimer = setInterval(() => {
  const now = Date.now();
  for (const [hash, entry] of refreshTokenStore.entries()) {
    if (entry.expiresAt <= now) {
      refreshTokenStore.delete(hash);
    }
  }
  for (const [jti, expMs] of revokedAccessJtis.entries()) {
    if (expMs <= now) {
      revokedAccessJtis.delete(jti);
    }
  }
}, CLEANUP_INTERVAL_MS);
cleanupTimer.unref();

const getUserTokenVersion = (userId) => userTokenVersions.get(String(userId)) || 0;

/**
 * توليد بصمة تشفيرية SHA-256 للرمز
 * @param {string} token
 * @returns {string}
 */
const hashTokenSha256 = (token) =>
  crypto.createHash('sha256').update(String(token)).digest('hex');

/**
 * توليد زوج رموز (Access Token + Refresh Token) وتخزين بصمة Refresh Token فقط
 * @param {{ userId: number | string, roles: string[] }} payload
 */
const generateTokenPair = ({ userId, roles = [] }) => {
  const uid = String(userId);
  const ver = getUserTokenVersion(uid);
  const accessJti = crypto.randomUUID();
  const refreshJti = crypto.randomUUID();

  const accessToken = jwt.sign(
    {
      sub: uid,
      roles,
      type: 'access',
      jti: accessJti,
      ver
    },
    env.jwt.secret,
    { expiresIn: env.jwt.expiresIn }
  );

  const refreshToken = jwt.sign(
    {
      sub: uid,
      type: 'refresh',
      jti: refreshJti,
      ver
    },
    env.jwt.refreshSecret,
    { expiresIn: env.jwt.refreshExpiresIn }
  );

  const decodedRefresh = jwt.decode(refreshToken);
  const refreshExpiresAt = decodedRefresh?.exp
    ? decodedRefresh.exp * 1000
    : Date.now() + 30 * 24 * 60 * 60 * 1000;

  refreshTokenStore.set(hashTokenSha256(refreshToken), {
    userId: uid,
    jti: refreshJti,
    expiresAt: refreshExpiresAt
  });

  return {
    access_token: accessToken,
    refresh_token: refreshToken,
    token_type: 'Bearer',
    expires_in: env.jwt.expiresIn
  };
};

/**
 * التحقق من صحة رمز الوصول (Access Token) وفحص عدم إبطاله
 * @param {string} token
 */
const verifyAccessToken = (token) => {
  let decoded;
  try {
    decoded = jwt.verify(token, env.jwt.secret);
  } catch (error) {
    if (error.name === 'TokenExpiredError') {
      throw new AppError(
        'انتهت صلاحية رمز الدخول، يرجى تحديث الرمز أو إعادة تسجيل الدخول',
        401,
        'TOKEN_EXPIRED'
      );
    }
    throw new AppError('رمز الدخول غير صالح', 401, 'INVALID_TOKEN');
  }

  if (!decoded || decoded.type !== 'access' || !decoded.sub || !decoded.jti) {
    throw new AppError('رمز الدخول غير صالح', 401, 'INVALID_TOKEN');
  }

  if (revokedAccessJtis.has(decoded.jti)) {
    throw new AppError('تم إبطال الجلسة، يرجى تسجيل الدخول مجدداً', 401, 'TOKEN_REVOKED');
  }

  if (decoded.ver !== getUserTokenVersion(decoded.sub)) {
    throw new AppError('انتهت صلاحية الجلسة بعد تحديث بيانات الأمان', 401, 'TOKEN_REVOKED');
  }

  return decoded;
};

/**
 * استهلاك وتدوير رمز التحديث (Token Rotation) مع التحقق من بصمة SHA-256
 * @param {string} refreshToken
 */
const consumeRefreshToken = (refreshToken) => {
  let decoded;
  try {
    decoded = jwt.verify(refreshToken, env.jwt.refreshSecret);
  } catch (error) {
    if (error.name === 'TokenExpiredError') {
      throw new AppError(
        'انتهت صلاحية رمز التحديث، يرجى إعادة تسجيل الدخول',
        401,
        'REFRESH_TOKEN_EXPIRED'
      );
    }
    throw new AppError('رمز التحديث غير صالح', 401, 'INVALID_REFRESH_TOKEN');
  }

  if (!decoded || decoded.type !== 'refresh' || !decoded.sub || !decoded.jti) {
    throw new AppError('رمز التحديث غير صالح', 401, 'INVALID_REFRESH_TOKEN');
  }

  const tokenHash = hashTokenSha256(refreshToken);
  const storedSession = refreshTokenStore.get(tokenHash);

  if (!storedSession || storedSession.expiresAt <= Date.now()) {
    refreshTokenStore.delete(tokenHash);
    throw new AppError(
      'رمز التحديث غير صالح أو تم استخدامه أو إبطاله مسبقاً',
      401,
      'INVALID_REFRESH_TOKEN'
    );
  }

  if (decoded.ver !== getUserTokenVersion(decoded.sub)) {
    refreshTokenStore.delete(tokenHash);
    throw new AppError('تم إبطال رمز التحديث بعد تحديث بيانات الأمان', 401, 'TOKEN_REVOKED');
  }

  // حذف البصمة المستهلكة فوراً لمنع إعادة الاستخدام (Single-Use Rotation)
  refreshTokenStore.delete(tokenHash);
  return decoded;
};

/**
 * إبطال الجلسة الحالية أو جميع جلسات المستخدم
 * @param {{ refreshToken?: string, accessJti?: string, accessExp?: number, userId?: number | string, revokeAllForUser?: boolean }} [options]
 */
const revokeSession = ({
  refreshToken = null,
  accessJti = null,
  accessExp = null,
  userId = null,
  revokeAllForUser = false
} = {}) => {
  if (refreshToken) {
    refreshTokenStore.delete(hashTokenSha256(refreshToken));
  }

  if (accessJti) {
    const expMs = accessExp ? accessExp * 1000 : Date.now() + 7 * 24 * 60 * 60 * 1000;
    revokedAccessJtis.set(accessJti, expMs);
  }

  if (revokeAllForUser && userId !== null && userId !== undefined) {
    const uid = String(userId);
    userTokenVersions.set(uid, getUserTokenVersion(uid) + 1);
    for (const [hash, entry] of refreshTokenStore.entries()) {
      if (entry.userId === uid) {
        refreshTokenStore.delete(hash);
      }
    }
  }
};

module.exports = {
  hashTokenSha256,
  generateTokenPair,
  verifyAccessToken,
  consumeRefreshToken,
  revokeSession
};

