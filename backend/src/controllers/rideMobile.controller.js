const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess } = require('../utils/apiResponse');
const rideService = require('../services/rideMobile.service');

const getActiveRide = asyncHandler(async (req, res) => {
  const ride = await rideService.getActiveRideForUser(req.user.userId);
  return sendSuccess(res, {
    statusCode: 200,
    message: ride ? 'تم جلب الرحلة النشطة بنجاح' : 'لا توجد رحلة نشطة حالياً',
    data: ride
  });
});

const listRideHistory = asyncHandler(async (req, res) => {
  const rides = await rideService.listRideHistoryForUser(req.user.userId, {
    status: req.query?.status || null
  });
  return sendSuccess(res, {
    statusCode: 200,
    message: 'تم جلب سجل الرحلات بنجاح',
    data: rides
  });
});

const listScheduledRideRequests = asyncHandler(async (req, res) => {
  const requests = await rideService.listScheduledRideRequests(req.user.userId);
  return sendSuccess(res, {
    statusCode: 200,
    message: 'تم جلب الرحلات المجدولة والقادمة بنجاح',
    data: requests
  });
});

module.exports = {
  listScheduledRideRequests,
  getActiveRide,
  listRideHistory
};

