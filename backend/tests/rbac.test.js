const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');

const app = require('../src/app');
const db = require('../src/config/db');
const { PERMISSIONS, ROLES } = require('../src/constants/permissions');

let server;
let baseUrl;
let maxSeedAuditLogId = 0;

const createdUserIds = [];
const seedUsersSnapshot = new Map();
let saraOrigPassenger = null;

const requestJson = async (path, options = {}) => {
  const response = await fetch(`${baseUrl}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {})
    }
  });
  const body = await response.json();
  return { status: response.status, body };
};

const loginAs = async (identifier, password = 'Password@123') => {
  const res = await requestJson('/api/v1/auth/login', {
    method: 'POST',
    body: JSON.stringify({ identifier, password })
  });
  assert.equal(res.status, 200, `فشل تسجيل الدخول لـ ${identifier}`);
  return {
    token: res.body.data.tokens.access_token,
    user: res.body.data.user
  };
};

describe('الدفعة الثالثة (Batch 3): نظام الصلاحيات RBAC، سجل التدقيق، وإدارة المستخدمين', () => {
  before(async () => {
    const seedRes = await db.query(
      `
      SELECT user_id, full_name, avatar_url, last_login_at, updated_at
      FROM users
      WHERE email IN ('admin@masari.ye', 'reports@masari.ye', 'sara@example.com')
      `
    );
    for (const row of seedRes.rows) {
      seedUsersSnapshot.set(Number(row.user_id), { ...row });
    }

    const saraPassRes = await db.query(
      `
      SELECT p.user_id, p.emergency_contact_name, p.emergency_contact_phone
      FROM passengers p
      JOIN users u ON u.user_id = p.user_id
      WHERE u.email = 'sara@example.com'
      `
    );
    saraOrigPassenger = saraPassRes.rows[0] || null;

    const auditMaxRes = await db.query(
      'SELECT COALESCE(MAX(log_id), 0)::bigint AS max_id FROM admin_audit_logs'
    );
    maxSeedAuditLogId = Number(auditMaxRes.rows[0].max_id);

    await new Promise((resolve) => {
      server = http.createServer(app);
      server.listen(0, '127.0.0.1', () => {
        baseUrl = `http://127.0.0.1:${server.address().port}`;
        resolve();
      });
    });
  });

  after(async () => {
    // تنظيف سجلات التدقيق الاختبارية عبر session_replication_role المحلي للمعاملة دون المساس بالمخطط
    await db.withTransaction(async (client) => {
      await client.query("SET LOCAL session_replication_role = 'replica'");
      await client.query('DELETE FROM admin_audit_logs WHERE log_id > $1', [maxSeedAuditLogId]);
      await client.query(
        "SELECT setval(pg_get_serial_sequence('admin_audit_logs', 'log_id'), COALESCE((SELECT MAX(log_id) FROM admin_audit_logs), 1))"
      );
    });

    if (createdUserIds.length > 0) {
      await db.query('DELETE FROM users WHERE user_id = ANY($1::bigint[])', [createdUserIds]);
      await db.query(
        "SELECT setval(pg_get_serial_sequence('users', 'user_id'), COALESCE((SELECT MAX(user_id) FROM users), 1))"
      );
    }

    for (const [uid, orig] of seedUsersSnapshot.entries()) {
      await db.withTransaction(async (client) => {
        await client.query("SET LOCAL session_replication_role = 'replica'");
        await client.query(
          'UPDATE users SET full_name = $1, avatar_url = $2, last_login_at = $3, updated_at = $4 WHERE user_id = $5',
          [orig.full_name, orig.avatar_url, orig.last_login_at, orig.updated_at, uid]
        );
      });
    }

    if (saraOrigPassenger) {
      await db.query(
        'UPDATE passengers SET emergency_contact_name = $1, emergency_contact_phone = $2 WHERE user_id = $3',
        [
          saraOrigPassenger.emergency_contact_name,
          saraOrigPassenger.emergency_contact_phone,
          saraOrigPassenger.user_id
        ]
      );
    }

    await new Promise((resolve) => server.close(resolve));
    await db.pool.end();
  });

  it('تحديث الملف الشخصي للمستخدم والراكب (GET & PATCH /api/v1/users/profile) والتحقق من التحقق الصارم', async () => {
    const sara = await loginAs('sara@example.com');
    const authHeader = { Authorization: `Bearer ${sara.token}` };

    const getRes = await requestJson('/api/v1/users/profile', { headers: authHeader });
    assert.equal(getRes.status, 200);
    assert.equal(getRes.body.data.email, 'sara@example.com');
    assert.ok(getRes.body.data.passenger_profile);

    const patchRes = await requestJson('/api/v1/users/profile', {
      method: 'PATCH',
      headers: authHeader,
      body: JSON.stringify({
        full_name: 'سارة محمد - محدّث',
        emergency_contact_name: 'أحمد - جهة طوارئ',
        emergency_contact_phone: '779998888'
      })
    });
    assert.equal(patchRes.status, 200);
    assert.equal(patchRes.body.data.full_name, 'سارة محمد - محدّث');
    assert.equal(patchRes.body.data.passenger_profile.emergency_contact_name, 'أحمد - جهة طوارئ');
    assert.equal(patchRes.body.data.passenger_profile.emergency_contact_phone, '779998888');

    // رفض الجسم الفارغ
    const emptyRes = await requestJson('/api/v1/users/profile', {
      method: 'PATCH',
      headers: authHeader,
      body: JSON.stringify({})
    });
    assert.equal(emptyRes.status, 400);
    assert.equal(emptyRes.body.error.code, 'VALIDATION_ERROR');

    // رفض تحديث جهة طوارئ الراكب لحساب مدير لا يملك ملف راكب
    const admin = await loginAs('admin@masari.ye');
    const adminEmergencyRes = await requestJson('/api/v1/users/profile', {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${admin.token}` },
      body: JSON.stringify({ emergency_contact_name: 'اختبار' })
    });
    assert.equal(adminEmergencyRes.status, 400);
    assert.equal(adminEmergencyRes.body.error.code, 'EMERGENCY_CONTACT_PASSENGER_ONLY');
  });

  it('حراس الصلاحيات (RBAC) على مسارات الإدارة: سماح للمدير العام ورفض 401/403 لغير المخولين', async () => {
    const [admin, reportsViewer, sara] = await Promise.all([
      loginAs('admin@masari.ye'),
      loginAs('reports@masari.ye'),
      loginAs('sara@example.com')
    ]);

    // بدون توكن -> 401
    const unauthRes = await requestJson('/api/v1/admin/users');
    assert.equal(unauthRes.status, 401);

    // راكب ومدير تقارير يحاولان الوصول لمسارات الإدارة -> 403
    for (const token of [sara.token, reportsViewer.token]) {
      const usersForbidden = await requestJson('/api/v1/admin/users', {
        headers: { Authorization: `Bearer ${token}` }
      });
      assert.equal(usersForbidden.status, 403);
      assert.equal(usersForbidden.body.error.code, 'INSUFFICIENT_PERMISSIONS');

      const rolesForbidden = await requestJson('/api/v1/admin/roles', {
        headers: { Authorization: `Bearer ${token}` }
      });
      assert.equal(rolesForbidden.status, 403);

      const logsForbidden = await requestJson('/api/v1/admin/audit-logs', {
        headers: { Authorization: `Bearer ${token}` }
      });
      assert.equal(logsForbidden.status, 403);
    }

    // المدير العام يجلب المستخدمين والأدوار بنجاح
    const listRes = await requestJson('/api/v1/admin/users?search=sara&role=passenger', {
      headers: { Authorization: `Bearer ${admin.token}` }
    });
    assert.equal(listRes.status, 200);
    assert.equal(listRes.body.meta.total, 1);
    assert.equal(listRes.body.data[0].email, 'sara@example.com');
    assert.ok(Array.isArray(listRes.body.data[0].roles));

    const rolesRes = await requestJson('/api/v1/admin/roles', {
      headers: { Authorization: `Bearer ${admin.token}` }
    });
    assert.equal(rolesRes.status, 200);
    assert.equal(rolesRes.body.data.roles.length, 7);
    assert.equal(rolesRes.body.data.permissions.length, 43); // صلاحيتا الإدارة في ترحيل الخطوة السادسة
  });

  it('دورة حياة إدارة الموظف الإداري: الإنشاء، تحديث الأدوار، تعليق الحساب، وفحص سجل التدقيق ومشغل المنع P0001', async () => {
    const admin = await loginAs('admin@masari.ye');
    const adminHeader = { Authorization: `Bearer ${admin.token}` };

    const staffPayload = {
      full_name: 'موظف إدارة المستخدمين الاختباري',
      phone: '778800112',
      email: 'staff.rbac.test@masari.ye',
      password: 'Password@123',
      role_code: ROLES.USERS_MANAGER
    };

    // 1. إنشاء الموظف عبر المدير العام
    const createRes = await requestJson('/api/v1/admin/users', {
      method: 'POST',
      headers: adminHeader,
      body: JSON.stringify(staffPayload)
    });
    assert.equal(createRes.status, 201);
    const createdUser = createRes.body.data;
    createdUserIds.push(createdUser.user_id);

    assert.deepEqual(createdUser.roles, [ROLES.USERS_MANAGER]);
    assert.ok(createdUser.permissions.includes(PERMISSIONS.USERS_VIEW));
    assert.ok(!createdUser.permissions.includes(PERMISSIONS.ROLES_MANAGE));

    // رفض التكرار 409
    const dupRes = await requestJson('/api/v1/admin/users', {
      method: 'POST',
      headers: adminHeader,
      body: JSON.stringify(staffPayload)
    });
    assert.equal(dupRes.status, 409);
    assert.equal(dupRes.body.error.code, 'DUPLICATE_ENTRY');

    // 2. تسجيل الدخول بالموظف الجديد وفحص حدود صلاحياته
    const staff = await loginAs(staffPayload.email, staffPayload.password);
    const staffHeader = { Authorization: `Bearer ${staff.token}` };

    const staffViewUser = await requestJson(`/api/v1/admin/users/${createdUser.user_id}`, {
      headers: staffHeader
    });
    assert.equal(staffViewUser.status, 200);
    assert.equal(staffViewUser.body.data.email, staffPayload.email);

    const staffManageRolesForbidden = await requestJson('/api/v1/admin/roles', {
      headers: staffHeader
    });
    assert.equal(staffManageRolesForbidden.status, 403);

    // 3. تحديث أدوار الموظف لإضافة reports_viewer عبر المدير العام
    const updateRolesRes = await requestJson(`/api/v1/admin/users/${createdUser.user_id}/roles`, {
      method: 'PUT',
      headers: adminHeader,
      body: JSON.stringify({ role_codes: [ROLES.USERS_MANAGER, ROLES.REPORTS_VIEWER] })
    });
    assert.equal(updateRolesRes.status, 200);
    assert.deepEqual(updateRolesRes.body.data.roles, [ROLES.REPORTS_VIEWER, ROLES.USERS_MANAGER]);
    assert.ok(updateRolesRes.body.data.permissions.includes(PERMISSIONS.REPORTS_VIEW));

    // التحقق من حماية قيد fn_check_user_profile: رفض إزالة passenger من سارة ورفض إسناد driver لموظف دون رخصة
    const sara = await loginAs('sara@example.com');
    const stripPassengerRes = await requestJson(`/api/v1/admin/users/${sara.user.user_id}/roles`, {
      method: 'PUT',
      headers: adminHeader,
      body: JSON.stringify({ role_codes: [ROLES.REPORTS_VIEWER] })
    });
    assert.equal(stripPassengerRes.status, 422);
    assert.equal(stripPassengerRes.body.error.code, 'ROLE_PROFILE_CONFLICT');

    const assignDriverRes = await requestJson(`/api/v1/admin/users/${createdUser.user_id}/roles`, {
      method: 'PUT',
      headers: adminHeader,
      body: JSON.stringify({ role_codes: [ROLES.DRIVER] })
    });
    assert.equal(assignDriverRes.status, 422);
    assert.equal(assignDriverRes.body.error.code, 'ROLE_PROFILE_CONFLICT');

    // 4. منع المشرف من تعليق حسابه الشخصي
    const selfSuspendRes = await requestJson(`/api/v1/admin/users/${admin.user.user_id}/status`, {
      method: 'PATCH',
      headers: adminHeader,
      body: JSON.stringify({ status: 'suspended' })
    });
    assert.equal(selfSuspendRes.status, 400);
    assert.equal(selfSuspendRes.body.error.code, 'SELF_STATUS_CHANGE_FORBIDDEN');

    // 5. تعليق حساب الموظف وإبطال جلسته النشطة فوراً + رفض إعادة تسجيل الدخول
    const suspendRes = await requestJson(`/api/v1/admin/users/${createdUser.user_id}/status`, {
      method: 'PATCH',
      headers: adminHeader,
      body: JSON.stringify({ status: 'suspended' })
    });
    assert.equal(suspendRes.status, 200);
    assert.equal(suspendRes.body.data.status, 'suspended');

    const suspendedMeRes = await requestJson('/api/v1/auth/me', { headers: staffHeader });
    assert.equal(suspendedMeRes.status, 401);
    assert.equal(suspendedMeRes.body.error.code, 'TOKEN_REVOKED');

    const suspendedLoginRes = await requestJson('/api/v1/auth/login', {
      method: 'POST',
      body: JSON.stringify({
        identifier: staffPayload.email,
        password: staffPayload.password
      })
    });
    assert.equal(suspendedLoginRes.status, 403);
    assert.equal(suspendedLoginRes.body.error.code, 'ACCOUNT_NOT_ACTIVE');

    // 6. فحص سجل التدقيق الإداري عبر API
    const auditLogsRes = await requestJson(
      `/api/v1/admin/audit-logs?admin_id=${admin.user.user_id}&limit=10`,
      { headers: adminHeader }
    );
    assert.equal(auditLogsRes.status, 200);
    const createdTargetLogs = auditLogsRes.body.data.filter(
      (log) => log.target_id === createdUser.user_id
    );
    const actionTypes = createdTargetLogs.map((l) => l.action_type);
    assert.ok(actionTypes.includes('CREATE_USER'));
    assert.ok(actionTypes.includes('UPDATE_USER_ROLES'));
    assert.ok(actionTypes.includes('UPDATE_USER_STATUS'));

    const statusLog = createdTargetLogs.find((l) => l.action_type === 'UPDATE_USER_STATUS');
    assert.deepEqual(statusLog.old_data, { status: 'active' });
    assert.deepEqual(statusLog.new_data, { status: 'suspended' });
    assert.ok(statusLog.ip_address);

    // 7. التحقق من أن مشغل trg_audit_block_update في PostgreSQL يمنع التعديل والحذف برمز P0001
    await assert.rejects(
      async () => {
        await db.query("UPDATE admin_audit_logs SET action_type = 'TAMPERED' WHERE log_id = $1", [
          statusLog.log_id
        ]);
      },
      (err) => err.code === 'P0001'
    );

    await assert.rejects(
      async () => {
        await db.query('DELETE FROM admin_audit_logs WHERE log_id = $1', [statusLog.log_id]);
      },
      (err) => err.code === 'P0001'
    );
  });
});
