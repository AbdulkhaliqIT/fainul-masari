const { ACCOUNT_STATUS } = require('../constants/enums');
const { ROLES } = require('../constants/permissions');
const {
  isNonEmptyString,
  validateBaseUserFields,
  validateEmergencyContactFields
} = require('./auth.validator');

const ALL_ROLE_CODES = new Set(Object.values(ROLES));
const ALL_ACCOUNT_STATUSES = new Set(Object.values(ACCOUNT_STATUS));
const ADMIN_CREATABLE_ROLES = new Set([
  ROLES.SUPER_ADMIN,
  ROLES.USERS_MANAGER,
  ROLES.DRIVERS_MANAGER,
  ROLES.RIDES_MANAGER,
  ROLES.REPORTS_VIEWER,
  ROLES.PASSENGER
]);

const POSITIVE_INT_REGEX = /^[1-9]\d*$/;

const validateUserIdParam = (req) => {
  const id = req.params?.id;
  if (!id || !POSITIVE_INT_REGEX.test(String(id))) {
    return [
      {
        field: 'id',
        message: 'معرّف المستخدم يجب أن يكون رقماً صحيحاً موجباً'
      }
    ];
  }
  return [];
};

const validateUpdateProfile = (req) => {
  const body = req.body || {};
  const errors = [];
  const allowedFields = [
    'full_name',
    'avatar_url',
    'emergency_contact_name',
    'emergency_contact_phone'
  ];

  const hasAnyField = allowedFields.some((field) => Object.prototype.hasOwnProperty.call(body, field));
  if (!hasAnyField) {
    errors.push({
      field: 'body',
      message: 'يجب إرسال حقل واحد على الأقل لتحديث الملف الشخصي'
    });
    return errors;
  }

  if (Object.prototype.hasOwnProperty.call(body, 'full_name')) {
    if (
      !isNonEmptyString(body.full_name) ||
      body.full_name.trim().length < 3 ||
      body.full_name.trim().length > 150
    ) {
      errors.push({
        field: 'full_name',
        message: 'الاسم الكامل يجب أن يكون نصاً بين 3 و 150 حرفاً'
      });
    }
  }

  if (Object.prototype.hasOwnProperty.call(body, 'avatar_url')) {
    if (
      body.avatar_url !== null &&
      (typeof body.avatar_url !== 'string' || body.avatar_url.trim().length > 2048)
    ) {
      errors.push({
        field: 'avatar_url',
        message: 'رابط الصورة الشخصية يجب أن يكون نصاً لا يتجاوز 2048 محرفاً أو null'
      });
    }
  }

  errors.push(...validateEmergencyContactFields(body));
  return errors;
};

const validateAdminCreateUser = (req) => {
  const body = req.body || {};
  const errors = validateBaseUserFields(body);

  if (!isNonEmptyString(body.role_code)) {
    errors.push({
      field: 'role_code',
      message: 'رمز الدور (role_code) مطلوب'
    });
  } else {
    const roleCode = body.role_code.trim();
    if (!ALL_ROLE_CODES.has(roleCode)) {
      errors.push({
        field: 'role_code',
        message: `رمز الدور غير صالح؛ القيم المتاحة: ${[...ADMIN_CREATABLE_ROLES].join(', ')}`
      });
    } else if (!ADMIN_CREATABLE_ROLES.has(roleCode)) {
      errors.push({
        field: 'role_code',
        message: 'إنشاء حساب سائق يتطلب بيانات رخصة القيادة عبر مسار تسجيل السائق'
      });
    }
  }

  if (body.status !== undefined) {
    if (typeof body.status !== 'string' || !ALL_ACCOUNT_STATUSES.has(body.status.trim())) {
      errors.push({
        field: 'status',
        message: `حالة الحساب غير صالحة؛ القيم المسموحة: ${[...ALL_ACCOUNT_STATUSES].join(', ')}`
      });
    }
  }

  errors.push(...validateEmergencyContactFields(body));
  return errors;
};

const validateUpdateUserStatus = (req) => {
  const errors = validateUserIdParam(req);
  const body = req.body || {};

  if (!isNonEmptyString(body.status) || !ALL_ACCOUNT_STATUSES.has(body.status.trim())) {
    errors.push({
      field: 'status',
      message: `حالة الحساب مطلوبة ويجب أن تكون إحدى القيم: ${[...ALL_ACCOUNT_STATUSES].join(', ')}`
    });
  }

  return errors;
};

const validateUpdateUserRoles = (req) => {
  const errors = validateUserIdParam(req);
  const body = req.body || {};

  if (!Array.isArray(body.role_codes) || body.role_codes.length === 0) {
    errors.push({
      field: 'role_codes',
      message: 'يجب تمرير مصفوفة غير فارغة من رموز الأدوار (role_codes)'
    });
    return errors;
  }

  for (const roleCode of body.role_codes) {
    if (!isNonEmptyString(roleCode) || !ALL_ROLE_CODES.has(roleCode.trim())) {
      errors.push({
        field: 'role_codes',
        message: `رمز الدور "${roleCode}" غير موجود ضمن أدوار النظام`
      });
    }
  }

  return errors;
};

const validateAuditLogsQuery = (req) => {
  const adminId = req.query?.admin_id;
  if (
    adminId !== undefined &&
    String(adminId).trim() !== '' &&
    !POSITIVE_INT_REGEX.test(String(adminId).trim())
  ) {
    return [
      {
        field: 'admin_id',
        message: 'معرّف المشرف يجب أن يكون رقماً صحيحاً موجباً'
      }
    ];
  }
  return [];
};

module.exports = {
  validateUserIdParam,
  validateUpdateProfile,
  validateAdminCreateUser,
  validateUpdateUserStatus,
  validateUpdateUserRoles,
  validateAuditLogsQuery
};
