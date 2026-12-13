const { RIDE_STATUS } = require('../constants/enums');
const { isNonEmptyString } = require('./auth.validator');

const POSITIVE_INT_REGEX = /^[1-9]\d*$/;
const UPDATABLE_RIDE_STATUSES = new Set([
  RIDE_STATUS.ARRIVING,
  RIDE_STATUS.IN_PROGRESS,
  RIDE_STATUS.COMPLETED,
  RIDE_STATUS.CANCELLED
]);

const validateRideIdParam = (req) => {
  const id = req.params?.id;
  if (!id || !POSITIVE_INT_REGEX.test(String(id))) {
    return [
      {
        field: 'id',
        message: 'المعرّف في المسار يجب أن يكون رقماً صحيحاً موجباً'
      }
    ];
  }
  return [];
};

const validateLatitude = (val, field, label, errors) => {
  const num = Number(val);
  if (val === undefined || val === null || Number.isNaN(num) || num < -90 || num > 90) {
    errors.push({
      field,
      message: `${label} مطلوب ويجب أن يكون رقماً بين -90 و 90`
    });
  }
};

const validateLongitude = (val, field, label, errors) => {
  const num = Number(val);
  if (val === undefined || val === null || Number.isNaN(num) || num < -180 || num > 180) {
    errors.push({
      field,
      message: `${label} مطلوب ويجب أن يكون رقماً بين -180 و 180`
    });
  }
};

const validateCreateRideRequest = (req) => {
  const body = req.body || {};
  const errors = [];

  const hasCategoryId = body.category_id !== undefined && body.category_id !== null;
  const hasCategoryCode = body.category_code !== undefined && body.category_code !== null;

  if (!hasCategoryId && !hasCategoryCode) {
    errors.push({
      field: 'category_id',
      message: 'يجب تحديد فئة المركبة عبر category_id أو category_code'
    });
  } else {
    if (hasCategoryId && !POSITIVE_INT_REGEX.test(String(body.category_id))) {
      errors.push({
        field: 'category_id',
        message: 'معرّف فئة المركبة (category_id) يجب أن يكون رقماً صحيحاً موجباً'
      });
    }
    if (hasCategoryCode && !isNonEmptyString(body.category_code)) {
      errors.push({
        field: 'category_code',
        message: 'رمز فئة المركبة (category_code) يجب أن يكون نصاً غير فارغ'
      });
    }
  }

  if (!isNonEmptyString(body.pickup_address) || body.pickup_address.trim().length > 300) {
    errors.push({
      field: 'pickup_address',
      message: 'عنوان نقطة الانطلاق (pickup_address) مطلوب وألا يتجاوز 300 حرف'
    });
  }

  validateLatitude(body.pickup_latitude, 'pickup_latitude', 'خط عرض الانطلاق (pickup_latitude)', errors);
  validateLongitude(body.pickup_longitude, 'pickup_longitude', 'خط طول الانطلاق (pickup_longitude)', errors);

  if (!isNonEmptyString(body.dropoff_address) || body.dropoff_address.trim().length > 300) {
    errors.push({
      field: 'dropoff_address',
      message: 'عنوان الوجهة (dropoff_address) مطلوب وألا يتجاوز 300 حرف'
    });
  }

  validateLatitude(body.dropoff_latitude, 'dropoff_latitude', 'خط عرض الوجهة (dropoff_latitude)', errors);
  validateLongitude(body.dropoff_longitude, 'dropoff_longitude', 'خط طول الوجهة (dropoff_longitude)', errors);

  if (
    body.pickup_location_id !== undefined &&
    body.pickup_location_id !== null &&
    !POSITIVE_INT_REGEX.test(String(body.pickup_location_id))
  ) {
    errors.push({
      field: 'pickup_location_id',
      message: 'معرّف معلم الانطلاق (pickup_location_id) يجب أن يكون رقماً صحيحاً موجباً'
    });
  }

  if (
    body.dropoff_location_id !== undefined &&
    body.dropoff_location_id !== null &&
    !POSITIVE_INT_REGEX.test(String(body.dropoff_location_id))
  ) {
    errors.push({
      field: 'dropoff_location_id',
      message: 'معرّف معلم الوجهة (dropoff_location_id) يجب أن يكون رقماً صحيحاً موجباً'
    });
  }

  return errors;
};

const validateAcceptRideRequest = (req) => {
  const errors = validateRideIdParam(req);
  const body = req.body || {};

  if (
    body.vehicle_id !== undefined &&
    body.vehicle_id !== null &&
    !POSITIVE_INT_REGEX.test(String(body.vehicle_id))
  ) {
    errors.push({
      field: 'vehicle_id',
      message: 'معرّف المركبة (vehicle_id) يجب أن يكون رقماً صحيحاً موجباً'
    });
  }

  return errors;
};

const validateUpdateRideStatus = (req) => {
  const errors = validateRideIdParam(req);
  const body = req.body || {};

  if (!isNonEmptyString(body.ride_status) || !UPDATABLE_RIDE_STATUSES.has(body.ride_status.trim())) {
    errors.push({
      field: 'ride_status',
      message: 'حالة الرحلة المطلوبة يجب أن تكون إحدى القيم: arriving, in_progress, completed, cancelled'
    });
  }

  if (body.actual_distance_km !== undefined && body.actual_distance_km !== null) {
    const dist = Number(body.actual_distance_km);
    if (Number.isNaN(dist) || dist < 0 || dist > 9999) {
      errors.push({
        field: 'actual_distance_km',
        message: 'المسافة الفعلية (actual_distance_km) يجب أن تكون رقماً غير سالب'
      });
    }
  }

  if (body.actual_duration_minutes !== undefined && body.actual_duration_minutes !== null) {
    const dur = Number(body.actual_duration_minutes);
    if (!Number.isInteger(dur) || dur < 0) {
      errors.push({
        field: 'actual_duration_minutes',
        message: 'المدة الفعلية (actual_duration_minutes) يجب أن تكون عدداً صحيحاً غير سالب'
      });
    }
  }

  if (
    body.cancellation_reason !== undefined &&
    body.cancellation_reason !== null &&
    (typeof body.cancellation_reason !== 'string' || body.cancellation_reason.trim().length > 500)
  ) {
    errors.push({
      field: 'cancellation_reason',
      message: 'سبب الإلغاء يجب ألا يتجاوز 500 حرف'
    });
  }

  return errors;
};

module.exports = {
  validateRideIdParam,
  validateCreateRideRequest,
  validateAcceptRideRequest,
  validateUpdateRideStatus
};
