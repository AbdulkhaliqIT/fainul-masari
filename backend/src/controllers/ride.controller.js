const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess } = require('../utils/apiResponse');
const rideService = require('../services/ride.service');

const createRideRequest = asyncHandler(async (req, res) => {
  const request = await rideService.createRideRequest(req.user.userId, req.body);
  return sendSuccess(res, {
    statusCode: 201,
    message: 'تم إنشاء طلب الرحلة بنجاح وجارٍ البحث عن سائق متاح',
    data: request
  });
});

const listAvailableRideRequests = asyncHandler(async (req, res) => {
  const requests = await rideService.listAvailableRideRequests(req.user.userId);
  return sendSuccess(res, {
    statusCode: 200,
    message: 'تم جلب طلبات الرحلات المتاحة بنجاح',
    data: requests
  });
});

const acceptRideRequest = asyncHandler(async (req, res) => {
  const ride = await rideService.acceptRideRequest(req.user.userId, req.params.id, req.body);
  return sendSuccess(res, {
    statusCode: 201,
    message: 'تم قبول طلب الرحلة بنجاح',
    data: ride
  });
});

const updateRideStatus = asyncHandler(async (req, res) => {
  const ride = await rideService.updateRideStatus(req.user, req.params.id, req.body);
  return sendSuccess(res, {
    statusCode: 200,
    message: 'تم تحديث حالة الرحلة بنجاح',
    data: ride
  });
});

const getActiveRide = asyncHandler(async (req, res) => {
  const ride = await rideService.getActiveRideForUser(req.user.userId);
  return sendSuccess(res, {
    statusCode: 200,
    message: ride ? 'تم جلب الرحلة النشطة بنجاح' : 'لا توجد رحلة نشطة حالياً',
    data: ride
  });
});

const getRideById = asyncHandler(async (req, res) => {
  const ride = await rideService.getRideById(req.user, req.params.id);
  return sendSuccess(res, {
    statusCode: 200,
    message: 'تم جلب تفاصيل الرحلة بنجاح',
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

const cancelRideRequest = asyncHandler(async (req, res) => {
  const request = await rideService.cancelRideRequest(req.user.userId, req.params.id);
  return sendSuccess(res, {
    statusCode: 200,
    message: 'تم إلغاء طلب الرحلة بنجاح',
    data: request
  });
});

const cancelActiveRide = asyncHandler(async (req, res) => {
  const ride = await rideService.cancelActiveRide(req.user, req.params.id, req.body || {});
  return sendSuccess(res, {
    statusCode: 200,
    message: 'تم إلغاء الرحلة بنجاح',
    data: ride
  });
});

const updateRideDestination = asyncHandler(async (req, res) => {
  const ride = await rideService.updateRideDestination(req.user, req.params.id, req.body || {});
  return sendSuccess(res, {
    statusCode: 200,
    message: 'تم تحديث مسار الرحلة والأجرة التقديرية بنجاح',
    data: ride
  });
});

module.exports = {
  createRideRequest,
  listAvailableRideRequests,
  listScheduledRideRequests,
  acceptRideRequest,
  cancelRideRequest,
  cancelActiveRide,
  updateRideDestination,
  updateRideStatus,
  getActiveRide,
  getRideById,
  listRideHistory
};
