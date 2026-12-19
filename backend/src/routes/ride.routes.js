const express = require('express');
const rideController = require('../controllers/ride.controller');
const driverExtrasController = require('../controllers/driverExtras.controller');
const validate = require('../middlewares/validate.middleware');
const { authenticate } = require('../middlewares/auth.middleware');
const { requirePermission } = require('../middlewares/rbac.middleware');
const { PERMISSIONS } = require('../constants/permissions');
const {
  validateRideIdParam,
  validateCreateRideRequest,
  validateAcceptRideRequest,
  validateUpdateRideStatus
} = require('../validators/ride.validator');

// مسارات طلبات الرحلات (/api/v1/ride-requests/*)
const rideRequestsRouter = express.Router();

rideRequestsRouter.post(
  '/',
  authenticate,
  requirePermission(PERMISSIONS.PASSENGER_RIDES_REQUEST),
  validate(validateCreateRideRequest),
  rideController.createRideRequest
);

rideRequestsRouter.get(
  '/available',
  authenticate,
  requirePermission(PERMISSIONS.DRIVER_RIDES_ACCEPT),
  rideController.listAvailableRideRequests
);

rideRequestsRouter.get(
  '/scheduled',
  authenticate,
  requirePermission(PERMISSIONS.DRIVER_RIDES_ACCEPT),
  rideController.listScheduledRideRequests
);

rideRequestsRouter.post(
  '/:id/accept',
  authenticate,
  requirePermission(PERMISSIONS.DRIVER_RIDES_ACCEPT),
  validate(validateAcceptRideRequest),
  rideController.acceptRideRequest
);

rideRequestsRouter.patch(
  '/:id/cancel',
  authenticate,
  requirePermission(PERMISSIONS.PASSENGER_RIDES_CANCEL),
  validate(validateRideIdParam),
  rideController.cancelRideRequest
);

// مسارات الرحلات الفعلية (/api/v1/rides/*)
const ridesRouter = express.Router();

// دعم إنشاء طلب رحلة عبر POST /api/v1/rides بالإضافة إلى POST /api/v1/ride-requests
ridesRouter.post(
  '/',
  authenticate,
  requirePermission(PERMISSIONS.PASSENGER_RIDES_REQUEST),
  validate(validateCreateRideRequest),
  rideController.createRideRequest
);

ridesRouter.get('/active', authenticate, rideController.getActiveRide);
ridesRouter.get('/history', authenticate, rideController.listRideHistory);

ridesRouter.get(
  '/:id',
  authenticate,
  validate(validateRideIdParam),
  rideController.getRideById
);

ridesRouter.patch(
  '/:id/status',
  authenticate,
  validate(validateUpdateRideStatus),
  rideController.updateRideStatus
);

ridesRouter.put(
  '/:id/cancel',
  authenticate,
  validate(validateRideIdParam),
  rideController.cancelActiveRide
);

ridesRouter.put(
  '/:id/update-destination',
  authenticate,
  validate(validateRideIdParam),
  rideController.updateRideDestination
);

ridesRouter.post(
  '/:id/ratings',
  authenticate,
  validate(validateRideIdParam),
  driverExtrasController.createRideRating
);

module.exports = {
  rideRequestsRouter,
  ridesRouter
};
