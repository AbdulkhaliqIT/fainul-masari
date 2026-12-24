const db = require('../config/db');
const { calculateRawHaversineDistanceKm, estimateDurationMinutes } = require('../utils/geo');
const { PERMISSIONS } = require('../constants/permissions');
const { evaluateRideProximity } = require('../services/proximity.service');

const DB_SYNC_INTERVAL_MS = 3000;
const lastDriverSyncMap = new Map();

const ACTIVE_RIDE_STATES = new Set(['accepted', 'arriving', 'in_progress']);
const PRE_PICKUP_STATES = new Set(['accepted', 'arriving']);

const fetchRideContext = async (rideId) => {
  const { rows } = await db.query(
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
    WHERE r.ride_id = $1
    `,
    [Number(rideId)]
  );
  return rows[0] || null;
};

const replyAck = (ack, payload) => {
  if (typeof ack === 'function') {
    ack(payload);
  }
};

/**
 * تسجيل معالجات أحداث التتبع الفوري للرحلات على اتصال Socket الموثق
 * @param {import('socket.io').Server} io
 * @param {import('socket.io').Socket} socket
 */
const registerTrackingHandlers = (io, socket) => {
  // ضم المشرفين المخولين بمشاهدة الخريطة الحية تلقائياً إلى غرفة المراقبة المركزية
  if (socket.user.permissions.includes(PERMISSIONS.RIDES_TRACK)) {
    socket.join('admin:live-map');
  }

  // 1. انضمام الراكب أو السائق أو المشرف إلى غرفة الرحلة ride:<rideId>
  socket.on('ride:join', async (payload = {}, ack) => {
    try {
      const rideId = Number(payload.rideId ?? payload.ride_id);
      if (!Number.isInteger(rideId) || rideId <= 0) {
        return replyAck(ack, {
          success: false,
          error: { code: 'INVALID_RIDE_ID', message: 'معرّف الرحلة غير صالح' }
        });
      }

      const ride = await fetchRideContext(rideId);
      if (!ride) {
        return replyAck(ack, {
          success: false,
          error: { code: 'RIDE_NOT_FOUND', message: 'الرحلة غير موجودة' }
        });
      }

      const userId = socket.user.userId;
      const isParticipant =
        userId === Number(ride.passenger_id) || userId === Number(ride.driver_id);
      const canTrackAdmin = socket.user.permissions.includes(PERMISSIONS.RIDES_TRACK);

      if (!isParticipant && !canTrackAdmin) {
        return replyAck(ack, {
          success: false,
          error: {
            code: 'FORBIDDEN_RIDE_ACCESS',
            message: 'غير مصرح لك بالانضمام إلى غرفة هذه الرحلة'
          }
        });
      }

      if (!ACTIVE_RIDE_STATES.has(ride.ride_status)) {
        return replyAck(ack, {
          success: false,
          error: { code: 'RIDE_NOT_ACTIVE', message: 'لا يمكن متابعة رحلة غير نشطة' }
        });
      }

      const roomName = `ride:${ride.ride_id}`;
      const aliasRoomName = `ride_${ride.ride_id}`;
      await socket.join(roomName);
      await socket.join(aliasRoomName);

      return replyAck(ack, {
        success: true,
        room: roomName,
        rooms: [roomName, aliasRoomName],
        ride_id: Number(ride.ride_id),
        ride_status: ride.ride_status
      });
    } catch (error) {
      return replyAck(ack, {
        success: false,
        error: { code: 'JOIN_ERROR', message: error.message }
      });
    }
  });

  socket.on('ride:leave', async (payload = {}, ack) => {
    const rideId = Number(payload.rideId ?? payload.ride_id);
    if (!Number.isInteger(rideId) || rideId <= 0) {
      return replyAck(ack, { success: false, error: { code: 'INVALID_RIDE_ID' } });
    }
    await socket.leave(`ride:${rideId}`);
    await socket.leave(`ride_${rideId}`);
    return replyAck(ack, { success: true, ride_id: rideId });
  });

  // 2. معالج موحد لاستقبال إحداثيات السائق عبر driver:location_update أو driver:location:send
  const handleDriverLocationUpdate = async (payload = {}, ack) => {
    try {
      if (!socket.user.permissions.includes(PERMISSIONS.DRIVER_LOCATION_UPDATE)) {
        return replyAck(ack, { success: false, error: {
          code: 'FORBIDDEN_DRIVER', message: 'غير مصرح لك ببث موقع السائق'
        } });
      }
      const rideId = Number(payload.rideId ?? payload.ride_id);
      const rawLat = payload.lat ?? payload.latitude;
      const rawLng = payload.lng ?? payload.longitude;
      const lat = Number(rawLat);
      const lng = Number(rawLng);
      const heading =
        payload.heading !== undefined && payload.heading !== null ? Number(payload.heading) : null;
      const speed =
        payload.speed !== undefined && payload.speed !== null
          ? Number(payload.speed)
          : payload.speed_kmh !== undefined && payload.speed_kmh !== null
            ? Number(payload.speed_kmh)
            : null;
      const observedAt = payload.observed_at || new Date().toISOString();
      const observedTime = Date.parse(observedAt);

      if (
        [rawLat, rawLng].some(value => typeof value !== 'number' &&
          (typeof value !== 'string' || !value.trim())) ||
        (lat === 0 && lng === 0) ||
        (heading !== null && (!Number.isFinite(heading) || heading < 0 || heading >= 360)) ||
        (speed !== null && (!Number.isFinite(speed) || speed < 0)) ||
        !Number.isFinite(lat) ||
        lat < -90 ||
        lat > 90 ||
        !Number.isFinite(lng) ||
        lng < -180 ||
        lng > 180
        || (payload.observed_at !== undefined &&
            (typeof payload.observed_at !== 'string' || !/^\d{4}-\d\d-\d\dT/.test(observedAt) ||
             !Number.isFinite(observedTime) || observedTime > Date.now() + 60000))
      ) {
        return replyAck(ack, {
          success: false,
          error: { code: 'VALIDATION_ERROR', message: 'إحداثيات موقع السائق غير صالحة' }
        });
      }

      if (observedTime < Date.now() - 60000) {
        return replyAck(ack, { success: false, error: {
          code: 'STALE_LOCATION', message: 'انتهت صلاحية رصد الموقع'
        } });
      }

      // إذا لم يُرسل ride_id (السائق متصل فقط بدون رحلة)، نحدّث driver_realtime_locations مباشرة
      if (!Number.isInteger(rideId) || rideId <= 0) {
        const { rows } = await db.query(
          `
          INSERT INTO driver_realtime_locations (
            driver_id, current_latitude, current_longitude, heading, updated_at
          )
          SELECT user_id, $2, $3, $4, $5
          FROM drivers WHERE user_id = $1 AND approval_status = 'approved' AND availability_status <> 'offline'
          ON CONFLICT (driver_id) DO UPDATE
          SET current_latitude  = EXCLUDED.current_latitude,
              current_longitude = EXCLUDED.current_longitude,
              heading           = EXCLUDED.heading,
              updated_at        = EXCLUDED.updated_at
          WHERE driver_realtime_locations.updated_at < EXCLUDED.updated_at
          RETURNING updated_at
          `,
          [socket.user.userId, lat, lng, heading, observedAt]
        );
        if (!rows.length) {
          const { rows: drivers } = await db.query(
            "SELECT availability_status FROM drivers WHERE user_id = $1 AND approval_status = 'approved'",
            [socket.user.userId]
          );
          if (drivers[0]?.availability_status === 'offline') {
            return replyAck(ack, { success: false, error: { code: 'DRIVER_OFFLINE', message: 'السائق غير متاح' } });
          }
          return replyAck(ack, { success: false, error: drivers.length
            ? { code: 'STALE_LOCATION', message: 'موقع أقدم أو مكرر؛ احتُفظ بآخر موقع معروف' }
            : { code: 'DRIVER_NOT_APPROVED', message: 'يتطلب بث الموقع اعتماد السائق' } });
        }
        const location = { driver_id: socket.user.userId, lat, lng, heading, timestamp: rows[0].updated_at };
        io.to('admin:live-map').emit('driver:location:update', location);
        return replyAck(ack, {
          success: true,
          data: location
        });
      }

      const ride = await fetchRideContext(rideId);
      if (!ride) {
        return replyAck(ack, {
          success: false,
          error: { code: 'RIDE_NOT_FOUND', message: 'الرحلة غير موجودة' }
        });
      }

      if (Number(ride.driver_id) !== socket.user.userId) {
        return replyAck(ack, {
          success: false,
          error: { code: 'FORBIDDEN_DRIVER', message: 'أنت لست السائق المخصص لهذه الرحلة' }
        });
      }

      if (!ACTIVE_RIDE_STATES.has(ride.ride_status)) {
        return replyAck(ack, {
          success: false,
          error: { code: 'RIDE_NOT_ACTIVE', message: 'لا يمكن بث الموقع لرحلة غير نشطة' }
        });
      }

      const targetLat =
        ride.ride_status === 'in_progress'
          ? Number(ride.dropoff_latitude)
          : Number(ride.pickup_latitude);
      const targetLng =
        ride.ride_status === 'in_progress'
          ? Number(ride.dropoff_longitude)
          : Number(ride.pickup_longitude);

      const remainingDistanceKm = calculateRawHaversineDistanceKm(lat, lng, targetLat, targetLng);
      const effectiveSpeedKmh = Number.isFinite(speed) && speed >= 5 ? speed : 30;
      const etaMinutes = estimateDurationMinutes(remainingDistanceKm, effectiveSpeedKmh);
      const shortLine = [
        { lat, lng },
        { lat: targetLat, lng: targetLng }
      ];

      // آخر موقع يُحفظ لكل نقطة؛ التخفيف كل 5 ثوان يخص سجل مسار الرحلة فقط.
      // يمنع شرط المقارنة في قاعدة البيانات وصول تحديث قديم بعد تحديث أحدث.
      const { rows: saved } = await db.query(
        `INSERT INTO driver_realtime_locations
           (driver_id, current_latitude, current_longitude, heading, updated_at)
         VALUES ($1, $2, $3, $4, $5)
         ON CONFLICT (driver_id) DO UPDATE SET
           current_latitude = EXCLUDED.current_latitude,
           current_longitude = EXCLUDED.current_longitude,
           heading = EXCLUDED.heading,
           updated_at = EXCLUDED.updated_at
         WHERE driver_realtime_locations.updated_at < EXCLUDED.updated_at
         RETURNING updated_at`,
        [socket.user.userId, lat, lng, heading, observedAt]
      );
      if (!saved.length) {
        return replyAck(ack, { success: false,
          error: { code: 'STALE_LOCATION', message: 'موقع أقدم أو مكرر؛ احتُفظ بآخر موقع معروف' } });
      }

      // تقييم الاقتراب (< 200م و < 50م لحدث driver_arrived_nearby)
      const proximity = await evaluateRideProximity(io, ride, lat, lng, effectiveSpeedKmh);

      // الحفظ الذكي في PostgreSQL (كل 3 ثوانٍ أو عند أول نقطة)
      const now = Date.now();
      const syncKey = `${socket.user.userId}:${ride.ride_id}`;
      const lastSync = lastDriverSyncMap.get(syncKey);
      const shouldSyncDb = !lastSync || now - lastSync.timestamp >= DB_SYNC_INTERVAL_MS;

      if (shouldSyncDb) {
        await db.query(
          `INSERT INTO ride_tracking (ride_id, latitude, longitude, speed_kmh, heading)
           VALUES ($1, $2, $3, $4, $5)`,
          [ride.ride_id, lat, lng, speed, heading]
        );
        lastDriverSyncMap.set(syncKey, { timestamp: now, lat, lng });
      }

      const distanceMeters = proximity
        ? proximity.distance_meters
        : Math.round(remainingDistanceKm * 1000);

      const updatePayload = {
        ride_id: Number(ride.ride_id),
        driver_id: socket.user.userId,
        lat,
        lng,
        heading: heading ?? 0,
        speed: speed ?? 0,
        speed_kmh: speed ?? 0,
        ride_status: ride.ride_status,
        distance_km: Number(remainingDistanceKm.toFixed(3)),
        remaining_distance_km: Number(remainingDistanceKm.toFixed(3)),
        distance_meters: distanceMeters,
        remaining_distance_meters: distanceMeters,
        is_near_target: proximity ? proximity.is_near : false,
        eta_minutes: etaMinutes,
        short_line: shortLine,
        db_synced: shouldSyncDb,
        timestamp: saved[0].updated_at
      };

      const targetRooms = io
        .to(`ride_${ride.ride_id}`)
        .to(`ride:${ride.ride_id}`)
        .to(`user:${ride.passenger_id}`)
        .to('admin:live-map');

      targetRooms.emit('driver_location_changed', updatePayload);
      targetRooms.emit('ride:location:update', updatePayload);

      return replyAck(ack, {
        success: true,
        data: updatePayload
      });
    } catch (error) {
      return replyAck(ack, {
        success: false,
        error: { code: 'LOCATION_SEND_ERROR', message: error.message }
      });
    }
  };

  socket.on('driver:location_update', handleDriverLocationUpdate);
  socket.on('driver:location:send', handleDriverLocationUpdate);

  // 3. بث موقع الراكب اللحظي للسائق قبل الانطلاق لتسهيل الوصول لنقطة الالتقاء (Pickup Point)
  socket.on('passenger:location:send', async (payload = {}, ack) => {
    try {
      const rideId = Number(payload.rideId ?? payload.ride_id);
      const lat = Number(payload.lat ?? payload.latitude);
      const lng = Number(payload.lng ?? payload.longitude);

      if (
        !Number.isInteger(rideId) ||
        rideId <= 0 ||
        !Number.isFinite(lat) ||
        lat < -90 ||
        lat > 90 ||
        !Number.isFinite(lng) ||
        lng < -180 ||
        lng > 180
      ) {
        return replyAck(ack, {
          success: false,
          error: { code: 'VALIDATION_ERROR', message: 'إحداثيات الراكب غير صالحة' }
        });
      }

      const ride = await fetchRideContext(rideId);
      if (!ride || Number(ride.passenger_id) !== socket.user.userId) {
        return replyAck(ack, {
          success: false,
          error: { code: 'FORBIDDEN_PASSENGER', message: 'غير مصرح لك ببث موقع الراكب لهذه الرحلة' }
        });
      }

      if (!PRE_PICKUP_STATES.has(ride.ride_status)) {
        return replyAck(ack, {
          success: false,
          error: {
            code: 'PICKUP_ALREADY_COMPLETED',
            message: 'بث موقع الراكب متاح فقط قبل بدء التحرك (accepted / arriving)'
          }
        });
      }

      const passengerUpdate = {
        ride_id: Number(ride.ride_id),
        passenger_id: socket.user.userId,
        lat,
        lng,
        timestamp: new Date().toISOString()
      };

      io.to(`ride:${ride.ride_id}`).emit('passenger:location:update', passengerUpdate);

      return replyAck(ack, {
        success: true,
        data: passengerUpdate
      });
    } catch (error) {
      return replyAck(ack, {
        success: false,
        error: { code: 'PASSENGER_LOCATION_ERROR', message: error.message }
      });
    }
  });
};

const clearTrackingSyncCache = () => {
  lastDriverSyncMap.clear();
};

module.exports = {
  registerTrackingHandlers,
  clearTrackingSyncCache
};
