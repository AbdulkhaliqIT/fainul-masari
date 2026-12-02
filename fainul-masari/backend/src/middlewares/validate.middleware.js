const AppError = require('../utils/AppError');

/**
 * وسيط التحقق من صحة المدخلات قبل دخول الـ Controller
 * @param {(req: import('express').Request) => Array<{ field: string, message: string }> | Promise<Array<{ field: string, message: string }>>} validatorFn
 */
const validate = (validatorFn) => async (req, res, next) => {
  try {
    const errors = await validatorFn(req);
    if (Array.isArray(errors) && errors.length > 0) {
      return next(
        new AppError('بيانات المدخلات غير صالحة', 400, 'VALIDATION_ERROR', errors)
      );
    }
    return next();
  } catch (error) {
    return next(error);
  }
};

module.exports = validate;

