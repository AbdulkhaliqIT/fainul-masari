const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');

const app = require('../src/app');
const db = require('../src/config/db');
const {
  DRIVER_APPROVAL,
  DRIVER_AVAILABILITY,
  VEHICLE_STATUS,
  DOCUMENT_TYPE,
  DOCUMENT_STATUS
} = require('../src/constants/enums');

let server;
let baseUrl;
let maxSeedAuditLogId = 0;
let maxSeedVehicleId = 0;
let maxSeedDocumentId = 0;

const createdUserIds = [];
const seedLastLogins = new Map();
let driver1OrigLocation = null;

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

describe('الدفعة الرابعة (Batch 4): إدارة السائقين والمركبات والوثائق والموقع اللحظي', () => {
  before(async () => {
    const seedRes = await db.query(
      `
      SELECT user_id, last_login_at
      FROM users
      WHERE email IN ('admin@masari.ye', 'driver1@masari.ye', 'driver2@masari.ye', 'sara@example.com', 'reports@masari.ye')
      `
    );
    for (const row of seedRes.rows) {
      seedLastLogins.set(Number(row.user_id), row.last_login_at);
    }

    const locRes = await db.query(
      `
      SELECT loc.driver_id, loc.current_latitude, loc.current_longitude, loc.heading, loc.updated_at
      FROM driver_realtime_locations loc
      JOIN users u ON u.user_id = loc.driver_id
      WHERE u.email = 'driver1@masari.ye'
      `
    );
    driver1OrigLocation = locRes.rows[0] || null;

    const [auditMax, vehMax, docMax] = await Promise.all([
      db.query('SELECT COALESCE(MAX(log_id), 0)::bigint AS max_id FROM admin_audit_logs'),
      db.query('SELECT COALESCE(MAX(vehicle_id), 0)::bigint AS max_id FROM vehicles'),
      db.query('SELECT COALESCE(MAX(document_id), 0)::bigint AS max_id FROM driver_documents')
    ]);
    maxSeedAuditLogId = Number(auditMax.rows[0].max_id);
    maxSeedVehicleId = Number(vehMax.rows[0].max_id);
    maxSeedDocumentId = Number(docMax.rows[0].max_id);

    await new Promise((resolve) => {
      server = http.createServer(app);
      server.listen(0, '127.0.0.1', () => {
        baseUrl = `http://127.0.0.1:${server.address().port}`;
        resolve();
      });
    });
  });

  after(async () => {
    // 1. تنظيف الوثائق والمركبات والمستخدمين الاختباريين بالترتيب الصحيح (بسبب ON DELETE RESTRICT من vehicles إلى drivers)
    await db.query('DELETE FROM driver_documents WHERE document_id > $1', [maxSeedDocumentId]);
    await db.query('DELETE FROM vehicles WHERE vehicle_id > $1', [maxSeedVehicleId]);

    if (createdUserIds.length > 0) {
      await db.query('DELETE FROM users WHERE user_id = ANY($1::bigint[])', [createdUserIds]);
    }

    // 2. تنظيف سجلات التدقيق الاختبارية وإعادة ضبط المتسلسلات
    await db.withTransaction(async (client) => {
      await client.query("SET LOCAL session_replication_role = 'replica'");
      await client.query('DELETE FROM admin_audit_logs WHERE log_id > $1', [maxSeedAuditLogId]);
      await client.query(
        "SELECT setval(pg_get_serial_sequence('admin_audit_logs', 'log_id'), COALESCE((SELECT MAX(log_id) FROM admin_audit_logs), 1))"
      );
      await client.query(
        "SELECT setval(pg_get_serial_sequence('driver_documents', 'document_id'), COALESCE((SELECT MAX(document_id) FROM driver_documents), 1))"
      );
      await client.query(
        "SELECT setval(pg_get_serial_sequence('vehicles', 'vehicle_id'), COALESCE((SELECT MAX(vehicle_id) FROM vehicles), 1))"
      );
      await client.query(
        "SELECT setval(pg_get_serial_sequence('users', 'user_id'), COALESCE((SELECT MAX(user_id) FROM users), 1))"
      );
    });

    // 3. استعادة الموقع اللحظي الأصلي لـ driver1@masari.ye و last_login_at للحسابات التأسيسية
    if (driver1OrigLocation) {
      await db.query(
        `
        UPDATE driver_realtime_locations
        SET current_latitude = $1, current_longitude = $2, heading = $3, updated_at = $4
        WHERE driver_id = $5
        `,
        [
          driver1OrigLocation.current_latitude,
          driver1OrigLocation.current_longitude,
          driver1OrigLocation.heading,
          driver1OrigLocation.updated_at,
          driver1OrigLocation.driver_id
        ]
      );
    }

    for (const [uid, origLogin] of seedLastLogins.entries()) {
      await db.withTransaction(async (client) => {
        await client.query("SET LOCAL session_replication_role = 'replica'");
        await client.query('UPDATE users SET last_login_at = $1 WHERE user_id = $2', [
          origLogin,
          uid
        ]);
      });
    }

    await new Promise((resolve) => server.close(resolve));
    await db.pool.end();
  });

  it('جلب ملف السائق التأسيسي، تحديث موقعه اللحظي في إب، ومنع السائق المرتبط برحلة نشطة من تغيير توفره يدوياً', async () => {
    const driver1 = await loginAs('driver1@masari.ye');
    const d1Header = { Authorization: `Bearer ${driver1.token}` };

    const profileRes = await requestJson('/api/v1/drivers/me', { headers: d1Header });
    assert.equal(profileRes.status, 200);
    assert.equal(profileRes.body.data.email, 'driver1@masari.ye');
    assert.equal(profileRes.body.data.approval_status, DRIVER_APPROVAL.APPROVED);
    assert.equal(profileRes.body.data.availability_status, DRIVER_AVAILABILITY.ONLINE);
    assert.equal(profileRes.body.data.vehicles.length, 1);
    assert.equal(profileRes.body.data.vehicles[0].plate_number, 'إب-12-45890');
    assert.equal(profileRes.body.data.documents.length, 2);

    // تحديث الموقع الجغرافي في مدينة إب
    const locRes = await requestJson('/api/v1/drivers/me/location', {
      method: 'PUT',
      headers: d1Header,
      body: JSON.stringify({
        latitude: 13.9805,
        longitude: 44.1812,
        heading: 45
      })
    });
    assert.equal(locRes.status, 200);
    assert.equal(locRes.body.data.current_latitude, 13.9805);
    assert.equal(locRes.body.data.current_longitude, 44.1812);
    assert.equal(locRes.body.data.heading, 45);

    // الاسترجاع الأولي بسلطة rides.track، ومنع نقطة أقدم من إرجاع العلامة إلى الخلف.
    const adminForMap = await loginAs('admin@masari.ye');
    const liveMap = await requestJson('/api/v1/admin/live-locations', {
      headers: { Authorization: `Bearer ${adminForMap.token}` }
    });
    assert.equal(liveMap.status, 200);
    assert.equal(liveMap.body.data.find(d => d.driver_id === driver1.user.user_id).current_latitude, 13.9805);
    const forbiddenMap = await requestJson('/api/v1/admin/live-locations', { headers: d1Header });
    assert.equal(forbiddenMap.status, 403);
    const stale = await requestJson('/api/v1/drivers/me/location', {
      method: 'PUT', headers: d1Header,
      body: JSON.stringify({ latitude: 13.1, longitude: 44.1, observed_at: '2026-01-01T00:00:00.000Z' })
    });
    assert.equal(stale.status, 409);
    assert.equal(stale.body.error.code, 'STALE_LOCATION');

    // رفض إحداثيات خارج النطاق الجغرافي
    const invalidLocRes = await requestJson('/api/v1/drivers/me/location', {
      method: 'PUT',
      headers: d1Header,
      body: JSON.stringify({ latitude: 105.5, longitude: 44.18 })
    });
    assert.equal(invalidLocRes.status, 400);
    assert.equal(invalidLocRes.body.error.code, 'VALIDATION_ERROR');

    // السائق الثاني (driver2@masari.ye) في حالة on_trip لرحلة جارية -> يُرفض تغيير توفره يدوياً
    const driver2 = await loginAs('driver2@masari.ye');
    const d2AvailRes = await requestJson('/api/v1/drivers/me/availability', {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${driver2.token}` },
      body: JSON.stringify({ availability_status: DRIVER_AVAILABILITY.OFFLINE })
    });
    assert.equal(d2AvailRes.status, 422);
    assert.equal(d2AvailRes.body.error.code, 'DRIVER_ON_ACTIVE_TRIP');
  });

  it('protects precise positions and preserves the last observation when GPS is invalid or stale', async () => {
    const driver = await loginAs('driver1@masari.ye');
    const passenger = await loginAs('sara@example.com');
    const send = body => requestJson('/api/v1/drivers/me/location', {
      method: 'PUT', headers: { Authorization: `Bearer ${driver.token}` }, body: JSON.stringify(body)
    });
    const reading = { latitude: 13.98473, longitude: 44.18362, observed_at: new Date().toISOString() };
    const accepted = await send(reading);
    assert.equal(accepted.status, 200);
    for (const latitude of [0, '', null, false]) {
      assert.equal((await send({ latitude, longitude: 0 })).status, 400);
    }
    assert.equal((await send(reading)).status, 409);
    const last = await db.query('SELECT updated_at FROM driver_realtime_locations WHERE driver_id=$1', [driver.user.user_id]);
    assert.equal(last.rows[0].updated_at.toISOString(), reading.observed_at);
    const nearby = await requestJson('/api/v1/drivers/online-locations', {
      headers: { Authorization: `Bearer ${passenger.token}` }
    });
    assert.equal(nearby.status, 200);
    assert.ok(nearby.body.data.some(row => row.latitude === 13.98 && row.longitude === 44.18));
    assert.ok(nearby.body.data.every(row => row.availability_status === 'online' &&
      !('driver_id' in row) && !('plate_number' in row) && !('heading' in row)));
  });

  it('تسجيل سائق جديد وإضافة مركبة ورفع وثائق مع التحقق من منع التحول لـ online قبل الاعتماد ومنع تكرار اللوحة والرخصة', async () => {
    const regRes = await requestJson('/api/v1/auth/register/driver', {
      method: 'POST',
      body: JSON.stringify({
        full_name: 'كابتن ياسر الحميري',
        phone: '778844221',
        email: 'yasser.driver.test@masari.ye',
        password: 'Password@123',
        license_number: 'DL-IBB-2026-8801',
        license_expiry: '2029-12-31'
      })
    });
    assert.equal(regRes.status, 201);
    const newDriverId = regRes.body.data.user.user_id;
    const driverToken = regRes.body.data.tokens.access_token;
    const drvHeader = { Authorization: `Bearer ${driverToken}` };
    createdUserIds.push(newDriverId);

    // 1. منع السائق غير المعتمد (pending) من التحول إلى online أو بث الموقع
    const earlyOnlineRes = await requestJson('/api/v1/drivers/me/availability', {
      method: 'PATCH',
      headers: drvHeader,
      body: JSON.stringify({ availability_status: DRIVER_AVAILABILITY.ONLINE })
    });
    assert.equal(earlyOnlineRes.status, 422);
    assert.equal(earlyOnlineRes.body.error.code, 'DRIVER_NOT_APPROVED');

    const earlyLocRes = await requestJson('/api/v1/drivers/me/location', {
      method: 'PUT',
      headers: drvHeader,
      body: JSON.stringify({ latitude: 13.9782, longitude: 44.1842 })
    });
    assert.equal(earlyLocRes.status, 422);
    assert.equal(earlyLocRes.body.error.code, 'DRIVER_NOT_APPROVED');

    // 2. رفض تحديث رقم الرخصة برقم مسجل لسائق آخر (409) ونجاح تحديث تاريخ الانتهاء
    const dupLicenseRes = await requestJson('/api/v1/drivers/me', {
      method: 'PATCH',
      headers: drvHeader,
      body: JSON.stringify({ license_number: 'DL-IBB-2022-9981' })
    });
    assert.equal(dupLicenseRes.status, 409);
    assert.equal(dupLicenseRes.body.error.code, 'DUPLICATE_ENTRY');

    const updateLicRes = await requestJson('/api/v1/drivers/me', {
      method: 'PATCH',
      headers: drvHeader,
      body: JSON.stringify({ license_expiry: '2030-06-30' })
    });
    assert.equal(updateLicRes.status, 200);

    // 3. تسجيل مركبة جديدة للسائق وفحص رفض تكرار رقم اللوحة (409)
    const dupPlateRes = await requestJson('/api/v1/drivers/me/vehicles', {
      method: 'POST',
      headers: drvHeader,
      body: JSON.stringify({
        category_code: 'economy',
        plate_number: 'إب-12-45890',
        make: 'Toyota',
        model: 'Yaris',
        manufacture_year: 2022,
        color: 'أبيض'
      })
    });
    assert.equal(dupPlateRes.status, 409);
    assert.equal(dupPlateRes.body.error.code, 'DUPLICATE_ENTRY');

    const addVehRes = await requestJson('/api/v1/drivers/me/vehicles', {
      method: 'POST',
      headers: drvHeader,
      body: JSON.stringify({
        category_code: 'economy',
        plate_number: 'إب-99-77665',
        make: 'Toyota',
        model: 'Yaris',
        manufacture_year: 2022,
        color: 'أزرق',
        capacity: 4
      })
    });
    assert.equal(addVehRes.status, 201);
    const vehicle = addVehRes.body.data;
    assert.equal(vehicle.status, VEHICLE_STATUS.INACTIVE);
    assert.equal(vehicle.category_code, 'economy');

    // تحديث لون المركبة
    const patchVehRes = await requestJson(`/api/v1/drivers/me/vehicles/${vehicle.vehicle_id}`, {
      method: 'PATCH',
      headers: drvHeader,
      body: JSON.stringify({ color: 'كحلي' })
    });
    assert.equal(patchVehRes.status, 200);
    assert.equal(patchVehRes.body.data.color, 'كحلي');

    // 4. رفع وثائق السائق وفحص قيود chk_documents_vehicle_scope وملكية المركبة
    const invalidCarDocNoVehicle = await requestJson('/api/v1/drivers/me/documents', {
      method: 'POST',
      headers: drvHeader,
      body: JSON.stringify({
        document_type: DOCUMENT_TYPE.CAR_REGISTRATION,
        file_url: 'https://storage.masari.ye/docs/test_car.jpg'
      })
    });
    assert.equal(invalidCarDocNoVehicle.status, 400);
    assert.equal(invalidCarDocNoVehicle.body.error.code, 'VALIDATION_ERROR');

    const invalidForeignVehicleDoc = await requestJson('/api/v1/drivers/me/documents', {
      method: 'POST',
      headers: drvHeader,
      body: JSON.stringify({
        document_type: DOCUMENT_TYPE.CAR_REGISTRATION,
        vehicle_id: 1, // مركبة السائق الأول
        file_url: 'https://storage.masari.ye/docs/test_car.jpg'
      })
    });
    assert.equal(invalidForeignVehicleDoc.status, 403);
    assert.equal(invalidForeignVehicleDoc.body.error.code, 'FORBIDDEN_VEHICLE_OWNER');

    const uploadLicDocRes = await requestJson('/api/v1/drivers/me/documents', {
      method: 'POST',
      headers: drvHeader,
      body: JSON.stringify({
        document_type: DOCUMENT_TYPE.DRIVING_LICENSE,
        document_number: 'DL-IBB-2026-8801',
        file_url: 'https://storage.masari.ye/docs/yasser_license.jpg',
        expiry_date: '2030-06-30'
      })
    });
    assert.equal(uploadLicDocRes.status, 201);
    assert.equal(uploadLicDocRes.body.data.verification_status, DOCUMENT_STATUS.PENDING);

    const uploadCarDocRes = await requestJson('/api/v1/drivers/me/documents', {
      method: 'POST',
      headers: drvHeader,
      body: JSON.stringify({
        document_type: DOCUMENT_TYPE.CAR_REGISTRATION,
        vehicle_id: vehicle.vehicle_id,
        document_number: 'REG-99-77665',
        file_url: 'https://storage.masari.ye/docs/yasser_car_reg.jpg',
        expiry_date: '2028-12-31'
      })
    });
    assert.equal(uploadCarDocRes.status, 201);
    assert.equal(uploadCarDocRes.body.data.vehicle_id, vehicle.vehicle_id);

    // 5. مراجعة الوثائق واعتماد السائق وتفعيل المركبة من الإدارة ثم التحول إلى online وتعليق السائق
    const admin = await loginAs('admin@masari.ye');
    const adminHeader = { Authorization: `Bearer ${admin.token}` };

    // رفض وثيقة بدون سبب -> 400
    const rejectNoReasonRes = await requestJson(
      `/api/v1/admin/documents/${uploadLicDocRes.body.data.document_id}/review`,
      {
        method: 'PATCH',
        headers: adminHeader,
        body: JSON.stringify({ verification_status: DOCUMENT_STATUS.REJECTED })
      }
    );
    assert.equal(rejectNoReasonRes.status, 400);

    // رفض الوثيقة مع سبب ثم اعتماد الوثيقتين
    const rejectDocRes = await requestJson(
      `/api/v1/admin/documents/${uploadLicDocRes.body.data.document_id}/review`,
      {
        method: 'PATCH',
        headers: adminHeader,
        body: JSON.stringify({
          verification_status: DOCUMENT_STATUS.REJECTED,
          rejection_reason: 'يرجى رفع صورة أوضح للرخصة'
        })
      }
    );
    assert.equal(rejectDocRes.status, 200);
    assert.equal(rejectDocRes.body.data.verification_status, DOCUMENT_STATUS.REJECTED);

    for (const docId of [
      uploadLicDocRes.body.data.document_id,
      uploadCarDocRes.body.data.document_id
    ]) {
      const approve = () => requestJson(`/api/v1/admin/documents/${docId}/review`, {
        method: 'PATCH',
        headers: adminHeader,
        body: JSON.stringify({ verification_status: DOCUMENT_STATUS.APPROVED })
      });
      const [approveDocRes, repeated] = await Promise.all([approve(), approve()]);
      assert.equal(approveDocRes.status, 200);
      assert.equal(approveDocRes.body.data.verification_status, DOCUMENT_STATUS.APPROVED);
      assert.equal(approveDocRes.body.data.rejection_reason, null);
      assert.equal(repeated.status, 200);
      assert.equal(repeated.body.data.verified_at, approveDocRes.body.data.verified_at);
      assert.equal(repeated.body.data.verified_by, approveDocRes.body.data.verified_by);

      const { rows } = await db.query(
        `SELECT COUNT(*)::int AS total
         FROM admin_audit_logs
         WHERE action_type = 'REVIEW_DRIVER_DOCUMENT' AND target_table = 'driver_documents'
           AND target_id = $1 AND new_data->>'verification_status' = 'approved'`,
        [docId]
      );
      assert.equal(rows[0].total, 1);
    }

    const afterDocumentReview = await requestJson(`/api/v1/admin/drivers/${newDriverId}`, { headers: adminHeader });
    assert.equal(afterDocumentReview.status, 200);
    assert.equal(afterDocumentReview.body.data.approval_status, DRIVER_APPROVAL.PENDING);

    // اعتماد السائق من الإدارة
    const approveDriverRes = await requestJson(`/api/v1/admin/drivers/${newDriverId}/approval`, {
      method: 'PATCH',
      headers: adminHeader,
      body: JSON.stringify({ approval_status: DRIVER_APPROVAL.APPROVED })
    });
    assert.equal(approveDriverRes.status, 200);
    assert.equal(approveDriverRes.body.data.approval_status, DRIVER_APPROVAL.APPROVED);
    assert.ok(approveDriverRes.body.data.approved_at);

    // السائق معتمد لكن مركبته ما تزال inactive -> يُرفض التحول إلى online (422 NO_ACTIVE_VEHICLE)
    const onlineNoActiveVehRes = await requestJson('/api/v1/drivers/me/availability', {
      method: 'PATCH',
      headers: drvHeader,
      body: JSON.stringify({ availability_status: DRIVER_AVAILABILITY.ONLINE })
    });
    assert.equal(onlineNoActiveVehRes.status, 422);
    assert.equal(onlineNoActiveVehRes.body.error.code, 'NO_ACTIVE_VEHICLE');

    // تفعيل المركبة من الإدارة
    const activateVehRes = await requestJson(
      `/api/v1/admin/vehicles/${vehicle.vehicle_id}/status`,
      {
        method: 'PATCH',
        headers: adminHeader,
        body: JSON.stringify({ status: VEHICLE_STATUS.ACTIVE })
      }
    );
    assert.equal(activateVehRes.status, 200);
    assert.equal(activateVehRes.body.data.status, VEHICLE_STATUS.ACTIVE);

    // الآن ينجح السائق في التحول إلى online وتحديث موقعه
    const onlineSuccessRes = await requestJson('/api/v1/drivers/me/availability', {
      method: 'PATCH',
      headers: drvHeader,
      body: JSON.stringify({ availability_status: DRIVER_AVAILABILITY.ONLINE })
    });
    assert.equal(onlineSuccessRes.status, 200);
    assert.equal(onlineSuccessRes.body.data.availability_status, DRIVER_AVAILABILITY.ONLINE);

    const locSuccessRes = await requestJson('/api/v1/drivers/me/location', {
      method: 'PUT',
      headers: drvHeader,
      body: JSON.stringify({ latitude: 13.9782, longitude: 44.1842, heading: 180 })
    });
    assert.equal(locSuccessRes.status, 200);

    // تعليق السائق من الإدارة -> يجب أن يُجبر تلقائياً على التحول إلى offline
    const suspendDriverRes = await requestJson(`/api/v1/admin/drivers/${newDriverId}/approval`, {
      method: 'PATCH',
      headers: adminHeader,
      body: JSON.stringify({
        approval_status: DRIVER_APPROVAL.SUSPENDED,
        reason: 'مراجعة دورية للسلامة'
      })
    });
    assert.equal(suspendDriverRes.status, 200);
    assert.equal(suspendDriverRes.body.data.approval_status, DRIVER_APPROVAL.SUSPENDED);
    assert.equal(suspendDriverRes.body.data.availability_status, DRIVER_AVAILABILITY.OFFLINE);

    // التحقق من تسجيل العمليات في admin_audit_logs
    const logsRes = await requestJson('/api/v1/admin/audit-logs?limit=20', {
      headers: adminHeader
    });
    assert.equal(logsRes.status, 200);
    const actionTypes = logsRes.body.data.map((l) => l.action_type);
    assert.ok(actionTypes.includes('REVIEW_DRIVER_DOCUMENT'));
    assert.ok(actionTypes.includes('APPROVE_DRIVER'));
    assert.ok(actionTypes.includes('UPDATE_VEHICLE_STATUS'));
    assert.ok(actionTypes.includes('SUSPEND_DRIVER'));
  });

  it('استعراض قوائم السائقين والمركبات والوثائق للإدارة والسائق وفحص حراس الصلاحيات (403)', async () => {
    const [admin, driver1, sara] = await Promise.all([
      loginAs('admin@masari.ye'),
      loginAs('driver1@masari.ye'),
      loginAs('sara@example.com')
    ]);

    const adminHeader = { Authorization: `Bearer ${admin.token}` };
    const driver1Header = { Authorization: `Bearer ${driver1.token}` };
    const saraHeader = { Authorization: `Bearer ${sara.token}` };

    // الراكب يُمنع من مسارات السائق ومسارات إدارة السائقين
    const saraDriverMe = await requestJson('/api/v1/drivers/me', { headers: saraHeader });
    assert.equal(saraDriverMe.status, 403);

    const saraAdminDrivers = await requestJson('/api/v1/admin/drivers', { headers: saraHeader });
    assert.equal(saraAdminDrivers.status, 403);

    // السائق يستعرض مركباته ووثائقه
    const myVehiclesRes = await requestJson('/api/v1/drivers/me/vehicles', {
      headers: driver1Header
    });
    assert.equal(myVehiclesRes.status, 200);
    assert.equal(myVehiclesRes.body.data.length, 1);

    const myDocsRes = await requestJson('/api/v1/drivers/me/documents', {
      headers: driver1Header
    });
    assert.equal(myDocsRes.status, 200);
    assert.equal(myDocsRes.body.data.length, 2);

    // الإدارة تستعرض قوائم السائقين والمركبات والوثائق مع الفلترة
    const adminDriversRes = await requestJson('/api/v1/admin/drivers?approval_status=approved', {
      headers: adminHeader
    });
    assert.equal(adminDriversRes.status, 200);
    assert.ok(adminDriversRes.body.data.length >= 2);

    const singleDriverRes = await requestJson(`/api/v1/admin/drivers/${driver1.user.user_id}`, {
      headers: adminHeader
    });
    assert.equal(singleDriverRes.status, 200);
    assert.equal(singleDriverRes.body.data.license_number, 'DL-IBB-2022-9981');

    const adminVehiclesRes = await requestJson('/api/v1/admin/vehicles?status=active', {
      headers: adminHeader
    });
    assert.equal(adminVehiclesRes.status, 200);
    assert.ok(adminVehiclesRes.body.data.length >= 2);

    const adminDocsRes = await requestJson('/api/v1/admin/documents?verification_status=approved', {
      headers: adminHeader
    });
    assert.equal(adminDocsRes.status, 200);
    assert.ok(adminDocsRes.body.data.length >= 4);
  });

  it('يحفظ بايتات مرفق الوثيقة ويرفض قراءتها بلا صلاحية مراجعة الوثائق', async () => {
    const [admin, driver, viewer] = await Promise.all([
      loginAs('admin@masari.ye'), loginAs('driver1@masari.ye'), loginAs('reports@masari.ye')
    ]);
    const headers = account => ({ Authorization: `Bearer ${account.token}` });
    const image = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAACklEQVR4nGNgAAAAAgABSK+kcQAAAABJRU5ErkJggg==', 'base64');
    const payload = { document_type: DOCUMENT_TYPE.IDENTITY_CARD, content_type: 'image/png', file_base64: image.toString('base64') };
    const upload = body => requestJson('/api/v1/drivers/me/documents', {
      method: 'POST', headers: headers(driver), body: JSON.stringify(body)
    });
    const mismatch = await upload({ ...payload, content_type: 'application/pdf' });
    assert.equal(mismatch.status, 400);
    const result = await upload(payload);
    assert.equal(result.status, 201);
    const doc = result.body.data;
    assert.equal(doc.verification_status, DOCUMENT_STATUS.PENDING);

    const file = await fetch(baseUrl + doc.file_url, { headers: headers(admin) });
    assert.equal(file.status, 200);
    assert.equal(file.headers.get('content-type'), 'image/png');
    assert.equal(file.headers.get('cache-control'), 'private, no-store');
    assert.deepEqual(Buffer.from(await file.arrayBuffer()), image);
    const binary = await fetch(baseUrl + doc.file_url, {
      headers: { ...headers(admin), Accept: 'application/octet-stream' }
    });
    assert.equal(binary.headers.get('content-type'), 'application/octet-stream');
    assert.equal(binary.headers.get('x-document-content-type'), 'image/png');
    assert.deepEqual(Buffer.from(await binary.arrayBuffer()), image);
    for (const [deniedHeaders, status] of [[headers(viewer), 403], [{}, 401]]) {
      const denied = await fetch(baseUrl + doc.file_url, { headers: deniedHeaders });
      assert.equal(denied.status, status);
      assert.match(denied.headers.get('content-type'), /^application\/json/);
      assert.equal((await denied.json()).success, false);
    }
    const profile = await requestJson(`/api/v1/admin/drivers/${doc.driver_id}`, { headers: headers(admin) });
    assert.equal(profile.status, 200);
    assert.equal(profile.body.data.approval_status, DRIVER_APPROVAL.APPROVED);
    assert.equal(profile.body.data.documents.find(item => item.document_id === doc.document_id).file_url, doc.file_url);
  });

  it('يحفظ اليوم التقويمي، يحدّ السعة حسب الفئة ويحمي قرار النسخة السابقة', async () => {
    const registered = await requestJson('/api/v1/auth/register/driver', {
      method: 'POST',
      body: JSON.stringify({
        full_name: 'Onboarding History', phone: '779930022', email: 'history-22@example.com',
        password: 'Password@123', license_number: 'ONBOARD-22', license_expiry: '2031-01-01'
      })
    });
    assert.equal(registered.status, 201);
    const { user, tokens } = registered.body.data;
    createdUserIds.push(user.user_id);
    assert.equal(user.driver_profile.license_expiry, '2031-01-01');
    const admin = await loginAs('admin@masari.ye');
    const call = (path, method, body, token = tokens.access_token) => requestJson('/api/v1' + path, {
      method, headers: { Authorization: 'Bearer ' + token }, body: JSON.stringify(body)
    });
    const car = { category_code: 'economy', plate_number: 'P3-HISTORY', make: 'Toyota', model: 'Yaris',
      manufacture_year: 2024, color: 'White', capacity: 5 };
    assert.equal((await call('/drivers/me/vehicles', 'POST', car)).status, 422);
    const created = await call('/drivers/me/vehicles', 'POST', { ...car, category_code: 'family' });
    assert.equal(created.status, 201);
    const id = created.body.data.vehicle_id;
    assert.equal((await call('/drivers/me/vehicles/' + id, 'PATCH', { category_code: 'economy' })).status, 422);
    assert.equal((await call('/admin/vehicles/' + id, 'PATCH', { capacity: 8 }, admin.token)).status, 422);
    const change = await call('/drivers/me/vehicles/' + id, 'PATCH', { category_code: 'economy', capacity: 4 });
    assert.equal(change.body.data.capacity, 4);
    const review = (docId, body) => call('/admin/documents/' + docId + '/review', 'PATCH', body, admin.token);
    const bytes = Buffer.alloc(4 * 1024 * 1024);
    bytes.set([255, 216, 255]);
    const upload = content => call('/drivers/me/documents', 'POST', {
      content_type: 'image/jpeg', document_type: 'insurance', vehicle_id: id,
      file_base64: content.toString('base64'), expiry_date: '2031-01-01'
    });
    const original = await upload(bytes);
    assert.equal(original.status, 201);
    assert.equal(original.body.data.expiry_date, '2031-01-01');
    const previous = original.body.data.document_id;
    assert.equal((await review(previous, { verification_status: 'rejected', rejection_reason: 'Replace it' })).status, 200);
    const next = await upload(bytes.subarray(0, 100));
    assert.equal(next.body.data.is_current, true);
    const stale = await review(previous, { verification_status: 'approved' });
    assert.equal(stale.status, 409);
    assert.equal(stale.body.error.code, 'DOCUMENT_SUPERSEDED');
    const detailPath = '/admin/drivers/' + user.user_id;
    const activate = () => call('/admin/vehicles/' + id + '/status', 'PATCH', { status: 'active' }, admin.token);
    const approve = () => call(detailPath + '/approval', 'PATCH', { approval_status: 'approved' }, admin.token);
    for (const fn of [activate, approve]) {
      const pair = await Promise.all([fn(), fn()]);
      assert.deepEqual(pair.map(res => res.status), [200, 200]);
    }
    const detail = (await call(detailPath, 'GET', undefined, admin.token)).body.data;
    assert.equal(detail.license_expiry, '2031-01-01');
    assert.equal(detail.documents.find(d => d.document_id === previous).is_current, false);
    assert.equal(detail.documents.find(d => d.document_id === previous).rejection_reason, 'Replace it');
    for (const action of ['APPROVE_DRIVER', 'UPDATE_VEHICLE_STATUS', 'REVIEW_DRIVER_DOCUMENT']) {
      assert.equal(detail.audit_history.filter(row => row.action_type === action).length, 1);
    }
  });

  it('Phase 3: pending driver, concurrent uploads, review history, private notifications and eligibility', async () => {
    const { initSocketServer, closeSocketServer } = require('../src/sockets');
    const { io } = require('socket.io-client');
    const call = (path, method, token, body) => requestJson('/api/v1' + path, {
      method, headers: token ? { Authorization: `Bearer ${token}` } : {},
      ...(body === undefined ? {} : { body: JSON.stringify(body) })
    });
    const registered = await call('/auth/register/driver', 'POST', null, {
      full_name: 'Phase Three Regression Driver', phone: '779930003',
      email: 'phase3.regression@example.com', password: 'Password@123',
      license_number: 'P3-REGRESSION-003', license_expiry: '2030-12-31'
    });
    assert.equal(registered.status, 201);
    const driverId = registered.body.data.user.user_id;
    const token = registered.body.data.tokens.access_token;
    createdUserIds.push(driverId);
    const [admin, other, viewer] = await Promise.all([
      loginAs('admin@masari.ye'), loginAs('driver1@masari.ye'), loginAs('reports@masari.ye')
    ]);
    initSocketServer(server);
    const sockets = [];
    const events = new Map();
    const connect = async (name, accessToken) => {
      const socket = io(baseUrl, { auth: { token: accessToken }, transports: ['websocket'], forceNew: true });
      sockets.push(socket);
      events.set(name, []);
      socket.on('notification:new', notice => events.get(name).push(notice));
      await new Promise((resolve, reject) => {
        socket.once('connect', resolve);
        socket.once('connect_error', reject);
      });
    };
    try {
      await Promise.all([connect('driver', token), connect('admin', admin.token),
        connect('other', other.token), connect('viewer', viewer.token)]);
      const online = () => call('/drivers/me/availability', 'PATCH', token, { availability_status: 'online' });
      assert.equal((await online()).status, 422);
      assert.equal((await call('/ride-requests/available', 'GET', token)).status, 422);
      const profile = await call('/drivers/me', 'GET', token);
      assert.equal(profile.body.data.approval_status, 'pending');
      const added = await call('/drivers/me/vehicles', 'POST', token, {
        category_code: 'economy', plate_number: 'P3-REG-003', make: 'Toyota',
        model: 'Yaris', manufacture_year: 2023, color: 'White', capacity: 4
      });
      assert.equal(added.status, 201);
      const car = added.body.data;
      assert.equal((await call(`/drivers/me/vehicles/${car.vehicle_id}`, 'PATCH', token, { color: 'Blue' })).status, 200);
      assert.equal((await call(`/drivers/me/vehicles/${car.vehicle_id}`, 'PATCH', other.token, { color: 'Red' })).status, 403);
      const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAACklEQVR4nGNgAAAAAgABSK+kcQAAAABJRU5ErkJggg==', 'base64');
      const pdf = Buffer.from('%PDF-1.4\n1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n2 0 obj\n<< /Type /Pages /Count 0 /Kids [] >>\nendobj\n%%EOF');
      const identity = {document_type:'identity_card', document_number:'P3-ID', content_type:'image/png', file_base64:png.toString('base64')};
      const license = {document_type:'driving_license', document_number:'P3-LIC', content_type:'application/pdf', file_base64:pdf.toString('base64')};
      const upload = body => call('/drivers/me/documents', 'POST', token, body);
      assert.equal((await upload({...identity, content_type:'application/pdf'})).status, 400);
      const oversized = Buffer.alloc(4 * 1024 * 1024 + 1);
      png.copy(oversized);
      assert.equal((await upload({...identity, file_base64:oversized.toString('base64')})).status, 413);
      const [first, duplicate] = await Promise.all([upload(identity),upload(identity)]);
      assert.equal(first.status, 201);
      assert.equal(duplicate.status, 201);
      const identityId = first.body.data.document_id;
      assert.equal(duplicate.body.data.document_id, identityId);
      const second = await upload(license);
      assert.equal(second.status, 201);
      const licenseId = second.body.data.document_id;
      const review = (id, status, reason) => call(`/admin/documents/${id}/review`, 'PATCH', admin.token,
        {verification_status:status, ...(reason ? {rejection_reason:reason} : {})});
      assert.equal((await review(identityId, 'approved')).status, 200);
      assert.equal((await review(licenseId, 'rejected', 'Unreadable scan')).status, 200);
      assert.equal((await upload(license)).body.data.document_id, licenseId);
      const corrected = await upload({...license, content_type:'image/png', file_base64:png.toString('base64')});
      assert.equal(corrected.status, 201);
      const correctedId = corrected.body.data.document_id;
      assert.notEqual(correctedId, licenseId);
      assert.equal((await review(correctedId,'approved')).status, 200);
      const attachment = await fetch(baseUrl + second.body.data.file_url, {headers:{Authorization:`Bearer ${admin.token}`}});
      assert.equal(attachment.status, 200);
      assert.deepEqual(Buffer.from(await attachment.arrayBuffer()), pdf);
      for (const denied of [viewer.token, other.token, token]) {
        assert.equal((await fetch(baseUrl + second.body.data.file_url, {headers:{Authorization:`Bearer ${denied}`}})).status, 403);
      }
      const ownProfile = (await call('/drivers/me','GET',token)).body.data;
      assert.equal(ownProfile.documents.length,3);
      assert.equal(ownProfile.documents.find(d => d.document_id === licenseId).rejection_reason,'Unreadable scan');
      assert.equal(ownProfile.approval_status,'pending');
      const approvalPath = `/admin/drivers/${driverId}/approval`;
      assert.equal((await call(approvalPath,'PATCH',token,{approval_status:'approved'})).status,403);
      assert.equal((await call(approvalPath,'PATCH',admin.token,{approval_status:'rejected',reason:'Correct the file'})).status,200);
      assert.equal((await call('/drivers/me','GET',token)).body.data.approval_reason,'Correct the file');
      assert.equal((await call(approvalPath,'PATCH',admin.token,{approval_status:'approved'})).status,200);
      assert.equal((await online()).status,422);
      assert.equal((await call(`/admin/vehicles/${car.vehicle_id}/status`,'PATCH',admin.token,{status:'active'})).status,200);
      assert.equal((await online()).status,200);
      const detail = (await call(`/admin/drivers/${driverId}`,'GET',admin.token)).body.data;
      assert.equal(detail.vehicles[0].status,'active');
      assert.ok(detail.audit_history.some(a => a.new_data?.rejection_reason === 'Unreadable scan'));
      const notices = await db.query("SELECT data FROM notifications WHERE user_id=$1 AND data->>'kind'='driver_onboarding'",[driverId]);
      assert.equal(notices.rows.filter(row => row.data.action === 'document_uploaded').length,3);
      await new Promise(resolve => setTimeout(resolve,200));
      assert.ok(events.get('driver').some(n => n.data.action === 'approval_changed' && n.data.approval_status === 'approved'));
      assert.ok(events.get('admin').some(n => n.data.action === 'document_reviewed'));
      assert.equal(events.get('other').length,0);
      assert.equal(events.get('viewer').length,0);
    } finally {
      sockets.forEach(socket => socket.disconnect());
      await closeSocketServer();
    }
  });
});
