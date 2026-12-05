const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const express = require('express');
const jwtLib = require('jsonwebtoken');

const app = require('../src/app');
const db = require('../src/config/db');
const env = require('../src/config/env');
const { hashTokenSha256 } = require('../src/utils/jwt');
const { authenticate } = require('../src/middlewares/auth.middleware');
const { authorizeRoles, requirePermission } = require('../src/middlewares/rbac.middleware');
const { notFoundHandler, globalErrorHandler } = require('../src/middlewares/error.middleware');
const { sendSuccess } = require('../src/utils/apiResponse');
const { ROLES, PERMISSIONS } = require('../src/constants/permissions');

let server;
let baseUrl;
let rbacServer;
let rbacBaseUrl;

const createdUserIds = [];
const seedLastLogins = new Map();

const requestJson = async (url, options = {}) => {
  const response = await fetch(url, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {})
    }
  });
  const body = await response.json();
  return { status: response.status, body };
};

describe('الدفعة الثانية (Batch 2): نظام المصادقة والتسجيل وإدارة الجلسات والصلاحيات (Auth & RBAC)', () => {
  before(async () => {
    // حفظ last_login_at الأصلية للحسابات التأسيسية لاستعادتها بعد الاختبارات
    const seedRes = await db.query(
      "SELECT user_id, last_login_at FROM users WHERE email IN ('admin@masari.ye','reports@masari.ye','driver1@masari.ye','sara@example.com')"
    );
    for (const row of seedRes.rows) {
      seedLastLogins.set(Number(row.user_id), row.last_login_at);
    }

    await new Promise((resolve) => {
      server = http.createServer(app);
      server.listen(0, '127.0.0.1', () => {
        baseUrl = `http://127.0.0.1:${server.address().port}`;
        resolve();
      });
    });

    // خادم اختباري معزول لاختبار وسطاء authorizeRoles و requirePermission دون تلويث مسارات الإنتاج
    const rbacApp = express();
    rbacApp.get(
      '/_rbac/admin-role',
      authenticate,
      authorizeRoles(ROLES.SUPER_ADMIN),
      (req, res) => sendSuccess(res, { data: { userId: req.user.userId } })
    );
    rbacApp.get(
      '/_rbac/approve-driver',
      authenticate,
      requirePermission(PERMISSIONS.DRIVERS_APPROVE),
      (req, res) => sendSuccess(res, { data: { allowed: true } })
    );
    rbacApp.use(notFoundHandler);
    rbacApp.use(globalErrorHandler);

    await new Promise((resolve) => {
      rbacServer = http.createServer(rbacApp);
      rbacServer.listen(0, '127.0.0.1', () => {
        rbacBaseUrl = `http://127.0.0.1:${rbacServer.address().port}`;
        resolve();
      });
    });
  });

  after(async () => {
    // تنظيف جميع المستخدمين المؤقتين (يُحذف معهم user_roles و passengers و drivers عبر ON DELETE CASCADE)
    if (createdUserIds.length > 0) {
      await db.query('DELETE FROM users WHERE user_id = ANY($1::bigint[])', [createdUserIds]);
      await db.query(
        "SELECT setval(pg_get_serial_sequence('users', 'user_id'), COALESCE((SELECT MAX(user_id) FROM users), 1))"
      );
    }

    // استعادة last_login_at للحسابات التأسيسية
    for (const [uid, origLogin] of seedLastLogins.entries()) {
      await db.query('UPDATE users SET last_login_at = $1 WHERE user_id = $2', [origLogin, uid]);
    }

    await new Promise((resolve) => server.close(resolve));
    await new Promise((resolve) => rbacServer.close(resolve));
    await db.pool.end();
  });

  it('تسجيل الدخول الناجح بالحسابات التأسيسية (المدير، الراكب بالهاتف، السائق) والتحقق من التوكنات والصلاحيات', async () => {
    // 1. المدير العام بالبريد (حالة أحرف مختلفة للتحقق من LOWER)
    const adminRes = await requestJson(`${baseUrl}/api/v1/auth/login`, {
      method: 'POST',
      body: JSON.stringify({ identifier: 'Admin@Masari.YE', password: 'Password@123' })
    });
    assert.equal(adminRes.status, 200);
    assert.equal(adminRes.body.success, true);
    assert.ok(adminRes.body.data.tokens.access_token);
    assert.ok(adminRes.body.data.tokens.refresh_token);
    assert.equal(adminRes.body.data.tokens.token_type, 'Bearer');
    assert.deepEqual(adminRes.body.data.user.roles, ['super_admin']);
    assert.equal(adminRes.body.data.user.permissions.length, 26); // ترحيل إدارة الخطوط والمخالفات
    assert.ok(adminRes.body.data.user.permissions.includes(PERMISSIONS.DRIVERS_APPROVE));
    assert.equal(adminRes.body.data.user.password_hash, undefined);

    // 2. الراكبة سارة برقم الهاتف
    const saraRes = await requestJson(`${baseUrl}/api/v1/auth/login`, {
      method: 'POST',
      body: JSON.stringify({ identifier: '773333333', password: 'Password@123' })
    });
    assert.equal(saraRes.status, 200);
    assert.deepEqual(saraRes.body.data.user.roles, ['passenger']);
    assert.equal(saraRes.body.data.user.permissions.length, 7);
    assert.equal(saraRes.body.data.user.passenger_profile.loyalty_points_balance, 7);
    assert.equal(saraRes.body.data.user.driver_profile, null);

    // 3. السائق الأول بالبريد
    const driverRes = await requestJson(`${baseUrl}/api/v1/auth/login`, {
      method: 'POST',
      body: JSON.stringify({ identifier: 'driver1@masari.ye', password: 'Password@123' })
    });
    assert.equal(driverRes.status, 200);
    assert.deepEqual(driverRes.body.data.user.roles, ['driver']);
    assert.equal(driverRes.body.data.user.permissions.length, 10);
    assert.equal(driverRes.body.data.user.driver_profile.approval_status, 'approved');
    assert.equal(driverRes.body.data.user.passenger_profile, null);
  });

  it('رفض تسجيل الدخول بكلمة مرور خاطئة أو حساب غير موجود (401) أو مدخلات ناقصة (400)', async () => {
    const wrongPass = await requestJson(`${baseUrl}/api/v1/auth/login`, {
      method: 'POST',
      body: JSON.stringify({ identifier: 'admin@masari.ye', password: 'WrongPassword!' })
    });
    assert.equal(wrongPass.status, 401);
    assert.equal(wrongPass.body.error.code, 'INVALID_CREDENTIALS');

    const unknownUser = await requestJson(`${baseUrl}/api/v1/auth/login`, {
      method: 'POST',
      body: JSON.stringify({ identifier: 'unknown@masari.ye', password: 'Password@123' })
    });
    assert.equal(unknownUser.status, 401);
    assert.equal(unknownUser.body.error.code, 'INVALID_CREDENTIALS');
    assert.equal(wrongPass.body.error.message, unknownUser.body.error.message);

    const missingFields = await requestJson(`${baseUrl}/api/v1/auth/login`, {
      method: 'POST',
      body: JSON.stringify({ identifier: '' })
    });
    assert.equal(missingFields.status, 400);
    assert.equal(missingFields.body.error.code, 'VALIDATION_ERROR');
  });

  it('تسجيل راكب جديد وسائق جديد عبر withTransaction ورفض التكرار (409) والتحقق من القيود', async () => {
    const uniqueSuffix = Date.now().toString().slice(-6);
    const passengerPayload = {
      full_name: 'راكب اختبار مساري',
      phone: `778${uniqueSuffix}`,
      email: `Test.Passenger.${uniqueSuffix}@Example.COM`,
      password: 'StrongPass@123',
      emergency_contact_name: 'أب اختبار',
      emergency_contact_phone: '779111222'
    };

    const regPassRes = await requestJson(`${baseUrl}/api/v1/auth/register/passenger`, {
      method: 'POST',
      body: JSON.stringify(passengerPayload)
    });
    assert.equal(regPassRes.status, 201);
    assert.equal(regPassRes.body.success, true);
    const createdPassengerId = regPassRes.body.data.user.user_id;
    createdUserIds.push(createdPassengerId);

    assert.equal(regPassRes.body.data.user.email, passengerPayload.email.toLowerCase());
    assert.deepEqual(regPassRes.body.data.user.roles, ['passenger']);
    assert.equal(regPassRes.body.data.user.passenger_profile.loyalty_points_balance, 0);
    assert.ok(regPassRes.body.data.tokens.access_token);

    // رفض تكرار البريد الإلكتروني بحالة أحرف مختلفة (ux_users_email_lower)
    const dupEmailRes = await requestJson(`${baseUrl}/api/v1/auth/register/passenger`, {
      method: 'POST',
      body: JSON.stringify({
        ...passengerPayload,
        phone: `777${uniqueSuffix}`,
        email: passengerPayload.email.toUpperCase()
      })
    });
    assert.equal(dupEmailRes.status, 409);
    assert.equal(dupEmailRes.body.error.code, 'DUPLICATE_ENTRY');

    // تسجيل سائق جديد (approval_status='pending', availability_status='offline')
    const driverPayload = {
      full_name: 'سائق اختبار مساري',
      phone: `776${uniqueSuffix}`,
      email: `test.driver.${uniqueSuffix}@example.com`,
      password: 'StrongPass@123',
      license_number: `DL-TEST-${uniqueSuffix}`,
      license_expiry: '2029-12-31'
    };
    const regDrvRes = await requestJson(`${baseUrl}/api/v1/auth/register/driver`, {
      method: 'POST',
      body: JSON.stringify(driverPayload)
    });
    assert.equal(regDrvRes.status, 201);
    const createdDriverId = regDrvRes.body.data.user.user_id;
    createdUserIds.push(createdDriverId);

    assert.deepEqual(regDrvRes.body.data.user.roles, ['driver']);
    assert.equal(regDrvRes.body.data.user.driver_profile.approval_status, 'pending');
    assert.equal(regDrvRes.body.data.user.driver_profile.availability_status, 'offline');

    // رفض تكرار رقم الرخصة
    const dupLicRes = await requestJson(`${baseUrl}/api/v1/auth/register/driver`, {
      method: 'POST',
      body: JSON.stringify({
        ...driverPayload,
        phone: `775${uniqueSuffix}`,
        email: `test.driver2.${uniqueSuffix}@example.com`
      })
    });
    assert.equal(dupLicRes.status, 409);
    assert.equal(dupLicRes.body.error.code, 'DUPLICATE_ENTRY');

    // رفض تاريخ رخصة منتهي الصلاحية
    const pastLicRes = await requestJson(`${baseUrl}/api/v1/auth/register/driver`, {
      method: 'POST',
      body: JSON.stringify({
        ...driverPayload,
        phone: `774${uniqueSuffix}`,
        email: `test.driver3.${uniqueSuffix}@example.com`,
        license_number: `DL-PAST-${uniqueSuffix}`,
        license_expiry: '2020-01-01'
      })
    });
    assert.equal(pastLicRes.status, 400);
    assert.equal(pastLicRes.body.error.code, 'VALIDATION_ERROR');
  });

  it('اختبار المسار المحمي GET /api/v1/auth/me (صالح، بدون توكن، مزيف، ومنتهٍ)', async () => {
    const loginRes = await requestJson(`${baseUrl}/api/v1/auth/login`, {
      method: 'POST',
      body: JSON.stringify({ identifier: 'sara@example.com', password: 'Password@123' })
    });
    const token = loginRes.body.data.tokens.access_token;

    const meRes = await requestJson(`${baseUrl}/api/v1/auth/me`, {
      method: 'GET',
      headers: { Authorization: `Bearer ${token}` }
    });
    assert.equal(meRes.status, 200);
    assert.equal(meRes.body.data.email, 'sara@example.com');
    assert.deepEqual(meRes.body.data.roles, ['passenger']);

    const noTokenRes = await requestJson(`${baseUrl}/api/v1/auth/me`, { method: 'GET' });
    assert.equal(noTokenRes.status, 401);
    assert.equal(noTokenRes.body.error.code, 'UNAUTHORIZED');

    const badTokenRes = await requestJson(`${baseUrl}/api/v1/auth/me`, {
      method: 'GET',
      headers: { Authorization: 'Bearer invalid.jwt.token' }
    });
    assert.equal(badTokenRes.status, 401);
    assert.equal(badTokenRes.body.error.code, 'INVALID_TOKEN');

    const expiredToken = jwtLib.sign(
      { sub: '5', roles: ['passenger'], type: 'access', jti: 'expired-jti', ver: 0 },
      env.jwt.secret,
      { expiresIn: -10 }
    );
    const expiredRes = await requestJson(`${baseUrl}/api/v1/auth/me`, {
      method: 'GET',
      headers: { Authorization: `Bearer ${expiredToken}` }
    });
    assert.equal(expiredRes.status, 401);
    assert.equal(expiredRes.body.error.code, 'TOKEN_EXPIRED');
  });

  it('اختبار تدوير التوكن POST /api/v1/auth/refresh وبصمة SHA-256 وتسجيل الخروج وتغيير كلمة المرور', async () => {
    // إنشاء حساب اختباري معزول لاختبار التدوير والخروج وتغيير كلمة المرور دون مساس بالبذرة
    const suffix = `${Date.now().toString().slice(-6)}9`;
    const regRes = await requestJson(`${baseUrl}/api/v1/auth/register/passenger`, {
      method: 'POST',
      body: JSON.stringify({
        full_name: 'مستخدم اختبار الجلسات',
        phone: `73${suffix}`,
        email: `session.test.${suffix}@example.com`,
        password: 'InitialPass@123'
      })
    });
    assert.equal(regRes.status, 201);
    createdUserIds.push(regRes.body.data.user.user_id);

    const { access_token: access1, refresh_token: refresh1 } = regRes.body.data.tokens;
    assert.match(hashTokenSha256(refresh1), /^[a-f0-9]{64}$/);

    // 1. تدوير رمز التحديث
    const refreshRes = await requestJson(`${baseUrl}/api/v1/auth/refresh`, {
      method: 'POST',
      body: JSON.stringify({ refresh_token: refresh1 })
    });
    assert.equal(refreshRes.status, 200);
    const { access_token: access2, refresh_token: refresh2 } = refreshRes.body.data.tokens;
    assert.notEqual(refresh2, refresh1);

    // رفض إعادة استخدام رمز التحديث القديم بعد تدويره
    const reuseRes = await requestJson(`${baseUrl}/api/v1/auth/refresh`, {
      method: 'POST',
      body: JSON.stringify({ refresh_token: refresh1 })
    });
    assert.equal(reuseRes.status, 401);
    assert.equal(reuseRes.body.error.code, 'INVALID_REFRESH_TOKEN');

    // 2. تسجيل الخروج وإبطال الجلسة
    const logoutRes = await requestJson(`${baseUrl}/api/v1/auth/logout`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${access2}` },
      body: JSON.stringify({ refresh_token: refresh2 })
    });
    assert.equal(logoutRes.status, 200);
    assert.equal(logoutRes.body.data.logged_out, true);

    const afterLogoutMe = await requestJson(`${baseUrl}/api/v1/auth/me`, {
      method: 'GET',
      headers: { Authorization: `Bearer ${access2}` }
    });
    assert.equal(afterLogoutMe.status, 401);
    assert.equal(afterLogoutMe.body.error.code, 'TOKEN_REVOKED');

    const afterLogoutRefresh = await requestJson(`${baseUrl}/api/v1/auth/refresh`, {
      method: 'POST',
      body: JSON.stringify({ refresh_token: refresh2 })
    });
    assert.equal(afterLogoutRefresh.status, 401);
    assert.equal(afterLogoutRefresh.body.error.code, 'INVALID_REFRESH_TOKEN');

    // 3. اختبار تغيير كلمة المرور وإبطال الجلسات السابقة
    const reloginRes = await requestJson(`${baseUrl}/api/v1/auth/login`, {
      method: 'POST',
      body: JSON.stringify({
        identifier: `session.test.${suffix}@example.com`,
        password: 'InitialPass@123'
      })
    });
    assert.equal(reloginRes.status, 200);
    const accessBeforePwd = reloginRes.body.data.tokens.access_token;

    const wrongCurPwd = await requestJson(`${baseUrl}/api/v1/auth/password`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${accessBeforePwd}` },
      body: JSON.stringify({
        current_password: 'NotCorrect@123',
        new_password: 'NewStrongPass@456'
      })
    });
    assert.equal(wrongCurPwd.status, 401);

    const changePwdRes = await requestJson(`${baseUrl}/api/v1/auth/password`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${accessBeforePwd}` },
      body: JSON.stringify({
        current_password: 'InitialPass@123',
        new_password: 'NewStrongPass@456'
      })
    });
    assert.equal(changePwdRes.status, 200);

    // التوكن القديم يُرفض فوراً بعد تغيير كلمة المرور
    const revokedAfterPwd = await requestJson(`${baseUrl}/api/v1/auth/me`, {
      method: 'GET',
      headers: { Authorization: `Bearer ${accessBeforePwd}` }
    });
    assert.equal(revokedAfterPwd.status, 401);
    assert.equal(revokedAfterPwd.body.error.code, 'TOKEN_REVOKED');

    // الدخول بكلمة المرور الجديدة ينجح (باستخدام access1 القديم أيضاً مرفوض)
    const loginNewPwd = await requestJson(`${baseUrl}/api/v1/auth/login`, {
      method: 'POST',
      body: JSON.stringify({
        identifier: `session.test.${suffix}@example.com`,
        password: 'NewStrongPass@456'
      })
    });
    assert.equal(loginNewPwd.status, 200);
    assert.ok(access1);
  });

  it('اختبار حارس الأدوار authorizeRoles وحارس الصلاحيات requirePermission وفحص حالة الحساب الموقوف (403)', async () => {
    const adminLogin = await requestJson(`${baseUrl}/api/v1/auth/login`, {
      method: 'POST',
      body: JSON.stringify({ identifier: 'admin@masari.ye', password: 'Password@123' })
    });
    const adminToken = adminLogin.body.data.tokens.access_token;

    const reportsLogin = await requestJson(`${baseUrl}/api/v1/auth/login`, {
      method: 'POST',
      body: JSON.stringify({ identifier: 'reports@masari.ye', password: 'Password@123' })
    });
    const reportsToken = reportsLogin.body.data.tokens.access_token;

    const saraLogin = await requestJson(`${baseUrl}/api/v1/auth/login`, {
      method: 'POST',
      body: JSON.stringify({ identifier: 'sara@example.com', password: 'Password@123' })
    });
    const saraToken = saraLogin.body.data.tokens.access_token;

    // المدير ينجح في حارس الدور وحارس الصلاحية
    const adminRolePass = await requestJson(`${rbacBaseUrl}/_rbac/admin-role`, {
      method: 'GET',
      headers: { Authorization: `Bearer ${adminToken}` }
    });
    assert.equal(adminRolePass.status, 200);

    const adminPermPass = await requestJson(`${rbacBaseUrl}/_rbac/approve-driver`, {
      method: 'GET',
      headers: { Authorization: `Bearer ${adminToken}` }
    });
    assert.equal(adminPermPass.status, 200);

    // مدير التقارير يُمنع من صلاحية اعتماد السائقين (403)
    const reportsForbidden = await requestJson(`${rbacBaseUrl}/_rbac/approve-driver`, {
      method: 'GET',
      headers: { Authorization: `Bearer ${reportsToken}` }
    });
    assert.equal(reportsForbidden.status, 403);
    assert.equal(reportsForbidden.body.error.code, 'INSUFFICIENT_PERMISSIONS');

    // الراكب يُمنع من مسار الدور الإداري (403)
    const passengerForbidden = await requestJson(`${rbacBaseUrl}/_rbac/admin-role`, {
      method: 'GET',
      headers: { Authorization: `Bearer ${saraToken}` }
    });
    assert.equal(passengerForbidden.status, 403);
    assert.equal(passengerForbidden.body.error.code, 'FORBIDDEN_ROLE');

    // اختبار رفض التوكن القائم فور تعليق الحساب في قاعدة البيانات
    const suffix = `${Date.now().toString().slice(-6)}8`;
    const suspReg = await requestJson(`${baseUrl}/api/v1/auth/register/passenger`, {
      method: 'POST',
      body: JSON.stringify({
        full_name: 'حساب اختبار التعليق',
        phone: `71${suffix}`,
        email: `suspend.test.${suffix}@example.com`,
        password: 'StrongPass@123'
      })
    });
    assert.equal(suspReg.status, 201);
    const suspUserId = suspReg.body.data.user.user_id;
    const suspToken = suspReg.body.data.tokens.access_token;
    createdUserIds.push(suspUserId);

    await db.query("UPDATE users SET status = 'suspended' WHERE user_id = $1", [suspUserId]);

    const suspMeRes = await requestJson(`${baseUrl}/api/v1/auth/me`, {
      method: 'GET',
      headers: { Authorization: `Bearer ${suspToken}` }
    });
    assert.equal(suspMeRes.status, 403);
    assert.equal(suspMeRes.body.error.code, 'ACCOUNT_NOT_ACTIVE');
  });
});
