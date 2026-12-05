const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess, sendPaginated } = require('../utils/apiResponse');
const systemService = require('../services/system.service');

// ============================================================================
// 1. برنامج الولاء والمكافآت
// ============================================================================
const listLoyaltyRewards = asyncHandler(async (req, res) => {
  const rewards = await systemService.listActiveLoyaltyRewards();
  return sendSuccess(res, {
    statusCode: 200,
    message: 'تم جلب مكافآت الولاء النشطة بنجاح',
    data: rewards
  });
});

const getMyLoyalty = asyncHandler(async (req, res) => {
  const result = await systemService.getMyLoyaltySummaryAndHistory(req.user.userId, req.query);
  return sendSuccess(res, {
    statusCode: 200,
    message: 'تم جلب رصيد وسجل نقاط الولاء بنجاح',
    data: {
      summary: result.summary,
      available_rewards: result.available_rewards,
      transactions: result.transactions
    },
    meta: result.meta
  });
});

const redeemLoyaltyReward = asyncHandler(async (req, res) => {
  const result = await systemService.redeemLoyaltyReward(
    req.user.userId,
    Number(req.params.rewardId)
  );
  return sendSuccess(res, {
    statusCode: 201,
    message: 'تم استبدال المكافأة وخصم النقاط بنجاح',
    data: result
  });
});

const adminListLoyaltyRewards = asyncHandler(async (req, res) => {
  const rewards = await systemService.listAllLoyaltyRewardsAdmin(req.query);
  return sendSuccess(res, {
    statusCode: 200,
    message: 'تم جلب جميع مكافآت الولاء للإدارة بنجاح',
    data: rewards
  });
});

const adminCreateLoyaltyReward = asyncHandler(async (req, res) => {
  const reward = await systemService.createLoyaltyReward(req.user.userId, req.body, req);
  return sendSuccess(res, {
    statusCode: 201,
    message: 'تم إنشاء مكافأة الولاء بنجاح',
    data: reward
  });
});

const adminUpdateLoyaltyReward = asyncHandler(async (req, res) => {
  const reward = await systemService.updateLoyaltyReward(
    req.user.userId,
    Number(req.params.id),
    req.body,
    req
  );
  return sendSuccess(res, {
    statusCode: 200,
    message: 'تم تحديث مكافأة الولاء بنجاح',
    data: reward
  });
});

const adminListLoyaltyTransactions = asyncHandler(async (req, res) => {
  const result = await systemService.listAllLoyaltyTransactionsAdmin(req.query);
  return sendPaginated(res, {
    message: 'تم جلب سجل حركات الولاء للإدارة بنجاح',
    data: result.items,
    page: result.page,
    limit: result.limit,
    total: result.total
  });
});

// ============================================================================
// 2. الإشعارات
// ============================================================================
const listMyNotifications = asyncHandler(async (req, res) => {
  const result = await systemService.listMyNotifications(req.user.userId, req.query);
  return sendSuccess(res, {
    statusCode: 200,
    message: 'تم جلب الإشعارات بنجاح',
    data: result.items,
    meta: { ...result.meta, unread_count: result.unread_count }
  });
});

const markNotificationAsRead = asyncHandler(async (req, res) => {
  const notification = await systemService.markNotificationAsRead(
    req.user.userId,
    Number(req.params.id)
  );
  return sendSuccess(res, {
    statusCode: 200,
    message: 'تم تعليم الإشعار كمقروء',
    data: notification
  });
});

const markAllNotificationsAsRead = asyncHandler(async (req, res) => {
  const result = await systemService.markAllMyNotificationsAsRead(req.user.userId);
  return sendSuccess(res, {
    statusCode: 200,
    message: 'تم تعليم جميع الإشعارات كمقروءة',
    data: result
  });
});

const adminSendNotification = asyncHandler(async (req, res) => {
  const result = await systemService.sendAdminNotification(req.user.userId, req.body, req);
  return sendSuccess(res, {
    statusCode: 201,
    message: 'تم إرسال الإشعار وبثه فورياً للمستخدمين المستهدفين',
    data: result
  });
});

// ============================================================================
// 3. لوحة التحكم وإعدادات النظام
// ============================================================================
const adminGetDashboardKpis = asyncHandler(async (req, res) => {
  const data = await systemService.getAdminDashboardKpisAndAnalytics();
  return sendSuccess(res, {
    statusCode: 200,
    message: 'تم جلب مؤشرات لوحة التحكم والتحليلات بنجاح',
    data
  });
});

const listPublicSettings = asyncHandler(async (req, res) => {
  const settings = await systemService.listPublicSettings();
  return sendSuccess(res, {
    statusCode: 200,
    message: 'تم جلب إعدادات النظام العامة بنجاح',
    data: settings
  });
});

const adminListSettings = asyncHandler(async (req, res) => {
  const settings = await systemService.listAllSystemSettingsAdmin();
  return sendSuccess(res, {
    statusCode: 200,
    message: 'تم جلب جميع إعدادات النظام للإدارة بنجاح',
    data: settings
  });
});

const adminUpdateSetting = asyncHandler(async (req, res) => {
  const setting = await systemService.updateSystemSetting(
    req.user.userId,
    req.params.key,
    req.body,
    req
  );
  return sendSuccess(res, {
    statusCode: 200,
    message: 'تم تحديث إعداد النظام وتوثيق العملية بنجاح',
    data: setting
  });
});

module.exports = {
  listLoyaltyRewards,
  getMyLoyalty,
  redeemLoyaltyReward,
  adminListLoyaltyRewards,
  adminCreateLoyaltyReward,
  adminUpdateLoyaltyReward,
  adminListLoyaltyTransactions,
  listMyNotifications,
  markNotificationAsRead,
  markAllNotificationsAsRead,
  adminSendNotification,
  adminGetDashboardKpis,
  listPublicSettings,
  adminListSettings,
  adminUpdateSetting
};

