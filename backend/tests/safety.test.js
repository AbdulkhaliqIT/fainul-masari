const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { once } = require('node:events');
const http = require('node:http');
const { io } = require('socket.io-client');
const app = require('../src/app');
const db = require('../src/config/db');
const { initSocketServer, closeSocketServer } = require('../src/sockets');

describe('Batch 7: Quality, Safety & Emergency System (ratings, complaints, lost_items, sos_alerts, emergency_contacts) Integration Tests', () => {
  let server;
  let baseUrl;

  let adminToken;
  let saraToken;
  let khaledToken;
  let driver1Token;

  const createdRequestIds = [];
  const createdRideIds = [];
  const createdRatingIds = [];
  const createdComplaintIds = [];
  const createdLostItemIds = [];
  const createdSosIds = [];
  const createdContactIds = [];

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
    initSocketServer(server);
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
  });

  after(async () => {
    await closeSocketServer();
    try {
      // حذف التقييمات الاختبارية خارج وضع replica ليشتغل مشغل trg_ratings_refresh_driver ويعيد حساب معدل السائق تلقائياً
      if (createdRatingIds.length > 0) {
        await db.query('DELETE FROM ratings WHERE rating_id = ANY($1::bigint[])', [
          createdRatingIds
        ]);
      }

      await db.withTransaction(async (client) => {
        await client.query("SET LOCAL session_replication_role = 'replica'");

        if (createdComplaintIds.length > 0) {
          await client.query(
            'DELETE FROM admin_audit_logs WHERE target_table = $1 AND target_id = ANY($2::bigint[])',
            ['complaints', createdComplaintIds]
          );
          await client.query(
            'DELETE FROM complaints WHERE complaint_id = ANY($1::bigint[])',
            [createdComplaintIds]
          );
        }

        if (createdLostItemIds.length > 0) {
          await client.query(
            'DELETE FROM admin_audit_logs WHERE target_table = $1 AND target_id = ANY($2::bigint[])',
            ['lost_items', createdLostItemIds]
          );
          await client.query(
            'DELETE FROM lost_items WHERE lost_item_id = ANY($1::bigint[])',
            [createdLostItemIds]
          );
        }

        if (createdSosIds.length > 0) {
          await client.query(
            "DELETE FROM notifications WHERE data->>'sos_id' = ANY($1::text[])",
            [createdSosIds.map(String)]
          );
          await client.query(
            'DELETE FROM admin_audit_logs WHERE target_table = $1 AND target_id = ANY($2::bigint[])',
            ['sos_alerts', createdSosIds]
          );
          await client.query('DELETE FROM sos_alerts WHERE sos_id = ANY($1::bigint[])', [
            createdSosIds
          ]);
        }

        if (createdContactIds.length > 0) {
          await client.query(
            'DELETE FROM emergency_contacts WHERE contact_id = ANY($1::bigint[])',
            [createdContactIds]
          );
        }

        if (createdRideIds.length > 0) {
          await client.query(
            'DELETE FROM loyalty_transactions WHERE ride_id = ANY($1::bigint[])',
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
           WHERE user_id = 5`
        );

        await client.query(
          `UPDATE drivers
           SET availability_status = 'online',
               total_completed_rides = 1,
               rating_avg = 5.00,
               total_ratings = 1
           WHERE user_id = 3`
        );
      });

      const seqTables = [
        ['ratings', 'rating_id'],
        ['complaints', 'complaint_id'],
        ['lost_items', 'lost_item_id'],
        ['sos_alerts', 'sos_id'],
        ['emergency_contacts', 'contact_id'],
        ['loyalty_transactions', 'transaction_id'],
        ['rides', 'ride_id'],
        ['ride_requests', 'request_id'],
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

  it('1. Ratings & PostgreSQL Triggers (trg_fn_ratings_before_insert, trg_fn_refresh_driver_rating, trg_fn_block_update): should enforce completed ride & party rules, auto-refresh driver rating_avg, and block updates', async () => {
    // 1) استعراض التقييمات التأسيسية للرحلة المكتملة #1
    const ride1Ratings = await apiRequest('GET', '/api/v1/rides/1/ratings', {
      token: saraToken
    });
    assert.equal(ride1Ratings.status, 200);
    assert.equal(ride1Ratings.body.data.length, 2);

    // 2) منع تقييم رحلة جارية غير مكتملة (ride #2 -> 422 BUSINESS_RULE_VIOLATION من trg_fn_ratings_before_insert)
    const rateActiveRide = await apiRequest('POST', '/api/v1/ratings', {
      token: khaledToken,
      body: {
        ride_id: 2,
        score: 5,
        comment: 'محاولة تقييم قبل انتهاء الرحلة'
      }
    });
    assert.equal(rateActiveRide.status, 422);
    assert.equal(rateActiveRide.body.error.code, 'BUSINESS_RULE_VIOLATION');

    // 3) إنشاء رحلة اختبارية وإكمالها بين سارة والسائق الأول لاختبار التقييم وتحديث المعدل
    const reqRes = await apiRequest('POST', '/api/v1/ride-requests', {
      token: saraToken,
      body: {
        category_code: 'economy',
        pickup_location_id: 1,
        dropoff_location_id: 2
      }
    });
    assert.equal(reqRes.status, 201);
    const requestId = reqRes.body.data.request_id;
    createdRequestIds.push(requestId);

    const accRes = await apiRequest(
      'POST',
      `/api/v1/driver/ride-requests/${requestId}/accept`,
      { token: driver1Token }
    );
    assert.equal(accRes.status, 201);
    const rideId = accRes.body.data.ride_id;
    createdRideIds.push(rideId);

    await apiRequest('PATCH', `/api/v1/rides/${rideId}/status`, {
      token: driver1Token,
      body: { status: 'arriving' }
    });
    await apiRequest('PATCH', `/api/v1/rides/${rideId}/status`, {
      token: driver1Token,
      body: { status: 'in_progress' }
    });
    const compRes = await apiRequest('PATCH', `/api/v1/rides/${rideId}/status`, {
      token: driver1Token,
      body: { status: 'completed', actual_distance_km: 3.0, actual_duration_minutes: 8 }
    });
    assert.equal(compRes.status, 200);

    // 4) منع مستخدم ليس طرفاً في الرحلة (خالد) من تقييمها (422 BUSINESS_RULE_VIOLATION من المشغل)
    const outsiderRate = await apiRequest('POST', '/api/v1/ratings', {
      token: khaledToken,
      body: {
        ride_id: rideId,
        score: 4
      }
    });
    assert.equal(outsiderRate.status, 422);
    assert.equal(outsiderRate.body.error.code, 'BUSINESS_RULE_VIOLATION');

    // 5) سارة تقيّم السائق الأول بدرجة 4 -> يتحقق من أن trg_fn_refresh_driver_rating حدّث المعدل من 5.00 إلى 4.50 وعدد التقييمات إلى 2
    const saraRateRes = await apiRequest('POST', '/api/v1/ratings', {
      token: saraToken,
      body: {
        ride_id: rideId,
        score: 4,
        comment: 'قيادة جيدة ووصول سريع'
      }
    });
    assert.equal(saraRateRes.status, 201);
    createdRatingIds.push(saraRateRes.body.data.rating_id);
    assert.equal(saraRateRes.body.data.rater_type, 'passenger');
    assert.equal(saraRateRes.body.data.rated_user_id, 3);
    assert.equal(saraRateRes.body.data.driver_rating_summary.rating_avg, 4.5);
    assert.equal(saraRateRes.body.data.driver_rating_summary.total_ratings, 2);

    // 6) رفض تكرار التقييم لنفس الرحلة من نفس الطرف (409 RATING_ALREADY_SUBMITTED)
    const dupRateRes = await apiRequest('POST', '/api/v1/ratings', {
      token: saraToken,
      body: {
        ride_id: rideId,
        score: 5
      }
    });
    assert.equal(dupRateRes.status, 409);
    assert.equal(dupRateRes.body.error.code, 'RATING_ALREADY_SUBMITTED');

    // 7) السائق الأول يقيّم الراكبة سارة عبر المسار البديل /api/v1/rides/:rideId/ratings
    const drvRateRes = await apiRequest('POST', `/api/v1/rides/${rideId}/ratings`, {
      token: driver1Token,
      body: {
        score: 5,
        comment: 'راكبة محترمة'
      }
    });
    assert.equal(drvRateRes.status, 201);
    createdRatingIds.push(drvRateRes.body.data.rating_id);
    assert.equal(drvRateRes.body.data.rater_type, 'driver');
    assert.equal(drvRateRes.body.data.rated_user_id, 5);

    // 8) التحقق من أن محاولة تعديل سجل في ratings ترفضها قاعدة البيانات عبر trg_ratings_block_update برمز P0001
    await assert.rejects(
      async () => {
        await db.query('UPDATE ratings SET rating_value = 1 WHERE rating_id = $1', [
          saraRateRes.body.data.rating_id
        ]);
      },
      (err) => err.code === 'P0001'
    );
  });

  it('2. Complaints & Lost Items + trg_fn_require_ride_party: should enforce ride party ownership, check constraints, and log admin resolutions in admin_audit_logs', async () => {
    // 1) رفض تقديم شكوى أو بلاغ مفقودات على الرحلة #1 من مستخدم ثالث ليس طرفاً فيها (خالد -> 422 من trg_fn_require_ride_party)
    const outsiderComplaint = await apiRequest('POST', '/api/v1/complaints', {
      token: khaledToken,
      body: {
        ride_id: 1,
        subject: 'شكوى من غير طرف',
        description: 'محاولة تقديم شكوى على رحلة لا تخصني'
      }
    });
    assert.equal(outsiderComplaint.status, 422);
    assert.equal(outsiderComplaint.body.error.code, 'BUSINESS_RULE_VIOLATION');

    const outsiderLostItem = await apiRequest('POST', '/api/v1/lost-items', {
      token: khaledToken,
      body: {
        ride_id: 1,
        item_description: 'ساعة يد مفقودة'
      }
    });
    assert.equal(outsiderLostItem.status, 422);
    assert.equal(outsiderLostItem.body.error.code, 'BUSINESS_RULE_VIOLATION');

    // 2) تقديم شكوى وبلاغ مفقودات بنجاح من الراكبة سارة (طرف في الرحلة #1)
    const compCreateRes = await apiRequest('POST', '/api/v1/complaints', {
      token: saraToken,
      body: {
        ride_id: 1,
        subject: 'ملاحظة حول مسار الرحلة',
        description: 'سلك السائق طريقاً أطول قليلاً عند جولة العدين'
      }
    });
    assert.equal(compCreateRes.status, 201);
    const complaintId = compCreateRes.body.data.complaint_id;
    createdComplaintIds.push(complaintId);
    assert.equal(compCreateRes.body.data.status, 'open');

    const lostCreateRes = await apiRequest('POST', '/api/v1/lost-items', {
      token: saraToken,
      body: {
        ride_id: 1,
        item_description: 'نظارة طبية في حافظة بنية',
        contact_phone: '773333333'
      }
    });
    assert.equal(lostCreateRes.status, 201);
    const lostItemId = lostCreateRes.body.data.lost_item_id;
    createdLostItemIds.push(lostItemId);
    assert.equal(lostCreateRes.body.data.status, 'reported');

    // 3) استعراض شكاوى ومفقودات سارة
    const myCompRes = await apiRequest('GET', '/api/v1/complaints/my', { token: saraToken });
    assert.equal(myCompRes.status, 200);
    assert.ok(myCompRes.body.data.some((c) => c.complaint_id === complaintId));

    const myLostRes = await apiRequest('GET', '/api/v1/lost-items/my', { token: saraToken });
    assert.equal(myLostRes.status, 200);
    assert.ok(myLostRes.body.data.some((i) => i.lost_item_id === lostItemId));

    // 4) رفض حل الشكوى إدارياً بدون resolution_notes / admin_response (400 VALIDATION_ERROR)
    const badResolve = await apiRequest('PATCH', `/api/v1/admin/complaints/${complaintId}`, {
      token: adminToken,
      body: { status: 'resolved' }
    });
    assert.equal(badResolve.status, 400);
    assert.equal(badResolve.body.error.code, 'VALIDATION_ERROR');

    // 5) نجاح المدير في حل الشكوى وتحديث حالة المفقودات (found -> returned) + فحص admin_audit_logs
    const resolveCompRes = await apiRequest(
      'PATCH',
      `/api/v1/admin/complaints/${complaintId}`,
      {
        token: adminToken,
        body: {
          status: 'resolved',
          resolution_notes: 'تمت مراجعة المسار وتوضيح سبب التحويلة المرورية للراكبة'
        }
      }
    );
    assert.equal(resolveCompRes.status, 200);
    assert.equal(resolveCompRes.body.data.status, 'resolved');
    assert.ok(resolveCompRes.body.data.resolved_at);
    const lookup = `/api/v1/admin/complaints?complaint_id=${complaintId}`;
    const currentComplaint = await apiRequest('GET', lookup, { token: adminToken });
    assert.equal(currentComplaint.status, 200);
    assert.deepEqual(currentComplaint.body.data.map((c) => c.complaint_id), [complaintId]);
    assert.equal(currentComplaint.body.data[0].status, 'resolved');
    assert.equal(currentComplaint.body.data[0].resolution_notes, resolveCompRes.body.data.resolution_notes);
    assert.equal((await apiRequest('GET', lookup, { token: saraToken })).status, 403);
    assert.equal((await apiRequest('GET', '/api/v1/admin/complaints?complaint_id=0', { token: adminToken })).status, 400);
    const retryDecision = (suffix, body) => apiRequest('PATCH', '/api/v1/admin/' + suffix, { token: adminToken, body });
    const complaintPath = `complaints/${complaintId}`;
    assert.equal((await retryDecision(complaintPath, { status: 'resolved', admin_response: resolveCompRes.body.data.admin_response })).status, 200);
    assert.equal((await retryDecision(complaintPath, { status: 'rejected', admin_response: 'قرار مختلف' })).status, 409);

    const foundItemRes = await apiRequest(
      'PATCH',
      `/api/v1/admin/lost-items/${lostItemId}`,
      {
        token: adminToken,
        body: {
          status: 'found',
          resolution_notes: 'عثر السائق على النظارة في السيارة'
        }
      }
    );
    assert.equal(foundItemRes.status, 200);
    assert.equal(foundItemRes.body.data.status, 'found');
    const itemPath = `lost-items/${lostItemId}`;
    for (const notes of [undefined, 'تم', foundItemRes.body.data.admin_notes]) {
      const refused = await retryDecision(itemPath, {status:'returned', admin_notes: notes});
      assert.equal(refused.body.error.code, 'RETURN_PROOF_REQUIRED');
    }

    const returnedItemRes = await apiRequest(
      'PATCH',
      `/api/v1/admin/lost-items/${lostItemId}`,
      {
        token: adminToken,
        body: {
          status: 'returned',
          resolution_notes: 'تم تسليم النظارة للراكبة في مكتب الشركة'
        }
      }
    );
    assert.equal(returnedItemRes.status, 200);
    assert.equal(returnedItemRes.body.data.status, 'returned');
    assert.ok(returnedItemRes.body.data.resolved_at);
    assert.equal((await retryDecision(itemPath, {status:'returned', admin_notes:returnedItemRes.body.data.admin_notes})).status, 200);
    assert.equal((await retryDecision(itemPath, {status:'found'})).status, 409);
    for (const [table, target, n] of [['complaints', complaintId, 1], ['lost_items', lostItemId, 2]]) {
      const logs = await db.query('SELECT count(*)::int AS n FROM admin_audit_logs WHERE target_table=$1 AND target_id=$2', [table,target]);
      assert.equal(logs.rows[0].n,n);
    }
  });

  it('جهة اتصال الطوارئ شخصية ومحفوظة في PostgreSQL ولا يستطيع طرف آخر تعديلها', async () => {
    const path = '/api/v1/emergency-contacts';
    const created = await apiRequest('POST', path, {
      token: saraToken,
      body: { contact_name: 'جهة اتصال اختبارية', phone: '773000001', relationship: 'قريب', is_primary: true }
    });
    assert.equal(created.status, 201);
    const id = created.body.data.contact_id;
    createdContactIds.push(id);
    const ownerList = await apiRequest('GET', path, { token: saraToken });
    const otherList = await apiRequest('GET', path, { token: khaledToken });
    assert.ok(ownerList.body.data.some(contact => contact.contact_id === id));
    assert.ok(otherList.body.data.every(contact => contact.contact_id !== id));
    assert.equal((await apiRequest('GET', path)).status, 401);
    assert.equal((await apiRequest('PATCH', `${path}/${id}`, {
      token: khaledToken, body: { phone: '773000002' }
    })).status, 404);
    assert.equal((await apiRequest('DELETE', `${path}/${id}`, { token: khaledToken })).status, 404);
    const { rows: [row] } = await db.query(
      'SELECT owner_user_id::int, relationship, is_primary FROM emergency_contacts WHERE contact_id = $1', [id]
    );
    assert.deepEqual(row, { owner_user_id: 5, relationship: 'قريب', is_primary: true });
  });

  it('يبث SOS المحفوظ للمبلغ والمدير المخوّل ويرسل حالة المعالجة للمبلغ', async (t) => {
    const connect = async (token) => {
      const socket = io(baseUrl, { transports: ['websocket'], auth: { token }, reconnection: false });
      t.after(() => socket.disconnect());
      await once(socket, 'connect', { signal: AbortSignal.timeout(3000) });
      return socket;
    };
    const [admin, reporter, outsider] = await Promise.all([adminToken, khaledToken, saraToken].map(connect));
    const unsolicited = [];
    outsider.on('sos:alert:new', alert => unsolicited.push(alert.sos_id));
    outsider.on('sos:alert:updated', alert => unsolicited.push(alert.sos_id));
    const signal = AbortSignal.timeout(5000);
    const broadcast = Promise.all([admin, reporter].map(socket => once(socket, 'sos:alert:new', { signal })));
    const created = await apiRequest('POST', '/api/v1/sos', {
      token: khaledToken, body: { ride_id: 2, latitude: 13.975, longitude: 44.18 }
    });
    assert.equal(created.status, 201);
    const id = created.body.data.sos_id;
    createdSosIds.push(id);
    for (const [event] of await broadcast) {
      assert.equal(event.sos_id, id);
      assert.equal(event.ride_id, 2);
      assert.equal(event.emergency_contacts, undefined);
    }
    const update = Promise.all([admin, reporter].map(socket => once(socket, 'sos:alert:updated', { signal })));
    const processed = await apiRequest('PATCH', `/api/v1/admin/sos/${id}`, {
      token: adminToken, body: { status: 'resolved', response_notes: 'إغلاق حالة اختبارية' }
    });
    assert.equal(processed.status, 200);
    for (const [event] of await update) {
      assert.equal(event.sos_id, id);
      assert.equal(event.status, 'resolved');
    }
    const { rows: [stored] } = await db.query('SELECT status, handled_by FROM sos_alerts WHERE sos_id = $1', [id]);
    assert.equal(stored.status, 'resolved');
    assert.ok(stored.handled_by);
    const messages = await apiRequest('GET', '/api/v1/notifications', { token: khaledToken });
    assert.ok(messages.body.data.items.some(message => message.title === `تحديث نداء الاستغاثة #${id}`));
    assert.deepEqual(unsolicited, []);
  });

  it('3. SOS Alerts & Emergency Contacts: should manage emergency contacts with primary toggling, enforce active ride constraint on SOS, and log admin response', async () => {
    // 1) استعراض أرقام الطوارئ التأسيسية في إب (4 جهات)
    const listContactsRes = await apiRequest('GET', '/api/v1/emergency-contacts', {
      token: saraToken
    });
    assert.equal(listContactsRes.status, 200);
    assert.ok(listContactsRes.body.data.length >= 4);

    // 2) إضافة جهتي اتصال طوارئ والتحقق من التبديل التلقائي لـ is_primary
    const c1Res = await apiRequest('POST', '/api/v1/emergency-contacts', {
      token: saraToken,
      body: {
        contact_name: 'طوارئ العائلة - الأب',
        phone: '773111222',
        relationship: 'الأب',
        is_primary: true
      }
    });
    assert.equal(c1Res.status, 201);
    const contact1Id = c1Res.body.data.contact_id;
    createdContactIds.push(contact1Id);
    assert.equal(c1Res.body.data.is_primary, true);

    const c2Res = await apiRequest('POST', '/api/v1/emergency-contacts', {
      token: saraToken,
      body: {
        contact_name: 'طوارئ العائلة - الأخ',
        phone: '773333444',
        relationship: 'الأخ',
        is_primary: true
      }
    });
    assert.equal(c2Res.status, 201);
    const contact2Id = c2Res.body.data.contact_id;
    createdContactIds.push(contact2Id);
    assert.equal(c2Res.body.data.is_primary, true);

    const afterAddList = await apiRequest('GET', '/api/v1/emergency-contacts', {
      token: saraToken
    });
    const c1After = afterAddList.body.data.find((c) => c.contact_id === contact1Id);
    const c2After = afterAddList.body.data.find((c) => c.contact_id === contact2Id);
    assert.equal(c1After.is_primary, false);
    assert.equal(c2After.is_primary, true);

    // تحديث وحذف جهة اتصال طوارئ
    const updContactRes = await apiRequest(
      'PATCH',
      `/api/v1/emergency-contacts/${contact1Id}`,
      {
        token: saraToken,
        body: {
          phone: '773999000',
          is_primary: true
        }
      }
    );
    assert.equal(updContactRes.status, 200);
    assert.equal(updContactRes.body.data.phone_number, '773999000');
    assert.equal(updContactRes.body.data.is_primary, true);

    const delContactRes = await apiRequest(
      'DELETE',
      `/api/v1/emergency-contacts/${contact2Id}`,
      { token: saraToken }
    );
    assert.equal(delContactRes.status, 200);

    // 3) رفض إطلاق نداء SOS على رحلة مكتملة غير نشطة (ride #1 -> 422 من trg_fn_require_ride_party)
    const sosInactiveRide = await apiRequest('POST', '/api/v1/sos', {
      token: saraToken,
      body: {
        ride_id: 1,
        latitude: 13.9782,
        longitude: 44.1842
      }
    });
    assert.equal(sosInactiveRide.status, 422);
    assert.equal(sosInactiveRide.body.error.code, 'BUSINESS_RULE_VIOLATION');

    // 4) نجاح إطلاق نداء SOS على الرحلة الجارية (#2) من الراكب خالد
    const sosCreateRes = await apiRequest('POST', '/api/v1/sos', {
      token: khaledToken,
      body: {
        ride_id: 2,
        latitude: 13.9755,
        longitude: 44.1768,
        message: 'توقف مفاجئ للمركبة في منطقة مزدحمة'
      }
    });
    assert.equal(sosCreateRes.status, 201);
    const sosId = sosCreateRes.body.data.sos_id;
    createdSosIds.push(sosId);
    assert.equal(sosCreateRes.body.data.status, 'active');
    assert.ok(Array.isArray(sosCreateRes.body.data.emergency_contacts));

    // 5) استجابة المشرف للنداء ثم إغلاقه (responded/acknowledged -> resolved) + التحقق من admin_audit_logs
    const sosAckRes = await apiRequest('PATCH', `/api/v1/admin/sos/${sosId}`, {
      token: adminToken,
      body: {
        status: 'responded',
        response_notes: 'تم الاتصال بالراكب والسائق فوراً'
      }
    });
    assert.equal(sosAckRes.status, 200);
    assert.equal(sosAckRes.body.data.status, 'acknowledged');

    const sosResolveRes = await apiRequest('PATCH', `/api/v1/admin/sos/${sosId}`, {
      token: adminToken,
      body: {
        status: 'resolved',
        response_notes: 'تم التأكد من سلامة الطرفين واستئناف الرحلة'
      }
    });
    assert.equal(sosResolveRes.status, 200);
    assert.equal(sosResolveRes.body.data.status, 'resolved');
    assert.ok(sosResolveRes.body.data.resolved_at);

    // التحقق من تسجيل العمليات في admin_audit_logs
    const auditRes = await apiRequest('GET', '/api/v1/admin/audit-logs?limit=20', {
      token: adminToken
    });
    assert.equal(auditRes.status, 200);
    const logs = auditRes.body.data;

    assert.ok(
      logs.some(
        (l) => l.action_type === 'RESOLVE_COMPLAINT' && l.target_table === 'complaints'
      )
    );
    assert.ok(
      logs.some(
        (l) => l.action_type === 'UPDATE_LOST_ITEM_STATUS' && l.target_table === 'lost_items'
      )
    );
    assert.ok(
      logs.some((l) => l.action_type === 'UPDATE_SOS_ALERT' && l.target_table === 'sos_alerts')
    );
  });
});
