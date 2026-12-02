const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess, sendPaginated } = require('../utils/apiResponse');
const pricingService = require('../services/pricing.service');

/**
 * 1. GET /api/v1/vehicle-categories
 */
const listPublicVehicleCategories = asyncHandler(async (req, res) => {
  const categories = await pricingService.listVehicleCategories({ includeInactive: false });
  return sendSuccess(res, {
    statusCode: 200,
    message: 'تم جلب فئات المركبات النشطة وأسعارها بنجاح',
    data: categories
  });
});

/**
 * 2. GET /api/v1/locations
 */
const listPublicLocations = asyncHandler(async (req, res) => {
  const userLat = req.query.lat !== undefined ? req.query.lat : req.query.latitude;
  const userLng = req.query.lng !== undefined ? req.query.lng : req.query.longitude;

  const result = await pricingService.listLocations({
    page: req.query.page,
    limit: req.query.limit,
    search: req.query.search,
    activeOnly: true,
    userLat,
    userLng
  });

  return sendPaginated(res, {
    message: 'تم جلب المعالم المرجعية في محافظة إب بنجاح',
    data: result.items,
    page: result.page,
    limit: result.limit,
    total: result.total
  });
});

/**
 * 3. GET /api/v1/locations/:id
 */
const getLocationDetails = asyncHandler(async (req, res) => {
  const location = await pricingService.getLocationById(Number(req.params.id));
  return sendSuccess(res, {
    statusCode: 200,
    message: 'تم جلب بيانات المعلم المرجعي بنجاح',
    data: location
  });
});

/**
 * 4. POST /api/v1/pricing/estimate
 */
const estimateFare = asyncHandler(async (req, res) => {
  const estimateData = await pricingService.estimateRideFare(req.body);
  return sendSuccess(res, {
    statusCode: 200,
    message: 'تم حساب الأجرة التقديرية المسبقة ومسار الرحلة بنجاح',
    data: estimateData
  });
});

/**
 * 5. GET /api/v1/admin/vehicle-categories
 */
const adminListVehicleCategories = asyncHandler(async (req, res) => {
  const categories = await pricingService.listVehicleCategories({ includeInactive: true });
  return sendSuccess(res, {
    statusCode: 200,
    message: 'تم جلب جميع فئات المركبات للإدارة بنجاح',
    data: categories
  });
});

/**
 * 6. POST /api/v1/admin/vehicle-categories
 */
const adminCreateVehicleCategory = asyncHandler(async (req, res) => {
  const category = await pricingService.createVehicleCategory(req.user.userId, req.body, req);
  return sendSuccess(res, {
    statusCode: 201,
    message: 'تم إنشاء فئة المركبة بنجاح',
    data: category
  });
});

/**
 * 7. PATCH /api/v1/admin/vehicle-categories/:id
 */
const adminUpdateVehicleCategory = asyncHandler(async (req, res) => {
  const category = await pricingService.updateVehicleCategory(
    req.user.userId,
    Number(req.params.id),
    req.body,
    req
  );
  return sendSuccess(res, {
    statusCode: 200,
    message: 'تم تحديث فئة المركبة بنجاح',
    data: category
  });
});

/**
 * 8. GET /api/v1/admin/pricing-rules
 */
const adminListPricingRules = asyncHandler(async (req, res) => {
  const rules = await pricingService.listPricingRules({
    category_id: req.query.category_id,
    is_active: req.query.is_active
  });
  return sendSuccess(res, {
    statusCode: 200,
    message: 'تم جلب قواعد التسعير بنجاح',
    data: rules
  });
});

/**
 * 9. POST /api/v1/admin/pricing-rules
 */
const adminCreatePricingRule = asyncHandler(async (req, res) => {
  const rule = await pricingService.createPricingRule(req.user.userId, req.body, req);
  return sendSuccess(res, {
    statusCode: 201,
    message: 'تم إنشاء قاعدة التسعير وتفعيلها بنجاح',
    data: rule
  });
});

/**
 * 10. PATCH /api/v1/admin/pricing-rules/:id
 */
const adminUpdatePricingRule = asyncHandler(async (req, res) => {
  const rule = await pricingService.updatePricingRule(
    req.user.userId,
    Number(req.params.id),
    req.body,
    req
  );
  return sendSuccess(res, {
    statusCode: 200,
    message: 'تم تحديث قاعدة التسعير بنجاح',
    data: rule
  });
});

/**
 * 11. POST /api/v1/admin/locations
 */
const adminCreateLocation = asyncHandler(async (req, res) => {
  const location = await pricingService.createLocation(req.user.userId, req.body, req);
  return sendSuccess(res, {
    statusCode: 201,
    message: 'تم إضافة المعلم المرجعي بنجاح',
    data: location
  });
});

/**
 * 12. PATCH /api/v1/admin/locations/:id
 */
const adminUpdateLocation = asyncHandler(async (req, res) => {
  const location = await pricingService.updateLocation(
    req.user.userId,
    Number(req.params.id),
    req.body,
    req
  );
  return sendSuccess(res, {
    statusCode: 200,
    message: 'تم تحديث المعلم المرجعي بنجاح',
    data: location
  });
});

module.exports = {
  listPublicVehicleCategories,
  listPublicLocations,
  getLocationDetails,
  estimateFare,
  adminListVehicleCategories,
  adminCreateVehicleCategory,
  adminUpdateVehicleCategory,
  adminListPricingRules,
  adminCreatePricingRule,
  adminUpdatePricingRule,
  adminCreateLocation,
  adminUpdateLocation
};

