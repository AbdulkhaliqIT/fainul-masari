const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const app = require('../src/app');
const db = require('../src/config/db');

describe('Batch 6: Ride Requests, Rides Lifecycle & PostgreSQL State Machine Triggers Integration Tests', () => {
  let server;
  let baseUrl;

  let adminToken;
  let saraToken;
  let khaledToken;
  let driver1Token;
  let driver2Token;
  let reportsToken;
  let tempPassengerToken;
  let tempPassengerId;

  const createdRequestIds = [];
  const createdRideIds = [];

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
    saraToken = await loginUser('sara@example.com');
    khaledToken = await loginUser('khaled@example.com');
    driver1Token = await loginUser('driver1@masari.ye');
    driver2Token = await loginUser('driver2@masari.ye');
    reportsToken = await loginUser('reports@masari.ye');

    // تسجيل راكب مؤقت لاختبار عزل الملكية بين الركاب
    const regRes = await apiRequest('POST', '/api/v1/auth/register/passenger', {
      body: {
        full_name: 'راكب اختبار العزل',
        phone: '711999888',
        email: 'temp_ride_passenger@example.com',
        password: 'Password@123'
      }
    });
    assert.equal(regRes.status, 201);
    tempPassengerToken = regRes.body.data.tokens.access_token;
    tempPassengerId = Number(regRes.body.data.user.user_id);
  });

  after(async () => {
    try {
      await db.withTransaction(async (client) => {
        await client.query("SET LOCAL session_replication_role = 'replica'");

        if (createdRideIds.length > 0) {
          await client.query(
            'DELETE FROM admin_audit_logs WHERE target_table = $1 AND target_id = ANY($2::bigint[])',
            ['rides', createdRideIds]
          );
          await client.query(
            'DELETE FROM loyalty_transactions WHERE ride_id = ANY($1::bigint[])',
            [createdRideIds]
          );
          await client.query(
            'DELETE FROM ride_tracking WHERE ride_id = ANY($1::bigint[])',
            [createdRideIds]
          );
          await client.query('DELETE FROM rides WHERE ride_id = ANY($1::bigint[])', [
            createdRideIds
          ]);
        }

        if (createdRequestIds.length > 0) {
          await client.query(
            'DELETE FROM ride_requests WHERE request_id = ANY($1::bigint[])',
            [createdRequestIds]
          );
        }

        // استعادة العدادات التأسيسية لسارة والسائق الأول بدقة 100%
        await client.query(
          `UPDATE passengers
           SET loyalty_points_balance = 7,
               total_completed_rides = 1
           WHERE user_id = (SELECT user_id FROM users WHERE email = 'sara@example.com')`
        );

        await client.query(
          `UPDATE drivers
           SET availability_status = 'online',
               total_completed_rides = 1
           WHERE user_id = (SELECT user_id FROM users WHERE email = 'driver1@masari.ye')`
        );
      });

      // حذف المستخدم المؤقت خارج وضع replica ليعمل ON DELETE CASCADE على passengers و user_roles بشكل طبيعي
      if (tempPassengerId) {
        await db.query('DELETE FROM users WHERE user_id = $1', [tempPassengerId]);
      }

      await db.query(
        "SELECT setval(pg_get_serial_sequence('loyalty_transactions', 'transaction_id'), COALESCE((SELECT MAX(transaction_id) FROM loyalty_transactions), 1))"
      );
      await db.query(
        "SELECT setval(pg_get_serial_sequence('rides', 'ride_id'), COALESCE((SELECT MAX(ride_id) FROM rides), 1))"
      );
      await db.query(
        "SELECT setval(pg_get_serial_sequence('ride_requests', 'request_id'), COALESCE((SELECT MAX(request_id) FROM ride_requests), 1))"
      );
      await db.query(
        "SELECT setval(pg_get_serial_sequence('users', 'user_id'), COALESCE((SELECT MAX(user_id) FROM users), 1))"
      );
      await db.query(
        "SELECT setval(pg_get_serial_sequence('admin_audit_logs', 'log_id'), COALESCE((SELECT MAX(log_id) FROM admin_audit_logs), 1))"
      );
    } finally {
      if (server) {
        await new Promise((resolve) => server.close(resolve));
      }
      await db.pool.end();
    }
  });

  it('يقبل عقد تطبيق الراكب بالإحداثيات ويحافظ على إلغاء الطلب بلا جسم', async () => {
    const payload = {
      category_code: 'economy',
      pickup_address: 'جامعة إب',
      pickup_latitude: 13.965,
      pickup_longitude: 44.181,
      dropoff_address: 'جولة العدين',
      dropoff_latitude: 13.978,
      dropoff_longitude: 44.157
    };
    const estimates = await apiRequest('POST', '/api/v1/pricing/estimate', { token: saraToken, body: payload });
    assert.equal(estimates.status, 200);
    const created = await apiRequest('POST', '/api/v1/rides', { token: saraToken, body: payload });
    assert.equal(created.status, 201);
    const id = created.body.data.request_id;
    createdRequestIds.push(id);
    assert.equal(created.body.data.pickup_address, payload.pickup_address);
    assert.equal(created.body.data.estimated_fare, estimates.body.data.estimates[0].estimated_fare);
    const mobile = await apiRequest('GET', '/api/v1/ride-requests/available', { token: driver1Token });
    const legacy = await apiRequest('GET', '/api/v1/driver/ride-requests/available', { token: driver1Token });
    assert.equal(mobile.status, 200);
    assert.deepEqual(mobile.body.data, legacy.body.data);
    assert.ok(mobile.body.data.some(request => request.request_id === id));
    const cancel = await apiRequest('PATCH', `/api/v1/ride-requests/${id}/cancel`, { token: saraToken });
    assert.equal(cancel.status, 200);
    assert.equal(cancel.body.data.request_status, 'cancelled');
  });

  it('1. Ride Request Lifecycle & Auto-Expiry: should create request, block duplicate pending/active requests, auto-expire stale requests, and enforce cancellation ownership', async () => {
    // 1) منع الراكب خالد (المرتبط برحلة جارية #2) من إنشاء طلب جديد (409 ACTIVE_RIDE_EXISTS)
    const khaledReq = await apiRequest('POST', '/api/v1/ride-requests', {
      token: khaledToken,
      body: {
        category_code: 'comfort',
        pickup_location_id: 1,
        dropoff_location_id: 2
      }
    });
    assert.equal(khaledReq.status, 409);
    assert.equal(khaledReq.body.error.code, 'ACTIVE_RIDE_EXISTS');

    // 2) إنشاء طلب رحلة جديد للراكبة سارة (economy: من جامعة إب إلى جولة العدين)
    const req1Res = await apiRequest('POST', '/api/v1/ride-requests', {
      token: saraToken,
      body: {
        category_code: 'economy',
        pickup_location_id: 2, // جامعة إب
        dropoff_location_id: 1 // جولة العدين
      }
    });
    assert.equal(req1Res.status, 201);
    const req1Id = req1Res.body.data.request_id;
    createdRequestIds.push(req1Id);
    assert.equal(req1Res.body.data.request_status, 'pending');
    assert.ok(req1Res.body.data.estimated_fare >= 700);
    assert.ok(Array.isArray(req1Res.body.data.nearby_available_drivers));
    assert.ok(req1Res.body.data.nearby_available_drivers.some((d) => d.driver_id === 3));

    // 3) جلب الطلب النشط الحالي لسارة
    const activeRes = await apiRequest('GET', '/api/v1/ride-requests/active', {
      token: saraToken
    });
    assert.equal(activeRes.status, 200);
    assert.equal(activeRes.body.data.request_id, req1Id);

    // 4) رفض إنشاء طلب ثانٍ متزامن لسارة (409 ACTIVE_RIDE_REQUEST_EXISTS)
    const dupReqRes = await apiRequest('POST', '/api/v1/ride-requests', {
      token: saraToken,
      body: {
        category_code: 'economy',
        pickup_location_id: 1,
        dropoff_location_id: 3
      }
    });
    assert.equal(dupReqRes.status, 409);
    assert.equal(dupReqRes.body.error.code, 'ACTIVE_RIDE_REQUEST_EXISTS');

    // 5) اختبار سيناريو انتهاء الصلاحية التلقائي (expires_at < now()):
    // نجعل الطلب الأول منتهي المهلة في القاعدة ثم ننشئ طلباً جديداً، فيجب تحويل الأول إلى expired وقبول الجديد
    await db.query(
      "UPDATE ride_requests SET expires_at = now() - INTERVAL '1 minute' WHERE request_id = $1",
      [req1Id]
    );

    const req2Res = await apiRequest('POST', '/api/v1/ride-requests', {
      token: saraToken,
      body: {
        category_code: 'economy',
        pickup_location_id: 2,
        dropoff_location_id: 1
      }
    });
    assert.equal(req2Res.status, 201);
    const req2Id = req2Res.body.data.request_id;
    createdRequestIds.push(req2Id);

    const oldStatusCheck = await db.query(
      'SELECT request_status FROM ride_requests WHERE request_id = $1',
      [req1Id]
    );
    assert.equal(oldStatusCheck.rows[0].request_status, 'expired');

    // 6) منع راكب آخر من إلغاء طلب سارة (403 FORBIDDEN_REQUEST_OWNER)
    const forbiddenCancel = await apiRequest(
      'PATCH',
      `/api/v1/ride-requests/${req2Id}/cancel`,
      {
        token: tempPassengerToken,
        body: { cancellation_reason: 'محاولة غير مصرحة' }
      }
    );
    assert.equal(forbiddenCancel.status, 403);
    assert.equal(forbiddenCancel.body.error.code, 'FORBIDDEN_REQUEST_OWNER');

    // 7) إلغاء الطلب المعلّق بنجاح من قِبل سارة
    const cancelRes = await apiRequest('PATCH', `/api/v1/ride-requests/${req2Id}/cancel`, {
      token: saraToken,
      body: { cancellation_reason: 'تغيير خطة التنقل' }
    });
    assert.equal(cancelRes.status, 200);
    assert.equal(cancelRes.body.data.request_status, 'cancelled');
    assert.ok(cancelRes.body.data.cancelled_at);
  });

  it('2. Full Ride State Machine (accepted -> arriving -> in_progress -> completed) & PostgreSQL Triggers: should lock request, transition states, calculate final_fare, and award loyalty points', async () => {
    // 1) سارة تنشئ طلب رحلة جديد (economy)
    const reqRes = await apiRequest('POST', '/api/v1/ride-requests', {
      token: saraToken,
      body: {
        category_code: 'economy',
        pickup_location_id: 2, // جامعة إب
        dropoff_location_id: 1 // جولة العدين
      }
    });
    assert.equal(reqRes.status, 201);
    const requestId = reqRes.body.data.request_id;
    createdRequestIds.push(requestId);

    // 2) السائق الأول (driver1 - online) يستعرض الطلبات المتاحة القريبة
    const availRes = await apiRequest('GET', '/api/v1/driver/ride-requests/available', {
      token: driver1Token
    });
    assert.equal(availRes.status, 200);
    const foundReq = availRes.body.data.find((r) => r.request_id === requestId);
    assert.ok(foundReq);
    assert.ok(typeof foundReq.distance_to_pickup_km === 'number');

    // 3) رفض قبول الطلب من السائق الثاني المشغول برحلة جارية (422 BUSINESS_RULE_VIOLATION من مشغل trg_fn_rides_before_insert)
    const busyDriverAccept = await apiRequest(
      'POST',
      `/api/v1/driver/ride-requests/${requestId}/accept`,
      { token: driver2Token }
    );
    assert.equal(busyDriverAccept.status, 422);
    assert.equal(busyDriverAccept.body.error.code, 'BUSINESS_RULE_VIOLATION');

    // 4) السائق الأول يقبل الطلب بنجاح
    const acceptRes = await apiRequest(
      'POST',
      `/api/v1/driver/ride-requests/${requestId}/accept`,
      { token: driver1Token }
    );
    assert.equal(acceptRes.status, 201);
    const rideId = acceptRes.body.data.ride_id;
    createdRideIds.push(rideId);
    assert.equal(acceptRes.body.data.ride_status, 'accepted');
    assert.equal(acceptRes.body.data.passenger_id, 5);
    assert.equal(acceptRes.body.data.driver_id, 3);

    // التحقق من أن المشغل trg_fn_rides_after_insert حوّل الطلب إلى accepted والسائق إلى on_trip
    const dbCheckAfterAccept = await db.query(
      `SELECT
         (SELECT request_status FROM ride_requests WHERE request_id = $1) AS req_status,
         (SELECT availability_status FROM drivers WHERE user_id = 3) AS drv_status`,
      [requestId]
    );
    assert.equal(dbCheckAfterAccept.rows[0].req_status, 'accepted');
    assert.equal(dbCheckAfterAccept.rows[0].drv_status, 'on_trip');

    // 5) رفض قبول نفس الطلب مرة ثانية (422 BUSINESS_RULE_VIOLATION)
    const secondAccept = await apiRequest(
      'POST',
      `/api/v1/driver/ride-requests/${requestId}/accept`,
      { token: driver1Token }
    );
    assert.equal(secondAccept.status, 422);

    // 6) رفض القفز غير المسموح في آلة الحالة (من accepted مباشرةً إلى completed -> 422 من trg_fn_rides_before_update)
    const invalidJump = await apiRequest('PATCH', `/api/v1/rides/${rideId}/status`, {
      token: driver1Token,
      body: { status: 'completed', actual_distance_km: 4.5 }
    });
    assert.equal(invalidJump.status, 422);
    assert.equal(invalidJump.body.error.code, 'BUSINESS_RULE_VIOLATION');

    // 7) رفض محاولة الراكب تغيير حالة سير الرحلة إلى arriving (403 DRIVER_ONLY_STATUS_TRANSITION)
    const passengerArriving = await apiRequest('PATCH', `/api/v1/rides/${rideId}/status`, {
      token: saraToken,
      body: { status: 'arriving' }
    });
    assert.equal(passengerArriving.status, 403);
    assert.equal(passengerArriving.body.error.code, 'DRIVER_ONLY_STATUS_TRANSITION');

    // 8) التدرج الصحيح في آلة الحالة: accepted -> arriving -> in_progress -> completed
    const arrivingRes = await apiRequest('PATCH', `/api/v1/rides/${rideId}/status`, {
      token: driver1Token,
      body: { status: 'arriving' }
    });
    assert.equal(arrivingRes.status, 200);
    assert.equal(arrivingRes.body.data.ride_status, 'arriving');
    assert.ok(arrivingRes.body.data.arrived_at);

    const inProgressRes = await apiRequest('PATCH', `/api/v1/rides/${rideId}/status`, {
      token: driver1Token,
      body: { status: 'in_progress' }
    });
    assert.equal(inProgressRes.status, 200);
    assert.equal(inProgressRes.body.data.ride_status, 'in_progress');
    assert.ok(inProgressRes.body.data.started_at);

    // إكمال الرحلة بمسافة فعلية 4.50 كم ومدة 12 دقيقة:
    // الأجرة النهائية المتوقعة (economy): 500 + (4.50 * 200) + (12 * 20) = 1640.00 ريال
    // نقاط الولاء المكتسبة: FLOOR(1640 / 100 * 1) = 16 نقطة
    const completedRes = await apiRequest('PATCH', `/api/v1/rides/${rideId}/status`, {
      token: driver1Token,
      body: {
        status: 'completed',
        actual_distance_km: 4.5,
        actual_duration_minutes: 12
      }
    });
    assert.equal(completedRes.status, 200);
    assert.equal(completedRes.body.data.ride_status, 'completed');
    assert.ok(completedRes.body.data.completed_at);
    assert.equal(completedRes.body.data.final_fare, 1640);
    assert.ok(completedRes.body.data.loyalty_earned);
    assert.equal(completedRes.body.data.loyalty_earned.points, 16);

    // التحقق من عودة السائق الأول تلقائياً إلى online عبر trg_fn_rides_after_status_change
    const drvAfterComplete = await db.query(
      'SELECT availability_status, total_completed_rides FROM drivers WHERE user_id = 3'
    );
    assert.equal(drvAfterComplete.rows[0].availability_status, 'online');
    assert.equal(Number(drvAfterComplete.rows[0].total_completed_rides), 2);
  });

  it('3. Ride Cancellation, History & Admin Monitoring (admin_audit_logs): should cancel active rides, return driver to online, and log admin force-cancellation', async () => {
    // 1) إنشاء وقبول رحلة جديدة ثم إلغاؤها من قِبل الراكبة سارة
    const req1Res = await apiRequest('POST', '/api/v1/ride-requests', {
      token: saraToken,
      body: {
        category_code: 'economy',
        pickup_location_id: 1,
        dropoff_location_id: 3
      }
    });
    assert.equal(req1Res.status, 201);
    const req1Id = req1Res.body.data.request_id;
    createdRequestIds.push(req1Id);

    const acc1Res = await apiRequest(
      'POST',
      `/api/v1/driver/ride-requests/${req1Id}/accept`,
      { token: driver1Token }
    );
    assert.equal(acc1Res.status, 201);
    const ride1Id = acc1Res.body.data.ride_id;
    createdRideIds.push(ride1Id);

    // إلغاء الرحلة من قِبل الراكبة عبر PATCH /api/v1/rides/:id/status
    const passCancelRes = await apiRequest('PATCH', `/api/v1/rides/${ride1Id}/status`, {
      token: saraToken,
      body: {
        status: 'cancelled',
        cancellation_reason: 'اعتذار طارئ من الراكب'
      }
    });
    assert.equal(passCancelRes.status, 200);
    assert.equal(passCancelRes.body.data.ride_status, 'cancelled');
    assert.equal(passCancelRes.body.data.cancelled_by, 'passenger');
    assert.ok(passCancelRes.body.data.cancelled_at);

    // التحقق من عودة السائق إلى online تلقائياً بعد الإلغاء
    const drvCheck1 = await db.query(
      'SELECT availability_status FROM drivers WHERE user_id = 3'
    );
    assert.equal(drvCheck1.rows[0].availability_status, 'online');

    // 2) إنشاء وقبول رحلة ثانية لاختبار الإلغاء الإداري القسري (PATCH /api/v1/admin/rides/:id/cancel)
    const req2Res = await apiRequest('POST', '/api/v1/ride-requests', {
      token: saraToken,
      body: {
        category_code: 'economy',
        pickup_location_id: 2,
        dropoff_location_id: 3
      }
    });
    assert.equal(req2Res.status, 201);
    const req2Id = req2Res.body.data.request_id;
    createdRequestIds.push(req2Id);

    const acc2Res = await apiRequest(
      'POST',
      `/api/v1/driver/ride-requests/${req2Id}/accept`,
      { token: driver1Token }
    );
    assert.equal(acc2Res.status, 201);
    const ride2Id = acc2Res.body.data.ride_id;
    createdRideIds.push(ride2Id);

    // منع غير المخولين من استعراض أو إلغاء رحلات الإدارة (403)
    const forbiddenAdminList = await apiRequest('GET', '/api/v1/admin/rides', {
      token: saraToken
    });
    assert.equal(forbiddenAdminList.status, 403);

    const forbiddenAdminCancel = await apiRequest(
      'PATCH',
      `/api/v1/admin/rides/${ride2Id}/cancel`,
      {
        token: reportsToken,
        body: { cancellation_reason: 'غير مخول' }
      }
    );
    assert.equal(forbiddenAdminCancel.status, 403);

    // استعراض سجل رحلات سارة (GET /api/v1/rides/my) وتفاصيل الرحلة (GET /api/v1/rides/:id)
    const myRidesRes = await apiRequest('GET', '/api/v1/rides/my', { token: saraToken });
    assert.equal(myRidesRes.status, 200);
    assert.ok(myRidesRes.body.data.length >= 3);

    const rideDetailRes = await apiRequest('GET', `/api/v1/rides/${ride2Id}`, {
      token: saraToken
    });
    assert.equal(rideDetailRes.status, 200);
    assert.equal(rideDetailRes.body.data.ride_id, ride2Id);

    // منع راكب غير طرف في الرحلة من عرض تفاصيلها (403 FORBIDDEN_RIDE_ACCESS)
    const outsiderDetailRes = await apiRequest('GET', `/api/v1/rides/${ride2Id}`, {
      token: tempPassengerToken
    });
    assert.equal(outsiderDetailRes.status, 403);
    assert.equal(outsiderDetailRes.body.error.code, 'FORBIDDEN_RIDE_ACCESS');

    // استعراض الإدارة لجميع الرحلات + الإلغاء الإداري القسري مع التوثيق في admin_audit_logs
    const adminListRes = await apiRequest('GET', '/api/v1/admin/rides?status=accepted', {
      token: adminToken
    });
    assert.equal(adminListRes.status, 200);
    assert.ok(adminListRes.body.data.some((r) => r.ride_id === ride2Id));

    const adminCancelRes = await apiRequest(
      'PATCH',
      `/api/v1/admin/rides/${ride2Id}/cancel`,
      {
        token: adminToken,
        body: { cancellation_reason: 'إلغاء إداري طارئ بناءً على طلب غرفة العمليات' }
      }
    );
    assert.equal(adminCancelRes.status, 200);
    assert.equal(adminCancelRes.body.data.ride_status, 'cancelled');
    assert.equal(adminCancelRes.body.data.cancelled_by, 'admin');

    // التأكد من تسجيل ADMIN_CANCEL_RIDE في جدول admin_audit_logs
    const auditRes = await apiRequest(
      'GET',
      '/api/v1/admin/audit-logs?target_table=rides&action_type=ADMIN_CANCEL_RIDE',
      { token: adminToken }
    );
    assert.equal(auditRes.status, 200);
    const foundAudit = auditRes.body.data.find((l) => Number(l.target_id) === ride2Id);
    assert.ok(foundAudit);
    assert.equal(foundAudit.old_data.ride_status, 'accepted');
    assert.equal(foundAudit.new_data.ride_status, 'cancelled');
    assert.equal(foundAudit.new_data.cancelled_by, 'admin');
  });
});

