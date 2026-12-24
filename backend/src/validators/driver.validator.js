const {
  DRIVER_APPROVAL,
  DRIVER_AVAILABILITY,
  VEHICLE_STATUS,
  DOCUMENT_TYPE,
  DOCUMENT_STATUS
} = require('../constants/enums');
const { isNonEmptyString } = require('./auth.validator');

const POSITIVE_INT_REGEX = /^[1-9]\d*$/;
const DATE_ISO_REGEX = /^\d{4}-\d{2}-\d{2}$/;

const VEHICLE_DOCUMENT_TYPES = new Set([
  DOCUMENT_TYPE.CAR_REGISTRATION,
  DOCUMENT_TYPE.INSURANCE
]);
const PERSONAL_DOCUMENT_TYPES = new Set([
  DOCUMENT_TYPE.DRIVING_LICENSE,
  DOCUMENT_TYPE.IDENTITY_CARD
]);
const ALL_DOCUMENT_TYPES = new Set(Object.values(DOCUMENT_TYPE));
const ALL_VEHICLE_STATUSES = new Set(Object.values(VEHICLE_STATUS));
const ADMIN_APPROVAL_DECISIONS = new Set([
  DRIVER_APPROVAL.APPROVED,
  DRIVER_APPROVAL.REJECTED,
  DRIVER_APPROVAL.SUSPENDED
]);
const DOCUMENT_REVIEW_DECISIONS = new Set([
  DOCUMENT_STATUS.APPROVED,
  DOCUMENT_STATUS.REJECTED
]);
const MANUAL_AVAILABILITY_STATES = new Set([
  DRIVER_AVAILABILITY.ONLINE,
  DRIVER_AVAILABILITY.OFFLINE
]);

const isFutureCalendarDate = (dateStr) => {
  if (!isNonEmptyString(dateStr) || !DATE_ISO_REGEX.test(dateStr.trim())) {
    return false;
  }
  const clean = dateStr.trim();
  const parsed = new Date(`${clean}T00:00:00Z`);
  const [y, m, d] = clean.split('-').map(Number);
  const isValidCalendar =
    !Number.isNaN(parsed.getTime()) &&
    parsed.getUTCFullYear() === y &&
    parsed.getUTCMonth() + 1 === m &&
    parsed.getUTCDate() === d;

  if (!isValidCalendar) {
    return false;
  }

  const todayStr = new Date().toISOString().slice(0, 10);
  return clean > todayStr;
};

const validateIdParam = (req) => {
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

const validateUpdateDriverProfile = (req) => {
  const body = req.body || {};
  const errors = [];
  const hasLicenseNumber = Object.prototype.hasOwnProperty.call(body, 'license_number');
  const hasLicenseExpiry = Object.prototype.hasOwnProperty.call(body, 'license_expiry');

  if (!hasLicenseNumber && !hasLicenseExpiry) {
    errors.push({
      field: 'body',
      message: 'يجب إرسال رقم الرخصة (license_number) أو تاريخ انتهائها (license_expiry) للتحديث'
    });
    return errors;
  }

  if (hasLicenseNumber) {
    if (
      !isNonEmptyString(body.license_number) ||
      body.license_number.trim().length < 3 ||
      body.license_number.trim().length > 50
    ) {
      errors.push({
        field: 'license_number',
        message: 'رقم رخصة القيادة يجب أن يكون بين 3 و 50 محرفاً'
      });
    }
  }

  if (hasLicenseExpiry) {
    if (!isFutureCalendarDate(body.license_expiry)) {
      errors.push({
        field: 'license_expiry',
        message: 'تاريخ انتهاء رخصة القيادة يجب أن يكون بصيغة YYYY-MM-DD وتاريخاً مستقبلياً صالحاً'
      });
    }
  }

  return errors;
};

const validateVehicleFields = (body, { isPartial = false } = {}) => {
  const errors = [];
  const maxYear = new Date().getFullYear() + 1;

  const hasCategoryId = body.category_id !== undefined && body.category_id !== null;
  const hasCategoryCode = body.category_code !== undefined && body.category_code !== null;

  if (!isPartial && !hasCategoryId && !hasCategoryCode) {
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

  if (!isPartial || Object.prototype.hasOwnProperty.call(body, 'plate_number')) {
    if (
      !isNonEmptyString(body.plate_number) ||
      body.plate_number.trim().length < 3 ||
      body.plate_number.trim().length > 30
    ) {
      errors.push({
        field: 'plate_number',
        message: 'رقم اللوحة مطلوب ويجب أن يكون بين 3 و 30 محرفاً'
      });
    }
  }

  if (!isPartial || Object.prototype.hasOwnProperty.call(body, 'make')) {
    if (
      !isNonEmptyString(body.make) ||
      body.make.trim().length < 2 ||
      body.make.trim().length > 50
    ) {
      errors.push({
        field: 'make',
        message: 'ماركة المركبة (make) مطلوبة ويجب أن تكون بين 2 و 50 محرفاً'
      });
    }
  }

  if (!isPartial || Object.prototype.hasOwnProperty.call(body, 'model')) {
    if (
      !isNonEmptyString(body.model) ||
      body.model.trim().length < 1 ||
      body.model.trim().length > 50
    ) {
      errors.push({
        field: 'model',
        message: 'موديل المركبة (model) مطلوب ويجب أن يكون بين 1 و 50 محرفاً'
      });
    }
  }

  if (!isPartial || Object.prototype.hasOwnProperty.call(body, 'manufacture_year')) {
    const year = Number(body.manufacture_year);
    if (!Number.isInteger(year) || year < 1990 || year > maxYear) {
      errors.push({
        field: 'manufacture_year',
        message: `سنة الصنع يجب أن تكون عدداً صحيحاً بين 1990 و ${maxYear}`
      });
    }
  }

  if (!isPartial || Object.prototype.hasOwnProperty.call(body, 'color')) {
    if (
      !isNonEmptyString(body.color) ||
      body.color.trim().length < 2 ||
      body.color.trim().length > 30
    ) {
      errors.push({
        field: 'color',
        message: 'لون المركبة مطلوب ويجب أن يكون بين 2 و 30 محرفاً'
      });
    }
  }

  if (body.capacity !== undefined && body.capacity !== null) {
    const cap = Number(body.capacity);
    if (!Number.isInteger(cap) || cap < 1 || cap > 20) {
      errors.push({
        field: 'capacity',
        message: 'سعة المركبة يجب أن تكون عدداً صحيحاً بين 1 و 20 راكباً'
      });
    }
  }

  return errors;
};

const validateCreateVehicle = (req) => {
  return validateVehicleFields(req.body || {}, { isPartial: false });
};

const validateUpdateVehicle = (req) => {
  const errors = validateIdParam(req);
  const body = req.body || {};
  const allowedKeys = [
    'category_id',
    'category_code',
    'plate_number',
    'make',
    'model',
    'manufacture_year',
    'color',
    'capacity'
  ];

  const hasAny = allowedKeys.some((k) => Object.prototype.hasOwnProperty.call(body, k));
  if (!hasAny) {
    errors.push({
      field: 'body',
      message: 'يجب إرسال حقل واحد على الأقل لتحديث بيانات المركبة'
    });
    return errors;
  }

  errors.push(...validateVehicleFields(body, { isPartial: true }));
  return errors;
};

const validateUploadDocument = (req) => {
  const body = req.body || {};
  const errors = [];

  if (!isNonEmptyString(body.document_type) || !ALL_DOCUMENT_TYPES.has(body.document_type.trim())) {
    errors.push({
      field: 'document_type',
      message: `نوع الوثيقة مطلوب ويجب أن يكون أحد القيم: ${[...ALL_DOCUMENT_TYPES].join(', ')}`
    });
  } else {
    const docType = body.document_type.trim();
    const hasVehicleId = body.vehicle_id !== undefined && body.vehicle_id !== null && String(body.vehicle_id).trim() !== '';

    if (VEHICLE_DOCUMENT_TYPES.has(docType)) {
      if (!hasVehicleId || !POSITIVE_INT_REGEX.test(String(body.vehicle_id))) {
        errors.push({
          field: 'vehicle_id',
          message: 'وثائق المركبة (car_registration / insurance) تتطلب تمرير معرّف مركبة صالح (vehicle_id)'
        });
      }
    } else if (PERSONAL_DOCUMENT_TYPES.has(docType) && hasVehicleId) {
      errors.push({
        field: 'vehicle_id',
        message: 'الوثائق الشخصية (driving_license / identity_card) لا يجوز ربطها بمركبة (vehicle_id يجب أن يكون فارغاً)'
      });
    }
  }

  if (body.file_base64 !== undefined) {
    if (!isNonEmptyString(body.file_base64) || !isNonEmptyString(body.content_type) || body.file_url !== undefined) {
      errors.push({
        field: 'file_base64',
        message: 'أرسل الملف بصيغة Base64 مع نوع المحتوى أو أرسل رابطًا منفصلًا'
      });
    }
  } else if (!isNonEmptyString(body.file_url) || body.file_url.trim().length > 2048) {
    errors.push({
      field: 'file_url',
      message: 'رابط ملف الوثيقة (file_url) مطلوب وألا يتجاوز 2048 محرفاً'
    });
  }

  if (
    body.document_number !== undefined &&
    body.document_number !== null &&
    (typeof body.document_number !== 'string' || body.document_number.trim().length > 100)
  ) {
    errors.push({
      field: 'document_number',
      message: 'رقم الوثيقة يجب ألا يتجاوز 100 محرف'
    });
  }

  if (body.expiry_date !== undefined && body.expiry_date !== null && String(body.expiry_date).trim() !== '') {
    if (!isFutureCalendarDate(String(body.expiry_date))) {
      errors.push({
        field: 'expiry_date',
        message: 'تاريخ انتهاء الوثيقة يجب أن يكون بصيغة YYYY-MM-DD وتاريخاً مستقبلياً صالحاً'
      });
    }
  }

  return errors;
};

const validateUpdateAvailability = (req) => {
  const body = req.body || {};
  const errors = [];

  if (
    !isNonEmptyString(body.availability_status) ||
    !MANUAL_AVAILABILITY_STATES.has(body.availability_status.trim())
  ) {
    errors.push({
      field: 'availability_status',
      message: 'حالة التوفر المطلوبة يجب أن تكون online أو offline فقط'
    });
  }

  return errors;
};

const validateUpdateLocation = (req) => {
  const body = req.body || {};
  const errors = [];

  const lat = Number(body.latitude);
  const lng = Number(body.longitude);

  if ((lat === 0 && lng === 0) || [body.latitude, body.longitude].some(
    value => typeof value !== 'number' && (typeof value !== 'string' || !value.trim())
  )) {
    errors.push({ field: 'location', message: 'يلزم رصد صالح لموقع السائق' });
  }

  if (body.latitude === undefined || body.latitude === null || Number.isNaN(lat) || lat < -90 || lat > 90) {
    errors.push({
      field: 'latitude',
      message: 'خط العرض (latitude) مطلوب ويجب أن يكون رقماً بين -90 و 90'
    });
  }

  if (body.longitude === undefined || body.longitude === null || Number.isNaN(lng) || lng < -180 || lng > 180) {
    errors.push({
      field: 'longitude',
      message: 'خط الطول (longitude) مطلوب ويجب أن يكون رقماً بين -180 و 180'
    });
  }

  if (body.heading !== undefined && body.heading !== null) {
    const heading = Number(body.heading);
    if (Number.isNaN(heading) || heading < 0 || heading >= 360) {
      errors.push({
        field: 'heading',
        message: 'اتجاه الحركة (heading) يجب أن يكون رقماً بين 0 وأقل من 360'
      });
    }
  }

  // اختياري للتجارب والأجهزة التي تخزن النقاط مؤقتاً؛ لا يسمح بنقطة مستقبلية.
  if (body.observed_at !== undefined) {
    const time = Date.parse(body.observed_at);
    if (typeof body.observed_at !== 'string' || !/^\d{4}-\d\d-\d\dT/.test(body.observed_at) ||
        !Number.isFinite(time) || time > Date.now() + 60000) {
      errors.push({ field: 'observed_at', message: 'وقت الرصد يجب أن يكون ISO 8601 صالحاً وغير مستقبلي' });
    }
  }

  return errors;
};

const validateAdminDriverApproval = (req) => {
  const errors = validateIdParam(req);
  const body = req.body || {};

  if (
    !isNonEmptyString(body.approval_status) ||
    !ADMIN_APPROVAL_DECISIONS.has(body.approval_status.trim())
  ) {
    errors.push({
      field: 'approval_status',
      message: `قرار الاعتماد يجب أن يكون إحدى القيم: ${[...ADMIN_APPROVAL_DECISIONS].join(', ')}`
    });
    return errors;
  }

  const decision = body.approval_status.trim();
  const reason = body.reason ?? body.rejection_reason;

  if (decision === DRIVER_APPROVAL.REJECTED && !isNonEmptyString(reason)) {
    errors.push({
      field: 'reason',
      message: 'يجب توضيح سبب رفض اعتماد السائق (reason)'
    });
  }

  return errors;
};

const validateAdminReviewDocument = (req) => {
  const errors = validateIdParam(req);
  const body = req.body || {};

  if (
    !isNonEmptyString(body.verification_status) ||
    !DOCUMENT_REVIEW_DECISIONS.has(body.verification_status.trim())
  ) {
    errors.push({
      field: 'verification_status',
      message: `حالة مراجعة الوثيقة يجب أن تكون إحدى القيم: ${[...DOCUMENT_REVIEW_DECISIONS].join(', ')}`
    });
    return errors;
  }

  const decision = body.verification_status.trim();
  if (decision === DOCUMENT_STATUS.REJECTED && !isNonEmptyString(body.rejection_reason)) {
    errors.push({
      field: 'rejection_reason',
      message: 'سبب الرفض (rejection_reason) إلزامي عند رفض الوثيقة'
    });
  }

  return errors;
};

const validateAdminVehicleStatus = (req) => {
  const errors = validateIdParam(req);
  const body = req.body || {};

  if (!isNonEmptyString(body.status) || !ALL_VEHICLE_STATUSES.has(body.status.trim())) {
    errors.push({
      field: 'status',
      message: `حالة المركبة مطلوبة ويجب أن تكون إحدى القيم: ${[...ALL_VEHICLE_STATUSES].join(', ')}`
    });
  }

  return errors;
};

module.exports = {
  validateIdParam,
  validateUpdateDriverProfile,
  validateCreateVehicle,
  validateUpdateVehicle,
  validateUploadDocument,
  validateUpdateAvailability,
  validateUpdateLocation,
  validateAdminDriverApproval,
  validateAdminReviewDocument,
  validateAdminVehicleStatus
};
