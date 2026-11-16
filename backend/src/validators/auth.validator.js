/**
 * مدققات مدخلات المصادقة والتسجيل (متوافقة 100% مع قيود جدول users و drivers في schema.sql)
 */

const PHONE_REGEX = /^\+?[0-9]{7,15}$/;
const EMAIL_REGEX = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const DATE_ISO_REGEX = /^\d{4}-\d{2}-\d{2}$/;

const isNonEmptyString = (val) => typeof val === 'string' && val.trim().length > 0;

const validateBaseUserFields = (body) => {
  const errors = [];

  if (!isNonEmptyString(body.full_name) || body.full_name.trim().length < 3 || body.full_name.trim().length > 150) {
    errors.push({
      field: 'full_name',
      message: 'الاسم الكامل مطلوب ويجب أن يكون بين 3 و 150 حرفاً'
    });
  }

  if (!isNonEmptyString(body.phone) || !PHONE_REGEX.test(body.phone.trim())) {
    errors.push({
      field: 'phone',
      message: 'رقم الهاتف مطلوب ويجب أن يتكون من 7 إلى 15 رقماً (يمكن أن يبدأ بـ +)'
    });
  }

  if (!isNonEmptyString(body.email) || body.email.trim().length > 150 || !EMAIL_REGEX.test(body.email.trim())) {
    errors.push({
      field: 'email',
      message: 'صيغة البريد الإلكتروني غير صالحة'
    });
  }

  if (typeof body.password !== 'string' || body.password.length < 8 || body.password.length > 100) {
    errors.push({
      field: 'password',
      message: 'كلمة المرور مطلوبة ويجب أن تتكون من 8 إلى 100 محرف'
    });
  }

  return errors;
};

const validateEmergencyContactFields = (body) => {
  const errors = [];

  if (
    body.emergency_contact_name !== undefined &&
    body.emergency_contact_name !== null &&
    (typeof body.emergency_contact_name !== 'string' || body.emergency_contact_name.trim().length > 150)
  ) {
    errors.push({
      field: 'emergency_contact_name',
      message: 'اسم جهة الطوارئ يجب ألا يتجاوز 150 حرفاً'
    });
  }

  if (
    body.emergency_contact_phone !== undefined &&
    body.emergency_contact_phone !== null &&
    String(body.emergency_contact_phone).trim() !== '' &&
    !PHONE_REGEX.test(String(body.emergency_contact_phone).trim())
  ) {
    errors.push({
      field: 'emergency_contact_phone',
      message: 'رقم هاتف جهة الطوارئ غير صالح'
    });
  }

  return errors;
};

const validateRegisterPassenger = (req) => {
  const body = req.body || {};
  return [...validateBaseUserFields(body), ...validateEmergencyContactFields(body)];
};

const validateRegisterDriver = (req) => {
  const body = req.body || {};
  const errors = validateBaseUserFields(body);

  if (
    !isNonEmptyString(body.license_number) ||
    body.license_number.trim().length < 3 ||
    body.license_number.trim().length > 50
  ) {
    errors.push({
      field: 'license_number',
      message: 'رقم رخصة القيادة مطلوب ويجب أن يكون بين 3 و 50 محرفاً'
    });
  }

  if (!isNonEmptyString(body.license_expiry) || !DATE_ISO_REGEX.test(body.license_expiry.trim())) {
    errors.push({
      field: 'license_expiry',
      message: 'تاريخ انتهاء الرخصة مطلوب بصيغة YYYY-MM-DD'
    });
  } else {
    const expiryStr = body.license_expiry.trim();
    const parsedDate = new Date(`${expiryStr}T00:00:00Z`);
    const [y, m, d] = expiryStr.split('-').map(Number);
    const isValidCalendarDate =
      !Number.isNaN(parsedDate.getTime()) &&
      parsedDate.getUTCFullYear() === y &&
      parsedDate.getUTCMonth() + 1 === m &&
      parsedDate.getUTCDate() === d;

    const todayStr = new Date().toISOString().slice(0, 10);
    if (!isValidCalendarDate || expiryStr <= todayStr) {
      errors.push({
        field: 'license_expiry',
        message: 'يجب أن يكون تاريخ انتهاء رخصة القيادة تاريخاً صالحاً في المستقبل'
      });
    }
  }

  return errors;
};

const validateLogin = (req) => {
  const body = req.body || {};
  const errors = [];
  const identifier = body.identifier ?? body.email ?? body.phone;

  if (!isNonEmptyString(identifier)) {
    errors.push({
      field: 'identifier',
      message: 'يرجى إدخال البريد الإلكتروني أو رقم الهاتف'
    });
  }

  if (typeof body.password !== 'string' || body.password.length === 0) {
    errors.push({
      field: 'password',
      message: 'كلمة المرور مطلوبة'
    });
  }

  return errors;
};

const validateRefreshToken = (req) => {
  const body = req.body || {};
  const errors = [];

  if (!isNonEmptyString(body.refresh_token)) {
    errors.push({
      field: 'refresh_token',
      message: 'رمز التحديث (refresh_token) مطلوب'
    });
  }

  return errors;
};

const validateChangePassword = (req) => {
  const body = req.body || {};
  const errors = [];

  if (typeof body.current_password !== 'string' || body.current_password.length === 0) {
    errors.push({
      field: 'current_password',
      message: 'كلمة المرور الحالية مطلوبة'
    });
  }

  if (typeof body.new_password !== 'string' || body.new_password.length < 8 || body.new_password.length > 100) {
    errors.push({
      field: 'new_password',
      message: 'كلمة المرور الجديدة يجب أن تتكون من 8 إلى 100 محرف'
    });
  } else if (body.new_password === body.current_password) {
    errors.push({
      field: 'new_password',
      message: 'كلمة المرور الجديدة يجب أن تختلف عن كلمة المرور الحالية'
    });
  }

  return errors;
};

module.exports = {
  PHONE_REGEX,
  EMAIL_REGEX,
  isNonEmptyString,
  validateBaseUserFields,
  validateEmergencyContactFields,
  validateRegisterPassenger,
  validateRegisterDriver,
  validateLogin,
  validateRefreshToken,
  validateChangePassword
};

