import { piecesOf, othersIn } from '../sea/lines.mjs';
import { css, lightAt, moonlight } from './hours.mjs';
import { share } from './measure.mjs';

const TAU = Math.PI * 2;
// The same scattered numbers every time, so that light and stars keep their places.
const scatter = (i, by) => Math.abs(Math.sin(i * by + by / 37) * 43758.5) % 1;

// The sky, the sun or the moon, and their light on the water. The light lies there as light and
// never as strokes, because every line on this water is a person.
export function drawSky(g, { width, height, horizon, near }, { colours, hour, moon, south = false }, time, quiet = 1) {
  const { high, low, water, light } = colours;
  let paint = g.createLinearGradient(0, 0, 0, horizon);
  paint.addColorStop(0, css(high));
  paint.addColorStop(1, css(low));
  g.fillStyle = paint;
  g.fillRect(0, 0, width, horizon + 1);

  const { day, x, y, radius } = lightPlace({ width, horizon }, hour);
  g.save();
  g.beginPath();
  g.rect(0, 0, width, horizon);
  g.clip();
  g.fillStyle = css(light);
  if (day) {
    g.beginPath();
    g.arc(x, y, radius, 0, TAU);
    g.fill();
  } else {
    const deep = Math.min(1, Math.max(0, (hour > 12 ? hour - 19.4 : 5 - hour) / 1.6));
    for (let i = 1; i < 46 && deep; i += 1) {
      g.globalAlpha = deep * (.16 + .4 * scatter(i, 91.7)) * (.8 + .2 * Math.sin(time * (.3 + scatter(i, 17.3)) + i));
      g.beginPath();
      g.arc(scatter(i, 127.1) * width, scatter(i, 311.7) ** 1.3 * horizon * .92, .5 + .7 * scatter(i, 53.9), 0, TAU);
      g.fill();
    }
    drawMoon(g, x, y, radius, moon, south, css(high));
  }
  g.restore();

  paint = g.createLinearGradient(0, horizon, 0, height);
  paint.addColorStop(0, css(water.map((value, i) => value + (low[i] - value) * .14)));
  paint.addColorStop(.3, css(water));
  g.fillStyle = paint;
  g.fillRect(0, horizon, width, height - horizon);

  // Many glints near the horizon, fewer and wider apart as they come closer.
  g.fillStyle = css(light);
  const strength = quiet * (day ? 1 : .25 + .75 * moonlight(moon));
  for (let i = 0; i < 110; i += 1) {
    const aside = scatter(i, 311.7);
    const down = scatter(i, 127.1) ** 1.7;
    g.globalAlpha = (1 - down) ** 1.1 * (.18 + .67 * (.5 + .5 * Math.sin(time * (.7 + aside) + i * 2.4))) * strength;
    g.beginPath();
    g.arc(x + (aside * 2 - 1) * radius * (.42 + down * 1.35), horizon + 4 + down * (near - horizon) * .86, .8 + down * 1.7, 0, TAU);
    g.fill();
  }
  g.globalAlpha = 1;
}

export function lightPlace({ width, horizon }, hour) {
  const { day, way } = lightAt(hour);
  const radius = Math.min(46, width * .085) * (day ? 1 : .62);
  return { day, radius, x: width * (.14 + .72 * way), y: horizon - Math.sin(way * Math.PI) * horizon * .34 + radius * .25 };
}

// Tonight's own moon. The part without sunlight is only just there.
function drawMoon(g, x, y, radius, age, south, sky) {
  g.save();
  g.translate(x, y);
  if ((age > .5) !== south) g.scale(-1, 1);
  g.globalAlpha = 1;
  const light = g.fillStyle;
  g.fillStyle = sky;
  g.beginPath();
  g.arc(0, 0, radius, 0, TAU);
  g.fill();
  g.fillStyle = light;
  g.globalAlpha = .13;
  g.fill();
  g.globalAlpha = 1;
  const edge = Math.cos(age * TAU);
  g.beginPath();
  g.arc(0, 0, radius, -Math.PI / 2, Math.PI / 2);
  g.ellipse(0, 0, Math.abs(edge) * radius, radius, 0, Math.PI / 2, -Math.PI / 2, edge > 0);
  g.fill();
  g.restore();
}

// One line on the water. `rough` is how unsettled it is, and `pieces` where it is broken.
export function drawLine(g, { from, to, y, size = 1, rough = 0, tall = 1, time, seed = 0, colour, width, pieces = [{ from: 0, to: 1 }] }) {
  const length = to - from;
  const soft = 26 * size;
  const step = Math.max(2.5, 3 * size);
  g.strokeStyle = colour;
  g.lineCap = g.lineJoin = 'round';
  for (const piece of pieces) {
    const last = from + length * piece.to - (piece.closes ? 5 * size : 0);
    const first = from + length * piece.from + (piece.opens ? 5 * size : 0);
    if (last <= first) continue;
    g.beginPath();
    for (let x = first; ; x = Math.min(x + step, last)) {
      const u = (x - from) / size;
      const end = Math.min(1, (x - from) / soft, (to - x) / soft);
      const slow = Math.sin(u / 33 - time * .7 + seed);
      const quick = Math.sin(u / 9 + time * 1.3 + seed * 3) * .6 + Math.sin(u / 5.3 - time * 1.7 + seed) * .4;
      g.lineTo(x, y + size * end * end * (3 - 2 * end) * (slow * 6 * tall + quick * rough * 9));
      if (x >= last) break;
    }
    g.lineWidth = width * (piece.beyond ? .55 : 1);
    g.stroke();
  }
}

// Where a line from the past lies. The latest is nearest and the older ones recede towards the
// horizon in the order they came, so time away leaves no gap. From left to right is the day.
export function placeInSea(line, index, { width, horizon, near, edge }) {
  const nearness = 1 / (1 + index * .14);
  const size = .3 + .7 * nearness;
  const full = width - edge * 2;
  const length = Math.max(12 * size, Math.min(1, share(line.seconds / 60)) * full * .86 * size);
  const middle = new Date(line.startsAt + line.seconds * 500);
  const day = ((middle.getHours() + middle.getMinutes() / 60 + 20) % 24) / 24;
  return {
    nearness, size, length,
    left: edge + (full - length) * day,
    y: horizon + 9 + (near - horizon - 9) * nearness,
    // Far out the lines crowd together, so the oldest dissolve into the horizon.
    clear: Math.min(1, (near - horizon) * .14 * nearness ** 2 / 1.2) ** .5,
  };
}

export function drawSea(g, area, lines, { light, time, strength = 1, chosen = null, newest = 1 }) {
  for (let index = lines.length - 1; index >= 0; index -= 1) {
    const line = lines[index];
    const { nearness, size, length, left, y, clear } = placeInSea(line, index, area);
    const alpha = strength * clear * (.45 + .55 * nearness) * (chosen ? (chosen === line ? 1.6 : .3) : 1) * (index ? 1 : newest);
    if (alpha < .012) continue;
    const seed = line.startsAt / 1000 % 97;
    const stroke = { size, time: time * .7, tall: line.felt ? Math.min(1.8, Math.max(.5, line.felt / line.seconds)) ** .7 : 1, rough: .12 };
    // Those who sat with you lie close beside your line.
    for (let other = 0; other < Math.min(6, othersIn(line)); other += 1) {
      const side = other % 2 ? -1 : 1;
      const away = (Math.floor(other / 2) + 1) * 9 * size * side;
      drawLine(g, { ...stroke, from: left + length * .04, to: left + length * .96, y: y + away, seed: seed + other + 1, colour: css(light, Math.min(1, alpha * .42)), width: .6 + 1.1 * size });
    }
    drawLine(g, { ...stroke, from: left, to: left + length, y, seed, colour: css(light, Math.min(1, alpha)), width: .8 + 2.4 * size, pieces: piecesOf(line) });
  }
}

// The line nearest to a touch, if there is one close by.
export function lineAt(x, y, area, lines) {
  let nearest = null;
  let least = 34;
  lines.forEach((line, index) => {
    const place = placeInSea(line, index, area);
    const distance = Math.abs(y - place.y) + Math.max(0, place.left - x, x - place.left - place.length) * .5;
    if (distance < least) { least = distance; nearest = line; }
  });
  return nearest;
}

export function drawNote(g, text, x, y, width, colour) {
  g.font = '16px Commissioner, sans-serif';
  g.fillStyle = colour;
  g.textBaseline = 'middle';
  const wide = g.measureText(text).width;
  const fits = x + 12 + wide < width - 10;
  g.fillText(text, fits ? x + 12 : width - wide - 12, fits ? y : y - 20);
}
