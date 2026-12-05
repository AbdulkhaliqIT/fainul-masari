const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const app = require('../src/app');
const db = require('../src/config/db');

describe('Batch 10: OpenAPI 3.0.3 Specification, Swagger UI & End-to-End Golden Journey Verification', () => {
  let server;
  let baseUrl;

  let adminToken;
  let saraToken;
  let driver1Token;

  let maxSeedNotificationId = 0;
  let maxSeedTransactionId = 0;
  const createdRequestIds = [];
  const createdRideIds = [];
  const createdRatingIds = [];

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
    return { status: res.status, body: json, headers: res.headers };
  };

  before(async () => {
    const [notifMax, txMax] = await Promise.all([
      db.query('SELECT COALESCE(MAX(notification_id), 0)::bigint AS max_id FROM notifications'),
      db.query('SELECT COALESCE(MAX(transaction_id), 0)::bigint AS max_id FROM loyalty_transactions')
    ]);
    maxSeedNotificationId = Number(notifMax.rows[0].max_id);
    maxSeedTransactionId = Number(txMax.rows[0].max_id);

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
    driver1Token = await loginUser('driver1@masari.ye');
  });

  after(async () => {
    try {
      if (createdRatingIds.length > 0) {
        await db.query('DELETE FROM ratings WHERE rating_id = ANY($1::bigint[])', [
          createdRatingIds
        ]);
      }

      await db.withTransaction(async (client) => {
        await client.query("SET LOCAL session_replication_role = 'replica'");

        await client.query('DELETE FROM notifications WHERE notification_id > $1', [
          maxSeedNotificationId
        ]);
        await client.query('DELETE FROM loyalty_transactions WHERE transaction_id > $1', [
          maxSeedTransactionId
        ]);

        if (createdRideIds.length > 0) {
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
        ['notifications', 'notification_id'],
        ['loyalty_transactions', 'transaction_id'],
        ['rides', 'ride_id'],
        ['ride_requests', 'request_id']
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

  it('1. OpenAPI 3.0.3 Spec & Interactive Swagger UI: should serve complete OpenAPI 3.0.3 JSON spec and HTML documentation', async () => {
    // 1) فحص GET /api/v1/openapi.json
    const specRes = await apiRequest('GET', '/api/v1/openapi.json');
    assert.equal(specRes.status, 200);
    const spec = specRes.body;

    assert.equal(spec.openapi, '3.0.3');
    assert.ok(spec.info.title.includes('مساري'));
    assert.equal(spec.tags.length, 8);
    assert.ok(spec.components.securitySchemes.BearerAuth);
    assert.equal(spec.components.securitySchemes.BearerAuth.scheme, 'bearer');
    assert.ok(spec['x-socketio-documentation']);
    assert.ok(spec['x-socketio-documentation'].rooms['admin:live-map']);
    assert.ok(spec['x-socketio-documentation'].events['driver:location:send']);

    // التأكد من توثيق المسارات الرئيسية عبر الدفعات 1 إلى 8
    const requiredPaths = [
      '/health',
      '/api/v1/health',
      '/api/v1/auth/login',
      '/api/v1/auth/register/passenger',
      '/api/v1/users/profile',
      '/api/v1/admin/audit-logs',
      '/api/v1/drivers/me',
      '/api/v1/pricing/estimate',
      '/api/v1/ride-requests',
      '/api/v1/rides/{id}/status',
      '/api/v1/ratings',
      '/api/v1/sos',
      '/api/v1/loyalty/redeem/{rewardId}',
      '/api/v1/admin/dashboard/kpis',
      '/api/v1/admin/settings/{key}'
    ];

    for (const p of requiredPaths) {
      assert.ok(spec.paths[p], `Missing path in OpenAPI spec: ${p}`);
    }

    // 2) فحص GET /api/v1/docs (Swagger UI HTML)
    const docsRes = await fetch(`${baseUrl}/api/v1/docs`);
    assert.equal(docsRes.status, 200);
    const contentType = docsRes.headers.get('content-type') || '';
    assert.ok(contentType.includes('text/html'));
    const html = await docsRes.text();
    assert.ok(html.includes('swagger-ui'));
    assert.ok(html.includes('/api/v1/openapi.json'));
  });

  it('2. End-to-End Golden Journey: Estimate -> Request -> Accept -> State Machine (arriving/in_progress/completed) -> Earn Loyalty -> Rate Driver -> Redeem Reward -> Verify KPIs', async () => {
    // الخطوة 1 (Batch 5): استعراض المعالم المرجعية وحساب الأجرة المسبقة عبر fn_calculate_fare
    const locRes = await apiRequest('GET', '/api/v1/locations?lat=13.9895&lng=44.1704');
    assert.equal(locRes.status, 200);
    assert.equal(locRes.body.data[0].title, 'جامعة إب');

    const estRes = await apiRequest('POST', '/api/v1/pricing/estimate', {
      token: saraToken,
      body: {
        pickup_location_id: 2, // جامعة إب
        dropoff_location_id: 4, // المعاين
        category_code: 'economy'
      }
    });
    assert.equal(estRes.status, 200);
    assert.equal(estRes.body.data.estimates.length, 1);
    assert.ok(estRes.body.data.estimates[0].estimated_fare >= 700);

    // الخطوة 2 (Batch 6): سارة تنشئ طلب رحلة جديد، والسائق الأول يقبله
    const createReqRes = await apiRequest('POST', '/api/v1/ride-requests', {
      token: saraToken,
      body: {
        category_code: 'economy',
        pickup_location_id: 2,
        dropoff_location_id: 4
      }
    });
    assert.equal(createReqRes.status, 201);
    const requestId = createReqRes.body.data.request_id;
    createdRequestIds.push(requestId);

    const availRes = await apiRequest('GET', '/api/v1/driver/ride-requests/available', {
      token: driver1Token
    });
    assert.equal(availRes.status, 200);
    assert.ok(availRes.body.data.some((r) => r.request_id === requestId));

    const acceptRes = await apiRequest(
      'POST',
      `/api/v1/driver/ride-requests/${requestId}/accept`,
      { token: driver1Token }
    );
    assert.equal(acceptRes.status, 201);
    const rideId = acceptRes.body.data.ride_id;
    createdRideIds.push(rideId);
    assert.equal(acceptRes.body.data.ride_status, 'accepted');

    // الخطوة 3 (Batch 6 & 8): تدرج آلة الحالة arriving -> in_progress -> completed (5 كم، 15 دقيقة = 1800 ريال -> 18 نقطة ولاء)
    const arrRes = await apiRequest('PATCH', `/api/v1/rides/${rideId}/status`, {
      token: driver1Token,
      body: { status: 'arriving' }
    });
    assert.equal(arrRes.status, 200);

    const inProgRes = await apiRequest('PATCH', `/api/v1/rides/${rideId}/status`, {
      token: driver1Token,
      body: { status: 'in_progress' }
    });
    assert.equal(inProgRes.status, 200);

    const compRes = await apiRequest('PATCH', `/api/v1/rides/${rideId}/status`, {
      token: driver1Token,
      body: {
        status: 'completed',
        actual_distance_km: 5.0,
        actual_duration_minutes: 15
      }
    });
    assert.equal(compRes.status, 200);
    assert.equal(compRes.body.data.ride_status, 'completed');
    assert.equal(compRes.body.data.final_fare, 1800);
    assert.equal(compRes.body.data.loyalty_earned.points, 18);
    // رصيد سارة أصبح: 7 + 18 = 25 نقطة
    assert.equal(compRes.body.data.loyalty_earned.balance_after, 25);

    // الخطوة 4 (Batch 7): سارة تقيم السائق بدرجة 5 -> يتحدث total_ratings إلى 2 ويبقى rating_avg = 5.00
    const rateRes = await apiRequest('POST', '/api/v1/ratings', {
      token: saraToken,
      body: {
        ride_id: rideId,
        score: 5,
        comment: 'رحلة متكاملة ممتازة من جامعة إب إلى المعاين'
      }
    });
    assert.equal(rateRes.status, 201);
    createdRatingIds.push(rateRes.body.data.rating_id);
    assert.equal(rateRes.body.data.driver_rating_summary.rating_avg, 5);
    assert.equal(rateRes.body.data.driver_rating_summary.total_ratings, 2);

    // الخطوة 5 (Batch 8): سارة تستبدل المكافأة #1 (10 نقاط = خصم 100 ريال) عبر fn_redeem_reward -> يصبح رصيدها 15 نقطة
    const redeemRes = await apiRequest('POST', '/api/v1/loyalty/redeem/1', {
      token: saraToken
    });
    assert.equal(redeemRes.status, 201);
    assert.equal(redeemRes.body.data.points_spent, 10);
    assert.equal(redeemRes.body.data.balance_after, 15);

    // التأكد من وصول إشعار الاستبدال لسارة
    const notifRes = await apiRequest('GET', '/api/v1/notifications/my', {
      token: saraToken
    });
    assert.equal(notifRes.status, 200);
    assert.ok(
      notifRes.body.data.some((n) => n.title.includes('استبدال مكافأة الولاء'))
    );

    // التأكد من تحديث مؤشرات vw_admin_dashboard_kpis لحظياً (رحلتان مكتملتان بإجمالي 1720 + 1800 = 3520 ريال)
    const kpiRes = await apiRequest('GET', '/api/v1/admin/dashboard/kpis', {
      token: adminToken
    });
    assert.equal(kpiRes.status, 200);
    assert.equal(kpiRes.body.data.kpis.completed_rides, 2);
    assert.equal(kpiRes.body.data.kpis.total_fares_yer, 3520);
  });
});

