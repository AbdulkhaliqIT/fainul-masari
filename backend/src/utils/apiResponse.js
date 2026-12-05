/**
 * دوال تنسيق الاستجابات الناجحة الموحدة لـ REST API
 */

/**
 * إرسال استجابة نجاح قياسية
 * @param {import('express').Response} res
 * @param {{ statusCode?: number, message?: string, data?: any, meta?: Record<string, any> }} [options]
 */
const sendSuccess = (
  res,
  { statusCode = 200, message = 'تمت العملية بنجاح', data = null, meta = undefined } = {}
) => {
  const payload = {
    success: true,
    message,
    data
  };

  if (meta !== undefined) {
    payload.meta = meta;
  }

  return res.status(statusCode).json(payload);
};

/**
 * إرسال استجابة نجاح لقائمة مقسمة إلى صفحات (Pagination)
 * @param {import('express').Response} res
 * @param {{ message?: string, data?: any[], page: number, limit: number, total: number }} options
 */
const sendPaginated = (
  res,
  { message = 'تم جلب البيانات بنجاح', data = [], page = 1, limit = 20, total = 0 }
) => {
  const safeLimit = limit > 0 ? limit : 20;
  const totalPages = Math.ceil(total / safeLimit);

  return sendSuccess(res, {
    statusCode: 200,
    message,
    data,
    meta: {
      page,
      limit: safeLimit,
      total,
      total_pages: totalPages,
      pagination: {
        page,
        limit: safeLimit,
        total,
        total_pages: totalPages
      }
    }
  });
};

module.exports = {
  sendSuccess,
  sendPaginated
};

