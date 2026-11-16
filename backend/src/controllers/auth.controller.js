const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess } = require('../utils/apiResponse');
const authService = require('../services/auth.service');

const registerPassenger = asyncHandler(async (req, res) => {
  const result = await authService.registerPassenger(req.body);
  return sendSuccess(res, {
    statusCode: 201,
    message: 'تم تسجيل حساب الراكب بنجاح',
    data: result
  });
});

const registerDriver = asyncHandler(async (req, res) => {
  const result = await authService.registerDriver(req.body);
  return sendSuccess(res, {
    statusCode: 201,
    message: 'تم تسجيل حساب السائق بنجاح وهو بانتظار اعتماد الإدارة',
    data: result
  });
});

const login = asyncHandler(async (req, res) => {
  const body = req.body || {};
  const identifier = body.identifier ?? body.email ?? body.phone;
  const result = await authService.login({ identifier, password: body.password });
  return sendSuccess(res, {
    statusCode: 200,
    message: 'تم تسجيل الدخول بنجاح',
    data: result
  });
});

const refresh = asyncHandler(async (req, res) => {
  const result = await authService.refreshSession(req.body.refresh_token);
  return sendSuccess(res, {
    statusCode: 200,
    message: 'تم تحديث رمز الدخول بنجاح',
    data: result
  });
});

const logout = asyncHandler(async (req, res) => {
  const refreshToken = req.body?.refresh_token || null;
  const result = await authService.logout({
    userId: req.user.userId,
    tokenJti: req.user.tokenJti,
    tokenExp: req.user.tokenExp,
    refreshToken
  });
  return sendSuccess(res, {
    statusCode: 200,
    message: 'تم تسجيل الخروج بنجاح',
    data: result
  });
});

const getMe = asyncHandler(async (req, res) => {
  const profile = await authService.getMe(req.user.userId);
  return sendSuccess(res, {
    statusCode: 200,
    message: 'تم جلب بيانات الجلسة بنجاح',
    data: profile
  });
});

const changePassword = asyncHandler(async (req, res) => {
  const result = await authService.changePassword(req.user.userId, {
    currentPassword: req.body.current_password,
    newPassword: req.body.new_password
  });
  return sendSuccess(res, {
    statusCode: 200,
    message: 'تم تغيير كلمة المرور بنجاح، يرجى إعادة تسجيل الدخول',
    data: result
  });
});

module.exports = {
  registerPassenger,
  registerDriver,
  login,
  refresh,
  logout,
  getMe,
  changePassword
};

