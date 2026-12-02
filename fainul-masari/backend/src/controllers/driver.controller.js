const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess, sendPaginated } = require('../utils/apiResponse');
const driverService = require('../services/driver.service');

// ==================== عمليات السائق الذاتية (Driver Self-Service) ====================

const getMyProfile = asyncHandler(async (req, res) => {
  const profile = await driverService.getMyDriverProfile(req.user.userId);
  return sendSuccess(res, {
    statusCode: 200,
    message: 'تم جلب ملف السائق بنجاح',
    data: profile
  });
});

const updateMyProfile = asyncHandler(async (req, res) => {
  const updated = await driverService.updateMyDriverProfile(req.user.userId, req.body);
  return sendSuccess(res, {
    statusCode: 200,
    message: 'تم تحديث بيانات رخصة السائق بنجاح',
    data: updated
  });
});

const listMyVehicles = asyncHandler(async (req, res) => {
  const vehicles = await driverService.listMyVehicles(req.user.userId);
  return sendSuccess(res, {
    statusCode: 200,
    message: 'تم جلب مركبات السائق بنجاح',
    data: vehicles
  });
});

const addMyVehicle = asyncHandler(async (req, res) => {
  const vehicle = await driverService.addMyVehicle(req.user.userId, req.body);
  return sendSuccess(res, {
    statusCode: 201,
    message: 'تم تسجيل المركبة بنجاح وهي بانتظار التفعيل من الإدارة',
    data: vehicle
  });
});

const updateMyVehicle = asyncHandler(async (req, res) => {
  const vehicle = await driverService.updateMyVehicle(req.user.userId, req.params.id, req.body);
  return sendSuccess(res, {
    statusCode: 200,
    message: 'تم تحديث بيانات المركبة بنجاح',
    data: vehicle
  });
});

const listMyDocuments = asyncHandler(async (req, res) => {
  const documents = await driverService.listMyDocuments(req.user.userId);
  return sendSuccess(res, {
    statusCode: 200,
    message: 'تم جلب وثائق السائق بنجاح',
    data: documents
  });
});

const uploadMyDocument = asyncHandler(async (req, res) => {
  const document = await driverService.uploadDriverDocument(req.user.userId, req.body);
  return sendSuccess(res, {
    statusCode: 201,
    message: 'تم رفع الوثيقة بنجاح وهي قيد المراجعة من الإدارة',
    data: document
  });
});

const updateMyAvailability = asyncHandler(async (req, res) => {
  const result = await driverService.updateMyAvailability(req.user.userId, req.body);
  return sendSuccess(res, {
    statusCode: 200,
    message: 'تم تحديث حالة توفر السائق بنجاح',
    data: result
  });
});

const updateMyLocation = asyncHandler(async (req, res) => {
  const location = await driverService.updateMyLocation(req.user.userId, req.body);
  return sendSuccess(res, {
    statusCode: 200,
    message: 'تم تحديث موقع السائق اللحظي بنجاح',
    data: location
  });
});

// ==================== عمليات الإدارة (Admin Operations) ====================

const listDrivers = asyncHandler(async (req, res) => {
  const { page, limit, approval_status, availability_status, search } = req.query;
  const result = await driverService.listDrivers({
    page,
    limit,
    approval_status,
    availability_status,
    search
  });
  return sendPaginated(res, {
    message: 'تم جلب قائمة السائقين بنجاح',
    data: result.items,
    page: result.page,
    limit: result.limit,
    total: result.total
  });
});

const getDriverById = asyncHandler(async (req, res) => {
  const driver = await driverService.getDriverById(req.params.id);
  return sendSuccess(res, {
    statusCode: 200,
    message: 'تم جلب ملف السائق بنجاح',
    data: driver
  });
});

const updateDriverApprovalStatus = asyncHandler(async (req, res) => {
  const reason = req.body.reason ?? req.body.rejection_reason ?? null;
  const updated = await driverService.updateDriverApprovalStatus(
    req.user.userId,
    req.params.id,
    { approval_status: req.body.approval_status, reason },
    req
  );
  return sendSuccess(res, {
    statusCode: 200,
    message: 'تم تحديث حالة اعتماد السائق بنجاح',
    data: updated
  });
});

const listDriverDocuments = asyncHandler(async (req, res) => {
  const { page, limit, verification_status, document_type, driver_id } = req.query;
  const result = await driverService.listDriverDocuments({
    page,
    limit,
    verification_status,
    document_type,
    driver_id
  });
  return sendPaginated(res, {
    message: 'تم جلب قائمة وثائق السائقين بنجاح',
    data: result.items,
    page: result.page,
    limit: result.limit,
    total: result.total
  });
});

const reviewDriverDocument = asyncHandler(async (req, res) => {
  const updated = await driverService.reviewDriverDocument(
    req.user.userId,
    req.params.id,
    {
      verification_status: req.body.verification_status,
      rejection_reason: req.body.rejection_reason
    },
    req
  );
  return sendSuccess(res, {
    statusCode: 200,
    message: 'تمت مراجعة وثيقة السائق بنجاح',
    data: updated
  });
});

const listAllVehicles = asyncHandler(async (req, res) => {
  const { page, limit, status, category_code, driver_id, search } = req.query;
  const result = await driverService.listAllVehicles({
    page,
    limit,
    status,
    category_code,
    driver_id,
    search
  });
  return sendPaginated(res, {
    message: 'تم جلب قائمة المركبات بنجاح',
    data: result.items,
    page: result.page,
    limit: result.limit,
    total: result.total
  });
});

const updateVehicleStatus = asyncHandler(async (req, res) => {
  const updated = await driverService.updateVehicleStatus(
    req.user.userId,
    req.params.id,
    { status: req.body.status },
    req
  );
  return sendSuccess(res, {
    statusCode: 200,
    message: 'تم تحديث حالة المركبة بنجاح',
    data: updated
  });
});

module.exports = {
  getMyProfile,
  updateMyProfile,
  listMyVehicles,
  addMyVehicle,
  updateMyVehicle,
  listMyDocuments,
  uploadMyDocument,
  updateMyAvailability,
  updateMyLocation,
  listDrivers,
  getDriverById,
  updateDriverApprovalStatus,
  listDriverDocuments,
  reviewDriverDocument,
  listAllVehicles,
  updateVehicleStatus
};

