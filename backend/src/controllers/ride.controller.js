const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess, sendPaginated } = require('../utils/apiResponse');
const rideService = require('../services/ride.service');

/**
 * 1. POST /api/v1/ride-requests
 */
const createRideRequest = asyncHandler(async (req, res) => {
  const requestData = await rideService.createRideRequest(req.user.userId, req.body);
  return sendSuccess(res, {
    statusCode: 201,
    message: 'تم إنشاء طلب الرحلة وجارٍ البحث عن أقرب سائق متاح',
    data: requestData
  });
});

/**
 * 2. GET /api/v1/ride-requests/active
 */
const getMyActiveRideRequest = asyncHandler(async (req, res) => {
  const activeRequest = await rideService.getMyActiveRideRequest(req.user.userId);
  return sendSuccess(res, {
    statusCode: 200,
    message: activeRequest
      ? 'تم جلب طلب الرحلة النشط بنجاح'
      : 'لا يوجد طلب رحلة نشط حالياً',
    data: activeRequest
  });
});

/**
 * 3. PATCH /api/v1/ride-requests/:id/cancel
 */
const cancelRideRequest = asyncHandler(async (req, res) => {
  const cancelledRequest = await rideService.cancelRideRequest(
    req.user.userId,
    Number(req.params.id),
    req.body
  );
  return sendSuccess(res, {
    statusCode: 200,
    message: 'تم إلغاء طلب الرحلة بنجاح',
    data: cancelledRequest
  });
});

/**
 * 4. GET /api/v1/driver/ride-requests/available
 */
const listAvailableRideRequestsForDriver = asyncHandler(async (req, res) => {
  const availableRequests = await rideService.listAvailableRideRequestsForDriver(
    req.user.userId,
    req.query
  );
  return sendSuccess(res, {
    statusCode: 200,
    message: 'تم جلب طلبات الرحلات المتاحة بالقرب منك بنجاح',
    data: availableRequests
  });
});

/**
 * 5. POST /api/v1/driver/ride-requests/:id/accept
 */
const acceptRideRequest = asyncHandler(async (req, res) => {
  const ride = await rideService.acceptRideRequest(
    req.user.userId,
    Number(req.params.id),
    req.body
  );
  return sendSuccess(res, {
    statusCode: 201,
    message: 'تم قبول طلب الرحلة وبدء الرحلة بنجاح',
    data: ride
  });
});

/**
 * 6. GET /api/v1/rides/my
 */
const listMyRides = asyncHandler(async (req, res) => {
  const result = await rideService.listMyRides(req.user, req.query);
  return sendPaginated(res, {
    message: 'تم جلب سجل رحلاتك بنجاح',
    data: result.items,
    page: result.page,
    limit: result.limit,
    total: result.total
  });
});

/**
 * 7. GET /api/v1/rides/:id
 */
const getRideDetails = asyncHandler(async (req, res) => {
  const ride = await rideService.getRideById(req.user, Number(req.params.id));
  return sendSuccess(res, {
    statusCode: 200,
    message: 'تم جلب تفاصيل الرحلة بنجاح',
    data: ride
  });
});

/**
 * 8. PATCH /api/v1/rides/:id/status
 */
const updateRideStatus = asyncHandler(async (req, res) => {
  const ride = await rideService.updateRideStatus(req.user, Number(req.params.id), req.body);
  return sendSuccess(res, {
    statusCode: 200,
    message: 'تم تحديث حالة الرحلة بنجاح',
    data: ride
  });
});

/**
 * 9. GET /api/v1/admin/rides
 */
const adminListRides = asyncHandler(async (req, res) => {
  const result = await rideService.listAdminRides(req.query);
  return sendPaginated(res, {
    message: 'تم جلب قائمة الرحلات للإدارة بنجاح',
    data: result.items,
    page: result.page,
    limit: result.limit,
    total: result.total
  });
});

/**
 * 10. PATCH /api/v1/admin/rides/:id/cancel
 */
const adminForceCancelRide = asyncHandler(async (req, res) => {
  const ride = await rideService.adminForceCancelRide(
    req.user.userId,
    Number(req.params.id),
    req.body,
    req
  );
  return sendSuccess(res, {
    statusCode: 200,
    message: 'تم إلغاء الرحلة إدارياً وتوثيق العملية في سجل التدقيق',
    data: ride
  });
});

/**
 * 8-ب. PUT /api/v1/rides/:id/cancel
 */
const cancelActiveRide = asyncHandler(async (req, res) => {
  const ride = await rideService.cancelActiveRide(req.user, Number(req.params.id), req.body || {});
  return sendSuccess(res, {
    statusCode: 200,
    message: 'تم إلغاء الرحلة بنجاح',
    data: ride
  });
});

/**
 * 8-ج. PUT /api/v1/rides/:id/update-destination
 */
const updateRideDestination = asyncHandler(async (req, res) => {
  const ride = await rideService.updateRideDestination(
    req.user,
    Number(req.params.id),
    req.body || {}
  );
  return sendSuccess(res, {
    statusCode: 200,
    message: 'تم تحديث مسار الرحلة والأجرة التقديرية بنجاح',
    data: ride
  });
});

module.exports = {
  createRideRequest,
  getMyActiveRideRequest,
  cancelRideRequest,
  listAvailableRideRequestsForDriver,
  acceptRideRequest,
  listMyRides,
  getRideDetails,
  updateRideStatus,
  cancelActiveRide,
  updateRideDestination,
  adminListRides,
  adminForceCancelRide
};

