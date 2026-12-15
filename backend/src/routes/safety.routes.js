const express = require('express');
const { authenticate } = require('../middlewares/auth.middleware');
const { requirePermission } = require('../middlewares/rbac.middleware');
const validate = require('../middlewares/validate.middleware');
const { PERMISSIONS } = require('../constants/permissions');
const {
  validateIdParam,
  validateCreateRating,
  validateCreateComplaint,
  validateResolveComplaint,
  validateCreateLostItem,
  validateUpdateLostItemStatus,
  validateCreateSosAlert,
  validateUpdateSosStatus,
  validateCreateEmergencyContact,
  validateUpdateEmergencyContact,
  validateSafetyListQuery,
  validateAdminComplaintListQuery
} = require('../validators/safety.validator');
const safetyController = require('../controllers/safety.controller');

const safetyRouter = express.Router();
const adminSafetyRouter = express.Router();

// ============================================================================
// 1. مسارات التقييمات والشكاوى والمفقودات والاستغاثة وجهات الطوارئ للمستخدمين (/api/v1/*)
// ============================================================================

// التقييمات
safetyRouter.post(
  '/ratings',
  authenticate,
  validate(validateCreateRating),
  safetyController.createRating
);

safetyRouter.post(
  '/rides/:rideId/ratings',
  authenticate,
  validate(validateCreateRating),
  safetyController.createRating
);

safetyRouter.get('/ratings/my', authenticate, safetyController.listMyRatings);

safetyRouter.get(
  '/rides/:rideId/ratings',
  authenticate,
  validate(validateIdParam),
  safetyController.listRideRatings
);

// الشكاوى
safetyRouter.post(
  '/complaints',
  authenticate,
  validate(validateCreateComplaint),
  safetyController.createComplaint
);

safetyRouter.get(
  '/complaints/my',
  authenticate,
  validate(validateSafetyListQuery),
  safetyController.listMyComplaints
);

// المفقودات
safetyRouter.get('/lost-items', authenticate, safetyController.listMyLostItems);

safetyRouter.post(
  '/lost-items',
  authenticate,
  validate(validateCreateLostItem),
  safetyController.createLostItem
);

safetyRouter.get(
  '/lost-items/my',
  authenticate,
  validate(validateSafetyListQuery),
  safetyController.listMyLostItems
);

// طوارئ SOS
safetyRouter.post(
  '/sos',
  authenticate,
  validate(validateCreateSosAlert),
  safetyController.createSosAlert
);

safetyRouter.get('/sos/my', authenticate, safetyController.listMySosAlerts);

// جهات اتصال الطوارئ
safetyRouter.get('/emergency-contacts', authenticate, safetyController.listEmergencyContacts);

safetyRouter.post(
  '/emergency-contacts',
  authenticate,
  validate(validateCreateEmergencyContact),
  safetyController.addEmergencyContact
);

safetyRouter.patch(
  '/emergency-contacts/:id',
  authenticate,
  validate(validateUpdateEmergencyContact),
  safetyController.updateEmergencyContact
);

safetyRouter.delete(
  '/emergency-contacts/:id',
  authenticate,
  validate(validateIdParam),
  safetyController.deleteEmergencyContact
);

// ============================================================================
// 2. مسارات الإدارة للشكاوى والمفقودات والاستغاثات (/api/v1/admin/*)
// ============================================================================
adminSafetyRouter.use(authenticate);

adminSafetyRouter.get(
  '/complaints',
  requirePermission(PERMISSIONS.COMPLAINTS_MANAGE),
  validate(validateAdminComplaintListQuery),
  safetyController.adminListComplaints
);

adminSafetyRouter.patch(
  '/complaints/:id',
  requirePermission(PERMISSIONS.COMPLAINTS_MANAGE),
  validate(validateResolveComplaint),
  safetyController.adminResolveComplaint
);

adminSafetyRouter.get(
  '/lost-items',
  requirePermission(PERMISSIONS.LOST_ITEMS_MANAGE),
  validate(validateSafetyListQuery),
  safetyController.adminListLostItems
);

adminSafetyRouter.patch(
  '/lost-items/:id',
  requirePermission(PERMISSIONS.LOST_ITEMS_MANAGE),
  validate(validateUpdateLostItemStatus),
  safetyController.adminUpdateLostItemStatus
);

adminSafetyRouter.get(
  '/sos',
  requirePermission(PERMISSIONS.SOS_MANAGE),
  validate(validateSafetyListQuery),
  safetyController.adminListSosAlerts
);

adminSafetyRouter.patch(
  '/sos/:id',
  requirePermission(PERMISSIONS.SOS_MANAGE),
  validate(validateUpdateSosStatus),
  safetyController.adminUpdateSosStatus
);

module.exports = {
  safetyRouter,
  adminSafetyRouter
};

