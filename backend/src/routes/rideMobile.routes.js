const express = require('express');
const rideController = require('../controllers/rideMobile.controller');
const { createRideRequest, acceptRideRequest, listAvailableRideRequestsForDriver } = require('../controllers/ride.controller');
const validate = require('../middlewares/validate.middleware');
const { authenticate } = require('../middlewares/auth.middleware');
const { requirePermission } = require('../middlewares/rbac.middleware');
const { PERMISSIONS } = require('../constants/permissions');
const { validateCreateRideRequest, validateAcceptRideRequest } = require('../validators/ride.validator');

// مسارات طلبات الرحلات (/api/v1/ride-requests/*)
const rideRequestsRouter = express.Router();

rideRequestsRouter.get(
  '/available',
  authenticate,
  requirePermission(PERMISSIONS.DRIVER_RIDES_ACCEPT),
  listAvailableRideRequestsForDriver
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
  acceptRideRequest
);

// مسارات الرحلات الفعلية (/api/v1/rides/*)
const ridesRouter = express.Router();

// دعم إنشاء طلب رحلة عبر POST /api/v1/rides بالإضافة إلى POST /api/v1/ride-requests
ridesRouter.post(
  '/',
  authenticate,
  requirePermission(PERMISSIONS.PASSENGER_RIDES_REQUEST),
  validate(validateCreateRideRequest),
  createRideRequest
);

ridesRouter.get('/active', authenticate, rideController.getActiveRide);
ridesRouter.get('/history', authenticate, rideController.listRideHistory);

module.exports = {
  rideRequestsRouter,
  ridesRouter
};

