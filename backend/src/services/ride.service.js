const db = require('../config/db');
const AppError = require('../utils/AppError');
const { calculateHaversineDistanceKm, estimateDurationMinutes } = require('../utils/geo');
const {
  DRIVER_APPROVAL,
  DRIVER_AVAILABILITY,
  VEHICLE_STATUS,
  RIDE_REQUEST_STATUS,
  RIDE_STATUS,
  CANCELLATION_PARTY
} = require('../constants/enums');
const { PERMISSIONS } = require('../constants/permissions');
const { getIo } = require('../sockets');

const ACTIVE_RIDE_STATUSES = [
  RIDE_STATUS.ACCEPTED,
  RIDE_STATUS.ARRIVING,
  RIDE_STATUS.IN_PROGRESS
];

const formatRideRequestRow = (row) => ({
  request_id: Number(row.request_id),
  passenger_id: Number(row.passenger_id),
  passenger_name: row.passenger_name || null,
  passenger_phone: row.passenger_phone || null,
  category_id: Number(row.category_id),
  category_code: row.category_code || null,
  category_name: row.category_name || null,
  pricing_id: Number(row.pricing_id),
  pickup_location_id: row.pickup_location_id !== null ? Number(row.pickup_location_id) : null,
  pickup_address: row.pickup_address,
  pickup_latitude: Number(row.pickup_latitude),
  pickup_longitude: Number(row.pickup_longitude),
  dropoff_location_id: row.dropoff_location_id !== null ? Number(row.dropoff_location_id) : null,
  dropoff_address: row.dropoff_address,
  dropoff_latitude: Number(row.dropoff_latitude),
  dropoff_longitude: Number(row.dropoff_longitude),
  estimated_distance_km: Number(row.estimated_distance_km),
  estimated_duration_minutes: Number(row.estimated_duration_minutes),
  estimated_fare: Number(row.estimated_fare),
  request_status: row.request_status,
  requested_at: row.requested_at,
  expires_at: row.expires_at,
  cancelled_at: row.cancelled_at
});

const formatRideRow = (row) => ({
  ride_id: Number(row.ride_id),
  request_id: Number(row.request_id),
  passenger_id: Number(row.passenger_id),
  passenger_name: row.passenger_name || null,
  passenger_phone: row.passenger_phone || null,
  driver_id: Number(row.driver_id),
  driver_name: row.driver_name || null,
  driver_phone: row.driver_phone || null,
  vehicle_id: Number(row.vehicle_id),
  plate_number: row.plate_number || null,
  vehicle_make: row.vehicle_make || null,
  vehicle_model: row.vehicle_model || null,
  vehicle_color: row.vehicle_color || null,
  category_id: row.category_id !== undefined ? Number(row.category_id) : null,
  category_code: row.category_code || null,
  category_name: row.category_name || null,
  pickup_address: row.pickup_address || null,
  pickup_latitude: row.pickup_latitude !== undefined ? Number(row.pickup_latitude) : null,
  pickup_longitude: row.pickup_longitude !== undefined ? Number(row.pickup_longitude) : null,
  dropoff_address: row.dropoff_address || null,
  dropoff_latitude: row.dropoff_latitude !== undefined ? Number(row.dropoff_latitude) : null,
  dropoff_longitude: row.dropoff_longitude !== undefined ? Number(row.dropoff_longitude) : null,
  estimated_distance_km:
    row.estimated_distance_km !== undefined && row.estimated_distance_km !== null
      ? Number(row.estimated_distance_km)
      : null,
  estimated_duration_minutes:
    row.estimated_duration_minutes !== undefined && row.estimated_duration_minutes !== null
      ? Number(row.estimated_duration_minutes)
      : null,
  estimated_fare:
    row.estimated_fare !== undefined && row.estimated_fare !== null
      ? Number(row.estimated_fare)
      : null,
  ride_status: row.ride_status,
  accepted_at: row.accepted_at,
  arrived_at: row.arrived_at,
  started_at: row.started_at,
  completed_at: row.completed_at,
  cancelled_at: row.cancelled_at,
  actual_distance_km:
    row.actual_distance_km !== null && row.actual_distance_km !== undefined
      ? Number(row.actual_distance_km)
      : null,
  actual_duration_minutes:
    row.actual_duration_minutes !== null && row.actual_duration_minutes !== undefined
      ? Number(row.actual_duration_minutes)
      : null,
  final_fare:
    row.final_fare !== null && row.final_fare !== undefined ? Number(row.final_fare) : null,
  payment_method: row.payment_method,
  cancelled_by: row.cancelled_by,
  cancellation_reason: row.cancellation_reason,
  created_at: row.created_at,
  updated_at: row.updated_at
});

const RIDE_DETAIL_SELECT = `
  SELECT
    r.ride_id,
    r.request_id,
    r.passenger_id,
    pu.full_name AS passenger_name,
    pu.phone AS passenger_phone,
    r.driver_id,
    du.full_name AS driver_name,
    du.phone AS driver_phone,
    r.vehicle_id,
    v.plate_number,
    v.make AS vehicle_make,
    v.model AS vehicle_model,
    v.color AS vehicle_color,
    rq.category_id,
    vc.category_code,
    vc.category_name,
    rq.pickup_address,
    rq.pickup_latitude,
    rq.pickup_longitude,
    rq.dropoff_address,
    rq.dropoff_latitude,
    rq.dropoff_longitude,
    rq.estimated_distance_km,
    rq.estimated_duration_minutes,
    rq.estimated_fare,
    r.ride_status,
    r.accepted_at,
    r.arrived_at,
    r.started_at,
    r.completed_at,
    r.cancelled_at,
    r.actual_distance_km,
    r.actual_duration_minutes,
    r.final_fare,
    r.payment_method,
    r.cancelled_by,
    r.cancellation_reason,
    r.created_at,
    r.updated_at
  FROM rides r
  JOIN ride_requests rq ON rq.request_id = r.request_id
  JOIN users pu ON pu.user_id = r.passenger_id
  JOIN users du ON du.user_id = r.driver_id
  JOIN vehicles v ON v.vehicle_id = r.vehicle_id
  JOIN vehicle_categories vc ON vc.category_id = rq.category_id
`;

const fetchRideDetailById = async (rideId, executor = db) => {
  const { rows } = await executor.query(`${RIDE_DETAIL_SELECT} WHERE r.ride_id = $1`, [
    Number(rideId)
  ]);
  return rows.length > 0 ? formatRideRow(rows[0]) : null;
};

/**
 * 1. إنشاء طلب رحلة جديد من الراكب + بثه عبر Socket.IO لغرفة drivers:online
 */
const createRideRequest = async (passengerId, payload) => {
  const numericPassengerId = Number(passengerId);
  let createdRequest;

  try {
    createdRequest = await db.withTransaction(async (client) => {
      // التحقق من وجود ملف الراكب
      const { rows: passRows } = await client.query(
        'SELECT user_id FROM passengers WHERE user_id = $1',
        [numericPassengerId]
      );
      if (passRows.length === 0) {
        throw new AppError('ملف الراكب غير موجود', 404, 'PASSENGER_NOT_FOUND');
      }

      // إنهاء أي طلبات معلّقة منتهية الصلاحية تلقائياً حتى لا تمنع إنشاء طلب جديد
      await client.query(
        `
        UPDATE ride_requests
        SET request_status = $1
        WHERE passenger_id = $2
          AND request_status = $3
          AND expires_at <= now()
        `,
        [RIDE_REQUEST_STATUS.EXPIRED, numericPassengerId, RIDE_REQUEST_STATUS.PENDING]
      );

      // تحديد الفئة وقاعدة التسعير النشطة
      const categoryFilter =
        payload.category_id !== undefined && payload.category_id !== null
          ? { clause: 'vc.category_id = $1', param: Number(payload.category_id) }
          : {
              clause: 'vc.category_code = $1',
              param: String(payload.category_code).trim().toLowerCase()
            };

      const { rows: catRows } = await client.query(
        `
        SELECT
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
        WHERE ${categoryFilter.clause}
          AND vc.is_active = TRUE
        ORDER BY pr.effective_from DESC
        LIMIT 1
        `,
        [categoryFilter.param]
      );

      if (catRows.length === 0) {
        throw new AppError(
          'فئة المركبة غير موجودة أو لا توجد لها قاعدة تسعير نشطة حالياً',
          404,
          'PRICING_RULE_NOT_FOUND'
        );
      }

      const { category_id: categoryId, pricing_id: pricingId } = catRows[0];

      const pickupLat = Number(payload.pickup_latitude);
      const pickupLng = Number(payload.pickup_longitude);
      const dropoffLat = Number(payload.dropoff_latitude);
      const dropoffLng = Number(payload.dropoff_longitude);

      const rawDistanceKm = calculateHaversineDistanceKm(
        pickupLat,
        pickupLng,
        dropoffLat,
        dropoffLng
      );
      // قيد schema.sql يشترط estimated_distance_km > 0
      const estimatedDistanceKm = Number(Math.max(0.1, rawDistanceKm).toFixed(2));
      const estimatedDurationMinutes = estimateDurationMinutes(estimatedDistanceKm);

      const { rows: fareRows } = await client.query(
        'SELECT fn_calculate_fare($1, $2, $3) AS estimated_fare',
        [pricingId, estimatedDistanceKm, estimatedDurationMinutes]
      );
      const estimatedFare = Number(fareRows[0].estimated_fare);

      const pickupLocationId =
        payload.pickup_location_id !== undefined && payload.pickup_location_id !== null
          ? Number(payload.pickup_location_id)
          : null;
      const dropoffLocationId =
        payload.dropoff_location_id !== undefined && payload.dropoff_location_id !== null
          ? Number(payload.dropoff_location_id)
          : null;

      const { rows: inserted } = await client.query(
        `
        INSERT INTO ride_requests (
          passenger_id,
          category_id,
          pricing_id,
          pickup_location_id,
          pickup_address,
          pickup_latitude,
          pickup_longitude,
          dropoff_location_id,
          dropoff_address,
          dropoff_latitude,
          dropoff_longitude,
          estimated_distance_km,
          estimated_duration_minutes,
          estimated_fare,
          expires_at
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, now() + INTERVAL '15 minutes')
        RETURNING request_id
        `,
        [
          numericPassengerId,
          categoryId,
          pricingId,
          pickupLocationId,
          payload.pickup_address.trim(),
          pickupLat,
          pickupLng,
          dropoffLocationId,
          payload.dropoff_address.trim(),
          dropoffLat,
          dropoffLng,
          estimatedDistanceKm,
          estimatedDurationMinutes,
          estimatedFare
        ]
      );

      const { rows: detailRows } = await client.query(
        `
        SELECT
          rq.*,
          u.full_name AS passenger_name,
          u.phone AS passenger_phone,
          vc.category_code,
          vc.category_name
        FROM ride_requests rq
        JOIN users u ON u.user_id = rq.passenger_id
        JOIN vehicle_categories vc ON vc.category_id = rq.category_id
        WHERE rq.request_id = $1
        `,
        [inserted[0].request_id]
      );

      return formatRideRequestRow(detailRows[0]);
    });
  } catch (error) {
    if (error?.code === '23505' && error.constraint === 'ux_requests_one_pending_per_passenger') {
      throw new AppError(
        'لديك بالفعل طلب رحلة قيد الانتظار، يرجى إلغاؤه أو انتظار انتهائه قبل إنشاء طلب جديد',
        409,
        'ACTIVE_PENDING_REQUEST_EXISTS'
      );
    }
    throw error;
  }

  // بث الطلب الجديد لحظياً لغرفة السائقين المتاحين والمراقبة الإدارية
  const io = getIo();
  if (io) {
    io.to('drivers:online').to('admin:live-map').emit('ride:request:new', createdRequest);
  }

  return createdRequest;
};

/**
 * 2. جلب طلبات الرحلات المفتوحة المتاحة للسائق المعتمد والمتصل
 */
const listAvailableRideRequests = async (driverId) => {
  const numericDriverId = Number(driverId);

  const { rows: drvRows } = await db.query(
    'SELECT user_id, approval_status, availability_status FROM drivers WHERE user_id = $1',
    [numericDriverId]
  );

  if (drvRows.length === 0) {
    throw new AppError('ملف السائق غير موجود', 404, 'DRIVER_NOT_FOUND');
  }

  const driver = drvRows[0];
  if (driver.approval_status !== DRIVER_APPROVAL.APPROVED) {
    throw new AppError(
      'حساب السائق غير معتمد بعد لاستعراض طلبات الرحلات',
      422,
      'DRIVER_NOT_APPROVED'
    );
  }

  if (driver.availability_status !== DRIVER_AVAILABILITY.ONLINE) {
    throw new AppError(
      'يجب أن تكون حالتك متصل (online) لاستعراض طلبات الرحلات المتاحة',
      422,
      'DRIVER_NOT_ONLINE'
    );
  }

  const { rows } = await db.query(
    `
    SELECT
      rq.*,
      u.full_name AS passenger_name,
      u.phone AS passenger_phone,
      vc.category_code,
      vc.category_name
    FROM ride_requests rq
    JOIN users u ON u.user_id = rq.passenger_id
    JOIN vehicle_categories vc ON vc.category_id = rq.category_id
    WHERE rq.request_status = $1
      AND rq.expires_at > now()
      AND rq.passenger_id <> $2
      AND EXISTS (
        SELECT 1
        FROM vehicles v
        WHERE v.driver_id = $2
          AND v.status = $3
      )
    ORDER BY
      CASE WHEN EXISTS (
        SELECT 1 FROM vehicles v2
        WHERE v2.driver_id = $2 AND v2.status = $3 AND v2.category_id = rq.category_id
      ) THEN 0 ELSE 1 END,
      rq.requested_at DESC
    `,
    [RIDE_REQUEST_STATUS.PENDING, numericDriverId, VEHICLE_STATUS.ACTIVE]
  );

  return rows.map(formatRideRequestRow);
};

/**
 * 3. قبول طلب رحلة داخل Transaction (المشغلات تتكفل بقفل الطلب وتحديث حالته وحالة السائق إلى on_trip)
 */
const acceptRideRequest = async (driverId, requestId, payload = {}) => {
  const numericDriverId = Number(driverId);
  const numericRequestId = Number(requestId);
  let createdRide;

  try {
    createdRide = await db.withTransaction(async (client) => {
      // قفل الطلب لمنع التنافس قبل البحث عن المركبة المناسبة
      const { rows: reqRows } = await client.query(
        'SELECT request_id, passenger_id, category_id, request_status, expires_at FROM ride_requests WHERE request_id = $1 FOR UPDATE',
        [numericRequestId]
      );

      if (reqRows.length === 0) {
        throw new AppError('طلب الرحلة غير موجود', 404, 'RIDE_REQUEST_NOT_FOUND');
      }

      const rideRequest = reqRows[0];
      if (rideRequest.request_status !== RIDE_REQUEST_STATUS.PENDING) {
        throw new AppError(
          `طلب الرحلة لم يعد متاحاً للقبول (الحالة الحالية: ${rideRequest.request_status})`,
          409,
          'RIDE_REQUEST_NOT_PENDING'
        );
      }

      if (new Date(rideRequest.expires_at).getTime() < Date.now()) {
        throw new AppError('انتهت مهلة طلب الرحلة', 422, 'RIDE_REQUEST_EXPIRED');
      }

      // تحديد المركبة المفعّلة (أولوية للمطابقة لنفس الفئة، وإلا أي مركبة مفعّلة للسائق)
      let vehicleId =
        payload.vehicle_id !== undefined && payload.vehicle_id !== null
          ? Number(payload.vehicle_id)
          : null;
      let vehicleCategoryId = Number(rideRequest.category_id);

      if (!vehicleId) {
        const { rows: vehRows } = await client.query(
          `
          SELECT vehicle_id, category_id
          FROM vehicles
          WHERE driver_id = $1
            AND status = $2
          ORDER BY
            CASE WHEN category_id = $3 THEN 0 ELSE 1 END,
            vehicle_id ASC
          LIMIT 1
          `,
          [numericDriverId, VEHICLE_STATUS.ACTIVE, rideRequest.category_id]
        );

        if (vehRows.length === 0) {
          throw new AppError(
            'لا توجد لديك مركبة مفعّلة لقبول الطلبات حالياً',
            422,
            'NO_MATCHING_ACTIVE_VEHICLE'
          );
        }
        vehicleId = Number(vehRows[0].vehicle_id);
        vehicleCategoryId = Number(vehRows[0].category_id);
      } else {
        const { rows: chosenVeh } = await client.query(
          'SELECT category_id FROM vehicles WHERE vehicle_id = $1 AND driver_id = $2',
          [vehicleId, numericDriverId]
        );
        if (chosenVeh.length > 0) {
          vehicleCategoryId = Number(chosenVeh[0].category_id);
        }
      }

      // إذا كانت مركبة السائق من فئة مختلفة، نحدّث فئة الطلب والتسعيرة النشطة داخل نفس المعاملة
      // لضمان التوافق التام مع قيد fk_requests_pricing_category ومشغل trg_fn_rides_before_insert
      if (vehicleCategoryId !== Number(rideRequest.category_id)) {
        const { rows: prRows } = await client.query(
          `
          SELECT pricing_id
          FROM pricing_rules
          WHERE category_id = $1 AND is_active = TRUE
          ORDER BY effective_from DESC
          LIMIT 1
          `,
          [vehicleCategoryId]
        );
        if (prRows.length > 0) {
          await client.query(
            `
            UPDATE ride_requests
            SET category_id = $1,
                pricing_id = $2
            WHERE request_id = $3
            `,
            [vehicleCategoryId, Number(prRows[0].pricing_id), numericRequestId]
          );
        }
      }

      // الإدراج في جدول rides:
      // trg_fn_rides_before_insert يضبط passenger_id و accepted_at ويتحقق من السائق والمركبة والطلب
      // trg_fn_rides_after_insert يحدّث ride_requests.request_status = 'accepted' و drivers.availability_status = 'on_trip'
      const { rows: inserted } = await client.query(
        `
        INSERT INTO rides (request_id, passenger_id, driver_id, vehicle_id, ride_status)
        VALUES ($1, $2, $3, $4, $5)
        RETURNING ride_id
        `,
        [
          numericRequestId,
          Number(rideRequest.passenger_id),
          numericDriverId,
          vehicleId,
          RIDE_STATUS.ACCEPTED
        ]
      );

      return fetchRideDetailById(inserted[0].ride_id, client);
    });
  } catch (error) {
    if (error?.code === '23505') {
      if (error.constraint === 'rides_request_id_key') {
        throw new AppError('تم قبول هذا الطلب مسبقاً من سائق آخر', 409, 'RIDE_ALREADY_ACCEPTED');
      }
      if (error.constraint === 'ux_rides_one_active_per_driver') {
        throw new AppError('لديك رحلة نشطة حالياً ولا يمكنك قبول رحلة أخرى', 409, 'DRIVER_HAS_ACTIVE_RIDE');
      }
      if (error.constraint === 'ux_rides_one_active_per_passenger') {
        throw new AppError('الراكب لديه رحلة نشطة بالفعل', 409, 'PASSENGER_HAS_ACTIVE_RIDE');
      }
    }
    throw error;
  }

  // بث إشعار القبول للراكب وإشعار إزالة الطلب لبقية السائقين المتاحين
  const io = getIo();
  if (io) {
    io.to(`user:${createdRide.passenger_id}`)
      .to(`ride_${createdRide.ride_id}`)
      .to(`ride:${createdRide.ride_id}`)
      .to('admin:live-map')
      .emit('ride:accepted', createdRide);

    io.to('drivers:online').emit('ride:request:taken', {
      request_id: createdRide.request_id,
      ride_id: createdRide.ride_id,
      driver_id: createdRide.driver_id
    });
  }

  return createdRide;
};

/**
 * 4. تحديث حالة الرحلة وفق آلة الحالات (accepted -> arriving -> in_progress -> completed / cancelled)
 * المشغلات تتكفل بحساب الأجرة النهائية والنقاط وإعادة السائق إلى online تلقائياً
 */
const updateRideStatus = async (actor, rideId, payload) => {
  const numericRideId = Number(rideId);
  const nextStatus = payload.ride_status.trim();
  const actorUserId = Number(actor.userId);
  const isAdminManager = (actor.permissions || []).includes(PERMISSIONS.RIDES_MANAGE);

  const updatedRide = await db.withTransaction(async (client) => {
    const { rows } = await client.query(
      `
      SELECT
        r.ride_id,
        r.request_id,
        r.passenger_id,
        r.driver_id,
        r.ride_status,
        rq.pricing_id,
        rq.estimated_distance_km,
        rq.estimated_duration_minutes,
        rq.estimated_fare
      FROM rides r
      JOIN ride_requests rq ON rq.request_id = r.request_id
      WHERE r.ride_id = $1
      FOR UPDATE OF r
      `,
      [numericRideId]
    );

    if (rows.length === 0) {
      throw new AppError('الرحلة غير موجودة', 404, 'RIDE_NOT_FOUND');
    }

    const ride = rows[0];
    const isDriver = Number(ride.driver_id) === actorUserId;
    const isPassenger = Number(ride.passenger_id) === actorUserId;

    if (nextStatus === RIDE_STATUS.CANCELLED) {
      if (!isDriver && !isPassenger && !isAdminManager) {
        throw new AppError('غير مصرح لك بإلغاء هذه الرحلة', 403, 'FORBIDDEN_RIDE_ACTION');
      }
    } else if (!isDriver && !isAdminManager) {
      throw new AppError(
        'فقط السائق المخصص للرحلة يمكنه تحديث حالتها',
        403,
        'FORBIDDEN_RIDE_ACTION'
      );
    }

    const setClauses = ['ride_status = $1'];
    const params = [nextStatus];

    if (nextStatus === RIDE_STATUS.COMPLETED) {
      const estDistanceKm = Number(ride.estimated_distance_km || 0.1);
      const estDurationMin = Number(ride.estimated_duration_minutes || 1);
      const estFare = Number(ride.estimated_fare || 0);

      const hasReportedDistance =
        payload.actual_distance_km !== undefined &&
        payload.actual_distance_km !== null &&
        Number.isFinite(Number(payload.actual_distance_km)) &&
        Number(payload.actual_distance_km) > 0;

      const reportedDistanceKm = hasReportedDistance
        ? Number(payload.actual_distance_km)
        : estDistanceKm;

      // إذا لم يغيّر العميل وجهته وكانت المسافة الفعلية ضمن فارق < 20% (أو المحاكي لم يتحرك)
      // نعتمد الأجرة التقديرية المحفوظة في الطلب (estimated_fare) كأجرة نهائية مطابقة تماماً
      const distanceDiffRatio =
        estDistanceKm > 0
          ? Math.abs(reportedDistanceKm - estDistanceKm) / estDistanceKm
          : 0;
      const useEstimatedFare =
        !hasReportedDistance || reportedDistanceKm <= 0.1 || distanceDiffRatio < 0.2;

      const actualDistanceKm = useEstimatedFare ? estDistanceKm : reportedDistanceKm;
      const actualDurationMinutes =
        payload.actual_duration_minutes !== undefined &&
        payload.actual_duration_minutes !== null &&
        !useEstimatedFare
          ? Number(payload.actual_duration_minutes)
          : estDurationMin;

      let finalFare = estFare;
      if (!useEstimatedFare) {
        // نفس معادلة التسعير الموحدة (fn_calculate_fare: base_fare + km + minute مع minimum_fare)
        const { rows: fareRows } = await client.query(
          'SELECT fn_calculate_fare($1, $2, $3) AS computed_fare',
          [Number(ride.pricing_id), actualDistanceKm, actualDurationMinutes]
        );
        finalFare = Number(fareRows[0]?.computed_fare ?? estFare);
      }

      params.push(actualDistanceKm);
      setClauses.push(`actual_distance_km = $${params.length}`);

      params.push(actualDurationMinutes);
      setClauses.push(`actual_duration_minutes = $${params.length}`);

      params.push(finalFare);
      setClauses.push(`final_fare = $${params.length}`);
    }

    if (nextStatus === RIDE_STATUS.CANCELLED) {
      const cancelledBy = isDriver
        ? CANCELLATION_PARTY.DRIVER
        : isPassenger
          ? CANCELLATION_PARTY.PASSENGER
          : CANCELLATION_PARTY.ADMIN;

      params.push(cancelledBy);
      setClauses.push(`cancelled_by = $${params.length}`);

      if (payload.cancellation_reason && payload.cancellation_reason.trim().length > 0) {
        params.push(payload.cancellation_reason.trim());
        setClauses.push(`cancellation_reason = $${params.length}`);
      }
    }

    params.push(numericRideId);
    await client.query(
      `UPDATE rides SET ${setClauses.join(', ')} WHERE ride_id = $${params.length}`,
      params
    );

    return fetchRideDetailById(numericRideId, client);
  });

  // بث التحديث اللحظي لغرفة الرحلة وللراكب والسائق ولوحة المراقبة
  const io = getIo();
  if (io) {
    io.to(`ride_${updatedRide.ride_id}`)
      .to(`ride:${updatedRide.ride_id}`)
      .to(`user:${updatedRide.passenger_id}`)
      .to(`user:${updatedRide.driver_id}`)
      .to('admin:live-map')
      .emit('ride:status:updated', updatedRide);
  }

  return updatedRide;
};

/**
 * 5. جلب الرحلة النشطة الحالية للمستخدم (سائقاً كان أو راكباً)
 */
const getActiveRideForUser = async (userId) => {
  const numericUserId = Number(userId);
  const { rows } = await db.query(
    `
    ${RIDE_DETAIL_SELECT}
    WHERE (r.driver_id = $1 OR r.passenger_id = $1)
      AND r.ride_status = ANY($2::ride_status_enum[])
    ORDER BY r.accepted_at DESC
    LIMIT 1
    `,
    [numericUserId, ACTIVE_RIDE_STATUSES]
  );

  return rows.length > 0 ? formatRideRow(rows[0]) : null;
};

/**
 * 6. جلب تفاصيل رحلة محددة بالمعرّف مع التحقق من صلاحية الوصول
 */
const getRideById = async (actor, rideId) => {
  const ride = await fetchRideDetailById(rideId);
  if (!ride) {
    throw new AppError('الرحلة غير موجودة', 404, 'RIDE_NOT_FOUND');
  }

  const actorUserId = Number(actor.userId);
  const isParticipant =
    ride.driver_id === actorUserId || ride.passenger_id === actorUserId;
  const canViewAll = (actor.permissions || []).some(
    (p) => p === PERMISSIONS.RIDES_VIEW || p === PERMISSIONS.RIDES_MANAGE
  );

  if (!isParticipant && !canViewAll) {
    throw new AppError('غير مصرح لك بعرض تفاصيل هذه الرحلة', 403, 'FORBIDDEN_RIDE_ACCESS');
  }

  return ride;
};

/**
 * 7. سجل الرحلات السابقة للمستخدم (المكتملة والملغاة أو جميعها)
 */
const listRideHistoryForUser = async (userId, { status = null } = {}) => {
  const numericUserId = Number(userId);
  const params = [numericUserId];
  let statusFilter = '';

  if (status && ['completed', 'cancelled', 'accepted', 'arriving', 'in_progress'].includes(String(status).trim())) {
    params.push(String(status).trim());
    statusFilter = ` AND r.ride_status = $${params.length}`;
  }

  const { rows } = await db.query(
    `
    ${RIDE_DETAIL_SELECT}
    WHERE (r.driver_id = $1 OR r.passenger_id = $1)
      ${statusFilter}
    ORDER BY r.created_at DESC
    LIMIT 100
    `,
    params
  );

  return rows.map(formatRideRow);
};

/**
 * 8. جلب طلبات الرحلات المجدولة / القادمة المتاحة للسائق
 */
const listScheduledRideRequests = async (driverId) => {
  const numericDriverId = Number(driverId);

  const { rows } = await db.query(
    `
    SELECT
      rq.*,
      u.full_name AS passenger_name,
      u.phone AS passenger_phone,
      vc.category_code,
      vc.category_name
    FROM ride_requests rq
    JOIN users u ON u.user_id = rq.passenger_id
    JOIN vehicle_categories vc ON vc.category_id = rq.category_id
    WHERE rq.request_status = $1
      AND rq.expires_at > now()
      AND rq.passenger_id <> $2
      AND EXISTS (
        SELECT 1
        FROM vehicles v
        WHERE v.driver_id = $2
          AND v.status = $3
          AND v.category_id = rq.category_id
      )
    ORDER BY rq.expires_at ASC
    LIMIT 50
    `,
    [RIDE_REQUEST_STATUS.PENDING, numericDriverId, VEHICLE_STATUS.ACTIVE]
  );

  return rows.map((row) => ({
    ...formatRideRequestRow(row),
    is_scheduled: new Date(row.expires_at).getTime() - new Date(row.requested_at).getTime() > 10 * 60 * 1000,
    scheduled_at: row.expires_at
  }));
};

/**
 * 9. إلغاء طلب رحلة معلّق من قِبل الراكب (تطبيق قيد chk_requests_cancelled_at)
 */
const cancelRideRequest = async (passengerId, requestId) => {
  const numericPassengerId = Number(passengerId);
  const numericRequestId = Number(requestId);

  const { rows } = await db.query(
    `
    UPDATE ride_requests
    SET request_status = $1,
        cancelled_at = now()
    WHERE request_id = $2
      AND passenger_id = $3
      AND request_status = $4
    RETURNING *
    `,
    [RIDE_REQUEST_STATUS.CANCELLED, numericRequestId, numericPassengerId, RIDE_REQUEST_STATUS.PENDING]
  );

  if (rows.length === 0) {
    throw new AppError(
      'طلب الرحلة غير موجود أو لم يعد في حالة الانتظار',
      404,
      'RIDE_REQUEST_NOT_CANCELLABLE'
    );
  }

  const cancelled = formatRideRequestRow(rows[0]);
  const io = getIo();
  if (io) {
    io.to('drivers:online').to('admin:live-map').emit('ride:request:cancelled', {
      request_id: cancelled.request_id,
      passenger_id: cancelled.passenger_id
    });
  }
  return cancelled;
};

/**
 * 10. إلغاء رحلة نشطة (PUT /api/v1/rides/:id/cancel) مع بث حدث ride_cancelled فوراً
 */
const cancelActiveRide = async (actor, rideId, payload = {}) => {
  const reason = String(payload.cancellation_reason || payload.reason || '').trim() || 'إلغاء من قِبل المستخدم';
  const updatedRide = await updateRideStatus(actor, rideId, {
    status: 'cancelled',
    cancellation_reason: reason
  });

  const io = getIo();
  if (io) {
    io.to(`ride_${updatedRide.ride_id}`)
      .to(`ride:${updatedRide.ride_id}`)
      .to(`user:${updatedRide.passenger_id}`)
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
 * 11. تعديل الوجهة أو نقطة الالتقاء لرحلة نشطة (PUT /api/v1/rides/:id/update-destination)
 * مع إعادة حساب المسافة والسعر التقديري في قاعدة البيانات وبث حدث ride_updated فوراً
 */
const updateRideDestination = async (actor, rideId, payload = {}) => {
  const numericRideId = Number(rideId);
  const numericActorId = Number(actor.userId);

  const updatedRide = await db.withTransaction(async (client) => {
    const { rows } = await client.query(
      `
      SELECT r.ride_id, r.request_id, r.passenger_id, r.driver_id, r.pricing_id, r.ride_status,
             r.pickup_latitude, r.pickup_longitude, r.pickup_address,
             r.dropoff_latitude, r.dropoff_longitude, r.dropoff_address
      FROM rides r
      WHERE r.ride_id = $1
      FOR UPDATE
      `,
      [numericRideId]
    );

    if (rows.length === 0) {
      throw new AppError('الرحلة غير موجودة', 404, 'RIDE_NOT_FOUND');
    }

    const ride = rows[0];
    if (!ACTIVE_RIDE_STATUSES.includes(ride.ride_status)) {
      throw new AppError('لا يمكن تعديل رحلة مكتملة أو ملغاة', 409, 'RIDE_NOT_ACTIVE');
    }

    const isParticipant =
      Number(ride.passenger_id) === numericActorId ||
      Number(ride.driver_id) === numericActorId;
    if (!isParticipant) {
      throw new AppError('غير مصرح لك بتعديل هذه الرحلة', 403, 'FORBIDDEN');
    }

    const nextPickupLat =
      payload.pickup_latitude !== undefined && ride.ride_status !== 'in_progress'
        ? Number(payload.pickup_latitude)
        : Number(ride.pickup_latitude);
    const nextPickupLng =
      payload.pickup_longitude !== undefined && ride.ride_status !== 'in_progress'
        ? Number(payload.pickup_longitude)
        : Number(ride.pickup_longitude);
    const nextPickupAddr =
      payload.pickup_address && String(payload.pickup_address).trim().length > 1 && ride.ride_status !== 'in_progress'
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
      !Number.isFinite(nextPickupLng) ||
      !Number.isFinite(nextDropoffLat) ||
      !Number.isFinite(nextDropoffLng)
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
      'SELECT fn_calculate_estimated_fare($1, $2, $3) AS estimated_fare',
      [ride.pricing_id, estimatedDistanceKm, estimatedDurationMinutes]
    );
    const estimatedFare = Number(fareRows[0].estimated_fare);

    await client.query(
      `
      UPDATE rides
      SET pickup_latitude = $2,
          pickup_longitude = $3,
          pickup_address = $4,
          dropoff_latitude = $5,
          dropoff_longitude = $6,
          dropoff_address = $7,
          estimated_distance_km = $8,
          estimated_duration_minutes = $9,
          estimated_fare = $10,
          updated_at = now()
      WHERE ride_id = $1
      `,
      [
        numericRideId,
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

    if (ride.request_id) {
      await client.query(
        `
        UPDATE ride_requests
        SET pickup_latitude = $2,
            pickup_longitude = $3,
            pickup_address = $4,
            dropoff_latitude = $5,
            dropoff_longitude = $6,
            dropoff_address = $7,
            estimated_distance_km = $8,
            estimated_duration_minutes = $9,
            estimated_fare = $10,
            updated_at = now()
        WHERE request_id = $1
        `,
        [
          ride.request_id,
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
    }

    await client.query(
      `
      INSERT INTO notifications (user_id, ride_id, title, message, notification_type)
      VALUES ($1, $2, $3, $4, 'trip_update')
      `,
      [
        ride.driver_id,
        numericRideId,
        'تم تعديل مسار الرحلة',
        `قام الراكب بتحديث الوجهة إلى: ${nextDropoffAddr} — الأجرة التقديرية الجديدة: ${estimatedFare.toFixed(0)} ر.ي`
      ]
    );

    return fetchRideDetailById(numericRideId, client);
  });

  const io = getIo();
  if (io && updatedRide) {
    io.to(`ride_${updatedRide.ride_id}`)
      .to(`ride:${updatedRide.ride_id}`)
      .to(`user:${updatedRide.passenger_id}`)
      .to(`user:${updatedRide.driver_id}`)
      .to('admin:live-map')
      .emit('ride_updated', updatedRide);
  }

  return updatedRide;
};

module.exports = {
  createRideRequest,
  listAvailableRideRequests,
  listScheduledRideRequests,
  acceptRideRequest,
  cancelRideRequest,
  cancelActiveRide,
  updateRideDestination,
  updateRideStatus,
  getActiveRideForUser,
  getRideById,
  listRideHistoryForUser
};
