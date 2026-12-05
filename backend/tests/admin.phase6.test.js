const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const app = require('../src/app');
const db = require('../src/config/db');

let server, base;
const req = async (path, token, options = {}) => {
  const res = await fetch(`${base}/api/v1${path}`, {
    ...options,
    headers: { ...(options.body ? { 'Content-Type': 'application/json' } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}) }
  });
  const bytes = Buffer.from(await res.arrayBuffer());
  const value = bytes.toString('utf8');
  return { status: res.status, value, bytes, json: res.headers.get('content-type')?.includes('json') ? JSON.parse(value) : null };
};
const login = async email => {
  const r = await req('/auth/login', null, { method: 'POST',
    body: JSON.stringify({ identifier: email, password: 'Password@123' }) });
  assert.equal(r.status, 200);
  return r.json.data.tokens.access_token;
};

describe('لوحة المدير: التقارير والخرائط والخطوط والمخالفات (ترحيل الخطوة السادسة)', () => {
  before(async () => {
    server = http.createServer(app);
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    base = `http://127.0.0.1:${server.address().port}`;
  });
  after(async () => { await new Promise(resolve => server.close(resolve)); await db.pool.end(); });

  it('نفس فترة/فلتر التقرير تنتج صفوفاً متساوية في JSON وCSV عربي UTF-8؛ ويرفض الفترة الخاطئة', async () => {
    const admin = await login('admin@masari.ye');
    const query = '?from=2026-10-31&to=2026-11-22&status=completed';
    const json = await req('/admin/reports/rides' + query, admin);
    const csv = await req('/admin/reports/rides' + query + '&format=csv', admin);
    assert.equal(json.status, 200);
    assert.equal(csv.status, 200);
    assert.deepEqual([...csv.bytes.subarray(0, 3)], [239, 187, 191]);
    assert.ok(csv.value.includes('"رقم الرحلة"'));
    assert.equal(csv.value.trim().split('\r\n').length, json.json.data.rows.length + 2);
    assert.equal(json.json.data.total, json.json.data.rows.length);
    for (const row of json.json.data.rows) assert.ok(csv.value.includes(row.passenger_name));
    const invalid = await req('/admin/reports/rides?from=2026-12-01&to=2026-01-01', admin);
    assert.equal(invalid.status, 400);
  });

  it('يقسّم الرحلات عند منتصف الليل في عدن ويصدّر أكثر من صفحة بإجمالي عشري دقيق', async ({ mock }) => {
    const fixtures = await db.withTransaction(async client => {
      // Historical fixtures exercise reporting independently of the trip lifecycle triggers.
      await client.query("SET LOCAL session_replication_role = 'replica'");
      const { rows } = await client.query(`
        WITH example(label, created, completed, fare) AS (
          VALUES ('before', '2026-10-14 23:59:59+03'::timestamptz, '2026-10-14 23:59:59+03'::timestamptz, 9.99),
                 ('start', '2026-10-15 00:00:00+03', '2026-10-15 00:01:00+03', 0.10),
                 ('last', '2026-10-15 23:59:59+03', '2026-10-15 23:59:59+03', 0.20),
                 ('next', '2026-10-16 00:00:00+03', '2026-10-16 00:01:00+03', 5.50),
                 ('overnight', '2026-10-15 23:45:00+03', '2026-10-16 00:08:00+03', 10.01)
          UNION ALL
          SELECT 'bulk-' || n, '2026-10-20 12:00:00+03'::timestamptz, '2026-10-20 12:01:00+03'::timestamptz, 1.10
          FROM generate_series(1, 105) n
        ), requests AS (
          INSERT INTO ride_requests (passenger_id,category_id,pricing_id,pickup_address,pickup_latitude,pickup_longitude,
            dropoff_address,dropoff_latitude,dropoff_longitude,estimated_distance_km,estimated_duration_minutes,estimated_fare,request_status)
          SELECT 5,1,1,label,13.97,44.18,'fixture',13.98,44.19,2,4,fare,'accepted' FROM example
          RETURNING request_id,pickup_address
        ), inserted AS (
          INSERT INTO rides (request_id,passenger_id,driver_id,vehicle_id,ride_status,created_at,accepted_at,started_at,
            completed_at,actual_distance_km,final_fare)
          SELECT r.request_id,5,3,1,'completed',e.created,e.created,e.created,e.completed,2,e.fare
          FROM requests r JOIN example e ON e.label = r.pickup_address
          RETURNING ride_id,request_id
        )
        SELECT i.ride_id,i.request_id,r.pickup_address AS label FROM inserted i JOIN requests r USING(request_id)`);
      return rows;
    });
    try {
      const viewer = await login('reports@masari.ye');
      const ride = label => Number(fixtures.find(row => row.label === label).ride_id);
      const bulk = fixtures.filter(row => row.label.startsWith('bulk-')).map(row => Number(row.ride_id)).sort((a,b) => b-a);
      for (const [day, ids, amount] of [
        ['2026-10-14', [ride('before')], '9.99'],
        ['2026-10-15', [ride('last'), ride('overnight'), ride('start')], '10.31'],
        ['2026-10-16', [ride('next')], '5.50'],
        ['2026-10-20', bulk, '115.50']
      ]) {
        const url = `/admin/reports/rides?from=${day}&to=${day}&status=completed`;
        const json = await req(url, viewer);
        const csv = await req(url + '&format=csv', viewer);
        assert.equal(json.status, 200);
        assert.equal(csv.status, 200);
        assert.deepEqual(json.json.data.rows.map(row => Number(row.ride_id)), ids);
        assert.equal(json.json.data.total_fare, Number(amount));
        const lines = csv.value.trimEnd().split('\r\n');
        assert.deepEqual(lines.slice(1,-1).map(line => Number(line.match(/^"(\d+)"/)[1])), ids);
        assert.equal(lines.at(-1), `"عدد الرحلات","${ids.length}","إجمالي الأجرة","${amount}"`);
      }

      mock.timers.enable({ apis: ['Date'], now: new Date('2026-10-14T21:15:00Z') });
      try {
        const defaultReport = await req('/admin/reports/rides', viewer);
        assert.equal(defaultReport.status, 200);
        assert.deepEqual(defaultReport.json.data.filters, { from: '2026-10-15', to: '2026-10-15', status: '' });
      } finally {
        mock.timers.reset();
      }
    } finally {
      await db.withTransaction(async client => {
        await client.query('DELETE FROM rides WHERE ride_id = ANY($1::bigint[])', [fixtures.map(row => row.ride_id)]);
        await client.query('DELETE FROM ride_requests WHERE request_id = ANY($1::bigint[])', [fixtures.map(row => row.request_id)]);
      });
    }
  });

  it('فصل صلاحية المتابعة عن التقارير، وعرض تقييمات الرحلات مع أصحابها', async () => {
    const viewer = await login('reports@masari.ye');
    const driver = await login('driver1@masari.ye');
    assert.equal((await req('/admin/live-locations', viewer)).status, 403);
    assert.equal((await req('/admin/violations', viewer)).status, 403);
    assert.equal((await req('/admin/bus-routes', driver)).status, 403);
    assert.equal((await req('/admin/reports/rides?format=csv', driver)).status, 403);
    const ratings = await req('/admin/reports/ratings', viewer);
    assert.equal(ratings.status, 200);
    assert.ok(ratings.json.data.every(r => r.rater_name && r.rated_name && r.ride_id));
  });

  it('الخط لا يُحفظ بمحطة واحدة، وعقوبة بلا مخالفة مثبتة مرفوضة، والترحيل يُبقي سجلاته', async () => {
    const admin = await login('admin@masari.ye');
    const invalid = await req('/admin/bus-routes', admin, { method: 'POST', body: JSON.stringify({
      route_code: 'BAD', route_name: 'خط اختبار ناقص', stops: [{ name: 'محطة', latitude: 13.9, longitude: 44.1 }]
    }) });
    assert.equal(invalid.status, 400);
    assert.equal(invalid.json.error.code, 'INVALID_STOPS');
    const penalty = await req('/admin/violations/999999999/penalties', admin, { method: 'POST',
      body: JSON.stringify({ penalty_type: 'warning', reason: 'إنذار اختبار تجريبي' }) });
    assert.equal(penalty.status, 404);
    assert.equal((await req('/admin/bus-routes', admin)).status, 200);
    assert.equal((await req('/admin/violations', admin)).status, 200);
  });
});
