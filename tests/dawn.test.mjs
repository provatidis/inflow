import assert from 'node:assert/strict';
import { sunrise, dawnOn, placeOf, dawnNow, journeyOf } from '../dist/sit/dawn.mjs';

// Published by the US Naval Observatory, in universal time.
const known = [
  ['Athens', 37.97, 23.72, '2026-12-25T05:39Z'],
  ['New York', 40.71, -74.01, '2027-01-01T12:20Z'],
  ['Sydney', -33.87, 151.22, '2026-12-21T18:41Z'],
  ['Quito', -.22, -78.52, '2027-03-20T11:18Z'],
  ['Reykjavik', 64.15, -21.85, '2026-12-21T11:22Z'],
  ['London', 51.5, -.13, '2027-06-21T03:43Z'],
  ['Kiritimati', 1.87, -157.33, '2026-12-24T16:29Z'],
  ['Tokyo', 35.65, 139.74, '2027-02-10T21:33Z'],
  ['Ushuaia', -54.8, -68.3, '2026-12-25T07:54Z'],
  ['Tromsø', 69.65, 18.96, '2027-05-15T23:35Z'],
];
for (const [city, north, east, expected] of known) {
  const at = Date.parse(expected);
  const { time, sun } = sunrise({ north, east }, at + 4 * 3600000);
  assert.equal(sun, 'rises', city);
  assert.ok(Math.abs(time - at) <= (north > 69 ? 180000 : 90000), `${city}: ${new Date(time).toISOString()} instead of ${expected}`);
}

const longyearbyen = { north: 78, east: 16 };
const winter = sunrise(longyearbyen, Date.UTC(2026, 11, 25, 11));
assert.equal(winter.sun, 'below');
assert.ok(Math.abs(winter.time - Date.UTC(2026, 11, 25, 10, 56)) < 120000, 'When the sun never rises, you sit when it comes closest');
const summer = sunrise(longyearbyen, Date.UTC(2027, 5, 21, 11));
assert.equal(summer.sun, 'above');
assert.ok(Math.abs(summer.time - Date.UTC(2027, 5, 20, 22, 58)) < 120000, 'When it never sets, you sit when it is lowest');

// Each morning is the one on the local calendar, wherever the browser is.
const home = process.env.TZ;
const order = [];
for (const [zone, clock] of [['Pacific/Kiritimati', '06:29'], ['Pacific/Auckland'], ['Asia/Tokyo'], ['Asia/Calcutta'], ['Europe/Athens', '07:39'], ['Atlantic/Reykjavik', '11:23'], ['America/New_York', '07:18'], ['America/Buenos_Aires'], ['Pacific/Honolulu', '07:05'], ['Pacific/Pago_Pago'], ['Asia/Urumqi'], ['Etc/GMT+5'], ['UTC', '05:57']]) {
  process.env.TZ = zone;
  const { time, sun } = dawnOn('2026-12-25', placeOf(zone, Date.UTC(2026, 11, 25)));
  const local = new Date(time);
  assert.equal(sun, 'rises', zone);
  assert.equal(local.getDate(), 25, zone);
  assert.ok(local.getHours() >= 3 && local.getHours() < 12, `${zone}: ${local}`);
  if (clock) {
    const [hours, minutes] = clock.split(':').map(Number);
    assert.ok(Math.abs(local.getHours() * 60 + local.getMinutes() - hours * 60 - minutes) <= 3, `${zone}: ${local}`);
  }
  order.push([zone, time]);
}
if (home === undefined) delete process.env.TZ; else process.env.TZ = home;
const journey = journeyOf('2026-12-25');
assert.ok(Math.abs(journey.begins - Date.parse('2026-12-24T16:29Z')) < 90000, 'A morning begins over the Pacific');
for (const [zone, time] of order) assert.ok(time >= journey.begins - 60000 && time < journey.ends, zone);
const wave = order.slice(0, 5).map(([, time]) => time);
assert.deepEqual(wave, [...wave].sort((a, b) => a - b), 'The dawn moves west');
assert.ok(order.find(([zone]) => zone === 'Pacific/Pago_Pago')[1] - wave[0] > 24 * 3600000, 'One morning takes more than a day to go around the world');

assert.equal(placeOf('Asia/Calcutta', 0).name, 'Kolkata');
assert.equal(placeOf('Europe/Kiev', 0).name, 'Kyiv');
assert.equal(placeOf('America/Buenos_Aires', 0).name, 'Buenos Aires');
assert.equal(placeOf('Etc/GMT+5', 0).name, null);
const lost = Intl.supportedValuesOf('timeZone').filter(zone => !placeOf(zone, 0).name && !/^(Etc\/|UTC$)/.test(zone));
assert.deepEqual(lost, [], 'Every time zone a browser may name has a place');

assert.equal(dawnNow(Date.parse('2026-12-25T05:39Z')), 'The sun is rising in Athens now.');
assert.equal(dawnNow(Date.parse('2026-12-24T13:50Z')), 'The dawn is between Chicago and Denver now.');
for (const day of ['2026-12-25', '2027-06-21']) {
  const seen = new Set();
  for (let minute = 0; minute < 1440; minute += 5) {
    const text = dawnNow(Date.parse(`${day}T00:00Z`) + minute * 60000);
    assert.match(text, /^The (sun is rising in|dawn is between) \p{L}/u);
    if (!process.env.QUIET && minute % 120 === 0) console.log(day.slice(5), String(minute / 60).padStart(2, '0') + ':00', text);
    seen.add(text);
  }
  assert.ok(seen.size > 60);
}
console.log('Passed: sunrises to the minute, polar night and midnight sun, one morning around the world, every time zone, and the cities on the way.');
