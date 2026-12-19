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

const deleteNotification = asyncHandler(async (req, res) => {
  const data = await driverExtrasService.deleteNotification(req.user.userId, req.params.id);
  return sendSuccess(res, {
    statusCode: 200,
    message: 'تم حذف الإشعار بنجاح',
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

const createRideRating = asyncHandler(async (req, res) => {
  const item = await driverExtrasService.createRideRating(
    req.user.userId,
    req.params.id,
    req.body || {}
  );
  return sendSuccess(res, {
    statusCode: 201,
    message: 'شكراً لك! تم إرسال تقييمك بنجاح',
    data: item
  });
});

const getPassengerWallet = asyncHandler(async (req, res) => {
  const data = await driverExtrasService.getPassengerWalletSummary(req.user.userId);
  return sendSuccess(res, {
    statusCode: 200,
    message: 'تم جلب بيانات المحفظة الإلكترونية بنجاح',
    data
  });
});

const redeemPassengerReward = asyncHandler(async (req, res) => {
  const data = await driverExtrasService.redeemPassengerReward(
    req.user.userId,
    req.params.rewardId
  );
  return sendSuccess(res, {
    statusCode: 201,
    message: 'تم استبدال المكافأة بنجاح',
    data
  });
});

const getPassengerRatings = asyncHandler(async (req, res) => {
  const data = await driverExtrasService.getPassengerRatings(req.user.userId);
  return sendSuccess(res, {
    statusCode: 200,
    message: 'تم جلب سجل التقييمات بنجاح',
    data
  });
});

const listEmergencyContacts = asyncHandler(async (req, res) => {
  const data = await driverExtrasService.listEmergencyContacts();
  return sendSuccess(res, {
    statusCode: 200,
    message: 'تم جلب أرقام الطوارئ بنجاح',
    data
  });
});

const listLostItems = asyncHandler(async (req, res) => {
  const data = await driverExtrasService.listLostItems(req.user.userId);
  return sendSuccess(res, {
    statusCode: 200,
    message: 'تم جلب بلاغات المفقودات بنجاح',
    data
  });
});

const createLostItem = asyncHandler(async (req, res) => {
  const data = await driverExtrasService.createLostItem(req.user.userId, req.body || {});
  return sendSuccess(res, {
    statusCode: 201,
    message: 'تم تسجيل بلاغ المفقود بنجاح',
    data
  });
});

const createSosAlert = asyncHandler(async (req, res) => {
  const data = await driverExtrasService.createSosAlert(req.user.userId, req.body || {});
  return sendSuccess(res, {
    statusCode: 201,
    message: 'تم إرسال نداء الاستغاثة (SOS) بنجاح',
    data
  });
});

module.exports = {
  getMyWallet,
  transferChangeToPassenger,
  getMyRatings,
  listNotifications,
  markNotificationRead,
  markAllNotificationsRead,
  deleteNotification,
  listComplaints,
  createComplaint,
  listOnlineDriversLocations,
  createRideRating,
  getPassengerWallet,
  redeemPassengerReward,
  getPassengerRatings,
  listEmergencyContacts,
  listLostItems,
  createLostItem,
  createSosAlert
};
