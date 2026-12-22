const { it } = require('node:test');
const assert = require('node:assert/strict');
const db = require('../src/config/db');

it('persists proximity notifications once across concurrent updates and module reloads', async () => {
  const event = 'driver_near_dropoff';
  const { rows: [ride] } = await db.query(`
    SELECT r.*, rq.dropoff_latitude, rq.dropoff_longitude,
      rq.pickup_latitude, rq.pickup_longitude
    FROM rides r JOIN ride_requests rq USING (request_id)
    WHERE r.ride_id = 2`);
  const { rows: [initial] } = await db.query(
    'SELECT COALESCE(MAX(notification_id), 0) AS max_id FROM notifications');
  const count = async () => Number((await db.query(`
    SELECT count(*) FROM notifications
    WHERE ride_id = $1 AND data->>'event' = $2 AND notification_id > $3`,
  [ride.ride_id, event, initial.max_id])).rows[0].count);
  const servicePath = require.resolve('../src/services/proximity.service');
  const lat = Number(ride.dropoff_latitude);
  const lng = Number(ride.dropoff_longitude);
  try {
    const { evaluateRideProximity } = require(servicePath);
    const distant = await evaluateRideProximity(null, ride, lat + 0.003, lng);
    assert.ok(distant.distance_meters > 200);
    assert.equal(await count(), 0);
    await Promise.all([
      evaluateRideProximity(null, ride, lat + 0.001, lng),
      evaluateRideProximity(null, ride, lat + 0.001, lng)
    ]);
    assert.equal(await count(), 2);
    delete require.cache[servicePath];
    const reloaded = await require(servicePath).evaluateRideProximity(null, ride, lat + 0.0001, lng);
    assert.ok(reloaded.distance_meters < 50);
    assert.equal(await count(), 2);
  } finally {
    await db.query(`DELETE FROM notifications
      WHERE ride_id = $1 AND data->>'event' = $2 AND notification_id > $3`,
    [ride.ride_id, event, initial.max_id]);
    await db.pool.end();
  }
});
