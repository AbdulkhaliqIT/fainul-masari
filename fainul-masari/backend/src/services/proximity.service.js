const db = require('../config/db');
const { calculateHaversineDistanceKm, estimateDurationMinutes } = require('../utils/geo');
const { NOTIFICATION_TYPE, RIDE_STATUS } = require('../constants/enums');

const PROXIMITY_THRESHOLD_METERS = 200;
const ARRIVAL_NEARBY_THRESHOLD_METERS = 50;

// منع تكرار نفس تنبيه الاقتراب لنفس الرحلة والمرحلة (rideId:pickup أو rideId:dropoff)
const dispatchedProximityAlerts = new Set();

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

  const distanceKm = calculateHaversineDistanceKm(driverLat, driverLng, targetLat, targetLng);
  const distanceMeters = Math.round(distanceKm * 1000);
  const effectiveSpeed = Number.isFinite(speedKmh) && speedKmh >= 5 ? speedKmh : 30;
  const etaMinutes = estimateDurationMinutes(distanceKm, effectiveSpeed);

  const shouldAlert =
    (ride.ride_status === RIDE_STATUS.ACCEPTED && distanceMeters <= PROXIMITY_THRESHOLD_METERS) ||
    (ride.ride_status === RIDE_STATUS.IN_PROGRESS && distanceMeters <= PROXIMITY_THRESHOLD_METERS);

  const alertKey = `${ride.ride_id}:${targetType}`;
  let alertDispatched = false;

  if (shouldAlert && !dispatchedProximityAlerts.has(alertKey)) {
    dispatchedProximityAlerts.add(alertKey);
    alertDispatched = true;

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

    if (io) {
      io.to(`ride_${ride.ride_id}`)
        .to(`ride:${ride.ride_id}`)
        .to(`user:${ride.passenger_id}`)
        .to(`user:${ride.driver_id}`)
        .to('admin:live-map')
        .emit(eventName, payload);
    }

    // تسجيل الإشعار في جدول notifications للراكب والسائق
    try {
      await db.query(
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
    } catch (_) {
      // لا نعطل بث الموقع في حال فشل إدراج الإشعار
    }
  }

  // تنبيه الوصول الفوري عند اقتراب السائق أقل من 50 متراً من نقطة انطلاق العميل
  const arrivalKey = `${ride.ride_id}:arrived_50m`;
  if (
    isPickupStage &&
    distanceMeters <= ARRIVAL_NEARBY_THRESHOLD_METERS &&
    !dispatchedProximityAlerts.has(arrivalKey)
  ) {
    dispatchedProximityAlerts.add(arrivalKey);
    const arrivalPayload = {
      ride_id: Number(ride.ride_id),
      driver_id: Number(ride.driver_id),
      passenger_id: Number(ride.passenger_id),
      distance_meters: distanceMeters,
      eta_minutes: 0,
      message: 'السائق وصل إلى موقعك تقريباً (أقل من 50 متراً)!',
      timestamp: new Date().toISOString()
    };
    if (io) {
      io.to(`ride_${ride.ride_id}`)
        .to(`ride:${ride.ride_id}`)
        .to(`user:${ride.passenger_id}`)
        .emit('driver_arrived_nearby', arrivalPayload);
    }
    try {
      await db.query(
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
    } catch (_) {}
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

const clearProximityCache = () => {
  dispatchedProximityAlerts.clear();
};

module.exports = {
  PROXIMITY_THRESHOLD_METERS,
  evaluateRideProximity,
  clearProximityCache
};
