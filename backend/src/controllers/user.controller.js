const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess, sendPaginated } = require('../utils/apiResponse');
const userService = require('../services/user.service');
const auditService = require('../services/audit.service');

const getProfile = asyncHandler(async (req, res) => {
  const profile = await userService.getUserById(req.user.userId);
  return sendSuccess(res, {
    statusCode: 200,
    message: 'تم جلب الملف الشخصي بنجاح',
    data: profile
  });
});

const updateProfile = asyncHandler(async (req, res) => {
  const updated = await userService.updateMyProfile(req.user.userId, req.body);
  return sendSuccess(res, {
    statusCode: 200,
    message: 'تم تحديث الملف الشخصي بنجاح',
    data: updated
  });
});

const listUsers = asyncHandler(async (req, res) => {
  const { page, limit, role, status, search } = req.query;
  const result = await userService.listUsers({ page, limit, role, status, search });
  return sendPaginated(res, {
    message: 'تم جلب قائمة المستخدمين بنجاح',
    data: result.items,
    page: result.page,
    limit: result.limit,
    total: result.total
  });
});

const getUserById = asyncHandler(async (req, res) => {
  const user = await userService.getUserById(req.params.id);
  return sendSuccess(res, {
    statusCode: 200,
    message: 'تم جلب بيانات المستخدم بنجاح',
    data: user
  });
});

const createUser = asyncHandler(async (req, res) => {
  const created = await userService.createAdminUser(req.user.userId, req.body, req);
  return sendSuccess(res, {
    statusCode: 201,
    message: 'تم إنشاء حساب المستخدم بنجاح',
    data: created
  });
});

const updateUserStatus = asyncHandler(async (req, res) => {
  const updated = await userService.updateUserStatus(
    req.user.userId,
    req.params.id,
    { status: req.body.status },
    req
  );
  return sendSuccess(res, {
    statusCode: 200,
    message: 'تم تحديث حالة حساب المستخدم بنجاح',
    data: updated
  });
});

const listRoles = asyncHandler(async (req, res) => {
  const result = await userService.listRolesAndPermissions();
  return sendSuccess(res, {
    statusCode: 200,
    message: 'تم جلب الأدوار والصلاحيات بنجاح',
    data: result
  });
});

const updateUserRoles = asyncHandler(async (req, res) => {
  const updated = await userService.updateUserRoles(
    req.user.userId,
    req.params.id,
    { role_codes: req.body.role_codes },
    req
  );
  return sendSuccess(res, {
    statusCode: 200,
    message: 'تم تحديث أدوار المستخدم بنجاح',
    data: updated
  });
});

const listAuditLogs = asyncHandler(async (req, res) => {
  const { page, limit, admin_id, target_table, action_type } = req.query;
  const result = await auditService.listAuditLogs({
    page,
    limit,
    admin_id,
    target_table,
    action_type
  });
  return sendPaginated(res, {
    message: 'تم جلب سجل العمليات الإدارية بنجاح',
    data: result.items,
    page: result.page,
    limit: result.limit,
    total: result.total
  });
});

module.exports = {
  getProfile,
  updateProfile,
  listUsers,
  getUserById,
  createUser,
  updateUserStatus,
  listRoles,
  updateUserRoles,
  listAuditLogs
};

