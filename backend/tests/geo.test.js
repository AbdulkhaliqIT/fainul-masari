const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const app = require('../src/app');
const db = require('../src/config/db');
const { calculateRawHaversineDistanceKm, calculateHaversineDistanceKm } = require('../src/utils/geo');

describe('Geographic search with a live database and simulated providers', () => {
  let server;
  let base;
  let providersAvailable = false;
  const realFetch = global.fetch;

  before(async () => {
    global.fetch = async (url, options) => {
      const target = new URL(url);
      if (target.hostname === '127.0.0.1') return realFetch(url, options);
      if (!providersAvailable) throw new Error('Simulated provider outage');
      if (target.pathname === '/reverse') {
        return Response.json(target.hostname.startsWith('nominatim')
          ? { name: 'جامعة إب', address: { city: 'إب' } }
          : { features: [] });
      }
      return Response.json(target.hostname.startsWith('nominatim') ? [] : {
        features: [
          { geometry: { coordinates: [44.17, 13.98] }, properties: { name: 'معلم في إب' } },
          { geometry: { coordinates: [2.35, 48.85] }, properties: { name: 'نتيجة خارج اليمن' } }
        ]
      });
    };
    server = http.createServer(app);
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    base = `http://127.0.0.1:${server.address().port}/api/v1/geo`;
  });

  after(async () => {
    global.fetch = realFetch;
    await new Promise(resolve => server.close(resolve));
    await db.pool.end();
  });

  const get = async path => {
    const response = await realFetch(base + path);
    return { status: response.status, body: await response.json() };
  };

  it('validates empty coordinates and keeps reference locations searchable during an outage', async () => {
    assert.equal((await get('/reverse?lat=&lng=')).status, 400);
    const search = await get('/search?q=' + encodeURIComponent('جامعة إب'));
    assert.equal(search.status, 200);
    assert.equal(search.body.data[0].title, 'جامعة إب');
    assert.ok(search.body.data[0].location_id > 0);
    assert.deepEqual(search.body.sources, { nominatim: false, photon: false });
    assert.deepEqual((await get('/search?q=zzzzMasariNoMatch')).body.data, []);
  });

  it('recovers external addresses after an outage and excludes results outside Yemen', async () => {
    const path = '/reverse?lat=13.9895&lng=44.1704';
    const local = await get(path);
    assert.equal(local.body.source, 'locations');
    assert.equal(local.body.short_name, 'جامعة إب');
    providersAvailable = true;
    const recovered = await get(path);
    assert.equal(recovered.body.source, 'external');
    assert.equal((await get(path)).body.source, 'cache');
    const search = await get('/search?q=' + encodeURIComponent('معلم'));
    assert.equal(search.body.data.some(item => item.title === 'معلم في إب'), true);
    assert.equal(search.body.data.some(item => item.title === 'نتيجة خارج اليمن'), false);
  });

  it('preserves the pricing floor while measuring sub-50-metre tracking accurately', () => {
    const coords = [13.9782, 44.1842, 13.9783, 44.1842];
    assert.ok(calculateRawHaversineDistanceKm(...coords) < 0.05);
    assert.equal(calculateHaversineDistanceKm(...coords), 0.1);
    assert.equal(calculateRawHaversineDistanceKm(13.9782, 44.1842, 13.9782, 44.1842), 0);
  });
});
