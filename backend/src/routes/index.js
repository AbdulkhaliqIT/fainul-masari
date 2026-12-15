const express = require('express');
const db = require('../config/db');
const env = require('../config/env');
const asyncHandler = require('../utils/asyncHandler');
const authRoutes = require('./auth.routes');
const { userRouter, adminUserRouter } = require('./user.routes');
const { driverRouter, adminDriverRouter } = require('./driver.routes');
const { catalogPricingRouter, adminPricingRouter } = require('./pricing.routes');
const { rideOperationsRouter, adminRideRouter } = require('./ride.routes');
const { rideRequestsRouter, ridesRouter } = require('./rideMobile.routes');
const geoRouter = require('./geo.routes');
const {
  driverExtrasRouter,
  notificationsRouter,
  complaintsRouter,
  passengerExtrasRouter
} = require('./driverExtras.routes');
const { safetyRouter, adminSafetyRouter } = require('./safety.routes');
const { systemRouter, adminSystemRouter } = require('./system.routes');
const docsRouter = require('./docs.routes');
const reportRouter = require('./report.routes');
const adminOperationsRouter = require('./adminOperations.routes');

const router = express.Router();

/**
 * معالج فحص صحة الخادم وترابطه مع قاعدة بيانات مساري ومؤشرات الـ KPIs
 */
const healthHandler = asyncHandler(async (req, res) => {
  try {
    const [tableCheck, kpisCheck] = await Promise.all([
      db.query(
        "SELECT count(*)::int AS tables_count FROM information_schema.tables WHERE table_schema = 'public' AND table_type = 'BASE TABLE'"
      ),
      db.query('SELECT * FROM vw_admin_dashboard_kpis')
    ]);

    return res.status(200).json({
      success: true,
      status: 'ok',
      service: 'Masari Backend API',
      environment: env.nodeEnv,
      database: {
        status: 'connected',
        tables_count: tableCheck.rows[0].tables_count,
        pool: db.getPoolStats()
      },
      kpis: kpisCheck.rows[0],
      uptime: `${process.uptime().toFixed(0)} seconds`,
      timestamp: new Date().toISOString()
    });
  } catch (error) {
    return res.status(503).json({
      success: false,
      status: 'degraded',
      service: 'Masari Backend API',
      database: {
        status: 'disconnected',
        pool: db.getPoolStats()
      },
      error: {
        code: 'DB_HEALTH_CHECK_FAILED',
        message: env.isProduction ? 'تعذر الاتصال بقاعدة البيانات' : error.message
      }
    });
  }
});

router.get('/health', healthHandler);
router.use('/', docsRouter);
router.use('/auth', authRoutes);
router.use('/users', userRouter);
router.use('/drivers', driverRouter);
router.use('/drivers', driverExtrasRouter);
router.use('/passengers', passengerExtrasRouter);
router.use('/notifications', notificationsRouter);
router.use('/complaints', complaintsRouter);
router.use('/ride-requests', rideRequestsRouter);
router.use('/rides', ridesRouter);
router.use('/geo', geoRouter);
router.use('/', catalogPricingRouter);
router.use('/', rideOperationsRouter);
router.use('/', safetyRouter);
router.use('/', systemRouter);
router.use('/admin', adminUserRouter);
router.use('/admin', adminDriverRouter);
router.use('/admin', adminPricingRouter);
router.use('/admin', adminRideRouter);
router.use('/admin', adminSafetyRouter);
router.use('/admin', adminSystemRouter);
router.use('/admin/reports', reportRouter);
router.use('/admin', adminOperationsRouter);

module.exports = {
  apiV1Router: router,
  healthHandler
};
