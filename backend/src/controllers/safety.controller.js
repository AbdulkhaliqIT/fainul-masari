const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess, sendPaginated } = require('../utils/apiResponse');
const safetyService = require('../services/safety.service');

// ============================================================================
// 1. التقييمات (Ratings)
// ============================================================================
const createRating = asyncHandler(async (req, res) => {
  const routeRideId = req.params.rideId ? Number(req.params.rideId) : undefined;
  const rating = await safetyService.createRideRating(req.user, req.body, routeRideId);
  return sendSuccess(res, {
    statusCode: 201,
    message: 'تم إرسال تقييم الرحلة وتحديث سجل التقييمات بنجاح',
    data: rating
  });
});

const listMyRatings = asyncHandler(async (req, res) => {
  const data = await safetyService.listMyRatings(req.user);
  return sendSuccess(res, {
    statusCode: 200,
    message: 'تم جلب سجل التقييمات بنجاح',
    data
  });
});

const listRideRatings = asyncHandler(async (req, res) => {
  const rideId = Number(req.params.rideId ?? req.params.id);
  const ratings = await safetyService.listRideRatings(req.user, rideId);
  return sendSuccess(res, {
    statusCode: 200,
    message: 'تم جلب تقييمات الرحلة بنجاح',
    data: ratings
  });
});

// ============================================================================
// 2. الشكاوى (Complaints)
// ============================================================================
const createComplaint = asyncHandler(async (req, res) => {
  const complaint = await safetyService.createComplaint(req.user, req.body);
  return sendSuccess(res, {
    statusCode: 201,
    message: 'تم تقديم الشكوى بنجاح وستتم مراجعتها من الإدارة',
    data: complaint
  });
});

const listMyComplaints = asyncHandler(async (req, res) => {
  const result = await safetyService.listMyComplaints(req.user, req.query);
  return sendPaginated(res, {
    message: 'تم جلب قائمة شكاواك بنجاح',
    data: result.items,
    page: result.page,
    limit: result.limit,
    total: result.total
  });
});

const adminListComplaints = asyncHandler(async (req, res) => {
  const result = await safetyService.listAllComplaints(req.query);
  return sendPaginated(res, {
    message: 'تم جلب قائمة الشكاوى للإدارة بنجاح',
    data: result.items,
    page: result.page,
    limit: result.limit,
    total: result.total
  });
});

const adminResolveComplaint = asyncHandler(async (req, res) => {
  const updated = await safetyService.resolveComplaint(
    req.user.userId,
    Number(req.params.id),
    req.body,
    req
  );
  return sendSuccess(res, {
    statusCode: 200,
    message: 'تم تحديث حالة الشكوى وتوثيق القرار الإداري بنجاح',
    data: updated
  });
});

// ============================================================================
// 3. المفقودات (Lost Items)
// ============================================================================
const createLostItem = asyncHandler(async (req, res) => {
  const lostItem = await safetyService.reportLostItem(req.user, req.body);
  return sendSuccess(res, {
    statusCode: 201,
    message: 'تم تسجيل بلاغ المفقودات بنجاح',
    data: lostItem
  });
});

const listMyLostItems = asyncHandler(async (req, res) => {
  const result = await safetyService.listMyLostItems(req.user, req.query);
  return sendPaginated(res, {
    message: 'تم جلب بلاغات المفقودات الخاصة بك بنجاح',
    data: result.items,
    page: result.page,
    limit: result.limit,
    total: result.total
  });
});

const adminListLostItems = asyncHandler(async (req, res) => {
  const result = await safetyService.listAllLostItems(req.query);
  return sendPaginated(res, {
    message: 'تم جلب جميع بلاغات المفقودات للإدارة بنجاح',
    data: result.items,
    page: result.page,
    limit: result.limit,
    total: result.total
  });
});

const adminUpdateLostItemStatus = asyncHandler(async (req, res) => {
  const updated = await safetyService.updateLostItemStatus(
    req.user.userId,
    Number(req.params.id),
    req.body,
    req
  );
  return sendSuccess(res, {
    statusCode: 200,
    message: 'تم تحديث حالة بلاغ المفقودات بنجاح',
    data: updated
  });
});

// ============================================================================
// 4. نداءات الاستغاثة الطارئة (SOS Alerts)
// ============================================================================
const createSosAlert = asyncHandler(async (req, res) => {
  const alert = await safetyService.triggerSosAlert(req.user, req.body);
  return sendSuccess(res, {
    statusCode: 201,
    message: 'تم إرسال نداء الاستغاثة العاجل وإشعار غرفة العمليات فوراً',
    data: alert
  });
});

const listMySosAlerts = asyncHandler(async (req, res) => {
  const alerts = await safetyService.listMySosAlerts(req.user);
  return sendSuccess(res, {
    statusCode: 200,
    message: 'تم جلب سجل نداءات الاستغاثة الخاصة بك بنجاح',
    data: alerts
  });
});

const adminListSosAlerts = asyncHandler(async (req, res) => {
  const result = await safetyService.listAllSosAlerts(req.query);
  return sendPaginated(res, {
    message: 'تم جلب قائمة نداءات الاستغاثة للإدارة بنجاح',
    data: result.items,
    page: result.page,
    limit: result.limit,
    total: result.total
  });
});

const adminUpdateSosStatus = asyncHandler(async (req, res) => {
  const updated = await safetyService.updateSosAlertStatus(
    req.user.userId,
    Number(req.params.id),
    req.body,
    req
  );
  return sendSuccess(res, {
    statusCode: 200,
    message: 'تم تحديث حالة نداء الاستغاثة وتوثيق الاستجابة بنجاح',
    data: updated
  });
});

// ============================================================================
// 5. جهات وأرقام الطوارئ (Emergency Contacts)
// ============================================================================
const listEmergencyContacts = asyncHandler(async (req, res) => {
  const contacts = await safetyService.listEmergencyContacts(req.user.userId);
  return sendSuccess(res, {
    statusCode: 200,
    message: 'تم جلب قائمة جهات اتصال الطوارئ بنجاح',
    data: contacts
  });
});

const addEmergencyContact = asyncHandler(async (req, res) => {
  const contact = await safetyService.addEmergencyContact(req.user.userId, req.body);
  return sendSuccess(res, {
    statusCode: 201,
    message: 'تمت إضافة جهة اتصال الطوارئ بنجاح',
    data: contact
  });
});

const updateEmergencyContact = asyncHandler(async (req, res) => {
  const contact = await safetyService.updateEmergencyContact(
    req.user.userId,
    Number(req.params.id),
    req.body
  );
  return sendSuccess(res, {
    statusCode: 200,
    message: 'تم تحديث جهة اتصال الطوارئ بنجاح',
    data: contact
  });
});

const deleteEmergencyContact = asyncHandler(async (req, res) => {
  const result = await safetyService.deleteEmergencyContact(
    req.user.userId,
    Number(req.params.id)
  );
  return sendSuccess(res, {
    statusCode: 200,
    message: 'تم حذف جهة اتصال الطوارئ بنجاح',
    data: result
  });
});

module.exports = {
  createRating,
  listMyRatings,
  listRideRatings,
  createComplaint,
  listMyComplaints,
  adminListComplaints,
  adminResolveComplaint,
  createLostItem,
  listMyLostItems,
  adminListLostItems,
  adminUpdateLostItemStatus,
  createSosAlert,
  listMySosAlerts,
  adminListSosAlerts,
  adminUpdateSosStatus,
  listEmergencyContacts,
  addEmergencyContact,
  updateEmergencyContact,
  deleteEmergencyContact
};

