const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');

const app = require('../src/app');
const db = require('../src/config/db');
const geo = require('../src/utils/geo');

let server;
let baseUrl;

const fetchJson = async (path, options = {}) => {
  const response = await fetch(`${baseUrl}${path}`, options);
  const body = await response.json();
  return { status: response.status, body };
};

describe('الدفعة الأولى (Batch 1): النواة والأدوات وقاعدة البيانات', () => {
  before(async () => {
    await new Promise((resolve) => {
      server = http.createServer(app);
      server.listen(0, '127.0.0.1', () => {
        const { port } = server.address();
        baseUrl = `http://127.0.0.1:${port}`;
        resolve();
      });
    });
  });

  after(async () => {
    await new Promise((resolve) => server.close(resolve));
    await db.pool.end();
  });

  it('GET /health يعيد حالة 200 مع 30 جدولاً بعد الترحيلات ومؤشرات الـ KPIs العشرة', async () => {
    const { status, body } = await fetchJson('/health');

    assert.equal(status, 200);
    assert.equal(body.success, true);
    assert.equal(body.status, 'ok');
    assert.equal(body.database.status, 'connected');
    assert.equal(body.database.tables_count, 30);

    const expectedKpiKeys = [
      'total_passengers',
      'approved_drivers',
      'pending_drivers',
      'online_drivers',
      'active_rides',
      'completed_rides',
      'total_fares_yer',
      'open_complaints',
      'open_lost_items',
      'active_sos'
    ];
    for (const key of expectedKpiKeys) {
      assert.ok(key in body.kpis, `المؤشر ${key} مفقود من استجابة kpis`);
    }
  });

  it('GET /api/v1/health يعيد نفس استجابة الفحص بنجاح', async () => {
    const { status, body } = await fetchJson('/api/v1/health');

    assert.equal(status, 200);
    assert.equal(body.success, true);
    assert.equal(body.database.tables_count, 30);
  });

  it('GET /api/v1/unknown-route يعيد 404 بكود الخطأ الموحد NOT_FOUND', async () => {
    const { status, body } = await fetchJson('/api/v1/unknown-route');

    assert.equal(status, 404);
    assert.equal(body.success, false);
    assert.equal(body.error.code, 'NOT_FOUND');
    assert.ok(body.error.message.includes('/api/v1/unknown-route'));
  });

  it('db.withTransaction يتراجع عبر ROLLBACK عند فشل العملية ولا يترك أي أثر في القاعدة', async () => {
    const beforeRes = await db.query(
      'SELECT location_id, title FROM locations ORDER BY location_id LIMIT 1'
    );
    assert.equal(beforeRes.rows.length, 1);
    const { location_id: locationId, title: originalTitle } = beforeRes.rows[0];

    await assert.rejects(
      async () => {
        await db.withTransaction(async (client) => {
          await client.query(
            'UPDATE locations SET title = $1 WHERE location_id = $2',
            ['__TEST_ROLLBACK_TITLE__', locationId]
          );

          const insideRes = await client.query(
            'SELECT title FROM locations WHERE location_id = $1',
            [locationId]
          );
          assert.equal(insideRes.rows[0].title, '__TEST_ROLLBACK_TITLE__');

          throw new Error('INTENTIONAL_ROLLBACK_TEST');
        });
      },
      { message: 'INTENTIONAL_ROLLBACK_TEST' }
    );

    const afterRes = await db.query(
      'SELECT title FROM locations WHERE location_id = $1',
      [locationId]
    );
    assert.equal(afterRes.rows[0].title, originalTitle);
  });

  it('geo.calculateHaversineDistanceKm و estimateDurationMinutes تحسبان المسافة والزمن بدقة بين جامعة إب وجولة العدين', () => {
    // جامعة إب (13.9895, 44.1704) -> جولة العدين (13.9782, 44.1842)
    const distanceKm = geo.calculateHaversineDistanceKm(13.9895, 44.1704, 13.9782, 44.1842);
    assert.ok(distanceKm > 1.5 && distanceKm < 2.5, `المسافة المحسوبة غير منطقية: ${distanceKm}`);

    const samePointKm = geo.calculateHaversineDistanceKm(13.9895, 44.1704, 13.9895, 44.1704);
    assert.equal(samePointKm, 0.1);

    const durationMinutes = geo.estimateDurationMinutes(distanceKm, 30);
    assert.ok(Number.isInteger(durationMinutes) && durationMinutes >= 1);
  });
});
