const db = require('../config/db');
const { calculateRawHaversineDistanceKm, estimateDurationMinutes } = require('../utils/geo');
const { NOTIFICATION_TYPE, RIDE_STATUS } = require('../constants/enums');

const PROXIMITY_THRESHOLD_METERS = 200;
const ARRIVAL_NEARBY_THRESHOLD_METERS = 50;

// Lock the ride while checking and recording the alert, so a reconnect or
// server restart cannot deliver the same notification a second time.
const saveAlertOnce = async (ride, eventName, sql, params) => {
  try {
    return await db.withTransaction(async client => {
      const { rows } = await client.query(
        'SELECT ride_status FROM rides WHERE ride_id = $1 FOR UPDATE', [ride.ride_id]);
      if (rows[0]?.ride_status !== ride.ride_status) return false;
      const existing = await client.query(
        "SELECT 1 FROM notifications WHERE ride_id = $1 AND data->>'event' = $2 LIMIT 1",
        [ride.ride_id, eventName]);
      if (existing.rowCount > 0) return false;
      await client.query(sql, params);
      return true;
    });
  } catch (_) {
    return false;
  }
};

/**
 * حساب المسافة الحقيقية (Haversine) بين السائق ونقطة الانطلاق/الوجهة وإطلاق تنبيه الاقتراب التلقائي
 * مع بث Socket.IO (driver_near_pickup / driver_near_dropoff) وحفظ إشعار في جدول notifications
 *
 * @param {import('socket.io').Server | null} io
 * @param {{
 *   ride_id: number | string,
 *   passenger_id: number | string,
 *   driver_id: number | string,
 *   ride_status: string,
 *   pickup_latitude: number | string,
 *   pickup_longitude: number | string,
 *   dropoff_latitude: number | string,
 *   dropoff_longitude: number | string
 * }} ride
 * @param {number} driverLat
 * @param {number} driverLng
 * @param {number} [speedKmh=30]
 */
const evaluateRideProximity = async (io, ride, driverLat, driverLng, speedKmh = 30) => {
  if (!ride) return null;

  const isPickupStage =
    ride.ride_status === RIDE_STATUS.ACCEPTED || ride.ride_status === RIDE_STATUS.ARRIVING;
  const isDropoffStage = ride.ride_status === RIDE_STATUS.IN_PROGRESS;

  if (!isPickupStage && !isDropoffStage) {
    return null;
  }

  const targetType = isDropoffStage ? 'dropoff' : 'pickup';
  const targetLat = Number(isDropoffStage ? ride.dropoff_latitude : ride.pickup_latitude);
  const targetLng = Number(isDropoffStage ? ride.dropoff_longitude : ride.pickup_longitude);

  const distanceKm = calculateRawHaversineDistanceKm(driverLat, driverLng, targetLat, targetLng);
  const distanceMeters = Math.round(distanceKm * 1000);
  const effectiveSpeed = Number.isFinite(speedKmh) && speedKmh >= 5 ? speedKmh : 30;
  const etaMinutes = estimateDurationMinutes(distanceKm, effectiveSpeed);

  const shouldAlert =
    (ride.ride_status === RIDE_STATUS.ACCEPTED && distanceMeters <= PROXIMITY_THRESHOLD_METERS) ||
    (ride.ride_status === RIDE_STATUS.IN_PROGRESS && distanceMeters <= PROXIMITY_THRESHOLD_METERS);

  let alertDispatched = false;

  if (shouldAlert) {

    const eventName = isDropoffStage ? 'driver_near_dropoff' : 'driver_near_pickup';
    const driverMessage = isDropoffStage
      ? `أنت قريب جداً من الوجهة - تبعد ${distanceMeters} متر`
      : `أنت قريب جداً من موقع الراكب - تبعد ${distanceMeters} متر`;
    const passengerMessage = isDropoffStage
      ? `أوشكت على الوصول إلى وجهتك (المتبقي ${distanceMeters} متر)`
      : `السائق قريب جداً من موقعك الآن (يبعد ${distanceMeters} متر)`;
    const title = isDropoffStage ? 'اقتراب من الوجهة' : 'السائق قريب من موقعك';

    const payload = {
      ride_id: Number(ride.ride_id),
      driver_id: Number(ride.driver_id),
      passenger_id: Number(ride.passenger_id),
      ride_status: ride.ride_status,
      target_type: targetType,
      distance_meters: distanceMeters,
      distance_km: distanceKm,
      eta_minutes: etaMinutes,
      message: driverMessage,
      passenger_message: passengerMessage,
      timestamp: new Date().toISOString()
    };

    alertDispatched = await saveAlertOnce(ride, eventName,
        `
        INSERT INTO notifications (user_id, ride_id, title, message, notification_type, data)
        VALUES
          ($1, $3, $4, $5, $7, $8::jsonb),
          ($2, $3, $4, $6, $7, $8::jsonb)
        `,
        [
          Number(ride.passenger_id),
          Number(ride.driver_id),
          Number(ride.ride_id),
          title,
          passengerMessage,
          driverMessage,
          NOTIFICATION_TYPE.TRIP_UPDATE,
          JSON.stringify({
            event: eventName,
            distance_meters: distanceMeters,
            eta_minutes: etaMinutes
          })
        ]
      );
    if (io && alertDispatched) {
      io.to(`ride_${ride.ride_id}`)
        .to(`ride:${ride.ride_id}`)
        .to(`user:${ride.passenger_id}`)
        .to(`user:${ride.driver_id}`)
        .to('admin:live-map')
        .emit(eventName, payload);
    }
  }

  // تنبيه الوصول الفوري عند اقتراب السائق أقل من 50 متراً من نقطة انطلاق العميل
  if (
    isPickupStage &&
    distanceMeters <= ARRIVAL_NEARBY_THRESHOLD_METERS
  ) {
    const arrivalPayload = {
      ride_id: Number(ride.ride_id),
      driver_id: Number(ride.driver_id),
      passenger_id: Number(ride.passenger_id),
      distance_meters: distanceMeters,
      eta_minutes: 0,
      message: 'السائق وصل إلى موقعك تقريباً (أقل من 50 متراً)!',
      timestamp: new Date().toISOString()
    };
    const arrivalDispatched = await saveAlertOnce(ride, 'driver_arrived_nearby',
        `
        INSERT INTO notifications (user_id, ride_id, title, message, notification_type, data)
        VALUES ($1, $2, $3, $4, $5, $6::jsonb)
        `,
        [
          Number(ride.passenger_id),
          Number(ride.ride_id),
          'السائق وصل عند نقطتك!',
          arrivalPayload.message,
          NOTIFICATION_TYPE.TRIP_UPDATE,
          JSON.stringify({ event: 'driver_arrived_nearby', distance_meters: distanceMeters })
        ]
      );
    if (io && arrivalDispatched) {
      io.to(`ride_${ride.ride_id}`)
        .to(`ride:${ride.ride_id}`)
        .to(`user:${ride.passenger_id}`)
        .emit('driver_arrived_nearby', arrivalPayload);
    }
  }

  return {
    target_type: targetType,
    distance_km: distanceKm,
    distance_meters: distanceMeters,
    eta_minutes: etaMinutes,
    is_near: distanceMeters <= PROXIMITY_THRESHOLD_METERS,
    is_arrived_nearby: isPickupStage && distanceMeters <= ARRIVAL_NEARBY_THRESHOLD_METERS,
    alert_dispatched: alertDispatched
  };
};

module.exports = {
  PROXIMITY_THRESHOLD_METERS,
  evaluateRideProximity
};
