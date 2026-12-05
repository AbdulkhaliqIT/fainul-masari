const { LOYALTY_TRANSACTION_TYPE, NOTIFICATION_TYPE } = require('../constants/enums');
const { ROLES } = require('../constants/permissions');
const { isNonEmptyString } = require('./auth.validator');

const POSITIVE_INT_REGEX = /^[1-9]\d*$/;
const SETTING_KEY_REGEX = /^[a-zA-Z0-9_.-]{2,100}$/;

const VALID_TRANSACTION_TYPES = new Set(Object.values(LOYALTY_TRANSACTION_TYPE));
const VALID_NOTIFICATION_TYPES = new Set(Object.values(NOTIFICATION_TYPE));
const VALID_ROLE_CODES = new Set(Object.values(ROLES));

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

/**
 * التحقق من معرف المسار (:id أو :rewardId)
 */
const validateIdParam = (req) => {
  const rawId = req.params?.id ?? req.params?.rewardId;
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
 * التحقق من مفتاح إعداد النظام في المسار (:key) — المفتاح الأساسي لجدول system_settings هو setting_key
 */
const validateSettingKeyParam = (req) => {
  const key = req.params?.key;
  if (!isNonEmptyString(key) || !SETTING_KEY_REGEX.test(key.trim())) {
    return [
      {
        field: 'key',
        message: 'مفتاح الإعداد (key) غير صالح؛ يجب أن يتكون من 2 إلى 100 محرف إنجليزي أو رقم أو (_ . -)'
      }
    ];
  }
  return [];
};

const validateRewardFields = (body, { requireAll }) => {
  const errors = [];

  if (requireAll || body.title !== undefined) {
    if (!isNonEmptyString(body.title) || body.title.trim().length < 2 || body.title.trim().length > 150) {
      errors.push({
        field: 'title',
        message: 'عنوان المكافأة (title) مطلوب ويجب أن يكون بين 2 و 150 محرفاً'
      });
    }
  }

  if (body.description !== undefined && body.description !== null) {
    if (typeof body.description !== 'string' || body.description.trim().length > 1000) {
      errors.push({
        field: 'description',
        message: 'وصف المكافأة (description) يجب أن يكون نصاً لا يتجاوز 1000 محرف'
      });
    }
  }

  if (requireAll || body.points_required !== undefined) {
    const points = Number(body.points_required);
    if (
      body.points_required === undefined ||
      body.points_required === null ||
      typeof body.points_required === 'boolean' ||
      !Number.isInteger(points) ||
      points <= 0 ||
      points > 1000000
    ) {
      errors.push({
        field: 'points_required',
        message: 'النقاط المطلوبة (points_required) مطلوبة ويجب أن تكون عدداً صحيحاً موجباً (chk: points_required > 0)'
      });
    }
  }

  if (requireAll || body.discount_amount !== undefined) {
    if (
      !isFiniteNumber(body.discount_amount) ||
      Number(body.discount_amount) <= 0 ||
      Number(body.discount_amount) > 99999999.99
    ) {
      errors.push({
        field: 'discount_amount',
        message: 'قيمة الخصم (discount_amount) مطلوبة ويجب أن تكون رقماً موجباً أكبر من الصفر (chk: discount_amount > 0)'
      });
    }
  }

  if (body.is_active !== undefined && typeof body.is_active !== 'boolean') {
    errors.push({
      field: 'is_active',
      message: 'حالة التفعيل (is_active) يجب أن تكون قيمة منطقية (true أو false)'
    });
  }

  return errors;
};

/**
 * التحقق من إنشاء مكافأة ولاء (POST /api/v1/admin/loyalty-rewards)
 */
const validateCreateLoyaltyReward = (req) => validateRewardFields(req.body || {}, { requireAll: true });

/**
 * التحقق من تحديث مكافأة ولاء (PATCH /api/v1/admin/loyalty-rewards/:id)
 */
const validateUpdateLoyaltyReward = (req) => {
  const errors = validateIdParam(req);
  const body = req.body || {};

  const allowedKeys = ['title', 'description', 'points_required', 'discount_amount', 'is_active'];
  if (!allowedKeys.some((k) => Object.prototype.hasOwnProperty.call(body, k))) {
    errors.push({
      field: 'body',
      message: 'يجب إرسال حقل واحد على الأقل لتحديث مكافأة الولاء'
    });
    return errors;
  }

  return errors.concat(validateRewardFields(body, { requireAll: false }));
};

const validatePaginationQuery = (query) => {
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

  return errors;
};

/**
 * التحقق من معاملات سجل حركات الولاء (GET /api/v1/loyalty/my و GET /api/v1/admin/loyalty-transactions)
 */
const validateLoyaltyTransactionsQuery = (req) => {
  const query = req.query || {};
  const errors = validatePaginationQuery(query);

  if (
    query.transaction_type !== undefined &&
    (!isNonEmptyString(query.transaction_type) ||
      !VALID_TRANSACTION_TYPES.has(query.transaction_type.trim()))
  ) {
    errors.push({
      field: 'transaction_type',
      message: 'نوع الحركة (transaction_type) غير صالح؛ القيم المسموحة: earned, redeemed, adjusted, expired'
    });
  }

  if (query.passenger_id !== undefined && !isPositiveInt(query.passenger_id)) {
    errors.push({
      field: 'passenger_id',
      message: 'معرف الراكب (passenger_id) يجب أن يكون رقماً صحيحاً موجباً'
    });
  }

  return errors;
};

/**
 * التحقق من معاملات استعراض الإشعارات (GET /api/v1/notifications/my)
 */
const validateListNotificationsQuery = (req) => {
  const query = req.query || {};
  const errors = validatePaginationQuery(query);

  if (query.is_read !== undefined && !['true', 'false'].includes(String(query.is_read))) {
    errors.push({
      field: 'is_read',
      message: 'الفلتر (is_read) يجب أن يكون true أو false'
    });
  }

  const type = query.type !== undefined ? query.type : query.notification_type;
  if (type !== undefined && (!isNonEmptyString(type) || !VALID_NOTIFICATION_TYPES.has(type.trim()))) {
    errors.push({
      field: 'type',
      message: 'نوع الإشعار (type) غير صالح؛ القيم المسموحة: trip_update, system_alert, promotional, sos_alert'
    });
  }

  return errors;
};

/**
 * التحقق من إرسال إشعار إداري (POST /api/v1/admin/notifications)
 */
const validateAdminSendNotification = (req) => {
  const body = req.body || {};
  const errors = [];

  const hasUser = body.user_id !== undefined && body.user_id !== null;
  const hasRole = body.role_code !== undefined && body.role_code !== null;
  const hasBroadcast = body.broadcast !== undefined && body.broadcast !== null;

  const targetsCount = [hasUser, hasRole, hasBroadcast].filter(Boolean).length;
  if (targetsCount !== 1) {
    errors.push({
      field: 'target',
      message: 'يجب تحديد هدف واحد فقط للإشعار: مستخدم محدد (user_id) أو دور (role_code) أو الجميع (broadcast: true)'
    });
  } else if (hasUser && !isPositiveInt(body.user_id)) {
    errors.push({
      field: 'user_id',
      message: 'معرف المستخدم المستهدف (user_id) يجب أن يكون رقماً صحيحاً موجباً'
    });
  } else if (hasRole && (!isNonEmptyString(body.role_code) || !VALID_ROLE_CODES.has(body.role_code.trim()))) {
    errors.push({
      field: 'role_code',
      message: 'رمز الدور (role_code) غير صالح؛ يجب أن يكون أحد الأدوار السبعة المعتمدة'
    });
  } else if (hasBroadcast && body.broadcast !== true) {
    errors.push({
      field: 'broadcast',
      message: 'الحقل (broadcast) يجب أن يكون true عند الإرسال للجميع'
    });
  }

  if (
    body.notification_type !== undefined &&
    (!isNonEmptyString(body.notification_type) ||
      !VALID_NOTIFICATION_TYPES.has(body.notification_type.trim()))
  ) {
    errors.push({
      field: 'notification_type',
      message: 'نوع الإشعار (notification_type) غير صالح؛ القيم المسموحة: trip_update, system_alert, promotional, sos_alert'
    });
  }

  if (!isNonEmptyString(body.title) || body.title.trim().length < 2 || body.title.trim().length > 150) {
    errors.push({
      field: 'title',
      message: 'عنوان الإشعار (title) مطلوب ويجب أن يكون بين 2 و 150 محرفاً'
    });
  }

  const message = body.message !== undefined ? body.message : body.body;
  if (!isNonEmptyString(message) || message.trim().length < 2 || message.trim().length > 2000) {
    errors.push({
      field: 'message',
      message: 'نص الإشعار (message / body) مطلوب ويجب أن يكون بين 2 و 2000 محرف'
    });
  }

  if (
    body.data !== undefined &&
    body.data !== null &&
    (typeof body.data !== 'object' || Array.isArray(body.data))
  ) {
    errors.push({
      field: 'data',
      message: 'البيانات الإضافية (data) يجب أن تكون كائناً JSON'
    });
  }

  return errors;
};

/**
 * التحقق من تحديث إعداد نظام (PATCH /api/v1/admin/settings/:key)
 */
const validateUpdateSystemSetting = (req) => {
  const errors = validateSettingKeyParam(req);
  const body = req.body || {};

  const rawValue = body.setting_value !== undefined ? body.setting_value : body.value;
  const isScalar = ['string', 'number', 'boolean'].includes(typeof rawValue);
  if (!isScalar || String(rawValue).trim().length === 0 || String(rawValue).length > 1000) {
    errors.push({
      field: 'setting_value',
      message: 'قيمة الإعداد (setting_value) مطلوبة ويجب أن تكون نصاً أو رقماً غير فارغ لا يتجاوز 1000 محرف'
    });
  }

  if (body.description !== undefined && body.description !== null) {
    if (typeof body.description !== 'string' || body.description.trim().length > 500) {
      errors.push({
        field: 'description',
        message: 'وصف الإعداد (description) يجب أن يكون نصاً لا يتجاوز 500 محرف'
      });
    }
  }

  return errors;
};

module.exports = {
  validateIdParam,
  validateSettingKeyParam,
  validateCreateLoyaltyReward,
  validateUpdateLoyaltyReward,
  validateLoyaltyTransactionsQuery,
  validateListNotificationsQuery,
  validateAdminSendNotification,
  validateUpdateSystemSetting
};

