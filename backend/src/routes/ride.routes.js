const express = require('express');
const { authenticate } = require('../middlewares/auth.middleware');
const { authorizeRoles, requirePermission } = require('../middlewares/rbac.middleware');
const validate = require('../middlewares/validate.middleware');
const { ROLES, PERMISSIONS } = require('../constants/permissions');
const {
  validateRideIdParam,
  validateCreateRideRequest,
  validateAcceptRideRequest,
  validateCancelRideRequest,
  validateCancelPendingRequest,
  validateUpdateRideStatus,
  validateListRidesQuery
} = require('../validators/ride.validator');
const rideController = require('../controllers/ride.controller');

const rideOperationsRouter = express.Router();
const adminRideRouter = express.Router();

// ============================================================================
// 1. مسارات طلبات الرحلات والرحلات الفعلية للراكب والسائق (/api/v1/*)
// ============================================================================

// إنشاء طلب رحلة جديد للراكب
rideOperationsRouter.post(
  '/ride-requests',
  authenticate,
  requirePermission(PERMISSIONS.PASSENGER_RIDES_REQUEST),
  validate(validateCreateRideRequest),
  rideController.createRideRequest
);

// جلب طلب الرحلة النشط الحالي للراكب
rideOperationsRouter.get(
  '/ride-requests/active',
  authenticate,
  authorizeRoles(ROLES.PASSENGER),
  rideController.getMyActiveRideRequest
);

// إلغاء طلب رحلة معلّق (pending) من قِبل الراكب
rideOperationsRouter.patch(
  '/ride-requests/:id/cancel',
  authenticate,
  requirePermission(PERMISSIONS.PASSENGER_RIDES_CANCEL),
  validate(validateCancelPendingRequest),
  rideController.cancelRideRequest
);

// استعراض طلبات الرحلات المتاحة بالقرب من السائق
rideOperationsRouter.get(
  '/driver/ride-requests/available',
  authenticate,
  requirePermission(PERMISSIONS.DRIVER_RIDES_ACCEPT),
  rideController.listAvailableRideRequestsForDriver
);

// قبول طلب رحلة من قِبل السائق وإنشاء سجل في rides
rideOperationsRouter.post(
  '/driver/ride-requests/:id/accept',
  authenticate,
  requirePermission(PERMISSIONS.DRIVER_RIDES_ACCEPT),
  validate(validateAcceptRideRequest),
  rideController.acceptRideRequest
);

// سجل رحلات المستخدم الحالي (راكب أو سائق)
rideOperationsRouter.get(
  '/rides/my',
  authenticate,
  validate(validateListRidesQuery),
  rideController.listMyRides
);

// تفاصيل رحلة محددة (لأطرافها أو الإدارة)
rideOperationsRouter.get(
  '/rides/:id',
  authenticate,
  validate(validateRideIdParam),
  rideController.getRideDetails
);

// تحديث حالة الرحلة الفعلية وفق آلة الحالة (arriving, in_progress, completed, cancelled)
rideOperationsRouter.patch(
  '/rides/:id/status',
  authenticate,
  validate(validateUpdateRideStatus),
  rideController.updateRideStatus
);

// إلغاء رحلة نشطة مع بث حدث ride_cancelled فوراً (توافق مع تطبيق الجوال)
rideOperationsRouter.put(
  '/rides/:id/cancel',
  authenticate,
  validate(validateRideIdParam),
  rideController.cancelActiveRide
);

// تعديل مسار/وجهة الرحلة النشطة وإعادة احتساب الأجرة التقديرية
rideOperationsRouter.put(
  '/rides/:id/update-destination',
  authenticate,
  validate(validateRideIdParam),
  rideController.updateRideDestination
);

// ============================================================================
// 2. مسارات مراقبة وإدارة الرحلات للإدارة (/api/v1/admin/*)
// ============================================================================
adminRideRouter.use(authenticate);

adminRideRouter.get(
  '/rides',
  requirePermission(PERMISSIONS.RIDES_VIEW),
  validate(validateListRidesQuery),
  rideController.adminListRides
);

adminRideRouter.patch(
  '/rides/:id/cancel',
  requirePermission(PERMISSIONS.RIDES_MANAGE),
  validate(validateCancelRideRequest),
  rideController.adminForceCancelRide
);

module.exports = {
  rideOperationsRouter,
  adminRideRouter
};

