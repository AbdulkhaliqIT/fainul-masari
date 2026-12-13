const db = require('../config/db');
const { DRIVER_APPROVAL, DRIVER_AVAILABILITY } = require('../constants/enums');
const { ROLES } = require('../constants/permissions');

const DRIVERS_ONLINE_ROOM = 'drivers:online';

const replyAck = (ack, payload) => {
  if (typeof ack === 'function') {
    ack(payload);
  }
};

const isDriverOnlineInDb = async (driverId) => {
  const { rows } = await db.query(
    'SELECT approval_status, availability_status FROM drivers WHERE user_id = $1',
    [Number(driverId)]
  );
  if (rows.length === 0) return false;
  return (
    rows[0].approval_status === DRIVER_APPROVAL.APPROVED &&
    rows[0].availability_status === DRIVER_AVAILABILITY.ONLINE
  );
};

/**
 * تسجيل غرف وأحداث دورة حياة الرحلات على اتصال Socket الموثق:
 * - ضم كل مستخدم تلقائياً لغرفة user:<userId>
 * - ضم السائق المتصل تلقائياً لغرفة drivers:online
 * - أحداث driver:availability:join / driver:availability:leave / driver:availability:sync
 * @param {import('socket.io').Server} io
 * @param {import('socket.io').Socket} socket
 */
const registerRideHandlers = (io, socket) => {
  const userId = socket.user.userId;
  const userRoom = `user:${userId}`;
  socket.join(userRoom);

  // ضم السائق تلقائياً لغرفة السائقين المتاحين إذا كانت حالته الحالية online في القاعدة
  if ((socket.user.roles || []).includes(ROLES.DRIVER)) {
    isDriverOnlineInDb(userId)
      .then((online) => {
        if (online) {
          socket.join(DRIVERS_ONLINE_ROOM);
        }
      })
      .catch(() => {
        // تجاهل الخطأ العابر أثناء المصافحة الأولية
      });
  }

  // 1. انضمام السائق إلى غرفة السائقين المتاحين (drivers:online)
  socket.on('driver:availability:join', async (payload = {}, ack) => {
    const callback = typeof payload === 'function' ? payload : ack;
    try {
      if (!(socket.user.roles || []).includes(ROLES.DRIVER)) {
        return replyAck(callback, {
          success: false,
          error: { code: 'FORBIDDEN_ROLE', message: 'هذا الحدث مخصص للسائقين فقط' }
        });
      }

      const canJoin = await isDriverOnlineInDb(userId);
      if (!canJoin) {
        return replyAck(callback, {
          success: false,
          error: {
            code: 'DRIVER_NOT_ONLINE',
            message: 'يجب أن يكون حساب السائق معتمداً وبحالة متصل (online) للانضمام لغرفة الطلبات'
          }
        });
      }

      await socket.join(DRIVERS_ONLINE_ROOM);
      return replyAck(callback, {
        success: true,
        room: DRIVERS_ONLINE_ROOM,
        availability_status: DRIVER_AVAILABILITY.ONLINE
      });
    } catch (error) {
      return replyAck(callback, {
        success: false,
        error: { code: 'AVAILABILITY_JOIN_ERROR', message: error.message }
      });
    }
  });

  // 2. مغادرة السائق لغرفة السائقين المتاحين (drivers:online)
  socket.on('driver:availability:leave', async (payload = {}, ack) => {
    const callback = typeof payload === 'function' ? payload : ack;
    try {
      await socket.leave(DRIVERS_ONLINE_ROOM);
      return replyAck(callback, {
        success: true,
        room: DRIVERS_ONLINE_ROOM,
        availability_status: DRIVER_AVAILABILITY.OFFLINE
      });
    } catch (error) {
      return replyAck(callback, {
        success: false,
        error: { code: 'AVAILABILITY_LEAVE_ERROR', message: error.message }
      });
    }
  });

  // 3. مزامنة مباشرة لحالة التوفر (online -> join / offline -> leave)
  socket.on('driver:availability:sync', async (payload = {}, ack) => {
    try {
      const target = String(payload?.availability_status || '').trim();
      if (target === DRIVER_AVAILABILITY.ONLINE) {
        const canJoin = await isDriverOnlineInDb(userId);
        if (!canJoin) {
          return replyAck(ack, {
            success: false,
            error: {
              code: 'DRIVER_NOT_ONLINE',
              message: 'حالة السائق في قاعدة البيانات ليست online'
            }
          });
        }
        await socket.join(DRIVERS_ONLINE_ROOM);
        return replyAck(ack, { success: true, joined: true, room: DRIVERS_ONLINE_ROOM });
      }

      await socket.leave(DRIVERS_ONLINE_ROOM);
      return replyAck(ack, { success: true, joined: false, room: DRIVERS_ONLINE_ROOM });
    } catch (error) {
      return replyAck(ack, {
        success: false,
        error: { code: 'AVAILABILITY_SYNC_ERROR', message: error.message }
      });
    }
  });
};

module.exports = {
  DRIVERS_ONLINE_ROOM,
  registerRideHandlers
};
