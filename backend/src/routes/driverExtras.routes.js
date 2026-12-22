const express = require('express');
const { authenticate } = require('../middlewares/auth.middleware');
const { authorizeRoles } = require('../middlewares/rbac.middleware');
const { ROLES } = require('../constants/permissions');
const driverExtrasController = require('../controllers/driverExtras.controller');

// مسارات إضافية للسائق: المحفظة والتقييمات (/api/v1/drivers/*)
const driverExtrasRouter = express.Router();

driverExtrasRouter.get(
  '/me/wallet',
  authenticate,
  authorizeRoles(ROLES.DRIVER),
  driverExtrasController.getMyWallet
);

driverExtrasRouter.post(
  '/me/wallet/transfer-change',
  authenticate,
  authorizeRoles(ROLES.DRIVER),
  driverExtrasController.transferChangeToPassenger
);

driverExtrasRouter.get(
  '/me/ratings',
  authenticate,
  authorizeRoles(ROLES.DRIVER),
  driverExtrasController.getMyRatings
);

driverExtrasRouter.get(
  '/online-locations',
  authenticate,
  driverExtrasController.listOnlineDriversLocations
);

// مسارات الإشعارات (/api/v1/notifications/*)
const notificationsRouter = express.Router();

notificationsRouter.get('/', authenticate, driverExtrasController.listNotifications);
notificationsRouter.delete('/:id', authenticate, driverExtrasController.deleteNotification);

// مسارات الشكاوى والدعم الفني (/api/v1/complaints/*)
const complaintsRouter = express.Router();

complaintsRouter.get('/', authenticate, driverExtrasController.listComplaints);

// مسارات محفظة وتقييمات ومكافآت الراكب (/api/v1/passengers/*)
const passengerExtrasRouter = express.Router();

passengerExtrasRouter.get(
  '/me/wallet',
  authenticate,
  authorizeRoles(ROLES.PASSENGER),
  driverExtrasController.getPassengerWallet
);

passengerExtrasRouter.post(
  '/me/rewards/:rewardId/redeem',
  authenticate,
  authorizeRoles(ROLES.PASSENGER),
  driverExtrasController.redeemPassengerReward
);

passengerExtrasRouter.get(
  '/me/ratings',
  authenticate,
  authorizeRoles(ROLES.PASSENGER),
  driverExtrasController.getPassengerRatings
);

module.exports = {
  driverExtrasRouter,
  notificationsRouter,
  complaintsRouter,
  passengerExtrasRouter
};
