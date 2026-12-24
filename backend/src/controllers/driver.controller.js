const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess, sendPaginated } = require('../utils/apiResponse');
const driverService = require('../services/driver.service');
const { getIo } = require('../sockets');
const { PERMISSIONS } = require('../constants/permissions');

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
  getIo()?.to('admin:drivers').emit('notification:new', {
    data: { kind: 'driver_onboarding', action: 'profile_updated', driver_id: req.user.userId }
  });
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
  getIo()?.to('admin:live-map').to('admin:drivers').emit('driver:availability:update', result);
  return sendSuccess(res, {
    statusCode: 200,
    message: 'تم تحديث حالة توفر السائق بنجاح',
    data: result
  });
});

const updateMyLocation = asyncHandler(async (req, res) => {
  const location = await driverService.updateMyLocation(req.user.userId, req.body);
  getIo()?.to('admin:live-map').emit('driver:location:update', {
    driver_id: location.driver_id, lat: location.current_latitude,
    lng: location.current_longitude, timestamp: location.updated_at
  });
  return sendSuccess(res, {
    statusCode: 200,
    message: 'تم تحديث موقع السائق اللحظي بنجاح',
    data: location
  });
});

const listLiveLocations = asyncHandler(async (req, res) => sendSuccess(res, {
  statusCode: 200,
  message: 'آخر المواقع المعروفة للسائقين (لا تعني أن السائق متصل أو أن GPS حديث)',
  data: await driverService.listLiveLocations()
}));

// ==================== عمليات الإدارة (Admin Operations) ====================

const visibleDriverProfile = (driver, user) => {
  if (user.permissions.includes(PERMISSIONS.DOCUMENTS_REVIEW)) return driver;
  return { ...driver, documents: driver.documents.map(doc => ({ ...doc, file_url: null })) };
};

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
    data: visibleDriverProfile(driver, req.user)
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
    data: visibleDriverProfile(updated, req.user)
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

const getDocumentAttachment = asyncHandler(async (req, res) => {
  const { content_type: contentType, content } = await driverService.getDocumentAttachment(req.params.id);
  const extension = { 'image/png': 'png', 'image/jpeg': 'jpg', 'application/pdf': 'pdf' }[contentType];
  const binary = req.get('Accept') === 'application/octet-stream';
  if (!binary) res.attachment(`driver-document-${req.params.id}.${extension}`);
  return res
    .vary('Accept')
    .set('Content-Type', binary ? 'application/octet-stream' : contentType)
    .set('X-Document-Content-Type', contentType)
    .set('Cache-Control', 'private, no-store')
    .send(content);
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

const updateVehicleAsAdmin = asyncHandler(async (req, res) => sendSuccess(res, {
  statusCode: 200, message: 'تم تعديل بيانات المركبة وتوثيق الإجراء',
  data: await driverService.updateVehicleAsAdmin(req.user.userId, req.params.id, req.body, req)
}));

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
  listLiveLocations,
  listDrivers,
  getDriverById,
  updateDriverApprovalStatus,
  listDriverDocuments,
  reviewDriverDocument,
  getDocumentAttachment,
  listAllVehicles,
  updateVehicleStatus,
  updateVehicleAsAdmin
};
