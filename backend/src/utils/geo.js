/**
 * أدوات الحسابات الجغرافية (معادلة Haversine) لتقدير مسافة وزمن الرحلة
 */

const EARTH_RADIUS_KM = 6371;

const toRadians = (degrees) => (degrees * Math.PI) / 180;

/**
 * حساب المسافة الجغرافية التقريبية بالكيلومتر بين نقطتين (WGS 84)
 * @param {number} lat1 خط عرض نقطة الانطلاق
 * @param {number} lon1 خط طول نقطة الانطلاق
 * @param {number} lat2 خط عرض نقطة الوصول
 * @param {number} lon2 خط طول نقطة الوصول
 * @returns {number} المسافة الفعلية بالكيلومتر، دون حد أدنى أو تقريب
 */
const calculateRawHaversineDistanceKm = (lat1, lon1, lat2, lon2) => {
  const coords = [lat1, lon1, lat2, lon2].map(Number);
  if (coords.some((val) => !Number.isFinite(val))) {
    throw new Error('الإحداثيات الجغرافية غير صالحة لحساب المسافة');
  }

  const [nLat1, nLon1, nLat2, nLon2] = coords;
  const dLat = toRadians(nLat2 - nLat1);
  const dLon = toRadians(nLon2 - nLon1);

  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRadians(nLat1)) *
      Math.cos(toRadians(nLat2)) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);

  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return EARTH_RADIUS_KM * c;
};

// For fare estimates and ride_requests, keep the existing minimum and rounding.
const calculateHaversineDistanceKm = (lat1, lon1, lat2, lon2) => {
  const rawKm = calculateRawHaversineDistanceKm(lat1, lon1, lat2, lon2);
  const roundedKm = Math.round(rawKm * 100) / 100;

  return Math.max(0.1, roundedKm);
};

/**
 * تقدير مدة الرحلة بالدقائق بناءً على متوسط السرعة داخل المدينة
 * @param {number} distanceKm المسافة بالكيلومتر
 * @param {number} [avgSpeedKmh=30] متوسط السرعة داخل مدينة إب (كم/س)
 * @returns {number} المدة المقدرة بالدقائق (عدد صحيح >= 1)
 */
const estimateDurationMinutes = (distanceKm, avgSpeedKmh = 30) => {
  const dist = Number(distanceKm);
  const speed = Number(avgSpeedKmh);
  if (!Number.isFinite(dist) || dist < 0 || !Number.isFinite(speed) || speed <= 0) {
    throw new Error('قيم المسافة أو السرعة غير صالحة لتقدير المدة');
  }

  return Math.max(1, Math.ceil((dist / speed) * 60));
};

module.exports = {
  calculateRawHaversineDistanceKm,
  calculateHaversineDistanceKm,
  estimateDurationMinutes
};

