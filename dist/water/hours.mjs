import { noonNear, sunrise, placeOf, ownZone } from '../sit/dawn.mjs';

const HOUR = 3600000;

// The colours of a day in which the sun rises at 6 and sets at 18.6: the sky above, the sky at the
// horizon, the water, deep water, and the light. The light is also the colour of every line.
const DAY = [
  [0, '#0a1420', '#14343d', '#0c2a31', '#05151a', '#dfe9df'],
  [4.8, '#0d1a29', '#1d3f49', '#0f3038', '#06181e', '#e4eae0'],
  [5.6, '#3d5069', '#a98e8f', '#2a4756', '#0f2430', '#f3e8d8'],
  [5.9, '#94a6bc', '#e3b9a6', '#3d596b', '#172e3b', '#fbe7d3'],
  [6.4, '#a9b9cc', '#f7cdb4', '#4a6478', '#1c3543', '#ffe6cf'],
  [8.2, '#a3cfe0', '#eef0dc', '#1f5f70', '#0f3f4d', '#fff8ea'],
  [12.5, '#74bfd9', '#ddf1f1', '#0e6b7e', '#07424f', '#ffffff'],
  [16, '#93c1d6', '#f3ead0', '#1f6273', '#0c3a47', '#fff3dc'],
  [18, '#4d5583', '#f2a279', '#3b4c69', '#18263d', '#ffd9b3'],
  [19.6, '#1d2f52', '#7e6f8c', '#223a53', '#0c1b2b', '#f2e3da'],
  [21.5, '#0b1623', '#17363f', '#0d2b33', '#05161b', '#e1e9df'],
  [24, '#0a1420', '#14343d', '#0c2a31', '#05151a', '#dfe9df'],
];
const RISES = 6;
const SETS = 18.6;
const NOON = (RISES + SETS) / 2;
const HALF = (SETS - RISES) / 2;

const parts = hex => [1, 3, 5].map(at => parseInt(hex.slice(at, at + 2), 16));
export const css = (colour, alpha = 1) => `rgba(${colour.map(Math.round).join()},${alpha})`;
export function brightness(colour) {
  const [red, green, blue] = colour.map(value => (value / 255 <= .04045 ? value / 3294.6 : ((value / 255 + .055) / 1.055) ** 2.4));
  return .2126 * red + .7152 * green + .0722 * blue;
}

export function coloursAt(hour) {
  const next = DAY.findIndex(([from]) => from > hour);
  const after = DAY[next < 0 ? DAY.length - 1 : Math.max(1, next)];
  const before = DAY[DAY.indexOf(after) - 1];
  const share = Math.min(1, (hour - before[0]) / (after[0] - before[0]));
  const [high, low, water, deep, light] = [1, 2, 3, 4, 5].map(i => {
    const to = parts(after[i]);
    return parts(before[i]).map((value, j) => value + (to[j] - value) * share);
  });
  // Words on the sky are dark by day and light by night.
  return { high, low, water, deep, light, over: brightness(high) > .19 ? [4, 22, 26] : [246, 250, 247] };
}

// Where the sun or the moon stands, from 0 where it rises to 1 where it sets.
export function lightAt(hour) {
  const day = hour >= RISES && hour < SETS;
  return { day, way: day ? (hour - RISES) / (SETS - RISES) : ((hour + 24 - SETS) % 24) / (24 - SETS + RISES) };
}

// The hour of the sky above a place. Its day is as long as the real one in this season, and dusk
// takes its own time however long the night.
export function skyHour(now, place) {
  const from = (now - noonNear(now, place.east)) / HOUR;
  const past = Math.abs(from);
  const side = from < 0 ? -1 : 1;
  const { time, sun } = sunrise(place, now);
  // Where the sun never sets it sinks low and climbs again, and where it never rises there is a
  // long blue dusk.
  if (sun === 'above') return NOON - Math.min(1, past / 12) * (HALF - .5);
  if (sun === 'below') return RISES - .6 - Math.min(1, past / 12) * 3;
  const half = Math.abs(noonNear(now, place.east) - time) / HOUR;
  if (past < half) return NOON + from / half * HALF;
  const night = Math.max(.1, 12 - half);
  const dusk = Math.min(1.6, night * .7);
  const dark = Math.min(night, past - half);
  const [first, rest] = side > 0 ? [2.9, 2.5] : [1.2, 4.8];
  const gone = dark < dusk ? dark / dusk * first : first + (dark - dusk) / Math.max(.1, night - dusk) * rest;
  return side > 0 ? Math.min(23.999, SETS + gone) : Math.max(0, RISES - .001 - gone);
}

// Known from the time zone alone, so nobody is ever asked where they are.
export const ownPlace = now => placeOf(ownZone(), now);

// The moon's age, from 0 when it is new, through .5 when it is full, to 1.
const MONTH = 29.530588853 * 24 * HOUR;
export const moonAge = now => ((now - Date.UTC(2000, 0, 6, 18, 14)) / MONTH % 1 + 1) % 1;
export const moonlight = age => (1 - Math.cos(age * Math.PI * 2)) / 2;
