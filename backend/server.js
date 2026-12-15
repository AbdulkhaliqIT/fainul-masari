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

    await new Promise((resolve, reject) => {
      server.once('error', reject);
      server.listen(env.port, env.host, () => {
        server.off('error', reject);
        resolve();
      });
    });
    console.log(`🚀 خادم مساري (HTTP + Socket.IO) يستمع على ${env.host}:${env.port}`);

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
    console.error('❌ تعذر تشغيل خادم مساري:', error.code || '', error.message);
    process.exit(1);
  }
};

startServer();
