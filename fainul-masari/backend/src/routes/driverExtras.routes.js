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
notificationsRouter.patch('/read-all', authenticate, driverExtrasController.markAllNotificationsRead);
notificationsRouter.patch('/:id/read', authenticate, driverExtrasController.markNotificationRead);

// مسارات الشكاوى والدعم الفني (/api/v1/complaints/*)
const complaintsRouter = express.Router();

complaintsRouter.get('/', authenticate, driverExtrasController.listComplaints);
complaintsRouter.post('/', authenticate, driverExtrasController.createComplaint);

module.exports = {
  driverExtrasRouter,
  notificationsRouter,
  complaintsRouter
};
