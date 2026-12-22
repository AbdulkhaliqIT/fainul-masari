const { Server } = require('socket.io');
const db = require('../config/db');
const env = require('../config/env');
const { verifyAccessToken } = require('../utils/jwt');
const { PERMISSIONS } = require('../constants/permissions');
const { ACCOUNT_STATUS } = require('../constants/enums');
const { registerTrackingHandlers } = require('./tracking.socket');
const { registerRideHandlers } = require('./ride.socket');

let ioInstance = null;

/**
 * استخراج رمز الوصول (Access Token) من مصافحة Socket.io
 * @param {import('socket.io').Socket} socket
 * @returns {string | null}
 */
const extractSocketToken = (socket) => {
  const authToken = socket.handshake.auth?.token;
  if (typeof authToken === 'string' && authToken.trim().length > 0) {
    return authToken.trim().replace(/^Bearer\s+/i, '');
  }

  const headerAuth = socket.handshake.headers?.authorization;
  if (typeof headerAuth === 'string' && headerAuth.trim().length > 0) {
    const parts = headerAuth.trim().split(/\s+/);
    if (parts.length === 2 && parts[0].toLowerCase() === 'bearer') {
      return parts[1];
    }
  }

  const queryToken = socket.handshake.query?.token;
  if (typeof queryToken === 'string' && queryToken.trim().length > 0) {
    return queryToken.trim();
  }

  return null;
};

/**
 * تهيئة خادم Socket.io وربطه مع http.Server مع وسيط المصادقة اللحظية
 * @param {import('http').Server} httpServer
 * @returns {import('socket.io').Server}
 */
const initSocketServer = (httpServer) => {
  const io = new Server(httpServer, {
    cors: {
      origin: env.corsOrigin,
      methods: ['GET', 'POST'],
      credentials: true
    }
  });

  // وسيط المصادقة اللحظية عبر Access Token وقاعدة البيانات masari_db
  io.use(async (socket, next) => {
    try {
      const token = extractSocketToken(socket);
      if (!token) {
        const err = new Error('يرجى تسجيل الدخول للاتصال بخدمة التتبع اللحظي (رمز الدخول مفقود)');
        err.data = { code: 'UNAUTHORIZED' };
        return next(err);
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

      if (rows.length === 0 || rows[0].status !== ACCOUNT_STATUS.ACTIVE) {
        const err = new Error('الحساب غير نشط أو غير موجود');
        err.data = { code: 'ACCOUNT_NOT_ACTIVE' };
        return next(err);
      }

      const user = rows[0];
      socket.user = {
        userId: Number(user.user_id),
        fullName: user.full_name,
        phone: user.phone,
        email: user.email,
        roles: user.roles || [],
        permissions: user.permissions || []
      };

      return next();
    } catch (error) {
      const err = new Error(error.message || 'فشل التحقق من رمز الاتصال اللحظي');
      err.data = { code: error.code || 'UNAUTHORIZED' };
      return next(err);
    }
  });

  io.on('connection', (socket) => {
    if (socket.user.permissions.includes(PERMISSIONS.SOS_MANAGE)) {
      socket.join('admin:sos');
    }
    if (socket.user.permissions.includes(PERMISSIONS.DRIVERS_VIEW)) {
      socket.join('admin:drivers');
    }
    registerRideHandlers(io, socket);
    registerTrackingHandlers(io, socket);
  });

  ioInstance = io;
  return io;
};

const getIo = () => ioInstance;

const closeSocketServer = async () => {
  if (!ioInstance) return;
  await new Promise((resolve) => {
    ioInstance.close(() => {
      ioInstance = null;
      resolve();
    });
  });
};

module.exports = {
  initSocketServer,
  getIo,
  closeSocketServer
};

