const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const app = require('../src/app');
const db = require('../src/config/db');

describe('Batch 8: Loyalty & Rewards (fn_redeem_reward), Notifications, Admin KPIs (vw_admin_dashboard_kpis) & System Settings Integration Tests', () => {
  let server;
  let baseUrl;

  let adminToken;
  let reportsToken;
  let saraToken;
  let khaledToken;
  let driver1Token;

  let maxSeedAuditLogId = 0;
  let maxSeedNotificationId = 0;
  let maxSeedRewardId = 0;
  let maxSeedTransactionId = 0;
  const seedNotificationsSnapshot = [];
  const seedSettingsSnapshot = new Map();

  const apiRequest = async (method, path, { token, body } = {}) => {
    const headers = { 'Content-Type': 'application/json' };
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }

    const res = await fetch(`${baseUrl}${path}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined
    });

    const json = await res.json();
    return { status: res.status, body: json };
  };

  before(async () => {
    const [auditMax, notifMax, rewardMax, txMax, notifSeed, settingsSeed] = await Promise.all([
      db.query('SELECT COALESCE(MAX(log_id), 0)::bigint AS max_id FROM admin_audit_logs'),
      db.query('SELECT COALESCE(MAX(notification_id), 0)::bigint AS max_id FROM notifications'),
      db.query('SELECT COALESCE(MAX(reward_id), 0)::bigint AS max_id FROM loyalty_rewards'),
      db.query('SELECT COALESCE(MAX(transaction_id), 0)::bigint AS max_id FROM loyalty_transactions'),
      db.query('SELECT notification_id, is_read, read_at FROM notifications ORDER BY notification_id ASC'),
      db.query('SELECT setting_key, setting_value, description, updated_by, updated_at FROM system_settings')
    ]);

    maxSeedAuditLogId = Number(auditMax.rows[0].max_id);
    maxSeedNotificationId = Number(notifMax.rows[0].max_id);
    maxSeedRewardId = Number(rewardMax.rows[0].max_id);
    maxSeedTransactionId = Number(txMax.rows[0].max_id);

    for (const row of notifSeed.rows) {
      seedNotificationsSnapshot.push({ ...row });
    }
    for (const row of settingsSeed.rows) {
      seedSettingsSnapshot.set(row.setting_key, { ...row });
    }

    server = http.createServer(app);
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const { port } = server.address();
    baseUrl = `http://127.0.0.1:${port}`;

    const loginUser = async (identifier) => {
      const res = await apiRequest('POST', '/api/v1/auth/login', {
        body: { identifier, password: 'Password@123' }
      });
      assert.equal(res.status, 200);
      return res.body.data.tokens.access_token;
    };

    adminToken = await loginUser('admin@masari.ye');
    reportsToken = await loginUser('reports@masari.ye');
    saraToken = await loginUser('sara@example.com');
    khaledToken = await loginUser('khaled@example.com');
    driver1Token = await loginUser('driver1@masari.ye');
  });

  after(async () => {
    try {
      await db.withTransaction(async (client) => {
        await client.query("SET LOCAL session_replication_role = 'replica'");

        await client.query('DELETE FROM admin_audit_logs WHERE log_id > $1', [maxSeedAuditLogId]);
        await client.query('DELETE FROM notifications WHERE notification_id > $1', [
          maxSeedNotificationId
        ]);
        await client.query('DELETE FROM loyalty_transactions WHERE transaction_id > $1', [
          maxSeedTransactionId
        ]);
        await client.query('DELETE FROM loyalty_rewards WHERE reward_id > $1', [maxSeedRewardId]);

        // استعادة رصيد ولاء الراكبة سارة (7 نقاط)
        await client.query(
          `UPDATE passengers
           SET loyalty_points_balance = 7,
               total_completed_rides = 1
           WHERE user_id = 5`
        );

        // استعادة حالة الإشعارات التأسيسية
        for (const notif of seedNotificationsSnapshot) {
          await client.query(
            `UPDATE notifications
             SET is_read = $1,
                 read_at = $2
             WHERE notification_id = $3`,
            [notif.is_read, notif.read_at, notif.notification_id]
          );
        }

        // استعادة إعدادات النظام الـ 6 التأسيسية
        for (const [key, orig] of seedSettingsSnapshot.entries()) {
          await client.query(
            `UPDATE system_settings
             SET setting_value = $1,
                 description = $2,
                 updated_by = $3,
                 updated_at = $4
             WHERE setting_key = $5`,
            [orig.setting_value, orig.description, orig.updated_by, orig.updated_at, key]
          );
        }
      });

      const seqTables = [
        ['loyalty_rewards', 'reward_id'],
        ['loyalty_transactions', 'transaction_id'],
        ['notifications', 'notification_id'],
        ['admin_audit_logs', 'log_id']
      ];

      for (const [tbl, col] of seqTables) {
        await db.query(
          `SELECT setval(pg_get_serial_sequence('${tbl}', '${col}'), COALESCE((SELECT MAX(${col}) FROM ${tbl}), 1))`
        );
      }
    } finally {
      if (server) {
        await new Promise((resolve) => server.close(resolve));
      }
      await db.pool.end();
    }
  });

  it('1. Loyalty Program & fn_redeem_reward: should list active rewards, verify Sara loyalty summary (7 pts), manage rewards by admin, reject insufficient points (422 P0001), and atomically redeem reward', async () => {
    // 1) استعراض المكافآت النشطة (3 مكافآت تأسيسية: 10، 50، 150 نقطة)
    const rewardsRes = await apiRequest('GET', '/api/v1/loyalty/rewards', {
      token: saraToken
    });
    assert.equal(rewardsRes.status, 200);
    assert.equal(rewardsRes.body.data.length, 3);
    assert.equal(rewardsRes.body.data[0].points_required, 10);
    assert.equal(rewardsRes.body.data[1].points_required, 50);
    assert.equal(rewardsRes.body.data[2].points_required, 150);

    // 2) جلب ملخص وسجل نقاط الولاء للراكبة التأسيسية سارة (7 نقاط حالية = 17 مكتسبة - 10 مستبدلة)
    const myLoyaltyRes = await apiRequest('GET', '/api/v1/loyalty/my', {
      token: saraToken
    });
    assert.equal(myLoyaltyRes.status, 200);
    const { summary, transactions } = myLoyaltyRes.body.data;
    assert.equal(summary.current_balance, 7);
    assert.equal(summary.total_earned, 17);
    assert.equal(summary.total_redeemed, 10);
    assert.equal(summary.total_completed_rides, 1);
    assert.equal(transactions.length, 2);

    // 3) منع غير المخولين من إدارة المكافآت (403 INSUFFICIENT_PERMISSIONS)
    const forbiddenCreate = await apiRequest('POST', '/api/v1/admin/loyalty-rewards', {
      token: saraToken,
      body: {
        title: 'مكافأة غير مصرحة',
        points_required: 5,
        discount_amount: 50
      }
    });
    assert.equal(forbiddenCreate.status, 403);

    // 4) إنشاء وتحديث مكافأة ولاء جديدة من قِبل المدير العام (5 نقاط = خصم 50 ريال)
    const createRewardRes = await apiRequest('POST', '/api/v1/admin/loyalty-rewards', {
      token: adminToken,
      body: {
        title: 'خصم ترحيبي 50 ريال',
        description: 'خصم 50 ريال مقابل 5 نقاط فقط',
        points_required: 5,
        discount_amount: 50,
        is_active: true
      }
    });
    assert.equal(createRewardRes.status, 201);
    const testRewardId = createRewardRes.body.data.reward_id;
    assert.equal(createRewardRes.body.data.points_required, 5);

    const updateRewardRes = await apiRequest(
      'PATCH',
      `/api/v1/admin/loyalty-rewards/${testRewardId}`,
      {
        token: adminToken,
        body: {
          discount_amount: 75
        }
      }
    );
    assert.equal(updateRewardRes.status, 200);
    assert.equal(updateRewardRes.body.data.discount_amount, 75);

    // 5) رفض استبدال مكافأة تتطلب نقاطاً أكبر من رصيد سارة (المكافأة #2 تتطلب 50 نقطة ورصيد سارة 7 نقاط -> 422 BUSINESS_RULE_VIOLATION من fn_redeem_reward)
    const insufficientRes = await apiRequest('POST', '/api/v1/loyalty/redeem/2', {
      token: saraToken
    });
    assert.equal(insufficientRes.status, 422);
    assert.equal(insufficientRes.body.error.code, 'BUSINESS_RULE_VIOLATION');

    // 6) نجاح استبدال المكافأة الاختبارية (5 نقاط) عبر fn_redeem_reward والتحقق من خصم النقاط إلى 2 وإدراج الحركة والإشعار
    const redeemRes = await apiRequest('POST', `/api/v1/loyalty/redeem/${testRewardId}`, {
      token: saraToken
    });
    assert.equal(redeemRes.status, 201);
    assert.equal(redeemRes.body.data.reward_id, testRewardId);
    assert.equal(redeemRes.body.data.points_spent, 5);
    assert.equal(redeemRes.body.data.balance_after, 2);
    assert.ok(redeemRes.body.data.notification);
    assert.equal(redeemRes.body.data.notification.notification_type, 'promotional');

    // 7) استعراض الإدارة لجميع المكافآت وحركات الولاء
    const adminRewardsRes = await apiRequest('GET', '/api/v1/admin/loyalty-rewards', {
      token: adminToken
    });
    assert.equal(adminRewardsRes.status, 200);
    const foundReward = adminRewardsRes.body.data.find((r) => r.reward_id === testRewardId);
    assert.ok(foundReward);
    assert.equal(foundReward.redeemed_count, 1);

    const adminTxRes = await apiRequest(
      'GET',
      '/api/v1/admin/loyalty-transactions?transaction_type=redeemed',
      { token: adminToken }
    );
    assert.equal(adminTxRes.status, 200);
    assert.ok(adminTxRes.body.data.length >= 2);
  });

  it('2. Notifications System: should list notifications with unread_count, send admin notifications to user/role, enforce ownership, and mark as read (chk_notifications_read)', async () => {
    // 1) جلب إشعارات سارة والتحقق من unread_count
    const saraNotifRes = await apiRequest('GET', '/api/v1/notifications/my', {
      token: saraToken
    });
    assert.equal(saraNotifRes.status, 200);
    assert.ok(saraNotifRes.body.data.length >= 2);
    assert.ok(saraNotifRes.body.meta.unread_count >= 2);

    // 2) إرسال إشعار إداري لمستخدم محدد (خالد) وإشعار جماعي لدور السائقين (driver)
    const sendToKhaledRes = await apiRequest('POST', '/api/v1/admin/notifications', {
      token: adminToken,
      body: {
        user_id: 6,
        notification_type: 'system_alert',
        title: 'تنبيه أمني هام',
        message: 'يرجى التأكد من ربط حزام الأمان طوال الرحلة'
      }
    });
    assert.equal(sendToKhaledRes.status, 201);
    assert.equal(sendToKhaledRes.body.data.created_count, 1);
    const khaledNotifId = sendToKhaledRes.body.data.notifications[0].notification_id;

    const sendToDriversRes = await apiRequest('POST', '/api/v1/admin/notifications', {
      token: adminToken,
      body: {
        role_code: 'driver',
        notification_type: 'system_alert',
        title: 'تحديث تعليمات الكباتن',
        message: 'نرجو الالتزام بالسرعة المحددة داخل شوارع مدينة إب'
      }
    });
    assert.equal(sendToDriversRes.status, 201);
    assert.equal(sendToDriversRes.body.data.created_count, 2);

    // 3) منع مستخدم آخر (سارة) من تعليم إشعار يخص خالد كمقروء (404 NOTIFICATION_NOT_FOUND)
    const otherReadRes = await apiRequest(
      'PATCH',
      `/api/v1/notifications/${khaledNotifId}/read`,
      { token: saraToken }
    );
    assert.equal(otherReadRes.status, 404);

    // 4) تعليم إشعار خالد كمقروء والتحقق من تعبئة is_read = true و read_at (chk_notifications_read)
    const markOneRes = await apiRequest(
      'PATCH',
      `/api/v1/notifications/${khaledNotifId}/read`,
      { token: khaledToken }
    );
    assert.equal(markOneRes.status, 200);
    assert.equal(markOneRes.body.data.is_read, true);
    assert.ok(markOneRes.body.data.read_at);

    // 5) تعليم كافة إشعارات سارة كمقروءة (PATCH /api/v1/notifications/read-all)
    const markAllRes = await apiRequest('PATCH', '/api/v1/notifications/read-all', {
      token: saraToken
    });
    assert.equal(markAllRes.status, 200);
    assert.ok(markAllRes.body.data.updated_count >= 2);

    const afterReadAll = await apiRequest('GET', '/api/v1/notifications/my', {
      token: saraToken
    });
    assert.equal(afterReadAll.body.meta.unread_count, 0);
  });

  it('3. Admin Dashboard KPIs (vw_admin_dashboard_kpis) & System Settings (system_settings): should allow reports_viewer & super_admin, block passengers/drivers, and update settings with explicit updated_at & audit logging', async () => {
    // 1) منع الراكب والسائق من الوصول لمؤشرات لوحة الإدارة (403 INSUFFICIENT_PERMISSIONS)
    for (const token of [saraToken, driver1Token]) {
      const forbiddenKpi = await apiRequest('GET', '/api/v1/admin/dashboard/kpis', { token });
      assert.equal(forbiddenKpi.status, 403);
    }

    // 2) السماح لكلٍ من مدير التقارير (reports_viewer) والمدير العام (super_admin) بعرض vw_admin_dashboard_kpis والتحليلات
    for (const token of [reportsToken, adminToken]) {
      const kpiRes = await apiRequest('GET', '/api/v1/admin/dashboard/kpis', { token });
      assert.equal(kpiRes.status, 200);
      const { kpis, analytics } = kpiRes.body.data;
      assert.equal(kpis.total_passengers, 2);
      assert.equal(kpis.approved_drivers, 2);
      assert.equal(kpis.pending_drivers, 0);
      assert.equal(kpis.online_drivers, 1);
      assert.equal(kpis.active_rides, 1);
      assert.equal(kpis.completed_rides, 1);
      assert.equal(kpis.total_fares_yer, 1720);
      assert.equal(kpis.open_complaints, 0);
      assert.equal(kpis.open_lost_items, 1);
      assert.equal(kpis.active_sos, 1);
      assert.ok(Array.isArray(analytics.category_performance));
      assert.equal(analytics.category_performance.length, 3);
    }

    // 3) استعراض الإعدادات العامة للمستخدمين واستعراض كافة الإعدادات الـ 6 للإدارة
    const pubSettingsRes = await apiRequest('GET', '/api/v1/settings', { token: saraToken });
    assert.equal(pubSettingsRes.status, 200);
    assert.equal(pubSettingsRes.body.data.length, 6);

    const adminSettingsRes = await apiRequest('GET', '/api/v1/admin/settings', {
      token: adminToken
    });
    assert.equal(adminSettingsRes.status, 200);
    assert.equal(adminSettingsRes.body.data.length, 6);

    const beforeRadius = adminSettingsRes.body.data.find(
      (s) => s.setting_key === 'max_search_radius_km'
    );
    assert.equal(beforeRadius.setting_value, '5');

    // 4) رفض تحديث إعداد رقمي بقيمة غير رقمية أو سالبة (400 VALIDATION_ERROR)
    const badSettingRes = await apiRequest(
      'PATCH',
      '/api/v1/admin/settings/max_search_radius_km',
      {
        token: adminToken,
        body: { setting_value: '-10' }
      }
    );
    assert.equal(badSettingRes.status, 400);

    // 5) تحديث إعداد max_search_radius_km بنجاح والتأكد من تحديث updated_at و updated_by وتوثيق UPDATE_SYSTEM_SETTING في admin_audit_logs
    const updateSettingRes = await apiRequest(
      'PATCH',
      '/api/v1/admin/settings/max_search_radius_km',
      {
        token: adminToken,
        body: {
          setting_value: '8',
          description: 'أقصى نطاق للبحث عن سائقين متاحين في إب (كم)'
        }
      }
    );
    assert.equal(updateSettingRes.status, 200);
    assert.equal(updateSettingRes.body.data.setting_value, '8');
    assert.equal(updateSettingRes.body.data.updated_by, 1);
    assert.notEqual(updateSettingRes.body.data.updated_at, beforeRadius.updated_at);

    // التحقق من تسجيل العمليات الإدارية في admin_audit_logs
    const auditRes = await apiRequest('GET', '/api/v1/admin/audit-logs?limit=20', {
      token: adminToken
    });
    assert.equal(auditRes.status, 200);
    const logs = auditRes.body.data;

    assert.ok(
      logs.some(
        (l) => l.action_type === 'CREATE_LOYALTY_REWARD' && l.target_table === 'loyalty_rewards'
      )
    );
    assert.ok(
      logs.some(
        (l) => l.action_type === 'UPDATE_LOYALTY_REWARD' && l.target_table === 'loyalty_rewards'
      )
    );
    assert.ok(
      logs.some((l) => l.action_type === 'SEND_NOTIFICATION' && l.target_table === 'notifications')
    );
    assert.ok(
      logs.some(
        (l) =>
          l.action_type === 'UPDATE_SYSTEM_SETTING' &&
          l.target_table === 'system_settings' &&
          l.old_data.setting_value === '5' &&
          l.new_data.setting_value === '8'
      )
    );
  });
});

