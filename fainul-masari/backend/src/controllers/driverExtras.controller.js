const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess } = require('../utils/apiResponse');
const driverExtrasService = require('../services/driverExtras.service');

const getMyWallet = asyncHandler(async (req, res) => {
  const summary = await driverExtrasService.getDriverWalletSummary(req.user.userId);
  return sendSuccess(res, {
    statusCode: 200,
    message: 'تم جلب بيانات المحفظة والأرباح بنجاح',
    data: summary
  });
});

const transferChangeToPassenger = asyncHandler(async (req, res) => {
  const result = await driverExtrasService.transferChangeToPassengerWallet(
    req.user.userId,
    req.body || {}
  );
  return sendSuccess(res, {
    statusCode: 201,
    message: 'تم إيداع المبلغ في محفظة الراكب بنجاح',
    data: result
  });
});

const getMyRatings = asyncHandler(async (req, res) => {
  const data = await driverExtrasService.getDriverRatings(req.user.userId);
  return sendSuccess(res, {
    statusCode: 200,
    message: 'تم جلب تقييمات السائق بنجاح',
    data
  });
});

const listNotifications = asyncHandler(async (req, res) => {
  const data = await driverExtrasService.listUserNotifications(req.user.userId);
  return sendSuccess(res, {
    statusCode: 200,
    message: 'تم جلب الإشعارات بنجاح',
    data
  });
});

const markNotificationRead = asyncHandler(async (req, res) => {
  const data = await driverExtrasService.markNotificationRead(req.user.userId, req.params.id);
  return sendSuccess(res, {
    statusCode: 200,
    message: 'تم تحديث حالة الإشعار إلى مقروء',
    data
  });
});

const markAllNotificationsRead = asyncHandler(async (req, res) => {
  const data = await driverExtrasService.markAllNotificationsRead(req.user.userId);
  return sendSuccess(res, {
    statusCode: 200,
    message: 'تم تحديد جميع الإشعارات كمقروءة',
    data
  });
});

const listComplaints = asyncHandler(async (req, res) => {
  const items = await driverExtrasService.listUserComplaints(req.user.userId);
  return sendSuccess(res, {
    statusCode: 200,
    message: 'تم جلب البلاغات والشكاوى بنجاح',
    data: items
  });
});

const createComplaint = asyncHandler(async (req, res) => {
  const item = await driverExtrasService.createComplaint(req.user.userId, req.body || {});
  return sendSuccess(res, {
    statusCode: 201,
    message: 'تم إرسال البلاغ لفريق الدعم الفني بنجاح',
    data: item
  });
});

const listOnlineDriversLocations = asyncHandler(async (req, res) => {
  const items = await driverExtrasService.listOnlineDriversLocations(req.user.userId);
  return sendSuccess(res, {
    statusCode: 200,
    message: 'تم جلب مواقع السائقين المتصلين بنجاح',
    data: items
  });
});

module.exports = {
  getMyWallet,
  transferChangeToPassenger,
  getMyRatings,
  listNotifications,
  markNotificationRead,
  markAllNotificationsRead,
  listComplaints,
  createComplaint,
  listOnlineDriversLocations
};
