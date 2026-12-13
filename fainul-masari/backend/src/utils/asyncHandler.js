/**
 * تغليف معالجات المسارات غير المتزامنة لتمرير أي استثناء تلقائياً إلى globalErrorHandler
 * @param {Function} fn
 */
const asyncHandler = (fn) => (req, res, next) => {
  Promise.resolve(fn(req, res, next)).catch(next);
};

module.exports = asyncHandler;

