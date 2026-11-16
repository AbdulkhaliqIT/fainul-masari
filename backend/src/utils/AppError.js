/**
 * فئة الأخطاء التشغيلية الموحدة في نظام مساري
 */
class AppError extends Error {
  /**
   * @param {string} message رسالة خطأ واضحة
   * @param {number} [statusCode=500] رمز حالة HTTP
   * @param {string} [code='INTERNAL_SERVER_ERROR'] رمز الخطأ البرمجي الموحد
   * @param {any} [details=null] تفاصيل إضافية (مثل أخطاء الحقول)
   */
  constructor(message, statusCode = 500, code = 'INTERNAL_SERVER_ERROR', details = null) {
    super(message);
    this.name = 'AppError';
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
    this.isOperational = true;

    Error.captureStackTrace(this, this.constructor);
  }
}

module.exports = AppError;

