const env = require('../config/env');
const AppError = require('../utils/AppError');

const PG_ERROR_MAP = {
  '23505': {
    status: 409,
    code: 'DUPLICATE_ENTRY',
    message: 'البيانات المدخلة مسجلة مسبقاً (تعارض قيد فريد)'
  },
  '23503': {
    status: 409,
    code: 'FOREIGN_KEY_VIOLATION',
    message: 'العملية مرفوضة لارتباط السجل ببيانات أخرى في النظام'
  },
  '23514': {
    status: 400,
    code: 'CHECK_CONSTRAINT_VIOLATION',
    message: 'القيم المدخلة تخالف قيود التحقق المسموحة في النظام'
  },
  '22P02': {
    status: 400,
    code: 'INVALID_INPUT_SYNTAX',
    message: 'نوع البيانات أو القيمة المدخلة غير صالحة'
  }
};

/**
 * معالج المسارات غير الموجودة (404 Not Found)
 */
const notFoundHandler = (req, res, next) => {
  next(
    new AppError(
      `المسار المطلوب (${req.method} ${req.originalUrl}) غير موجود على الخادم`,
      404,
      'NOT_FOUND'
    )
  );
};

/**
 * المعالج المركزي للأخطاء ومترجم أخطاء قيود ومشغلات PostgreSQL
 */
const globalErrorHandler = (err, req, res, next) => {
  if (res.headersSent) {
    return next(err);
  }

  // 1. خطأ في صياغة JSON المرسلة من العميل
  if (err instanceof SyntaxError && err.status === 400 && 'body' in err) {
    return res.status(400).json({
      success: false,
      error: {
        code: 'INVALID_JSON',
        message: 'صيغة بيانات JSON المرسلة غير صالحة'
      }
    });
  }

  // 2. تجاوز حد حجم الحمولة (10kb)
  if (err.type === 'entity.too.large') {
    return res.status(413).json({
      success: false,
      error: {
        code: 'PAYLOAD_TOO_LARGE',
        message: 'حجم البيانات المرسلة يتجاوز الحد المسموح به'
      }
    });
  }

  // 3. أخطاء التشغيل الموحدة (AppError)
  if (err instanceof AppError || err.isOperational) {
    const errorPayload = {
      code: err.code || 'APP_ERROR',
      message: err.message
    };
    if (err.details) {
      errorPayload.details = err.details;
    }

    return res.status(err.statusCode || 500).json({
      success: false,
      error: errorPayload
    });
  }

  // 4. استثناءات منطق الأعمال الصادرة من مشغلات ودوال PostgreSQL (RAISE EXCEPTION -> P0001)
  if (err.code === 'P0001') {
    return res.status(422).json({
      success: false,
      error: {
        code: 'BUSINESS_RULE_VIOLATION',
        message: err.message
      }
    });
  }

  // 5. أخطاء قيود PostgreSQL القياسية
  if (err.code && PG_ERROR_MAP[err.code]) {
    const mapped = PG_ERROR_MAP[err.code];
    const errorPayload = {
      code: mapped.code,
      message: mapped.message
    };
    if (env.isDevelopment && (err.detail || err.constraint)) {
      errorPayload.details = {
        constraint: err.constraint,
        detail: err.detail
      };
    }

    return res.status(mapped.status).json({
      success: false,
      error: errorPayload
    });
  }

  // 6. أخطاء الخادم غير المتوقعة (إخفاء التفاصيل الداخلية في الإنتاج)
  const statusCode = err.statusCode || err.status || 500;
  console.error('❌ خطأ غير متوقع في الخادم:', err);

  const errorPayload = {
    code: 'INTERNAL_SERVER_ERROR',
    message: statusCode === 500 ? 'حدث خطأ داخلي غير متوقع في الخادم' : err.message
  };
  if (env.isDevelopment && err.stack) {
    errorPayload.details = { stack: err.stack };
  }

  return res.status(statusCode).json({
    success: false,
    error: errorPayload
  });
};

module.exports = {
  notFoundHandler,
  globalErrorHandler
};

