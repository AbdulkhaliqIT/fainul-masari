const { RIDE_STATUS, RIDE_REQUEST_STATUS } = require('../constants/enums');
const { isNonEmptyString } = require('./auth.validator');

const POSITIVE_INT_REGEX = /^[1-9]\d*$/;
const CATEGORY_CODE_REGEX = /^[a-zA-Z0-9_-]{2,30}$/;

const ALLOWED_RIDE_TRANSITION_STATUSES = new Set([
  RIDE_STATUS.ARRIVING,
  RIDE_STATUS.IN_PROGRESS,
  RIDE_STATUS.COMPLETED,
  RIDE_STATUS.CANCELLED
]);

const ALL_RIDE_STATUSES = new Set(Object.values(RIDE_STATUS));
const ALL_REQUEST_STATUSES = new Set(Object.values(RIDE_REQUEST_STATUS));

const isPositiveInt = (val) => {
  if (typeof val === 'number') {
    return Number.isInteger(val) && val > 0;
  }
  if (typeof val === 'string') {
    return POSITIVE_INT_REGEX.test(val.trim());
  }
  return false;
};

const isFiniteNumber = (val) => {
  if (typeof val !== 'number' && (typeof val !== 'string' || !val.trim())) {
    return false;
  }
  return Number.isFinite(Number(val));
};

const isValidLat = (val) => isFiniteNumber(val) && Number(val) >= -90 && Number(val) <= 90;
const isValidLng = (val) => isFiniteNumber(val) && Number(val) >= -180 && Number(val) <= 180;

/**
 * التحقق من معرف المسار (:id أو :rideId أو :requestId)
 */
const validateRideIdParam = (req) => {
  const rawId = req.params?.id ?? req.params?.rideId ?? req.params?.requestId;
  if (!isPositiveInt(rawId)) {
    return [
      {
        field: 'id',
        message: 'المعرّف في المسار يجب أن يكون رقماً صحيحاً موجباً'
      }
    ];
  }
  return [];
};

const validateRequestIdParam = validateRideIdParam;

/**
 * التحقق من إنشاء طلب رحلة جديد (POST /api/v1/ride-requests)
 */
const validateCreateRideRequest = (req) => {
  const body = req.body || {};
  const errors = [];

  const hasCategoryId = body.category_id !== undefined && body.category_id !== null;
  const hasCategoryCode = body.category_code !== undefined && body.category_code !== null;

  if (!hasCategoryId && !hasCategoryCode) {
    errors.push({
      field: 'category_id',
      message: 'يجب تحديد فئة المركبة المطلوبة عبر (category_id) أو (category_code)'
    });
  } else {
    if (hasCategoryId && !isPositiveInt(body.category_id)) {
      errors.push({
        field: 'category_id',
        message: 'معرف فئة المركبة (category_id) يجب أن يكون رقماً صحيحاً موجباً'
      });
    }
    if (
      hasCategoryCode &&
      (!isNonEmptyString(body.category_code) || !CATEGORY_CODE_REGEX.test(body.category_code.trim()))
    ) {
      errors.push({
        field: 'category_code',
        message: 'كود فئة المركبة (category_code) غير صالح'
      });
    }
  }

  const pickupLocationId = body.pickup_location_id;
  const pickupLat =
    body.pickup_lat !== undefined ? body.pickup_lat : body.pickup_latitude;
  const pickupLng =
    body.pickup_lng !== undefined ? body.pickup_lng : body.pickup_longitude;

  const hasPickupLocId = pickupLocationId !== undefined && pickupLocationId !== null;
  const hasPickupCoords = pickupLat !== undefined || pickupLng !== undefined;

  if (!hasPickupLocId && !hasPickupCoords) {
    errors.push({
      field: 'pickup',
      message:
        'يجب تحديد نقطة الانطلاق إما عبر معرف معلم مرجعي (pickup_location_id) أو عبر الإحداثيات (pickup_lat و pickup_lng)'
    });
  } else {
    if (hasPickupLocId && !isPositiveInt(pickupLocationId)) {
      errors.push({
        field: 'pickup_location_id',
        message: 'معرف معلم الانطلاق (pickup_location_id) يجب أن يكون رقماً صحيحاً موجباً'
      });
    }
    if (hasPickupCoords) {
      if (!isValidLat(pickupLat)) {
        errors.push({
          field: 'pickup_lat',
          message: 'خط عرض الانطلاق (pickup_lat) يجب أن يكون بين -90 و 90'
        });
      }
      if (!isValidLng(pickupLng)) {
        errors.push({
          field: 'pickup_lng',
          message: 'خط طول الانطلاق (pickup_lng) يجب أن يكون بين -180 و 180'
        });
      }
    }
  }

  const dropoffLocationId = body.dropoff_location_id;
  const dropoffLat =
    body.dropoff_lat !== undefined ? body.dropoff_lat : body.dropoff_latitude;
  const dropoffLng =
    body.dropoff_lng !== undefined ? body.dropoff_lng : body.dropoff_longitude;

  const hasDropoffLocId = dropoffLocationId !== undefined && dropoffLocationId !== null;
  const hasDropoffCoords = dropoffLat !== undefined || dropoffLng !== undefined;

  if (!hasDropoffLocId && !hasDropoffCoords) {
    errors.push({
      field: 'dropoff',
      message:
        'يجب تحديد نقطة الوصول إما عبر معرف معلم مرجعي (dropoff_location_id) أو عبر الإحداثيات (dropoff_lat و dropoff_lng)'
    });
  } else {
    if (hasDropoffLocId && !isPositiveInt(dropoffLocationId)) {
      errors.push({
        field: 'dropoff_location_id',
        message: 'معرف معلم الوصول (dropoff_location_id) يجب أن يكون رقماً صحيحاً موجباً'
      });
    }
    if (hasDropoffCoords) {
      if (!isValidLat(dropoffLat)) {
        errors.push({
          field: 'dropoff_lat',
          message: 'خط عرض الوصول (dropoff_lat) يجب أن يكون بين -90 و 90'
        });
      }
      if (!isValidLng(dropoffLng)) {
        errors.push({
          field: 'dropoff_lng',
          message: 'خط طول الوصول (dropoff_lng) يجب أن يكون بين -180 و 180'
        });
      }
    }
  }

  if (body.pickup_address !== undefined && body.pickup_address !== null) {
    if (!isNonEmptyString(body.pickup_address) || body.pickup_address.trim().length > 500) {
      errors.push({
        field: 'pickup_address',
        message: 'عنوان الانطلاق (pickup_address) يجب أن يكون نصاً لا يتجاوز 500 محرف'
      });
    }
  }

  if (body.dropoff_address !== undefined && body.dropoff_address !== null) {
    if (!isNonEmptyString(body.dropoff_address) || body.dropoff_address.trim().length > 500) {
      errors.push({
        field: 'dropoff_address',
        message: 'عنوان الوصول (dropoff_address) يجب أن يكون نصاً لا يتجاوز 500 محرف'
      });
    }
  }

  const notes = body.notes !== undefined ? body.notes : body.passenger_notes;
  if (notes !== undefined && notes !== null) {
    if (typeof notes !== 'string' || notes.trim().length > 500) {
      errors.push({
        field: 'notes',
        message: 'ملاحظات الطلب يجب أن تكون نصاً لا يتجاوز 500 محرف'
      });
    }
  }

  return errors;
};

/**
 * التحقق من قبول طلب رحلة من قِبل السائق (POST /api/v1/driver/ride-requests/:id/accept)
 */
const validateAcceptRideRequest = (req) => {
  const errors = validateRequestIdParam(req);
  const body = req.body || {};

  if (body.vehicle_id !== undefined && body.vehicle_id !== null) {
    if (!isPositiveInt(body.vehicle_id)) {
      errors.push({
        field: 'vehicle_id',
        message: 'معرف المركبة (vehicle_id) يجب أن يكون رقماً صحيحاً موجباً'
      });
    }
  }

  return errors;
};

/**
 * التحقق من إلغاء طلب رحلة معلّق من قِبل الراكب (PATCH /api/v1/ride-requests/:id/cancel)
 */
const validateCancelRideRequest = (req) => {
  const errors = validateRequestIdParam(req);
  const body = req.body || {};

  if (
    !isNonEmptyString(body.cancellation_reason) ||
    body.cancellation_reason.trim().length < 2 ||
    body.cancellation_reason.trim().length > 500
  ) {
    errors.push({
      field: 'cancellation_reason',
      message: 'سبب إلغاء الطلب (cancellation_reason) مطلوب ويجب أن يكون بين 2 و 500 محرف'
    });
  }

  return errors;
};

const validateCancelPendingRequest = (req) =>
  req.body?.cancellation_reason == null ? validateRequestIdParam(req) : validateCancelRideRequest(req);

/**
 * التحقق من تحديث حالة الرحلة الفعلية (PATCH /api/v1/rides/:id/status)
 */
const validateUpdateRideStatus = (req) => {
  const errors = validateRideIdParam(req);
  const body = req.body || {};

  const targetStatus = body.ride_status ?? body.status;

  if (!isNonEmptyString(targetStatus) || !ALLOWED_RIDE_TRANSITION_STATUSES.has(targetStatus.trim())) {
    errors.push({
      field: 'status',
      message:
        'حالة الرحلة الجديدة (status) مطلوبة ويجب أن تكون إحدى القيم: arriving, in_progress, completed, cancelled'
    });
    return errors;
  }

  if (body.status != null && body.ride_status != null && body.status !== body.ride_status) {
    errors.push({ field: 'ride_status', message: 'يجب أن تتطابق قيمتا status و ride_status' });
  }

  const normalizedStatus = targetStatus.trim();

  if (normalizedStatus === RIDE_STATUS.CANCELLED) {
    if (
      !isNonEmptyString(body.cancellation_reason) ||
      body.cancellation_reason.trim().length < 2 ||
      body.cancellation_reason.trim().length > 500
    ) {
      errors.push({
        field: 'cancellation_reason',
        message: 'سبب إلغاء الرحلة (cancellation_reason) إلزامي عند الإلغاء ويجب أن يكون بين 2 و 500 محرف'
      });
    }
  }

  if (body.actual_distance_km !== undefined && body.actual_distance_km !== null) {
    if (!isFiniteNumber(body.actual_distance_km) || Number(body.actual_distance_km) <= 0) {
      errors.push({
        field: 'actual_distance_km',
        message: 'المسافة الفعلية (actual_distance_km) يجب أن تكون رقماً موجباً أكبر من الصفر'
      });
    }
  }

  if (body.actual_duration_minutes !== undefined && body.actual_duration_minutes !== null) {
    const dur = Number(body.actual_duration_minutes);
    if (!Number.isInteger(dur) || dur < 0) {
      errors.push({
        field: 'actual_duration_minutes',
        message: 'المدة الفعلية بالدقائق (actual_duration_minutes) يجب أن تكون عدداً صحيحاً غير سالب'
      });
    }
  }

  return errors;
};

/**
 * التحقق من معاملات استعراض الرحلات (GET /api/v1/rides/my و GET /api/v1/admin/rides)
 */
const validateListRidesQuery = (req) => {
  const query = req.query || {};
  const errors = [];

  if (query.page !== undefined && !isPositiveInt(query.page)) {
    errors.push({
      field: 'page',
      message: 'رقم الصفحة (page) يجب أن يكون رقماً صحيحاً موجباً'
    });
  }

  if (query.limit !== undefined) {
    if (!isPositiveInt(query.limit) || Number(query.limit) > 100) {
      errors.push({
        field: 'limit',
        message: 'عدد العناصر في الصفحة (limit) يجب أن يكون بين 1 و 100'
      });
    }
  }

  if (query.status !== undefined) {
    if (
      !isNonEmptyString(query.status) ||
      (!ALL_RIDE_STATUSES.has(query.status.trim()) && !ALL_REQUEST_STATUSES.has(query.status.trim()))
    ) {
      errors.push({
        field: 'status',
        message: 'حالة الفلترة (status) غير صالحة'
      });
    }
  }

  if (query.driver_id !== undefined && !isPositiveInt(query.driver_id)) {
    errors.push({
      field: 'driver_id',
      message: 'معرف السائق (driver_id) يجب أن يكون رقماً صحيحاً موجباً'
    });
  }

  if (query.passenger_id !== undefined && !isPositiveInt(query.passenger_id)) {
    errors.push({
      field: 'passenger_id',
      message: 'معرف الراكب (passenger_id) يجب أن يكون رقماً صحيحاً موجباً'
    });
  }

  if (query.from_date !== undefined && Number.isNaN(Date.parse(query.from_date))) {
    errors.push({
      field: 'from_date',
      message: 'تاريخ البداية (from_date) غير صالح'
    });
  }

  if (query.to_date !== undefined && Number.isNaN(Date.parse(query.to_date))) {
    errors.push({
      field: 'to_date',
      message: 'تاريخ النهاية (to_date) غير صالح'
    });
  }

  return errors;
};

module.exports = {
  validateRideIdParam,
  validateRequestIdParam,
  validateCreateRideRequest,
  validateAcceptRideRequest,
  validateCancelRideRequest,
  validateCancelPendingRequest,
  validateUpdateRideStatus,
  validateListRidesQuery
};

