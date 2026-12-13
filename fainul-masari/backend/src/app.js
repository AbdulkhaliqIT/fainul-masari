const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const env = require('./config/env');
const { apiV1Router, healthHandler } = require('./routes/index');
const { notFoundHandler, globalErrorHandler } = require('./middlewares/error.middleware');

const app = express();

// 1. تفعيل وسائط الحماية وترويسات الأمان وتحليل البيانات
app.disable('x-powered-by');
app.use(helmet());
app.use(
  cors({
    origin: env.corsOrigin,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization']
  })
);
app.use(express.json({ limit: '10kb' }));
app.use(express.urlencoded({ extended: true, limit: '10kb' }));

// سجل خفيف للطلبات في بيئة التطوير (باستثناء بيئة الاختبار إن وُجدت)
if (env.isDevelopment) {
  app.use((req, res, next) => {
    const start = Date.now();
    res.on('finish', () => {
      const ms = Date.now() - start;
      console.log(`[${new Date().toISOString()}] ${req.method} ${req.originalUrl} -> ${res.statusCode} (${ms}ms)`);
    });
    next();
  });
}

// 2. مسار الفحص الأساسي ومسارات الإصدار الأول للـ API
app.get('/health', healthHandler);
app.use('/api/v1', apiV1Router);

// 3. معالجة المسارات غير الموجودة والأخطاء المركزية
app.use(notFoundHandler);
app.use(globalErrorHandler);

module.exports = app;

