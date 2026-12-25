import { PLACES, RENAMED } from './places.mjs';
import { noonOn } from './link.mjs';

const DAY = 86400000;
const RADIAN = Math.PI / 180;
// Sunrise is when the sun's upper edge meets the horizon, lifted a little by the air.
const HORIZON = Math.sin(-.833 * RADIAN);

const turn = degrees => ((degrees + 180) % 360 + 360) % 360 - 180;

// How far north the sun stands, and how far it runs ahead of the clock, in degrees.
function sunAt(time) {
  const days = (time - Date.UTC(2000, 0, 1, 12)) / DAY;
  const anomaly = (357.529 + .98560028 * days) * RADIAN;
  const mean = 280.459 + .98564736 * days;
  const longitude = (mean + 1.915 * Math.sin(anomaly) + .02 * Math.sin(2 * anomaly)) * RADIAN;
  const tilt = 23.439 * RADIAN;
  const ascension = Math.atan2(Math.cos(tilt) * Math.sin(longitude), Math.cos(longitude)) / RADIAN;
  return { north: Math.asin(Math.sin(tilt) * Math.sin(longitude)), ahead: turn(mean - ascension) };
}

// The moment nearest to a time when the sun stands highest.
export function noonNear(time, east) {
  for (let step = 0; step < 3; step += 1) {
    const past = turn(((time % DAY) + DAY) % DAY / DAY * 360 - 180 + east + sunAt(time).ahead);
    time -= past / 360 * DAY;
  }
  return time;
}

// The sunrise that belongs to the noon nearest a moment. Where the sun stays below the horizon,
// it is when the sun comes closest to rising; where it never sets, it is when the sun is lowest.
export function sunrise({ north, east }, near) {
  const noon = noonNear(near, east);
  const { ahead } = sunAt(noon);
  let time = noon;
  for (let step = 0; step < 6; step += 1) {
    const sun = sunAt(time);
    const cosine = (HORIZON - Math.sin(north * RADIAN) * Math.sin(sun.north)) / (Math.cos(north * RADIAN) * Math.cos(sun.north));
    if (cosine > 1) return { time: noon, sun: 'below' };
    if (cosine < -1) return { time: noon - DAY / 2, sun: 'above' };
    time = noon - (Math.acos(cosine) / RADIAN + sun.ahead - ahead) / 360 * DAY;
  }
  return { time, sun: 'rises' };
}

const places = new Map();
for (const [region, list] of Object.entries(PLACES)) {
  for (const entry of list.split(',')) {
    const [city, north, east] = entry.split(' ');
    const name = city.split('/').at(-1).replaceAll('_', ' ').replace('Sao Paulo', 'São Paulo');
    places.set(`${region}/${city}`, { name, north: north / 10, east: parseInt(east, 10) / 10, onTheWay: east.endsWith('*') });
  }
}
const renamed = new Map(RENAMED.split(',').map(pair => pair.split('=')));
const onTheWay = [...places.values()].filter(place => place.onTheWay);

// A browser knows its time zone without asking, and that is close enough for a first sunrise.
// Without a place in it, the clock alone still says how far east you are.
export function placeOf(zone, near) {
  return places.get(renamed.get(zone) ?? zone) ?? { name: null, north: 0, east: -new Date(near).getTimezoneOffset() / 4 };
}

// Your own dawn on a morning, to the minute.
export function dawnOn(morning, place) {
  const { time, sun } = sunrise(place, noonOn(morning));
  return { time: Math.round(time / 60000) * 60000, sun };
}

// Where the dawn is at this moment: over a city, or on its way from one to the next.
export function dawnNow(now) {
  let last = null;
  let next = null;
  for (const place of onTheWay) {
    const { time, sun } = sunrise(place, now);
    if (sun !== 'rises') continue;
    const ago = now - time;
    if (ago >= 0 && (!last || ago < last.ago)) last = { ago, name: place.name };
    if (ago < 0 && (!next || ago > next.ago)) next = { ago, name: place.name };
  }
  const nearest = last.ago < -next.ago ? last : next;
  return Math.abs(nearest.ago) < 6 * 60000 ? `The sun is rising in ${nearest.name} now.` : `The dawn is between ${last.name} and ${next.name} now.`;
}

// One morning lasts more than a day on Earth. Its first light falls on the islands just west of the
// date line, where clocks run 14 hours ahead, and its last on Alaska and Samoa.
export function journeyOf(morning) {
  const noon = Date.parse(`${morning}T12:00Z`);
  return { begins: sunrise(places.get('Pacific/Kiritimati'), noon - 14 * 3600000).time, ends: noon + 9 * 3600000 };
}

export const ownZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone;

// Once you have found your exact sunrise, this browser remembers its time, and never the place.
const key = id => `in-flow-dawn-${id}`;
export function ownDawn(id, morning) {
  const zone = ownZone();
  try {
    const saved = JSON.parse(localStorage.getItem(key(id)));
    if (saved?.zone === zone && Number.isFinite(saved.time)) return { time: saved.time, sun: saved.sun, name: null, exact: true };
  } catch {}
  const place = placeOf(zone, noonOn(morning));
  return { ...dawnOn(morning, place), name: place.name, exact: false };
}
export function keepDawn(id, { time, sun }) {
  try { localStorage.setItem(key(id), JSON.stringify({ zone: ownZone(), time, sun })); } catch {}
  return { time, sun, name: null, exact: true };
}
