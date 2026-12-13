const express = require('express');
const { authenticate } = require('../middlewares/auth.middleware');
const { requirePermission } = require('../middlewares/rbac.middleware');
const validate = require('../middlewares/validate.middleware');
const { PERMISSIONS } = require('../constants/permissions');
const {
  validateIdParam,
  validateFareEstimate,
  validateCreateVehicleCategory,
  validateUpdateVehicleCategory,
  validateCreatePricingRule,
  validateUpdatePricingRule,
  validateListLocationsQuery,
  validateCreateLocation,
  validateUpdateLocation
} = require('../validators/pricing.validator');
const pricingController = require('../controllers/pricing.controller');

const catalogPricingRouter = express.Router();
const adminPricingRouter = express.Router();

// ============================================================================
// 1. مسارات الكتالوج والمعالم المرجعية وحاسبة الأجرة المسبقة (/api/v1/*)
// ============================================================================
catalogPricingRouter.get('/vehicle-categories', pricingController.listPublicVehicleCategories);

catalogPricingRouter.get(
  '/locations',
  validate(validateListLocationsQuery),
  pricingController.listPublicLocations
);

catalogPricingRouter.get(
  '/locations/:id',
  validate(validateIdParam),
  pricingController.getLocationDetails
);

catalogPricingRouter.post(
  '/pricing/estimate',
  authenticate,
  validate(validateFareEstimate),
  pricingController.estimateFare
);

// ============================================================================
// 2. مسارات الإدارة لفئات المركبات والتسعير والمعالم (/api/v1/admin/*)
// ============================================================================
adminPricingRouter.use(authenticate);

adminPricingRouter.get(
  '/vehicle-categories',
  requirePermission(PERMISSIONS.PRICING_MANAGE),
  pricingController.adminListVehicleCategories
);

adminPricingRouter.post(
  '/vehicle-categories',
  requirePermission(PERMISSIONS.PRICING_MANAGE),
  validate(validateCreateVehicleCategory),
  pricingController.adminCreateVehicleCategory
);

adminPricingRouter.patch(
  '/vehicle-categories/:id',
  requirePermission(PERMISSIONS.PRICING_MANAGE),
  validate(validateUpdateVehicleCategory),
  pricingController.adminUpdateVehicleCategory
);

adminPricingRouter.get(
  '/pricing-rules',
  requirePermission(PERMISSIONS.PRICING_MANAGE),
  pricingController.adminListPricingRules
);

adminPricingRouter.post(
  '/pricing-rules',
  requirePermission(PERMISSIONS.PRICING_MANAGE),
  validate(validateCreatePricingRule),
  pricingController.adminCreatePricingRule
);

adminPricingRouter.patch(
  '/pricing-rules/:id',
  requirePermission(PERMISSIONS.PRICING_MANAGE),
  validate(validateUpdatePricingRule),
  pricingController.adminUpdatePricingRule
);

adminPricingRouter.post(
  '/locations',
  requirePermission(PERMISSIONS.PRICING_MANAGE),
  validate(validateCreateLocation),
  pricingController.adminCreateLocation
);

adminPricingRouter.patch(
  '/locations/:id',
  requirePermission(PERMISSIONS.PRICING_MANAGE),
  validate(validateUpdateLocation),
  pricingController.adminUpdateLocation
);

module.exports = {
  catalogPricingRouter,
  adminPricingRouter
};
