const express = require('express');
const { authenticate } = require('../middlewares/auth.middleware');
const { authorizeRoles, requirePermission } = require('../middlewares/rbac.middleware');
const validate = require('../middlewares/validate.middleware');
const { ROLES, PERMISSIONS } = require('../constants/permissions');
const {
  validateIdParam,
  validateSettingKeyParam,
  validateCreateLoyaltyReward,
  validateUpdateLoyaltyReward,
  validateLoyaltyTransactionsQuery,
  validateListNotificationsQuery,
  validateAdminSendNotification,
  validateUpdateSystemSetting
} = require('../validators/system.validator');
const systemController = require('../controllers/system.controller');

const systemRouter = express.Router();
const adminSystemRouter = express.Router();

// ملاحظة: يُطبَّق authenticate على كل مسار بمفرده لأن هذا الموجّه مركّب على الجذر '/'
// وتطبيقه على مستوى الموجّه كان سيحوّل أي مسار مجهول إلى 401 بدل 404.

// ============================================================================
// 1. الولاء والإشعارات والإعدادات للمستخدمين (/api/v1/*)
// ============================================================================
systemRouter.get('/loyalty/rewards', authenticate, systemController.listLoyaltyRewards);

systemRouter.get(
  '/loyalty/my',
  authenticate,
  authorizeRoles(ROLES.PASSENGER),
  validate(validateLoyaltyTransactionsQuery),
  systemController.getMyLoyalty
);

systemRouter.post(
  '/loyalty/redeem/:rewardId',
  authenticate,
  requirePermission(PERMISSIONS.PASSENGER_LOYALTY_REDEEM),
  validate(validateIdParam),
  systemController.redeemLoyaltyReward
);

systemRouter.get(
  '/notifications/my',
  authenticate,
  validate(validateListNotificationsQuery),
  systemController.listMyNotifications
);

systemRouter.patch('/notifications/read-all', authenticate, systemController.markAllNotificationsAsRead);

systemRouter.patch(
  '/notifications/:id/read',
  authenticate,
  validate(validateIdParam),
  systemController.markNotificationAsRead
);

systemRouter.get('/settings', authenticate, systemController.listPublicSettings);

// ============================================================================
// 2. مسارات الإدارة (/api/v1/admin/*)
// ============================================================================
adminSystemRouter.use(authenticate);

adminSystemRouter.get(
  '/loyalty-rewards',
  requirePermission(PERMISSIONS.LOYALTY_MANAGE),
  systemController.adminListLoyaltyRewards
);

adminSystemRouter.post(
  '/loyalty-rewards',
  requirePermission(PERMISSIONS.LOYALTY_MANAGE),
  validate(validateCreateLoyaltyReward),
  systemController.adminCreateLoyaltyReward
);

adminSystemRouter.patch(
  '/loyalty-rewards/:id',
  requirePermission(PERMISSIONS.LOYALTY_MANAGE),
  validate(validateUpdateLoyaltyReward),
  systemController.adminUpdateLoyaltyReward
);

adminSystemRouter.get(
  '/loyalty-transactions',
  requirePermission(PERMISSIONS.LOYALTY_MANAGE),
  validate(validateLoyaltyTransactionsQuery),
  systemController.adminListLoyaltyTransactions
);

adminSystemRouter.post(
  '/notifications',
  requirePermission(PERMISSIONS.NOTIFICATIONS_SEND),
  validate(validateAdminSendNotification),
  systemController.adminSendNotification
);

adminSystemRouter.get(
  '/dashboard/kpis',
  requirePermission(PERMISSIONS.REPORTS_VIEW),
  systemController.adminGetDashboardKpis
);

adminSystemRouter.get(
  '/settings',
  requirePermission(PERMISSIONS.SETTINGS_MANAGE),
  systemController.adminListSettings
);

adminSystemRouter.patch(
  '/settings/:key',
  requirePermission(PERMISSIONS.SETTINGS_MANAGE),
  validate(validateUpdateSystemSetting),
  systemController.adminUpdateSetting
);

module.exports = {
  systemRouter,
  adminSystemRouter
};

