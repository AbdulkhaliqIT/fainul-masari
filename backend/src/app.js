const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const path = require('path');
const env = require('./config/env');
const { apiV1Router, healthHandler } = require('./routes/index');
const { notFoundHandler, globalErrorHandler } = require('./middlewares/error.middleware');

const app = express();

// 1. تفعيل وسائط الحماية وترويسات الأمان وتحليل البيانات
app.disable('x-powered-by');
app.use(helmet({
  referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
  contentSecurityPolicy: {
    directives: {
      // The isolated HTTP LAN server does not terminate TLS. Keep Helmet's
      // upgrade directive for production and all other deployments.
      ...((env.isDevelopment || env.nodeEnv === 'test') &&
        /^(?:192\.168\.|10\.|172\.(?:1[6-9]|2\d|3[01])\.)/.test(env.host)
        ? { upgradeInsecureRequests: null } : {}),
      defaultSrc: ["'self'"],
      scriptSrc: ["'self'", "'unsafe-inline'", "'unsafe-eval'", "https://cdn.jsdelivr.net", "https://cdn.tailwindcss.com", "https://unpkg.com"],
      styleSrc: ["'self'", "'unsafe-inline'", "https://cdn.jsdelivr.net", "https://cdn.tailwindcss.com", "https://unpkg.com", "https://fonts.googleapis.com"],
      imgSrc: ["'self'", "data:", "https:", "blob:"],
      connectSrc: ["'self'", "ws:", "wss:", "http://localhost:*", "ws://localhost:*"],
      fontSrc: ["'self'", "https://fonts.gstatic.com", "https://cdn.jsdelivr.net"],
      workerSrc: ["'self'", "blob:"]
    }
  }
}));
app.use(
  cors({
    origin: env.corsOrigin,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization']
  })
);
const parseJson = express.json({ limit: '10kb' });
app.use((req, res, next) => {
  if (req.method === 'POST' && /^\/api\/v1\/drivers\/me\/documents\/?$/i.test(req.path)) {
    return next(); // The authenticated upload route applies its own body limit.
  }
  return parseJson(req, res, next);
});
app.use(express.urlencoded({ extended: true, limit: '10kb' }));

// تقديم ملفات لوحة التحكم الإدارية
app.use('/admin', express.static(path.join(__dirname, '../../admin_dashboard/dist'), { index: 'index.html' }));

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
