const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const { io: createClient } = require('socket.io-client');

const app = require('../src/app');
const db = require('../src/config/db');
const { initSocketServer, closeSocketServer } = require('../src/sockets');
const { clearTrackingSyncCache } = require('../src/sockets/tracking.socket');

let server;
let baseUrl;
let maxSeedTrackingId = 0;
let driver2OrigLocation = null;
const seedLastLogins = new Map();
const activeClients = [];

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

const connectSocket = (token) =>
  new Promise((resolve, reject) => {
    const socket = createClient(baseUrl, {
      auth: token ? { token } : {},
      transports: ['websocket'],
      reconnection: false
    });
    activeClients.push(socket);

    socket.once('connect', () => resolve(socket));
    socket.once('connect_error', (err) => reject(err));
  });

const emitWithAck = (socket, event, payload) =>
  new Promise((resolve) => {
    socket.emit(event, payload, (response) => resolve(response));
  });

describe('طبقة البث والتتبع اللحظي عبر Socket.IO (Real-Time WebSocket Tracking)', () => {
  before(async () => {
    clearTrackingSyncCache();

    const seedRes = await db.query(
      `
      SELECT user_id, last_login_at
      FROM users
      WHERE email IN ('admin@masari.ye', 'driver2@masari.ye', 'khaled@example.com', 'sara@example.com')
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
      WHERE u.email = 'driver2@masari.ye'
      `
    );
    driver2OrigLocation = locRes.rows[0] || null;

    const trackMaxRes = await db.query(
      'SELECT COALESCE(MAX(tracking_id), 0)::bigint AS max_id FROM ride_tracking'
    );
    maxSeedTrackingId = Number(trackMaxRes.rows[0].max_id);

    await new Promise((resolve) => {
      server = http.createServer(app);
      initSocketServer(server);
      server.listen(0, '127.0.0.1', () => {
        baseUrl = `http://127.0.0.1:${server.address().port}`;
        resolve();
      });
    });
  });

  after(async () => {
    for (const client of activeClients) {
      if (client.connected) {
        client.disconnect();
      }
    }

    // تنظيف نقاط التتبع الاختبارية وإعادة المتسلسلة
    await db.query('DELETE FROM ride_tracking WHERE tracking_id > $1', [maxSeedTrackingId]);
    await db.query(
      "SELECT setval(pg_get_serial_sequence('ride_tracking', 'tracking_id'), COALESCE((SELECT MAX(tracking_id) FROM ride_tracking), 1))"
    );

    if (driver2OrigLocation) {
      await db.query(
        `
        UPDATE driver_realtime_locations
        SET current_latitude = $1, current_longitude = $2, heading = $3, updated_at = $4
        WHERE driver_id = $5
        `,
        [
          driver2OrigLocation.current_latitude,
          driver2OrigLocation.current_longitude,
          driver2OrigLocation.heading,
          driver2OrigLocation.updated_at,
          driver2OrigLocation.driver_id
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

    await closeSocketServer();
    await new Promise((resolve) => server.close(resolve));
    await db.pool.end();
  });

  it('يرفض اتصال Socket.IO بدون توكن أو بتوكن غير صالح عبر وسيط المصادقة اللحظي', async () => {
    await assert.rejects(
      async () => {
        await connectSocket(null);
      },
      (err) => err && err.data?.code === 'UNAUTHORIZED'
    );

    await assert.rejects(
      async () => {
        await connectSocket('invalid.jwt.token');
      },
      (err) => err && err.data?.code === 'INVALID_TOKEN'
    );
  });

  it('انضمام السائق والراكب لغرفة الرحلة ride:2، ومنع غير الأطراف، وبث الموقع وحساب المسافة والـ ETA والحفظ المقتصد', async () => {
    const [driver2, khaled, sara, admin] = await Promise.all([
      loginAs('driver2@masari.ye'),
      loginAs('khaled@example.com'),
      loginAs('sara@example.com'),
      loginAs('admin@masari.ye')
    ]);

    const [driverSocket, passengerSocket, intruderSocket, adminSocket] = await Promise.all([
      connectSocket(driver2.token),
      connectSocket(khaled.token),
      connectSocket(sara.token),
      connectSocket(admin.token)
    ]);

    // 1. منع سارة (ليست طرفاً في الرحلة 2) من الانضمام إلى غرفة ride:2
    const intruderJoin = await emitWithAck(intruderSocket, 'ride:join', { rideId: 2 });
    assert.equal(intruderJoin.success, false);
    assert.equal(intruderJoin.error.code, 'FORBIDDEN_RIDE_ACCESS');

    // 2. انضمام الراكب خالد والسائق طارق بنجاح إلى غرفة ride:2
    const [passengerJoin, driverJoin] = await Promise.all([
      emitWithAck(passengerSocket, 'ride:join', { rideId: 2 }),
      emitWithAck(driverSocket, 'ride:join', { rideId: 2 })
    ]);
    assert.equal(passengerJoin.success, true);
    assert.equal(passengerJoin.room, 'ride:2');
    assert.equal(driverJoin.success, true);
    assert.equal(driverJoin.room, 'ride:2');

    let foreignPositions = 0;
    intruderSocket.on('ride:location:update', () => foreignPositions++);
    intruderSocket.on('driver_location_changed', () => foreignPositions++);
    for (const coords of [{lat:0,lng:0}, {lat:'',lng:44}, {lat:13,lng:44,heading:360}]) {
      const invalid = await emitWithAck(driverSocket, 'driver:location_update', {rideId:2, ...coords});
      assert.equal(invalid.error.code, 'VALIDATION_ERROR');
    }

    // 3. تجهيز مستمعي البث اللحظي لدى الراكب وفي غرفة المراقبة الإدارية admin:live-map
    const passengerUpdatePromise = new Promise((resolve) => {
      passengerSocket.once('ride:location:update', resolve);
    });
    const adminUpdatePromise = new Promise((resolve) => {
      adminSocket.once('ride:location:update', resolve);
    });

    // 4. السائق يرسل موقعه اللحظي الأول (يحفظ في DB ويبث للغرفة)
    const sendAck1 = await emitWithAck(driverSocket, 'driver:location:send', {
      rideId: 2,
      lat: 13.978,
      lng: 44.1765,
      heading: 165,
      speed: 35
    });

    assert.equal(sendAck1.success, true);
    assert.equal(sendAck1.data.db_synced, true);

    const [passengerReceived, adminReceived] = await Promise.all([
      passengerUpdatePromise,
      adminUpdatePromise
    ]);

    assert.equal(passengerReceived.ride_id, 2);
    assert.equal(passengerReceived.driver_id, driver2.user.user_id);
    assert.equal(passengerReceived.lat, 13.978);
    assert.equal(passengerReceived.lng, 44.1765);
    assert.ok(passengerReceived.remaining_distance_km > 0);
    assert.ok(Number.isInteger(passengerReceived.eta_minutes) && passengerReceived.eta_minutes >= 1);
    assert.equal(passengerReceived.short_line.length, 2);
    assert.equal(adminReceived.ride_id, 2);

    // 5. إرسال موقع ثانٍ خلال أقل من 5 ثوانٍ -> يبث لحظياً مع تفعيل الكبح الذكي (db_synced: false)
    const sendAck2 = await emitWithAck(driverSocket, 'driver:location:send', {
      rideId: 2,
      lat: 13.9765,
      lng: 44.1772,
      heading: 170,
      speed: 32
    });
    assert.equal(sendAck2.success, true);
    assert.equal(sendAck2.data.db_synced, false);

    const latest = await db.query('SELECT current_latitude,current_longitude,updated_at FROM driver_realtime_locations WHERE driver_id=$1', [driver2.user.user_id]);
    assert.equal(Number(latest.rows[0].current_latitude), 13.9765);
    assert.equal(Number(latest.rows[0].current_longitude), 44.1772);
    assert.equal(new Date(latest.rows[0].updated_at).toISOString(), new Date(sendAck2.data.timestamp).toISOString());
    const outdated = await emitWithAck(driverSocket, 'driver:location:send', {
      rideId: 2, lat: 13.2, lng: 44.1, observed_at: '2026-01-01T00:00:00.000Z'
    });
    assert.equal(outdated.success, false);
    assert.equal(outdated.error.code, 'STALE_LOCATION');

    const staleWithoutRide = await emitWithAck(driverSocket, 'driver:location_update', {
      lat: 13.2, lng: 44.1, observed_at: '2026-01-01T00:00:00.000Z'
    });
    assert.equal(staleWithoutRide.success, false);
    assert.equal(staleWithoutRide.error.code, 'STALE_LOCATION');

    assert.equal(foreignPositions, 0);
    const unauthorizedLocation = await emitWithAck(intruderSocket, 'driver:location_update', {
      lat: 13.2, lng: 44.1
    });
    assert.equal(unauthorizedLocation.error.code, 'FORBIDDEN_DRIVER');

    const completedJoin = await emitWithAck(intruderSocket, 'ride:join', { ride_id: 1 });
    assert.equal(completedJoin.error.code, 'RIDE_NOT_ACTIVE');

    const leave = await emitWithAck(passengerSocket, 'ride:leave', { ride_id: 2 });
    assert.equal(leave.success, true);

    // التأكد من أنه تم إدراج نقطة واحدة فقط في ride_tracking بفضل الحفظ الذكي المقتصد
    const trackCountRes = await db.query(
      'SELECT COUNT(*)::int AS cnt FROM ride_tracking WHERE tracking_id > $1',
      [maxSeedTrackingId]
    );
    assert.equal(trackCountRes.rows[0].cnt, 1);
  });
});
