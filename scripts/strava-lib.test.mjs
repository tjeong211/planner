import { test } from 'node:test';
import assert from 'node:assert/strict';
import { toRun, cellKey, placeName, isRun } from './strava-lib.mjs';

const A = { id: 123, name: '아침 런', sport_type: 'Run', type: 'Run', start_date_local: '2026-12-20T06:31:00Z',
  distance: 5012.3, moving_time: 1620, elapsed_time: 1700, total_elevation_gain: 21.4,
  average_heartrate: 151.2, max_heartrate: 172, average_cadence: 83.5, start_latlng: [33.89, -118.22], map: { summary_polyline: 'abc' } };

test('toRun maps fields, local date/time, no coordinates', () => {
  const r = toRun(A, null, '컴턴');
  assert.equal(r.id, '123'); assert.equal(r.date, '2026-12-20'); assert.equal(r.start, '06:31');
  assert.equal(r.dist, 5012); assert.equal(r.moving, 1620); assert.equal(r.sport, 'Run');
  assert.equal(r.place, '컴턴'); assert.equal(r.hr, 151); assert.equal(r.cad, 167);
  assert.equal(r.url, 'https://www.strava.com/activities/123');
  assert.ok(!('start_latlng' in r) && !('map' in r) && !JSON.stringify(r).includes('33.89'));
});
test('best efforts mapped to 5K/10K/Half seconds', () => {
  const d = { best_efforts: [{ name: '5k', elapsed_time: 1500 }, { name: '10k', elapsed_time: 3200 }, { name: 'Half-Marathon', elapsed_time: 7300 }, { name: '1 mile', elapsed_time: 420 }] };
  assert.deepEqual(toRun(A, d, '').best, { '5K': 1500, '10K': 3200, Half: 7300 });
  assert.deepEqual(toRun(A, null, '').best, {});
});
test('treadmill / no latlng', () => {
  assert.equal(cellKey(null), null); assert.equal(cellKey([]), null);
  assert.equal(cellKey([33.894, -118.226]), '33.89_-118.23');
});
test('placeName prefers neighbourhood > suburb > city', () => {
  assert.equal(placeName({ address: { neighbourhood: 'A', suburb: 'B', city: 'C' } }), 'A, C');
  assert.equal(placeName({ address: { suburb: 'B', city: 'C' } }), 'B, C');
  assert.equal(placeName({ address: { city: 'C' } }), 'C');
  assert.equal(placeName({}), '');
});
test('isRun', () => { assert.ok(isRun({ sport_type: 'TrailRun' })); assert.ok(isRun({ type: 'VirtualRun' })); assert.ok(!isRun({ sport_type: 'Ride' })); });
