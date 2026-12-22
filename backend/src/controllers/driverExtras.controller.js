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

const listOnlineDriversLocations = asyncHandler(async (req, res) => {
  const items = await driverExtrasService.listOnlineDriversLocations(req.user.userId);
  return sendSuccess(res, {
    statusCode: 200,
    message: 'تم جلب مواقع السائقين المتصلين بنجاح',
    data: items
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

module.exports = {
  getMyWallet,
  transferChangeToPassenger,
  getMyRatings,
  listNotifications,
  deleteNotification,
  listComplaints,
  listOnlineDriversLocations,
  getPassengerWallet,
  redeemPassengerReward,
  getPassengerRatings
};
