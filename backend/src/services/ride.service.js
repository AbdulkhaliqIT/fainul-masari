const db = require('../config/db');
const AppError = require('../utils/AppError');
const { calculateHaversineDistanceKm, estimateDurationMinutes } = require('../utils/geo');
const { RIDE_STATUS, CANCELLATION_PARTY } = require('../constants/enums');
const { PERMISSIONS } = require('../constants/permissions');
const { logAdminAction } = require('./audit.service');
const { getIo } = require('../sockets');

const formatRideRequestRow = (row, extra = {}) => ({
  request_id: Number(row.request_id),
  passenger_id: Number(row.passenger_id),
  passenger_name: row.passenger_name || undefined,
  passenger_phone: row.passenger_phone || undefined,
  category_id: Number(row.category_id),
  category_code: row.category_code || undefined,
  category_name: row.category_name || undefined,
  pricing_id: Number(row.pricing_id),
  pickup_location_id: row.pickup_location_id ? Number(row.pickup_location_id) : null,
  pickup_address: row.pickup_address,
  pickup_latitude: Number(row.pickup_latitude),
  pickup_longitude: Number(row.pickup_longitude),
  dropoff_location_id: row.dropoff_location_id ? Number(row.dropoff_location_id) : null,
  dropoff_address: row.dropoff_address,
  dropoff_latitude: Number(row.dropoff_latitude),
  dropoff_longitude: Number(row.dropoff_longitude),
  estimated_distance_km: Number(row.estimated_distance_km),
  estimated_duration_minutes: Number(row.estimated_duration_minutes),
  estimated_fare: Number(row.estimated_fare),
  request_status: row.request_status,
  requested_at: row.requested_at,
  expires_at: row.expires_at,
  cancelled_at: row.cancelled_at || null,
  created_at: row.created_at,
  updated_at: row.updated_at,
  ...extra
});

const formatRideRow = (row, extra = {}) => ({
  ride_id: Number(row.ride_id),
  request_id: Number(row.request_id),
  requested_at: row.requested_at,
  passenger_id: Number(row.passenger_id),
  passenger_name: row.passenger_name || undefined,
  passenger_phone: row.passenger_phone || undefined,
  driver_id: Number(row.driver_id),
  driver_name: row.driver_name || undefined,
  driver_phone: row.driver_phone || undefined,
  driver_rating_avg:
    row.driver_rating_avg !== undefined && row.driver_rating_avg !== null
      ? Number(row.driver_rating_avg)
      : undefined,
  vehicle_id: Number(row.vehicle_id),
  plate_number: row.plate_number || undefined,
  vehicle_make: row.vehicle_make || undefined,
  vehicle_model: row.vehicle_model || undefined,
  vehicle_color: row.vehicle_color || undefined,
  category_id: row.category_id ? Number(row.category_id) : undefined,
  category_code: row.category_code || undefined,
  category_name: row.category_name || undefined,
  pricing_id: row.pricing_id ? Number(row.pricing_id) : undefined,
  pickup_address: row.pickup_address || undefined,
  pickup_latitude:
    row.pickup_latitude !== undefined && row.pickup_latitude !== null
      ? Number(row.pickup_latitude)
      : undefined,
  pickup_longitude:
    row.pickup_longitude !== undefined && row.pickup_longitude !== null
      ? Number(row.pickup_longitude)
      : undefined,
  dropoff_address: row.dropoff_address || undefined,
  dropoff_latitude:
    row.dropoff_latitude !== undefined && row.dropoff_latitude !== null
      ? Number(row.dropoff_latitude)
      : undefined,
  dropoff_longitude:
    row.dropoff_longitude !== undefined && row.dropoff_longitude !== null
      ? Number(row.dropoff_longitude)
      : undefined,
  estimated_distance_km:
    row.estimated_distance_km !== undefined && row.estimated_distance_km !== null
      ? Number(row.estimated_distance_km)
      : undefined,
  estimated_duration_minutes:
    row.estimated_duration_minutes !== undefined && row.estimated_duration_minutes !== null
      ? Number(row.estimated_duration_minutes)
      : undefined,
  estimated_fare:
    row.estimated_fare !== undefined && row.estimated_fare !== null
      ? Number(row.estimated_fare)
      : undefined,
  ride_status: row.ride_status,
  accepted_at: row.accepted_at,
  arrived_at: row.arrived_at || null,
  started_at: row.started_at || null,
  completed_at: row.completed_at || null,
  cancelled_at: row.cancelled_at || null,
  actual_distance_km:
    row.actual_distance_km !== undefined && row.actual_distance_km !== null
      ? Number(row.actual_distance_km)
      : null,
  actual_duration_minutes:
    row.actual_duration_minutes !== undefined && row.actual_duration_minutes !== null
      ? Number(row.actual_duration_minutes)
      : null,
  final_fare:
    row.final_fare !== undefined && row.final_fare !== null ? Number(row.final_fare) : null,
  payment_method: row.payment_method,
  cancelled_by: row.cancelled_by || null,
  cancellation_reason: row.cancellation_reason || null,
  created_at: row.created_at,
  updated_at: row.updated_at,
  ...extra
});

const RIDE_HYDRATED_SELECT_SQL = `
  SELECT
    r.*,
    rq.category_id,
    rq.pricing_id,
    rq.requested_at,
    rq.pickup_location_id,
    rq.pickup_address,
    rq.pickup_latitude,
    rq.pickup_longitude,
    rq.dropoff_location_id,
    rq.dropoff_address,
    rq.dropoff_latitude,
    rq.dropoff_longitude,
    rq.estimated_distance_km,
    rq.estimated_duration_minutes,
    rq.estimated_fare,
    vc.category_code,
    vc.category_name,
    pu.full_name AS passenger_name,
    pu.phone AS passenger_phone,
    du.full_name AS driver_name,
    du.phone AS driver_phone,
    d.rating_avg AS driver_rating_avg,
    v.plate_number,
    v.make AS vehicle_make,
    v.model AS vehicle_model,
    v.color AS vehicle_color
  FROM rides r
  JOIN ride_requests rq ON rq.request_id = r.request_id
  JOIN vehicle_categories vc ON vc.category_id = rq.category_id
  JOIN users pu ON pu.user_id = r.passenger_id
  JOIN users du ON du.user_id = r.driver_id
  JOIN drivers d ON d.user_id = r.driver_id
  JOIN vehicles v ON v.vehicle_id = r.vehicle_id
`;

const getHydratedRideWithExecutor = async (executor, rideId) => {
  const { rows } = await executor.query(`${RIDE_HYDRATED_SELECT_SQL} WHERE r.ride_id = $1`, [
    rideId
  ]);
  if (rows.length === 0) {
    return null;
  }

  const [trackingRes, loyaltyRes] = await Promise.all([
    executor.query(
      `SELECT tracking_id, latitude, longitude, speed_kmh, heading, recorded_at
       FROM ride_tracking
       WHERE ride_id = $1
       ORDER BY recorded_at DESC, tracking_id DESC
       LIMIT 20`,
      [rideId]
    ),
    executor.query(
      `SELECT transaction_id, points, balance_after, description, created_at
       FROM loyalty_transactions
       WHERE ride_id = $1 AND transaction_type = 'earned'
       LIMIT 1`,
      [rideId]
    )
  ]);

  return formatRideRow(rows[0], {
    tracking_points: trackingRes.rows.map((t) => ({
      tracking_id: Number(t.tracking_id),
      latitude: Number(t.latitude),
      longitude: Number(t.longitude),
      speed_kmh: t.speed_kmh !== null ? Number(t.speed_kmh) : null,
      heading: t.heading !== null ? Number(t.heading) : null,
      recorded_at: t.recorded_at
    })),
    loyalty_earned:
      loyaltyRes.rows.length > 0
        ? {
          transaction_id: Number(loyaltyRes.rows[0].transaction_id),
          points: Number(loyaltyRes.rows[0].points),
          balance_after: Number(loyaltyRes.rows[0].balance_after),
          description: loyaltyRes.rows[0].description
        }
        : null
  });
};

/**
 * 1. إنشاء طلب رحلة جديد للراكب (مع تحويل الطلبات المنتهية زمنياً إلى expired تلقائياً)
 */
const createRideRequest = async (passengerUserId, payload) => {
  const { request, nearbyDrivers } = await db.withTransaction(async (client) => {
    const passRes = await client.query(
      `SELECT u.full_name, u.phone
       FROM passengers p JOIN users u ON u.user_id = p.user_id
       WHERE p.user_id = $1 FOR UPDATE OF p`,
      [passengerUserId]
    );
    if (passRes.rows.length === 0) {
      throw new AppError('هذا الحساب لا يملك ملف راكب لطلب رحلة', 403, 'PASSENGER_PROFILE_REQUIRED');
    }

    // 1) تحويل أي طلبات pending منتهية الصلاحية لنفس الراكب إلى expired لتفادي قيد ux_requests_one_pending_per_passenger
    await client.query(
      `UPDATE ride_requests
       SET request_status = 'expired'
       WHERE passenger_id = $1
         AND request_status = 'pending'
         AND expires_at <= now()`,
      [passengerUserId]
    );

    // 2) التحقق من عدم وجود طلب pending ساري المفعول للراكب
    const existingPendingRes = await client.query(
      `SELECT request_id, expires_at
       FROM ride_requests
       WHERE passenger_id = $1
         AND request_status = 'pending'
       LIMIT 1`,
      [passengerUserId]
    );
    if (existingPendingRes.rows.length > 0) {
      throw new AppError(
        'لديك طلب رحلة معلّق حالياً قيد البحث عن سائق؛ يرجى انتظاره أو إلغاؤه قبل إنشاء طلب جديد',
        409,
        'ACTIVE_RIDE_REQUEST_EXISTS',
        { request_id: Number(existingPendingRes.rows[0].request_id) }
      );
    }

    // 3) التحقق من عدم وجود رحلة نشطة حالياً للراكب (ux_rides_one_active_per_passenger)
    const activeRideRes = await client.query(
      `SELECT ride_id, ride_status
       FROM rides
       WHERE passenger_id = $1
         AND ride_status IN ('accepted', 'arriving', 'in_progress')
       LIMIT 1`,
      [passengerUserId]
    );
    if (activeRideRes.rows.length > 0) {
      throw new AppError(
        'لديك رحلة نشطة حالياً ولا يمكنك طلب رحلة جديدة قبل انتهائها',
        409,
        'ACTIVE_RIDE_EXISTS',
        {
          ride_id: Number(activeRideRes.rows[0].ride_id),
          ride_status: activeRideRes.rows[0].ride_status
        }
      );
    }

    // 4) استخراج وتحقيق موقعي الانطلاق والوصول
    let pickupLocationId = payload.pickup_location_id ? Number(payload.pickup_location_id) : null;
    let pickupLat =
      payload.pickup_lat !== undefined ? Number(payload.pickup_lat) : Number(payload.pickup_latitude);
    let pickupLng =
      payload.pickup_lng !== undefined ? Number(payload.pickup_lng) : Number(payload.pickup_longitude);
    let pickupAddress = payload.pickup_address ? payload.pickup_address.trim() : null;

    if (pickupLocationId) {
      const locRes = await client.query(
        'SELECT * FROM locations WHERE location_id = $1 AND is_active = TRUE',
        [pickupLocationId]
      );
      if (locRes.rows.length === 0) {
        throw new AppError('معلم الانطلاق المرجعي غير موجود أو غير مفعّل', 404, 'LOCATION_NOT_FOUND');
      }
      const loc = locRes.rows[0];
      if (!Number.isFinite(pickupLat) || !Number.isFinite(pickupLng)) {
        pickupLat = Number(loc.latitude);
        pickupLng = Number(loc.longitude);
      }
      pickupAddress = pickupAddress || `${loc.title} - ${loc.address_text}`;
    } else if (!pickupAddress) {
      pickupAddress = `موقع انطلاق (${pickupLat.toFixed(5)}, ${pickupLng.toFixed(5)})`;
    }

    let dropoffLocationId = payload.dropoff_location_id
      ? Number(payload.dropoff_location_id)
      : null;
    let dropoffLat =
      payload.dropoff_lat !== undefined
        ? Number(payload.dropoff_lat)
        : Number(payload.dropoff_latitude);
    let dropoffLng =
      payload.dropoff_lng !== undefined
        ? Number(payload.dropoff_lng)
        : Number(payload.dropoff_longitude);
    let dropoffAddress = payload.dropoff_address ? payload.dropoff_address.trim() : null;

    if (dropoffLocationId) {
      const locRes = await client.query(
        'SELECT * FROM locations WHERE location_id = $1 AND is_active = TRUE',
        [dropoffLocationId]
      );
      if (locRes.rows.length === 0) {
        throw new AppError('معلم الوصول المرجعي غير موجود أو غير مفعّل', 404, 'LOCATION_NOT_FOUND');
      }
      const loc = locRes.rows[0];
      if (!Number.isFinite(dropoffLat) || !Number.isFinite(dropoffLng)) {
        dropoffLat = Number(loc.latitude);
        dropoffLng = Number(loc.longitude);
      }
      dropoffAddress = dropoffAddress || `${loc.title} - ${loc.address_text}`;
    } else if (!dropoffAddress) {
      dropoffAddress = `موقع وصول (${dropoffLat.toFixed(5)}, ${dropoffLng.toFixed(5)})`;
    }

    // 5) جلب فئة المركبة وقاعدة التسعير النشطة
    const catQueryParams = [];
    let catCondition = '';
    if (payload.category_id !== undefined && payload.category_id !== null) {
      catQueryParams.push(Number(payload.category_id));
      catCondition = 'vc.category_id = $1';
    } else {
      catQueryParams.push(payload.category_code.trim().toLowerCase());
      catCondition = 'vc.category_code = $1';
    }

    const catPricingRes = await client.query(
      `SELECT
         vc.category_id,
         vc.category_code,
         vc.category_name,
         pr.pricing_id
       FROM vehicle_categories vc
       JOIN pricing_rules pr
         ON pr.category_id = vc.category_id
        AND pr.is_active = TRUE
        AND pr.effective_from <= now()
        AND (pr.effective_to IS NULL OR pr.effective_to > now())
       WHERE vc.is_active = TRUE
          AND ${catCondition}
        FOR SHARE OF pr`,
      catQueryParams
    );

    if (catPricingRes.rows.length === 0) {
      throw new AppError(
        'فئة المركبة المطلوبة غير موجودة أو لا تملك تسعيرة نشطة',
        404,
        'CATEGORY_OR_PRICING_NOT_FOUND'
      );
    }

    const { category_id: categoryId, category_code, category_name, pricing_id: pricingId } =
      catPricingRes.rows[0];

    // 6) حساب المسافة والزمن والأجرة المسبقة عبر fn_calculate_fare
    const distanceKm = calculateHaversineDistanceKm(pickupLat, pickupLng, dropoffLat, dropoffLng);
    const durationMin = estimateDurationMinutes(distanceKm);

    const fareRes = await client.query(
      'SELECT fn_calculate_fare($1, $2::numeric, $3::int) AS estimated_fare',
      [pricingId, distanceKm, durationMin]
    );
    const estimatedFare = Number(fareRes.rows[0].estimated_fare);

    // 7) قراءة مهلة انتهاء الطلب ونطاق البحث من إعدادات النظام
    const settingsRes = await client.query(
      `SELECT setting_key, setting_value
       FROM system_settings
       WHERE setting_key IN ('ride_request_timeout_minutes', 'max_search_radius_km')`
    );
    const settingsMap = Object.fromEntries(
      settingsRes.rows.map((r) => [r.setting_key, Number(r.setting_value)])
    );
    const timeoutMinutes = settingsMap.ride_request_timeout_minutes || 5;
    const maxRadiusKm = settingsMap.max_search_radius_km || 5;

    // 8) إدراج طلب الرحلة في جدول ride_requests
    const insertRes = await client.query(
      `INSERT INTO ride_requests (
         passenger_id, category_id, pricing_id,
         pickup_location_id, pickup_address, pickup_latitude, pickup_longitude,
         dropoff_location_id, dropoff_address, dropoff_latitude, dropoff_longitude,
         estimated_distance_km, estimated_duration_minutes, estimated_fare,
         request_status, expires_at
       )
       VALUES (
         $1, $2, $3,
         $4, $5, $6, $7,
         $8, $9, $10, $11,
         $12, $13, $14,
         'pending', now() + ($15 || ' minutes')::interval
       )
       RETURNING *`,
      [
        passengerUserId,
        categoryId,
        pricingId,
        pickupLocationId,
        pickupAddress,
        pickupLat,
        pickupLng,
        dropoffLocationId,
        dropoffAddress,
        dropoffLat,
        dropoffLng,
        distanceKm,
        durationMin,
        estimatedFare,
        String(timeoutMinutes)
      ]
    );

    const requestRow = insertRes.rows[0];

    // 9) البحث عن السائقين المتاحين (online + approved) الذين يملكون مركبة نشطة من نفس الفئة
    const driversRes = await client.query(
      `SELECT DISTINCT ON (d.user_id)
         d.user_id AS driver_id,
         u.full_name,
         d.rating_avg,
         v.vehicle_id,
         v.plate_number,
         v.make,
         v.model,
         drl.current_latitude,
         drl.current_longitude
       FROM drivers d
       JOIN users u ON u.user_id = d.user_id AND u.status = 'active'
       JOIN vehicles v ON v.driver_id = d.user_id AND v.status = 'active' AND v.category_id = $1
       LEFT JOIN driver_realtime_locations drl ON drl.driver_id = d.user_id
       WHERE d.approval_status = 'approved'
         AND d.availability_status = 'online'`,
      [categoryId]
    );

    const nearbyDrivers = driversRes.rows
      .map((drv) => {
        const distToPickup =
          drv.current_latitude !== null && drv.current_longitude !== null
            ? calculateHaversineDistanceKm(
              pickupLat,
              pickupLng,
              Number(drv.current_latitude),
              Number(drv.current_longitude)
            )
            : null;
        return {
          driver_id: Number(drv.driver_id),
          full_name: drv.full_name,
          rating_avg: Number(drv.rating_avg),
          vehicle_id: Number(drv.vehicle_id),
          plate_number: drv.plate_number,
          distance_to_pickup_km: distToPickup
        };
      })
      .filter((d) => d.distance_to_pickup_km === null || d.distance_to_pickup_km <= maxRadiusKm)
      .sort(
        (a, b) =>
          (a.distance_to_pickup_km ?? 999) - (b.distance_to_pickup_km ?? 999) ||
          a.driver_id - b.driver_id
      );

    const formatted = formatRideRequestRow(
      { ...requestRow, category_code, category_name, passenger_name: passRes.rows[0].full_name,
        passenger_phone: passRes.rows[0].phone },
      {
        short_line: [
          [pickupLat, pickupLng],
          [dropoffLat, dropoffLng]
        ],
        nearby_available_drivers: nearbyDrivers
      }
    );

    return { request: formatted, nearbyDrivers };
  });

  const io = getIo();
  if (io) {
    io.to('admin:live-map').emit('ride:request:created', request);
    io.to('admin:live-map').emit('ride:request:new', request);
    if (nearbyDrivers.length) {
      io.to(nearbyDrivers.map(driver => `user:${driver.driver_id}`)).emit('ride:request:new', request);
    }
  }
  return request;
};

/**
 * 2. جلب طلب الرحلة النشط الحالي للراكب
 */
const getMyActiveRideRequest = async (passengerUserId) => {
  await db.query(
    `UPDATE ride_requests
     SET request_status = 'expired'
     WHERE passenger_id = $1
       AND request_status = 'pending'
       AND expires_at < now()`,
    [passengerUserId]
  );

  const { rows } = await db.query(
    `SELECT
       rq.*,
       vc.category_code,
       vc.category_name,
       r.ride_id,
       r.ride_status
     FROM ride_requests rq
     JOIN vehicle_categories vc ON vc.category_id = rq.category_id
     LEFT JOIN rides r ON r.request_id = rq.request_id
     WHERE rq.passenger_id = $1
       AND (
         rq.request_status = 'pending'
         OR (rq.request_status = 'accepted' AND r.ride_status IN ('accepted', 'arriving', 'in_progress'))
       )
     ORDER BY rq.requested_at DESC
     LIMIT 1`,
    [passengerUserId]
  );

  if (rows.length === 0) {
    return null;
  }

  return formatRideRequestRow(rows[0], {
    active_ride_id: rows[0].ride_id ? Number(rows[0].ride_id) : null,
    active_ride_status: rows[0].ride_status || null
  });
};

/**
 * 3. إلغاء طلب رحلة معلّق (pending) من قِبل الراكب المالك للطلب
 */
const cancelRideRequest = async (passengerUserId, requestId, payload = {}) => {
  const cancelled = await db.withTransaction(async (client) => {
    const reqRes = await client.query(
      `SELECT rq.*, vc.category_code, vc.category_name
       FROM ride_requests rq
       JOIN vehicle_categories vc ON vc.category_id = rq.category_id
       WHERE rq.request_id = $1
       FOR UPDATE OF rq`,
      [requestId]
    );

    if (reqRes.rows.length === 0) {
      throw new AppError('طلب الرحلة غير موجود', 404, 'RIDE_REQUEST_NOT_FOUND');
    }

    const reqRow = reqRes.rows[0];
    if (Number(reqRow.passenger_id) !== Number(passengerUserId)) {
      throw new AppError('لا يمكنك إلغاء طلب رحلة يخص راكباً آخر', 403, 'FORBIDDEN_REQUEST_OWNER');
    }

    if (reqRow.request_status !== 'pending') {
      throw new AppError(
        `لا يمكن إلغاء هذا الطلب لأن حالته الحالية هي (${reqRow.request_status})`,
        422,
        'REQUEST_NOT_PENDING'
      );
    }

    const { rows } = await client.query(
      `UPDATE ride_requests
       SET request_status = 'cancelled',
           cancelled_at = now()
       WHERE request_id = $1
       RETURNING *`,
      [requestId]
    );

    return formatRideRequestRow(
      {
        ...rows[0],
        category_code: reqRow.category_code,
        category_name: reqRow.category_name
      },
      {
        cancellation_reason: payload.cancellation_reason?.trim() ?? null
      }
    );
  });
  getIo()?.to('drivers:online').to('admin:live-map').emit('ride:request:cancelled', {
    request_id: cancelled.request_id,
    passenger_id: cancelled.passenger_id
  });
  return cancelled;
};

/**
 * 4. استعراض طلبات الرحلات المعلّقة المتاحة للسائق المعتمد والمفعل (online)
 */
const listAvailableRideRequestsForDriver = async (driverUserId, query = {}) => {
  // تحديث أي طلبات انتهت مهلتها أولاً
  await db.query(
    `UPDATE ride_requests
     SET request_status = 'expired'
     WHERE request_status = 'pending'
       AND expires_at < now()`
  );

  const drvRes = await db.query(
    `SELECT
       d.user_id,
       d.approval_status,
       d.availability_status,
       drl.current_latitude,
       drl.current_longitude
     FROM drivers d
     LEFT JOIN driver_realtime_locations drl ON drl.driver_id = d.user_id
     WHERE d.user_id = $1`,
    [driverUserId]
  );

  if (drvRes.rows.length === 0) {
    throw new AppError('حساب السائق غير موجود', 404, 'DRIVER_NOT_FOUND');
  }

  const driver = drvRes.rows[0];
  if (driver.approval_status !== 'approved') {
    throw new AppError('حساب السائق غير معتمد لاستقبال الطلبات', 422, 'DRIVER_NOT_APPROVED');
  }
  if (driver.availability_status !== 'online') {
    throw new AppError('يجب أن تكون حالتك متاحاً لاستقبال الطلبات', 422, 'DRIVER_NOT_ONLINE');
  }

  const vehiclesRes = await db.query(
    `SELECT vehicle_id, category_id
     FROM vehicles
     WHERE driver_id = $1 AND status = 'active'`,
    [driverUserId]
  );

  if (vehiclesRes.rows.length === 0) {
    return [];
  }

  const categoryIds = [...new Set(vehiclesRes.rows.map((v) => Number(v.category_id)))];
  const radiusKm = query.radius_km ? Number(query.radius_km) : null;

  const { rows } = await db.query(
    `SELECT
       rq.*,
       vc.category_code,
       vc.category_name,
       pu.full_name AS passenger_name,
       pu.phone AS passenger_phone
     FROM ride_requests rq
     JOIN vehicle_categories vc ON vc.category_id = rq.category_id
     JOIN users pu ON pu.user_id = rq.passenger_id
     WHERE rq.request_status = 'pending'
       AND rq.expires_at > now()
       AND rq.category_id = ANY($1::bigint[])
       AND rq.passenger_id <> $2
     ORDER BY rq.requested_at DESC`,
    [categoryIds, driverUserId]
  );

  const hasDriverCoords =
    driver.current_latitude !== null &&
    driver.current_longitude !== null &&
    driver.current_latitude !== undefined &&
    driver.current_longitude !== undefined;

  let formatted = rows.map((row) => {
    const distToPickup = hasDriverCoords
      ? calculateHaversineDistanceKm(
        Number(driver.current_latitude),
        Number(driver.current_longitude),
        Number(row.pickup_latitude),
        Number(row.pickup_longitude)
      )
      : null;

    return formatRideRequestRow(row, {
      distance_to_pickup_km: distToPickup
    });
  });

  if (radiusKm !== null && Number.isFinite(radiusKm) && radiusKm > 0 && hasDriverCoords) {
    formatted = formatted.filter(
      (item) => item.distance_to_pickup_km !== null && item.distance_to_pickup_km <= radiusKm
    );
  }

  if (hasDriverCoords) {
    formatted.sort(
      (a, b) =>
        (a.distance_to_pickup_km ?? 999) - (b.distance_to_pickup_km ?? 999) ||
        b.request_id - a.request_id
    );
  }

  return formatted;
};

/**
 * 5. قبول طلب رحلة من قِبل السائق وإنشاء رحلة فعلية في جدول rides
 *    (تتولى مشغلات trg_fn_rides_before_insert و trg_fn_rides_after_insert القفل والتحقق وتحديث الحالات)
 */
const acceptRideRequest = async (driverUserId, requestId, payload = {}) => {
  const ride = await db.withTransaction(async (client) => {
    const reqRes = await client.query(
      'SELECT * FROM ride_requests WHERE request_id = $1 FOR UPDATE',
      [requestId]
    );
    if (reqRes.rows.length === 0) {
      throw new AppError('طلب الرحلة غير موجود', 404, 'RIDE_REQUEST_NOT_FOUND');
    }

    const reqRow = reqRes.rows[0];
    let targetVehicleId = payload.vehicle_id ? Number(payload.vehicle_id) : null;

    if (targetVehicleId) {
      const vehRes = await client.query('SELECT * FROM vehicles WHERE vehicle_id = $1', [
        targetVehicleId
      ]);
      if (vehRes.rows.length === 0) {
        throw new AppError('المركبة المحددة غير موجودة', 404, 'VEHICLE_NOT_FOUND');
      }
      if (Number(vehRes.rows[0].driver_id) !== Number(driverUserId)) {
        throw new AppError('هذه المركبة لا تتبع حسابك كسائق', 403, 'FORBIDDEN_VEHICLE_OWNER');
      }
    } else {
      // اختيار مركبة السائق النشطة المطابقة لفئة الطلب تلقائياً
      const matchingVehRes = await client.query(
        `SELECT vehicle_id
         FROM vehicles
         WHERE driver_id = $1
           AND status = 'active'
           AND category_id = $2
         ORDER BY vehicle_id ASC
         LIMIT 1`,
        [driverUserId, reqRow.category_id]
      );

      if (matchingVehRes.rows.length === 0) {
        throw new AppError('لا توجد مركبة مفعّلة من الفئة المطلوبة', 422, 'BUSINESS_RULE_VIOLATION');
      }
      targetVehicleId = Number(matchingVehRes.rows[0].vehicle_id);
    }

    const insertRes = await client.query(
      `INSERT INTO rides (request_id, passenger_id, driver_id, vehicle_id, ride_status)
       VALUES ($1, $2, $3, $4, 'accepted')
       RETURNING ride_id`,
      [requestId, reqRow.passenger_id, driverUserId, targetVehicleId]
    );

    return getHydratedRideWithExecutor(client, insertRes.rows[0].ride_id);
  });
  const io = getIo();
  io?.to(`user:${ride.passenger_id}`)
    .to(`ride_${ride.ride_id}`)
    .to(`ride:${ride.ride_id}`)
    .to('admin:live-map')
    .emit('ride:accepted', ride);
  io?.to('drivers:online').emit('ride:request:taken', {
    request_id: ride.request_id,
    ride_id: ride.ride_id,
    driver_id: ride.driver_id
  });
  emitRideStatus(ride);
  return ride;
};

/**
 * 6. تحديث حالة الرحلة الفعلية وفق آلة الحالة في PostgreSQL:
 *    accepted -> arriving -> in_progress -> completed / cancelled
 */
const updateRideStatus = async (actorUser, rideId, payload = {}) => {
  const targetStatus = (
    payload.ride_status ?? payload.status
  ).trim();

  const updatedRide = await db.withTransaction(async (client) => {
    const rideRes = await client.query(
      `SELECT r.*, rq.estimated_distance_km, rq.estimated_duration_minutes
       FROM rides r
       JOIN ride_requests rq ON rq.request_id = r.request_id
       WHERE r.ride_id = $1
       FOR UPDATE OF r`,
      [rideId]
    );

    if (rideRes.rows.length === 0) {
      throw new AppError('الرحلة غير موجودة', 404, 'RIDE_NOT_FOUND');
    }

    const ride = rideRes.rows[0];
    const isDriverParty = Number(ride.driver_id) === Number(actorUser.userId);
    const isPassengerParty = Number(ride.passenger_id) === Number(actorUser.userId);
    const isAdminManager = Boolean(
      actorUser.permissions && actorUser.permissions.includes(PERMISSIONS.RIDES_MANAGE)
    );

    if (!isDriverParty && !isPassengerParty && !isAdminManager) {
      throw new AppError(
        'غير مصرح لك بتحديث حالة هذه الرحلة لأنك لست طرفاً فيها',
        403,
        'FORBIDDEN_RIDE_PARTY'
      );
    }

    if (targetStatus === RIDE_STATUS.CANCELLED) {
      let cancelledBy = CANCELLATION_PARTY.DRIVER;
      if (isPassengerParty && !isDriverParty) {
        cancelledBy = CANCELLATION_PARTY.PASSENGER;
      } else if (isAdminManager && !isDriverParty && !isPassengerParty) {
        cancelledBy = CANCELLATION_PARTY.ADMIN;
      }

      await client.query(
        `UPDATE rides
         SET ride_status = 'cancelled',
             cancelled_by = $1,
             cancellation_reason = $2
         WHERE ride_id = $3`,
        [cancelledBy, payload.cancellation_reason.trim(), rideId]
      );
    } else {
      // الانتقالات التشغيلية (arriving, in_progress, completed) مسموحة فقط لسائق الرحلة أو الإدارة المخولة
      if (!isDriverParty && !isAdminManager) {
        throw new AppError(
          'فقط سائق الرحلة المخصص يمكنه تحديث مراحل سير الرحلة (arriving / in_progress / completed)',
          403,
          'DRIVER_ONLY_STATUS_TRANSITION'
        );
      }

      if (targetStatus === RIDE_STATUS.COMPLETED) {
        const actualDistanceKm =
          payload.actual_distance_km !== undefined && payload.actual_distance_km !== null
            ? Number(payload.actual_distance_km)
            : Number(ride.estimated_distance_km);

        const actualDurationMinutes =
          payload.actual_duration_minutes !== undefined && payload.actual_duration_minutes !== null
            ? Number(payload.actual_duration_minutes)
            : null;

        await client.query(
          `UPDATE rides
           SET ride_status = 'completed',
               actual_distance_km = $1,
               actual_duration_minutes = COALESCE($2, actual_duration_minutes)
           WHERE ride_id = $3`,
          [actualDistanceKm, actualDurationMinutes, rideId]
        );
      } else {
        await client.query(
          `UPDATE rides
           SET ride_status = $1
           WHERE ride_id = $2`,
          [targetStatus, rideId]
        );
      }
    }

    return getHydratedRideWithExecutor(client, rideId);
  });
  emitRideStatus(updatedRide);
  return updatedRide;
};

/**
 * 7. جلب التفاصيل الكاملة لرحلة محددة (لأطرافها أو الإدارة المخولة)
 */
const getRideById = async (actorUser, rideId) => {
  const hydratedRide = await getHydratedRideWithExecutor(db, rideId);
  if (!hydratedRide) {
    throw new AppError('الرحلة غير موجودة', 404, 'RIDE_NOT_FOUND');
  }

  const isParty =
    Number(hydratedRide.passenger_id) === Number(actorUser.userId) ||
    Number(hydratedRide.driver_id) === Number(actorUser.userId);
  const hasAdminAccess = Boolean(
    actorUser.permissions &&
    (actorUser.permissions.includes(PERMISSIONS.RIDES_VIEW) ||
      actorUser.permissions.includes(PERMISSIONS.RIDES_MANAGE) ||
      actorUser.permissions.includes(PERMISSIONS.RIDES_TRACK))
  );

  if (!isParty && !hasAdminAccess) {
    throw new AppError(
      'غير مصرح لك بالاطلاع على تفاصيل هذه الرحلة',
      403,
      'FORBIDDEN_RIDE_ACCESS'
    );
  }

  return hydratedRide;
};

/**
 * 8. سجل رحلات المستخدم الحالي (راكباً أو سائقاً) مقسماً إلى صفحات
 */
const listMyRides = async (actorUser, query = {}) => {
  const page = Math.max(1, Number(query.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(query.limit) || 20));
  const offset = (page - 1) * limit;

  const params = [actorUser.userId];
  const conditions = ['(r.passenger_id = $1 OR r.driver_id = $1)'];

  if (query.status) {
    params.push(query.status.trim());
    conditions.push(`r.ride_status = $${params.length}`);
  }

  const whereSql = `WHERE ${conditions.join(' AND ')}`;

  const countRes = await db.query(
    `SELECT COUNT(*)::int AS total FROM rides r ${whereSql}`,
    params
  );
  const total = countRes.rows[0].total;

  params.push(limit, offset);
  const { rows } = await db.query(
    `${RIDE_HYDRATED_SELECT_SQL}
     ${whereSql}
     ORDER BY r.created_at DESC, r.ride_id DESC
     LIMIT $${params.length - 1} OFFSET $${params.length}`,
    params
  );

  return {
    items: rows.map((r) => formatRideRow(r)),
    total,
    page,
    limit
  };
};

/**
 * 9. استعراض ومراقبة جميع الرحلات في النظام للإدارة مع الفلترة والترقيم
 */
const listAdminRides = async (query = {}) => {
  const page = Math.max(1, Number(query.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(query.limit) || 20));
  const offset = (page - 1) * limit;

  const params = [];
  const conditions = [];

  if (query.status) {
    params.push(query.status.trim());
    conditions.push(`r.ride_status = $${params.length}`);
  }

  if (query.driver_id) {
    params.push(Number(query.driver_id));
    conditions.push(`r.driver_id = $${params.length}`);
  }

  if (query.passenger_id) {
    params.push(Number(query.passenger_id));
    conditions.push(`r.passenger_id = $${params.length}`);
  }

  if (query.from_date) {
    params.push(new Date(query.from_date).toISOString());
    conditions.push(`r.created_at >= $${params.length}`);
  }

  if (query.to_date) {
    params.push(new Date(query.to_date).toISOString());
    conditions.push(`r.created_at <= $${params.length}`);
  }

  const whereSql = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

  const countRes = await db.query(
    `SELECT COUNT(*)::int AS total FROM rides r ${whereSql}`,
    params
  );
  const total = countRes.rows[0].total;

  params.push(limit, offset);
  const { rows } = await db.query(
    `${RIDE_HYDRATED_SELECT_SQL}
     ${whereSql}
     ORDER BY r.created_at DESC, r.ride_id DESC
     LIMIT $${params.length - 1} OFFSET $${params.length}`,
    params
  );

  return {
    items: rows.map((r) => formatRideRow(r)),
    total,
    page,
    limit
  };
};

/**
 * 10. إلغاء إداري لرحلة نشطة + توثيق في سجل التدقيق الإداري (admin_audit_logs)
 */
const emitRideStatus = (ride) => {
  const io = getIo();
  io?.to(`ride_${ride.ride_id}`)
    .to(`ride:${ride.ride_id}`)
    .to(`user:${ride.passenger_id}`)
    .to(`user:${ride.driver_id}`)
    .to('admin:live-map').emit('ride:status:updated', ride);
  if (ride.ride_status === RIDE_STATUS.COMPLETED || ride.ride_status === RIDE_STATUS.CANCELLED) {
    const rooms = [`ride:${ride.ride_id}`, `ride_${ride.ride_id}`];
    io?.in(rooms).socketsLeave(rooms);
  }
};

const adminForceCancelRide = async (adminId, rideId, { cancellation_reason }, req) => {
  const updatedRide = await db.withTransaction(async (client) => {
    await client.query('SELECT ride_id FROM rides WHERE ride_id = $1 FOR UPDATE', [rideId]);
    const oldHydrated = await getHydratedRideWithExecutor(client, rideId);
    if (!oldHydrated) {
      throw new AppError('الرحلة غير موجودة', 404, 'RIDE_NOT_FOUND');
    }

    await client.query(
      `UPDATE rides
       SET ride_status = 'cancelled',
           cancelled_by = 'admin',
           cancellation_reason = $1
       WHERE ride_id = $2`,
      [cancellation_reason.trim(), rideId]
    );

    const newHydrated = await getHydratedRideWithExecutor(client, rideId);

    await logAdminAction(
      {
        adminId,
        actionType: 'ADMIN_CANCEL_RIDE',
        targetTable: 'rides',
        targetId: Number(rideId),
        oldData: {
          ride_status: oldHydrated.ride_status,
          driver_id: oldHydrated.driver_id,
          passenger_id: oldHydrated.passenger_id
        },
        newData: {
          ride_status: newHydrated.ride_status,
          cancelled_by: newHydrated.cancelled_by,
          cancellation_reason: newHydrated.cancellation_reason,
          cancelled_at: newHydrated.cancelled_at
        },
        req
      },
      client
    );

    return newHydrated;
  });
  emitRideStatus(updatedRide);
  return updatedRide;
};

/**
 * 11. إلغاء رحلة نشطة (PUT /api/v1/rides/:id/cancel) مع بث حدث ride_cancelled فوراً
 */
const cancelActiveRide = async (actorUser, rideId, payload = {}) => {
  const reason =
    String(payload.cancellation_reason || payload.reason || '').trim() ||
    'إلغاء من قِبل المستخدم';
  const io = getIo();
  // نحتفظ بالبث لغرف الرحلة قبل مغادرتها ولغرف المستخدمين والإدارة
  const updatedRide = await updateRideStatus(actorUser, rideId, {
    status: RIDE_STATUS.CANCELLED,
    cancellation_reason: reason
  });

  if (io) {
    io.to(`user:${updatedRide.passenger_id}`)
      .to(`user:${updatedRide.driver_id}`)
      .to('admin:live-map')
      .emit('ride_cancelled', {
        ...updatedRide,
        cancellation_reason: reason
      });
  }

  return updatedRide;
};

/**
 * 12. تعديل الوجهة أو نقطة الالتقاء لرحلة نشطة (PUT /api/v1/rides/:id/update-destination)
 * مع إعادة حساب المسافة والسعر التقديري عبر fn_calculate_fare وبث حدث ride_updated فوراً
 */
const updateRideDestination = async (actorUser, rideId, payload = {}) => {
  const numericRideId = Number(rideId);
  const numericActorId = Number(actorUser.userId);
  const activeStatuses = [
    RIDE_STATUS.ACCEPTED,
    RIDE_STATUS.ARRIVING,
    RIDE_STATUS.IN_PROGRESS
  ];

  const updatedRide = await db.withTransaction(async (client) => {
    const { rows } = await client.query(
      `SELECT
         r.ride_id,
         r.request_id,
         r.passenger_id,
         r.driver_id,
         r.ride_status,
         rq.pricing_id,
         rq.pickup_latitude,
         rq.pickup_longitude,
         rq.pickup_address,
         rq.dropoff_latitude,
         rq.dropoff_longitude,
         rq.dropoff_address
       FROM rides r
       JOIN ride_requests rq ON rq.request_id = r.request_id
       WHERE r.ride_id = $1
       FOR UPDATE OF r, rq`,
      [numericRideId]
    );

    if (rows.length === 0) {
      throw new AppError('الرحلة غير موجودة', 404, 'RIDE_NOT_FOUND');
    }

    const ride = rows[0];
    if (!activeStatuses.includes(ride.ride_status)) {
      throw new AppError('لا يمكن تعديل رحلة مكتملة أو ملغاة', 409, 'RIDE_NOT_ACTIVE');
    }

    const isParticipant =
      Number(ride.passenger_id) === numericActorId ||
      Number(ride.driver_id) === numericActorId;
    if (!isParticipant) {
      throw new AppError('غير مصرح لك بتعديل هذه الرحلة', 403, 'FORBIDDEN_RIDE_PARTY');
    }

    const canEditPickup = ride.ride_status !== RIDE_STATUS.IN_PROGRESS;
    const nextPickupLat =
      payload.pickup_latitude !== undefined && canEditPickup
        ? Number(payload.pickup_latitude)
        : Number(ride.pickup_latitude);
    const nextPickupLng =
      payload.pickup_longitude !== undefined && canEditPickup
        ? Number(payload.pickup_longitude)
        : Number(ride.pickup_longitude);
    const nextPickupAddr =
      payload.pickup_address && String(payload.pickup_address).trim().length > 1 && canEditPickup
        ? String(payload.pickup_address).trim()
        : ride.pickup_address;

    const nextDropoffLat =
      payload.dropoff_latitude !== undefined
        ? Number(payload.dropoff_latitude)
        : Number(ride.dropoff_latitude);
    const nextDropoffLng =
      payload.dropoff_longitude !== undefined
        ? Number(payload.dropoff_longitude)
        : Number(ride.dropoff_longitude);
    const nextDropoffAddr =
      payload.dropoff_address && String(payload.dropoff_address).trim().length > 1
        ? String(payload.dropoff_address).trim()
        : ride.dropoff_address;

    if (
      !Number.isFinite(nextPickupLat) ||
      nextPickupLat < -90 ||
      nextPickupLat > 90 ||
      !Number.isFinite(nextPickupLng) ||
      nextPickupLng < -180 ||
      nextPickupLng > 180 ||
      !Number.isFinite(nextDropoffLat) ||
      nextDropoffLat < -90 ||
      nextDropoffLat > 90 ||
      !Number.isFinite(nextDropoffLng) ||
      nextDropoffLng < -180 ||
      nextDropoffLng > 180
    ) {
      throw new AppError('إحداثيات المسار الجديد غير صالحة', 400, 'INVALID_COORDINATES');
    }

    const rawDistanceKm = calculateHaversineDistanceKm(
      nextPickupLat,
      nextPickupLng,
      nextDropoffLat,
      nextDropoffLng
    );
    const estimatedDistanceKm = Number(Math.max(0.1, rawDistanceKm).toFixed(2));
    const estimatedDurationMinutes = estimateDurationMinutes(estimatedDistanceKm);

    const { rows: fareRows } = await client.query(
      'SELECT fn_calculate_fare($1, $2, $3) AS estimated_fare',
      [Number(ride.pricing_id), estimatedDistanceKm, estimatedDurationMinutes]
    );
    const estimatedFare = Number(fareRows[0].estimated_fare);

    await client.query(
      `UPDATE ride_requests
       SET pickup_latitude = $2,
           pickup_longitude = $3,
           pickup_address = $4,
           dropoff_latitude = $5,
           dropoff_longitude = $6,
           dropoff_address = $7,
           estimated_distance_km = $8,
           estimated_duration_minutes = $9,
           estimated_fare = $10,
           pickup_location_id = CASE WHEN $2 <> pickup_latitude OR $3 <> pickup_longitude THEN NULL ELSE pickup_location_id END,
           dropoff_location_id = CASE WHEN $5 <> dropoff_latitude OR $6 <> dropoff_longitude THEN NULL ELSE dropoff_location_id END
       WHERE request_id = $1`,
      [
        Number(ride.request_id),
        nextPickupLat,
        nextPickupLng,
        nextPickupAddr,
        nextDropoffLat,
        nextDropoffLng,
        nextDropoffAddr,
        estimatedDistanceKm,
        estimatedDurationMinutes,
        estimatedFare
      ]
    );

    await client.query(
      `INSERT INTO notifications (user_id, ride_id, title, message, notification_type)
       VALUES ($1, $2, $3, $4, 'trip_update')`,
      [
        Number(ride.driver_id),
        numericRideId,
        'تم تعديل مسار الرحلة',
        `قام الراكب بتحديث الوجهة إلى: ${nextDropoffAddr} — الأجرة التقديرية الجديدة: ${estimatedFare.toFixed(0)} ر.ي`
      ]
    );

    return getHydratedRideWithExecutor(client, numericRideId);
  });

  const io = getIo();
  if (io && updatedRide) {
    const rooms = io
      .to(`ride_${updatedRide.ride_id}`)
      .to(`ride:${updatedRide.ride_id}`)
      .to(`user:${updatedRide.passenger_id}`)
      .to(`user:${updatedRide.driver_id}`)
      .to('admin:live-map');
    rooms.emit('ride_updated', updatedRide);
    rooms.emit('ride:status:updated', updatedRide);
  }

  return updatedRide;
};

module.exports = {
  createRideRequest,
  getMyActiveRideRequest,
  cancelRideRequest,
  listAvailableRideRequestsForDriver,
  acceptRideRequest,
  updateRideStatus,
  cancelActiveRide,
  updateRideDestination,
  getRideById,
  listMyRides,
  listAdminRides,
  adminForceCancelRide
};
