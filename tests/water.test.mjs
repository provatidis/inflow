import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { coloursAt, brightness, skyHour, moonAge, moonlight } from '../dist/water/hours.mjs';
import { OPEN, STEPS, stepOf, share, neat, drawnLength, drawnFelt, lengthText, spanOf, reach, feltText, memoryOf, whenText } from '../dist/water/measure.mjs';
import { placeInSea, lineAt } from '../dist/water/scene.mjs';
import { sunrise, noonNear, placeOf } from '../dist/sit/dawn.mjs';

const MINUTE = 60000;
const DAY = 1440 * MINUTE;

// Every word can be read at every minute of the day, on the water and on the sky.
const contrast = (a, b) => { const [low, high] = [brightness(a), brightness(b)].sort((x, y) => x - y); return (high + .05) / (low + .05); };
const parts = hex => [1, 3, 5].map(at => parseInt(hex.slice(at, at + 2), 16));
const css = readFileSync(new URL('../dist/water/water.css', import.meta.url), 'utf8');
const [ink, soft] = ['ink', 'soft'].map(name => parts(css.match(new RegExp(`--${name}: (#\\w{6})`))[1]));
for (let hour = 0; hour < 24; hour += 1 / 60) {
  const { high, water, deep, light, over } = coloursAt(hour);
  assert.ok(contrast(ink, water) >= 4.5 && contrast(soft, water) >= 4.5, `Words on the water at ${hour}`);
  assert.ok(contrast(deep, light) >= 7, `The button at ${hour}`);
  assert.ok(contrast(light, water) >= 4.5, `The line at ${hour}`);
  assert.ok(contrast(over, high) >= 4, `The name on the sky at ${hour}: ${contrast(over, high)}`);
}

// The sun on the page rises and sets with the real one, in every season, and never jumps.
for (const zone of ['Europe/Athens', 'America/New_York', 'Asia/Tokyo', 'Pacific/Auckland', 'America/Sao_Paulo', 'Europe/Oslo', 'Arctic/Longyearbyen', 'Nowhere/Known']) {
  const place = placeOf(zone, Date.UTC(2026, 0, 1));
  for (let month = 0; month < 12; month += 1) {
    const start = Date.UTC(2026, month, 21);
    const { time, sun } = sunrise(place, start + DAY / 2);
    if (sun === 'rises') {
      const noon = noonNear(time + 3 * 60 * MINUTE, place.east);
      assert.ok(Math.abs(skyHour(time, place) - 6) < .1, `${zone} ${month} rises ${skyHour(time, place)}`);
      assert.ok(Math.abs(skyHour(noon, place) - 12.3) < .1, `${zone} ${month} noon`);
      assert.ok(Math.abs(skyHour(noon * 2 - time, place) - 18.6) < .1, `${zone} ${month} sets`);
    }
    let before = null;
    for (let at = start; at < start + DAY; at += 5 * MINUTE) {
      const hour = skyHour(at, place);
      assert.ok(hour >= 0 && hour < 24, `${zone} ${hour}`);
      if (before !== null) { const step = Math.abs(hour - before); assert.ok(Math.min(step, 24 - step) < .75, `${zone} ${month} jumps from ${before} to ${hour}`); }
      before = hour;
    }
  }
}

// The moon is the one outside.
assert.ok(moonlight(moonAge(Date.UTC(2026, 11, 24, 1, 28))) > .98, 'Full on 24 December 2026');
assert.ok(moonlight(moonAge(Date.UTC(2026, 7, 12, 17, 37))) < .02, 'New for the eclipse of 12 August 2026');

// Half the line is half the time, wherever it is drawn.
for (const minutes of [10, 20, 30]) assert.ok(Math.abs(share(minutes * 2) - share(minutes) * 2) < 1e-9);
for (const minutes of STEPS.filter(step => step <= 60)) assert.equal(drawnLength(share(minutes)), minutes === 1 ? 2 : minutes);
assert.equal(drawnLength(-.2), 1);
assert.equal(drawnLength(1), 60);
assert.equal(drawnLength(1.03), OPEN);
assert.ok(STEPS.every((step, i) => stepOf(step) === i) && stepOf(37) === STEPS.indexOf(40));
assert.deepEqual([1, 25, 60, 75, 120, 205, OPEN].map(lengthText), ['1 minute', '25 minutes', '1 hour', '1 hour 15', '2 hours', '3 hours 25 minutes', 'As long as you like']);

// Afterwards there is room to answer longer than it was, and any length can be answered truthfully.
for (let real = 1; real <= 1440; real += 1) {
  assert.ok(reach(real, real) < .75, `${real} has room beside it`);
  assert.equal(feltText(drawnFelt(reach(neat(real), real), real), real), 'You and the clock kept the same time.');
}
assert.equal(drawnFelt(-1, 20), 1);
assert.equal(drawnFelt(2, 20), spanOf(20));
assert.equal(feltText(8, 10), 'It felt like 8. The rest slipped by unnoticed.');
assert.equal(feltText(90, 60), 'It felt like 1 hour 30. It held more than the clock could count.');

// What a line remembers.
const now = new Date(2026, 11, 25, 12).getTime();
const at = (day, hour, year = 2026) => new Date(year, 11, day, hour).getTime();
assert.equal(whenText(at(25, 7), now), 'Today in the morning');
assert.equal(whenText(at(24, 23), now), 'Yesterday at night');
assert.equal(whenText(at(3, 18), now), '3 December in the evening');
assert.equal(whenText(at(3, 14, 2025), now), '3 December 2025 in the afternoon');
assert.deepEqual(memoryOf({ startsAt: at(25, 7), seconds: 600, rests: [300], felt: 420 }, now), ['10 minutes', 'Today in the morning, with a pause. It felt like 7 minutes.']);
assert.deepEqual(memoryOf({ startsAt: at(24, 19), seconds: 1200, id: 'x', people: [[0], [1], [2]], name: 'Maria' }, now), ['20 minutes', 'Yesterday in the evening, together with two others, for Maria.']);
assert.deepEqual(memoryOf({ startsAt: at(25, 7), seconds: 5400 }, now), ['1 hour 30 minutes', 'Today in the morning.']);

// Every line lies on the water, and a touch finds the one it means.
for (const area of [{ width: 390, horizon: 156, near: 490, edge: 24 }, { width: 844, horizon: 78, near: 250, edge: 62 }]) {
  const lines = Array.from({ length: 1000 }, (_, i) => ({ startsAt: now - i * 7.3 * 3600000, seconds: 60 + i * 97 % 9000 }));
  lines.forEach((line, i) => {
    const { left, length, y } = placeInSea(line, i, area);
    assert.ok(left >= area.edge - .1 && left + length <= area.width - area.edge + .1 && y > area.horizon && y <= area.near);
  });
  for (const i of [0, 1, 2, 3]) { const { left, length, y } = placeInSea(lines[i], i, area); assert.equal(lineAt(left + length / 2, y, area, lines), lines[i]); }
  assert.equal(lineAt(area.width / 2, -200, area, lines), null);
}

// Without the internet everything the page needs has to be there, so the list may not fall behind.
const base = new URL('../dist/water/', import.meta.url);
const read = path => readFileSync(new URL(path, base), 'utf8');
const needed = new Set(['./']);
const follow = path => {
  if (needed.has(path)) return;
  needed.add(path);
  for (const [, to] of read(path).matchAll(/from '([^']+)'/g)) follow(new URL(to, new URL(path, 'http://x/water/')).pathname.replace('/water/', '').replace(/^\//, '../'));
};
const html = read('index.html');
follow('water.mjs');
for (const [, path] of html.matchAll(/(?:href|src)="([\w.-]+)"/g)) needed.add(path);
for (const [, path] of css.matchAll(/url\(([^)]+)\)/g)) needed.add(path);
for (const { src } of JSON.parse(read('manifest.webmanifest')).icons) needed.add(src);
const kept = [...read('sw.js').match(/FILES = \[([\s\S]*?)\]/)[1].matchAll(/'([^']+)'/g)].map(([, path]) => path);
assert.deepEqual([...kept].sort(), [...needed].sort());
for (const path of kept) assert.ok(existsSync(new URL(path, base)), path);

// The page asks nobody else for anything, and finds every part of itself.
for (const path of kept.filter(name => /\.(mjs|css)$/.test(name) && !name.startsWith('../')).concat('index.html', 'sw.js')) assert.ok(!/https?:\/\/(?!www\.w3\.org)/.test(read(path)), `${path} reaches outside`);
const ids = new Set([...html.matchAll(/ id="(\w+)"/g)].map(([, id]) => id));
for (const [, id] of read('water.mjs').matchAll(/\$\('(\w+)'\)/g)) assert.ok(ids.has(id), `#${id}`);

console.log('Water checks passed.');
