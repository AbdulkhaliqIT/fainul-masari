const express = require('express');
const driverController = require('../controllers/driver.controller');
const validate = require('../middlewares/validate.middleware');
const { authenticate } = require('../middlewares/auth.middleware');
const { authorizeRoles, requirePermission } = require('../middlewares/rbac.middleware');
const { ROLES, PERMISSIONS } = require('../constants/permissions');
const { DRIVER_APPROVAL } = require('../constants/enums');
const {
  validateIdParam,
  validateUpdateDriverProfile,
  validateCreateVehicle,
  validateUpdateVehicle,
  validateUploadDocument,
  validateUpdateAvailability,
  validateUpdateLocation,
  validateAdminDriverApproval,
  validateAdminReviewDocument,
  validateAdminVehicleStatus
} = require('../validators/driver.validator');

// مسارات الخدمة الذاتية للسائق (/api/v1/drivers/*)
const driverRouter = express.Router();

driverRouter.get(
  '/me',
  authenticate,
  authorizeRoles(ROLES.DRIVER),
  driverController.getMyProfile
);

driverRouter.patch(
  '/me',
  authenticate,
  authorizeRoles(ROLES.DRIVER),
  validate(validateUpdateDriverProfile),
  driverController.updateMyProfile
);

driverRouter.patch(
  '/me/availability',
  authenticate,
  requirePermission(PERMISSIONS.DRIVER_AVAILABILITY_UPDATE),
  validate(validateUpdateAvailability),
  driverController.updateMyAvailability
);

driverRouter.put(
  '/me/location',
  authenticate,
  requirePermission(PERMISSIONS.DRIVER_LOCATION_UPDATE),
  validate(validateUpdateLocation),
  driverController.updateMyLocation
);

driverRouter.get(
  '/me/vehicles',
  authenticate,
  authorizeRoles(ROLES.DRIVER),
  driverController.listMyVehicles
);

driverRouter.post(
  '/me/vehicles',
  authenticate,
  requirePermission(PERMISSIONS.DRIVER_VEHICLES_MANAGE),
  validate(validateCreateVehicle),
  driverController.addMyVehicle
);

driverRouter.patch(
  '/me/vehicles/:id',
  authenticate,
  requirePermission(PERMISSIONS.DRIVER_VEHICLES_MANAGE),
  validate(validateUpdateVehicle),
  driverController.updateMyVehicle
);

driverRouter.get(
  '/me/documents',
  authenticate,
  authorizeRoles(ROLES.DRIVER),
  driverController.listMyDocuments
);

driverRouter.post(
  '/me/documents',
  authenticate,
  requirePermission(PERMISSIONS.DRIVER_DOCUMENTS_UPLOAD),
  express.json({ limit: '6mb' }),
  validate(validateUploadDocument),
  driverController.uploadMyDocument
);

// مسارات إدارة السائقين والمركبات والوثائق (/api/v1/admin/*)
const adminDriverRouter = express.Router();

adminDriverRouter.get(
  '/live-locations', authenticate, requirePermission(PERMISSIONS.RIDES_TRACK),
  driverController.listLiveLocations
);

adminDriverRouter.get(
  '/drivers',
  authenticate,
  requirePermission(PERMISSIONS.DRIVERS_VIEW),
  driverController.listDrivers
);

adminDriverRouter.get(
  '/drivers/:id',
  authenticate,
  requirePermission(PERMISSIONS.DRIVERS_VIEW),
  validate(validateIdParam),
  driverController.getDriverById
);

adminDriverRouter.patch(
  '/drivers/:id/approval',
  authenticate,
  (req, res, next) => {
    const targetStatus = typeof req.body?.approval_status === 'string'
      ? req.body.approval_status.trim() : null;
    const perm =
      targetStatus === DRIVER_APPROVAL.SUSPENDED
        ? PERMISSIONS.DRIVERS_SUSPEND
        : PERMISSIONS.DRIVERS_APPROVE;
    return requirePermission(perm)(req, res, next);
  },
  validate(validateAdminDriverApproval),
  driverController.updateDriverApprovalStatus
);

adminDriverRouter.get(
  '/documents',
  authenticate,
  requirePermission(PERMISSIONS.DOCUMENTS_REVIEW),
  driverController.listDriverDocuments
);

adminDriverRouter.patch(
  '/documents/:id/review',
  authenticate,
  requirePermission(PERMISSIONS.DOCUMENTS_REVIEW),
  validate(validateAdminReviewDocument),
  driverController.reviewDriverDocument
);

adminDriverRouter.get(
  '/documents/:id/attachment',
  authenticate,
  requirePermission(PERMISSIONS.DOCUMENTS_REVIEW),
  validate(validateIdParam),
  driverController.getDocumentAttachment
);

adminDriverRouter.get(
  '/vehicles',
  authenticate,
  requirePermission(PERMISSIONS.VEHICLES_MANAGE),
  driverController.listAllVehicles
);

adminDriverRouter.patch(
  '/vehicles/:id/status',
  authenticate,
  requirePermission(PERMISSIONS.VEHICLES_MANAGE),
  validate(validateAdminVehicleStatus),
  driverController.updateVehicleStatus
);

adminDriverRouter.patch('/vehicles/:id', authenticate,
  requirePermission(PERMISSIONS.VEHICLES_MANAGE), validate(validateUpdateVehicle),
  driverController.updateVehicleAsAdmin);

module.exports = {
  driverRouter,
  adminDriverRouter
};
