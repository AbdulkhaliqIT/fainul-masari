const http = require('node:http');
const env = require('./src/config/env');
const db = require('./src/config/db');
const app = require('./src/app');
const { initSocketServer, closeSocketServer } = require('./src/sockets');

let isShuttingDown = false;

const startServer = async () => {
  try {
    await db.testDbConnection();
    const server = http.createServer(app);
    initSocketServer(server);

    server.on('error', (err) => {
      if (err.code === 'EACCES' || err.code === 'EADDRINUSE') {
        const fallbackPort = env.port === 5000 ? 3000 : env.port + 1;
        console.warn(`⚠️ تعذر استخدام المنفذ ${env.port} (${err.code}). يجري التبديل التلقائي إلى المنفذ البديل: ${fallbackPort}`);
        server.listen(fallbackPort, '0.0.0.0', () => {
          console.log(`🚀 خادم مساري (HTTP + Socket.IO) يعمل بنجاح على: http://0.0.0.0:${fallbackPort}`);
          console.log(`🔗 لوحة تحكم مساري متاحة عبر: http://localhost:${fallbackPort}/admin/`);
          console.log(`📖 توثيق Swagger التفاعلي متاح عبر: http://localhost:${fallbackPort}/api/v1/docs`);
        });
      } else {
        throw err;
      }
    });

    server.listen(env.port, '0.0.0.0', () => {
      console.log(`🚀 خادم مساري (HTTP + Socket.IO) يعمل بنجاح على: http://0.0.0.0:${env.port}`);
      console.log(`🔗 لوحة تحكم مساري متاحة عبر: http://localhost:${env.port}/admin/`);
      console.log(`📖 توثيق Swagger التفاعلي متاح عبر: http://localhost:${env.port}/api/v1/docs`);
    });

    // آلية الإغلاق الآمن للخادم واتصالات WebSocket وتفريغ تجمع قاعدة البيانات
    const shutdown = async (signal) => {
      if (isShuttingDown) return;
      isShuttingDown = true;
      console.log(`\nتم استلام إشارة ${signal}.. يجري إغلاق الخادم بأمان.`);

      const forceExitTimer = setTimeout(() => {
        console.error('⚠️ انتهت مهلة الإغلاق الآمن (10 ثوانٍ)، فرض إيقاف العملية.');
        process.exit(1);
      }, 10000);
      forceExitTimer.unref();

      try {
        await closeSocketServer();
        await new Promise((resolve) => server.close(resolve));
        await db.pool.end();
        console.log('🔒 تم إغلاق خادم Socket.IO وتجمع اتصالات قاعدة البيانات. وداعًا!');
        process.exit(0);
      } catch (err) {
        console.error('❌ خطأ أثناء الإغلاق الآمن:', err.message);
        process.exit(1);
      }
    };

    process.on('SIGINT', () => shutdown('SIGINT'));
    process.on('SIGTERM', () => shutdown('SIGTERM'));
    process.on('unhandledRejection', (reason) => {
      console.error('❌ وعد غير معالج (Unhandled Rejection):', reason);
    });
    process.on('uncaughtException', (err) => {
      console.error('❌ استثناء غير ملتقط (Uncaught Exception):', err);
      shutdown('UNCAUGHT_EXCEPTION');
    });
  } catch (error) {
    console.error('❌ تعذر تشغيل الخادم بسبب فشل الاتصال بقاعدة البيانات:', error.message);
    process.exit(1);
  }
};

startServer();
