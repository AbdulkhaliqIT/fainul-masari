const express = require('express');
const db = require('../config/db');
const env = require('../config/env');
const asyncHandler = require('../utils/asyncHandler');
const authRoutes = require('./auth.routes');
const { userRouter, adminUserRouter } = require('./user.routes');
const { driverRouter, adminDriverRouter } = require('./driver.routes');
const { catalogPricingRouter, adminPricingRouter } = require('./pricing.routes');
const { rideRequestsRouter, ridesRouter } = require('./ride.routes');
const geoRouter = require('./geo.routes');
const {
  driverExtrasRouter,
  notificationsRouter,
  complaintsRouter,
  passengerExtrasRouter,
  safetyExtrasRouter
} = require('./driverExtras.routes');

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
router.use('/auth', authRoutes);
router.use('/users', userRouter);
router.use('/drivers', driverRouter);
router.use('/drivers', driverExtrasRouter);
router.use('/passengers', passengerExtrasRouter);
router.use('/', safetyExtrasRouter);
router.use('/notifications', notificationsRouter);
router.use('/complaints', complaintsRouter);
router.use('/ride-requests', rideRequestsRouter);
router.use('/rides', ridesRouter);
router.use('/geo', geoRouter);
router.use('/', catalogPricingRouter);
router.use('/admin', adminUserRouter);
router.use('/admin', adminDriverRouter);
router.use('/admin', adminPricingRouter);

module.exports = {
  apiV1Router: router,
  healthHandler
};