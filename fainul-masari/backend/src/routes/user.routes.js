const express = require('express');
const userController = require('../controllers/user.controller');
const validate = require('../middlewares/validate.middleware');
const { authenticate } = require('../middlewares/auth.middleware');
const { requirePermission } = require('../middlewares/rbac.middleware');
const { PERMISSIONS } = require('../constants/permissions');
const {
  validateUserIdParam,
  validateUpdateProfile,
  validateAdminCreateUser,
  validateUpdateUserStatus,
  validateUpdateUserRoles,
  validateAuditLogsQuery
} = require('../validators/user.validator');

// مسارات الملف الشخصي للمستخدم المصادق عليه (/api/v1/users/*)
const userRouter = express.Router();

userRouter.get('/profile', authenticate, userController.getProfile);
userRouter.patch(
  '/profile',
  authenticate,
  validate(validateUpdateProfile),
  userController.updateProfile
);

// مسارات الإدارة للمستخدمين والأدوار وسجل التدقيق (/api/v1/admin/*)
const adminUserRouter = express.Router();

adminUserRouter.get(
  '/users',
  authenticate,
  requirePermission(PERMISSIONS.USERS_VIEW),
  userController.listUsers
);

adminUserRouter.get(
  '/users/:id',
  authenticate,
  requirePermission(PERMISSIONS.USERS_VIEW),
  validate(validateUserIdParam),
  userController.getUserById
);

adminUserRouter.post(
  '/users',
  authenticate,
  requirePermission(PERMISSIONS.USERS_CREATE),
  validate(validateAdminCreateUser),
  userController.createUser
);

adminUserRouter.patch(
  '/users/:id/status',
  authenticate,
  requirePermission(PERMISSIONS.USERS_SUSPEND),
  validate(validateUpdateUserStatus),
  userController.updateUserStatus
);

adminUserRouter.get(
  '/roles',
  authenticate,
  requirePermission(PERMISSIONS.ROLES_MANAGE),
  userController.listRoles
);

adminUserRouter.put(
  '/users/:id/roles',
  authenticate,
  requirePermission(PERMISSIONS.ROLES_MANAGE),
  validate(validateUpdateUserRoles),
  userController.updateUserRoles
);

adminUserRouter.get(
  '/audit-logs',
  authenticate,
  requirePermission(PERMISSIONS.AUDIT_LOGS_VIEW),
  validate(validateAuditLogsQuery),
  userController.listAuditLogs
);

module.exports = {
  userRouter,
  adminUserRouter
};

