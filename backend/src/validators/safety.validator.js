const {
  COMPLAINT_STATUS,
  LOST_ITEM_STATUS,
  SOS_STATUS
} = require('../constants/enums');
const { isNonEmptyString } = require('./auth.validator');

const POSITIVE_INT_REGEX = /^[1-9]\d*$/;
const PHONE_EMERGENCY_REGEX = /^\+?[0-9]{3,15}$/;

const VALID_COMPLAINT_STATUSES = new Set(Object.values(COMPLAINT_STATUS));
const VALID_LOST_ITEM_STATUSES = new Set(Object.values(LOST_ITEM_STATUS));
const VALID_SOS_STATUSES = new Set([
  ...Object.values(SOS_STATUS),
  'responded' // مرادف تشغيلي لـ acknowledged
]);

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
  if (val === null || val === undefined || val === '' || typeof val === 'boolean') {
    return false;
  }
  return Number.isFinite(Number(val));
};

const isValidLat = (val) => isFiniteNumber(val) && Number(val) >= -90 && Number(val) <= 90;
const isValidLng = (val) => isFiniteNumber(val) && Number(val) >= -180 && Number(val) <= 180;

/**
 * التحقق من معرف المسار (:id أو :rideId)
 */
const validateIdParam = (req) => {
  const rawId = req.params?.id ?? req.params?.rideId;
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

/**
 * 1. التحقق من إضافة تقييم للرحلة (POST /api/v1/ratings أو POST /api/v1/rides/:rideId/ratings)
 */
const validateCreateRating = (req) => {
  const body = req.body || {};
  const errors = [];

  const rideId = req.params?.rideId ?? body.ride_id;
  if (!isPositiveInt(rideId)) {
    errors.push({
      field: 'ride_id',
      message: 'معرف الرحلة (ride_id) مطلوب ويجب أن يكون رقماً صحيحاً موجباً'
    });
  }

  const rawScore = body.rating_value !== undefined ? body.rating_value : body.score;
  const scoreNum = Number(rawScore);
  if (rawScore === undefined || rawScore === null || !Number.isInteger(scoreNum) || scoreNum < 1 || scoreNum > 5) {
    errors.push({
      field: body.rating_value !== undefined ? 'rating_value' : 'score',
      message: 'درجة التقييم (rating_value / score) مطلوبة ويجب أن تكون عدداً صحيحاً بين 1 و 5'
    });
  }

  if (body.comment !== undefined && body.comment !== null) {
    if (typeof body.comment !== 'string' || body.comment.trim().length > 1000) {
      errors.push({
        field: 'comment',
        message: 'تعليق التقييم (comment) يجب أن يكون نصاً لا يتجاوز 1000 محرف'
      });
    }
  }

  return errors;
};

/**
 * 2. التحقق من تقديم شكوى (POST /api/v1/complaints)
 */
const validateCreateComplaint = (req) => {
  const body = req.body || {};
  const errors = [];

  if (body.ride_id !== undefined && body.ride_id !== null && !isPositiveInt(body.ride_id)) {
    errors.push({
      field: 'ride_id',
      message: 'معرف الرحلة (ride_id) يجب أن يكون رقماً صحيحاً موجباً'
    });
  }

  const subject = body.subject !== undefined ? body.subject : body.category;
  if (!isNonEmptyString(subject) || subject.trim().length < 2 || subject.trim().length > 150) {
    errors.push({
      field: 'subject',
      message: 'موضوع الشكوى (subject) مطلوب ويجب أن يكون بين 2 و 150 محرفاً'
    });
  }

  if (
    !isNonEmptyString(body.description) ||
    body.description.trim().length < 3 ||
    body.description.trim().length > 2000
  ) {
    errors.push({
      field: 'description',
      message: 'وصف الشكوى التفصيلي (description) مطلوب ويجب أن يكون بين 3 و 2000 محرف'
    });
  }

  return errors;
};

/**
 * 3. التحقق من معالجة أو حل شكوى من الإدارة (PATCH /api/v1/admin/complaints/:id)
 */
const validateResolveComplaint = (req) => {
  const errors = validateIdParam(req);
  const body = req.body || {};

  if (!isNonEmptyString(body.status) || !VALID_COMPLAINT_STATUSES.has(body.status.trim())) {
    errors.push({
      field: 'status',
      message: 'حالة الشكوى (status) مطلوبة ويجب أن تكون إحدى القيم: open, under_review, resolved, rejected'
    });
    return errors;
  }

  const status = body.status.trim();
  const adminResponse =
    body.admin_response !== undefined ? body.admin_response : body.resolution_notes;

  if (status === COMPLAINT_STATUS.RESOLVED || status === COMPLAINT_STATUS.REJECTED) {
    if (!isNonEmptyString(adminResponse) || adminResponse.trim().length < 2) {
      errors.push({
        field: 'admin_response',
        message:
          'رد الإدارة / ملاحظات الحل (admin_response / resolution_notes) إلزامي عند حل الشكوى أو رفضها (chk_complaints_resolution)'
      });
    }
  } else if (adminResponse !== undefined && adminResponse !== null && typeof adminResponse !== 'string') {
    errors.push({
      field: 'admin_response',
      message: 'رد الإدارة يجب أن يكون نصاً صالحاً'
    });
  }

  return errors;
};

/**
 * 4. التحقق من الإبلاغ عن مفقودات (POST /api/v1/lost-items)
 */
const validateCreateLostItem = (req) => {
  const body = req.body || {};
  const errors = [];

  if (!isPositiveInt(body.ride_id)) {
    errors.push({
      field: 'ride_id',
      message: 'معرف الرحلة (ride_id) مطلوب ويجب أن يكون رقماً صحيحاً موجباً'
    });
  }

  const itemDesc =
    body.item_description !== undefined
      ? body.item_description
      : body.item_name !== undefined
        ? body.item_name
        : body.description;

  if (!isNonEmptyString(itemDesc) || itemDesc.trim().length < 2 || itemDesc.trim().length > 1000) {
    errors.push({
      field: 'item_description',
      message: 'وصف الغرض المفقود (item_description) مطلوب ويجب أن يكون بين 2 و 1000 محرف'
    });
  }

  if (body.contact_phone !== undefined && body.contact_phone !== null) {
    if (
      !isNonEmptyString(body.contact_phone) ||
      !PHONE_EMERGENCY_REGEX.test(body.contact_phone.trim())
    ) {
      errors.push({
        field: 'contact_phone',
        message: 'رقم هاتف التواصل (contact_phone) غير صالح'
      });
    }
  }

  return errors;
};

/**
 * 5. التحقق من تحديث حالة بلاغ المفقودات (PATCH /api/v1/admin/lost-items/:id)
 */
const validateUpdateLostItemStatus = (req) => {
  const errors = validateIdParam(req);
  const body = req.body || {};

  if (!isNonEmptyString(body.status) || !VALID_LOST_ITEM_STATUSES.has(body.status.trim())) {
    errors.push({
      field: 'status',
      message:
        'حالة بلاغ المفقودات (status) مطلوبة ويجب أن تكون إحدى القيم: reported, driver_contacted, found, returned, not_found, closed'
    });
  }

  const notes = body.admin_notes !== undefined ? body.admin_notes : body.resolution_notes;
  if (notes !== undefined && notes !== null) {
    if (typeof notes !== 'string' || notes.trim().length > 1000) {
      errors.push({
        field: 'admin_notes',
        message: 'ملاحظات المعالجة (admin_notes) يجب أن تكون نصاً لا يتجاوز 1000 محرف'
      });
    }
  }

  return errors;
};

/**
 * 6. التحقق من إطلاق نداء استغاثة SOS (POST /api/v1/sos)
 */
const validateCreateSosAlert = (req) => {
  const body = req.body || {};
  const errors = [];

  if (!isPositiveInt(body.ride_id)) {
    errors.push({
      field: 'ride_id',
      message: 'معرف الرحلة النشطة (ride_id) مطلوب ويجب أن يكون رقماً صحيحاً موجباً'
    });
  }

  if (!isValidLat(body.latitude)) {
    errors.push({
      field: 'latitude',
      message: 'خط عرض موقع الاستغاثة (latitude) مطلوب ويجب أن يكون بين -90 و 90'
    });
  }

  if (!isValidLng(body.longitude)) {
    errors.push({
      field: 'longitude',
      message: 'خط طول موقع الاستغاثة (longitude) مطلوب ويجب أن يكون بين -180 و 180'
    });
  }

  return errors;
};

/**
 * 7. التحقق من تحديث حالة نداء الاستغاثة SOS من الإدارة (PATCH /api/v1/admin/sos/:id)
 */
const validateUpdateSosStatus = (req) => {
  const errors = validateIdParam(req);
  const body = req.body || {};

  if (!isNonEmptyString(body.status) || !VALID_SOS_STATUSES.has(body.status.trim())) {
    errors.push({
      field: 'status',
      message:
        'حالة نداء الاستغاثة (status) مطلوبة ويجب أن تكون إحدى القيم: active, acknowledged, responded, resolved, false_alarm'
    });
    return errors;
  }

  const notes = body.response_notes !== undefined ? body.response_notes : body.resolution_notes;
  if (notes !== undefined && notes !== null) {
    if (typeof notes !== 'string' || notes.trim().length > 1000) {
      errors.push({
        field: 'response_notes',
        message: 'ملاحظات الاستجابة (response_notes) يجب أن تكون نصاً لا يتجاوز 1000 محرف'
      });
    }
  }

  return errors;
};

/**
 * 8. التحقق من إضافة جهة اتصال طوارئ (POST /api/v1/emergency-contacts)
 */
const validateCreateEmergencyContact = (req) => {
  const body = req.body || {};
  const errors = [];

  const name = body.service_name !== undefined ? body.service_name : body.contact_name;
  if (!isNonEmptyString(name) || name.trim().length < 2 || name.trim().length > 100) {
    errors.push({
      field: 'contact_name',
      message: 'اسم جهة الطوارئ (contact_name / service_name) مطلوب ويجب أن يكون بين 2 و 100 محرف'
    });
  }

  const phone = body.phone_number !== undefined ? body.phone_number : body.phone;
  if (!isNonEmptyString(phone) || !PHONE_EMERGENCY_REGEX.test(phone.trim())) {
    errors.push({
      field: 'phone_number',
      message: 'رقم هاتف الطوارئ (phone_number / phone) مطلوب ويجب أن يتكون من 3 إلى 15 رقماً'
    });
  }

  if (body.city !== undefined && (!isNonEmptyString(body.city) || body.city.trim().length > 50)) {
    errors.push({
      field: 'city',
      message: 'اسم المدينة (city) يجب ألا يتجاوز 50 محرفاً'
    });
  }

  if (
    body.relationship !== undefined &&
    body.relationship !== null &&
    (typeof body.relationship !== 'string' || body.relationship.trim().length > 50)
  ) {
    errors.push({
      field: 'relationship',
      message: 'صلة القرابة (relationship) يجب أن تكون نصاً لا يتجاوز 50 محرفاً'
    });
  }

  if (body.is_primary !== undefined && typeof body.is_primary !== 'boolean') {
    errors.push({
      field: 'is_primary',
      message: 'الحقل (is_primary) يجب أن يكون قيمة منطقية (true أو false)'
    });
  }

  if (body.is_active !== undefined && typeof body.is_active !== 'boolean') {
    errors.push({
      field: 'is_active',
      message: 'الحقل (is_active) يجب أن يكون قيمة منطقية (true أو false)'
    });
  }

  return errors;
};

/**
 * 9. التحقق من تحديث جهة اتصال طوارئ (PATCH /api/v1/emergency-contacts/:id)
 */
const validateUpdateEmergencyContact = (req) => {
  const errors = validateIdParam(req);
  const body = req.body || {};

  const allowedKeys = [
    'service_name',
    'contact_name',
    'phone_number',
    'phone',
    'city',
    'relationship',
    'is_primary',
    'is_active'
  ];
  const hasAny = allowedKeys.some((k) => Object.prototype.hasOwnProperty.call(body, k));
  if (!hasAny) {
    errors.push({
      field: 'body',
      message: 'يجب إرسال حقل واحد على الأقل لتحديث جهة اتصال الطوارئ'
    });
    return errors;
  }

  const name = body.service_name !== undefined ? body.service_name : body.contact_name;
  if (name !== undefined && (!isNonEmptyString(name) || name.trim().length < 2 || name.trim().length > 100)) {
    errors.push({
      field: 'contact_name',
      message: 'اسم جهة الطوارئ يجب أن يكون بين 2 و 100 محرف'
    });
  }

  const phone = body.phone_number !== undefined ? body.phone_number : body.phone;
  if (phone !== undefined && (!isNonEmptyString(phone) || !PHONE_EMERGENCY_REGEX.test(phone.trim()))) {
    errors.push({
      field: 'phone_number',
      message: 'رقم هاتف الطوارئ يجب أن يتكون من 3 إلى 15 رقماً'
    });
  }

  if (body.is_primary !== undefined && typeof body.is_primary !== 'boolean') {
    errors.push({
      field: 'is_primary',
      message: 'الحقل (is_primary) يجب أن يكون قيمة منطقية (true أو false)'
    });
  }

  if (body.is_active !== undefined && typeof body.is_active !== 'boolean') {
    errors.push({
      field: 'is_active',
      message: 'الحقل (is_active) يجب أن يكون قيمة منطقية (true أو false)'
    });
  }

  return errors;
};

/**
 * 10. التحقق من معاملات الاستعلام للقوائم (page, limit, status, ride_id)
 */
const validateSafetyListQuery = (req) => {
  const query = req.query || {};
  const errors = [];

  if (query.page !== undefined && !isPositiveInt(query.page)) {
    errors.push({
      field: 'page',
      message: 'رقم الصفحة (page) يجب أن يكون رقماً صحيحاً موجباً'
    });
  }

  if (query.limit !== undefined && (!isPositiveInt(query.limit) || Number(query.limit) > 100)) {
    errors.push({
      field: 'limit',
      message: 'حد الصفحة (limit) يجب أن يكون بين 1 و 100'
    });
  }

  if (query.ride_id !== undefined && !isPositiveInt(query.ride_id)) {
    errors.push({
      field: 'ride_id',
      message: 'معرف الرحلة (ride_id) يجب أن يكون رقماً صحيحاً موجباً'
    });
  }

  return errors;
};

const validateAdminComplaintListQuery = (req) => {
  const errors = validateSafetyListQuery(req);
  const id = req.query?.complaint_id;
  if (id !== undefined && (!isPositiveInt(id) || !Number.isSafeInteger(Number(id)))) {
    errors.push({ field: 'complaint_id', message: 'رقم الشكوى يجب أن يكون عددًا صحيحًا موجبًا' });
  }
  return errors;
};

module.exports = {
  validateIdParam,
  validateCreateRating,
  validateCreateComplaint,
  validateResolveComplaint,
  validateCreateLostItem,
  validateUpdateLostItemStatus,
  validateCreateSosAlert,
  validateUpdateSosStatus,
  validateCreateEmergencyContact,
  validateUpdateEmergencyContact,
  validateSafetyListQuery,
  validateAdminComplaintListQuery
};

