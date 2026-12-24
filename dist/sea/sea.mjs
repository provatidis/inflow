import { $, write, dayText, savePicture } from '../sit/page.mjs';
import { readLines, placeOf, piecesOf, othersIn, partOfDay, describe } from './lines.mjs';

const KEY = 'in-flow-sea';
const TAU = Math.PI * 2;
const stored = () => { try { return localStorage.getItem(KEY); } catch { return null; } };
let lines = readLines(stored());
let chosen = null;
let releasing = null;

// Drawing

// How far each line has come forward, and how far the others have stepped back for it.
const forward = new Map();
let aside = 0;
function turn(elapsed) {
  const ease = stillness.matches ? 1 : 1 - Math.exp(-elapsed / .22);
  aside += ((chosen ? 1 : 0) - aside) * ease;
  if (chosen && !forward.has(chosen)) forward.set(chosen, 0);
  for (const [line, near] of forward) {
    const now = near + ((line === chosen ? 1 : 0) - near) * ease;
    if (now < .01 && line !== chosen) forward.delete(line); else forward.set(line, now);
  }
}

function drawSea(context, area, { time, accent, unit = 1, resting = false }) {
  context.strokeStyle = accent;
  context.lineCap = 'round';
  context.lineJoin = 'round';
  // From the horizon towards the shore, so that nearer lines lie over farther ones.
  for (let index = lines.length - 1; index >= 0; index -= 1) {
    const line = lines[index];
    const place = placeOf(line, index, { width: area.width / unit, height: area.height / unit });
    const { nearness, scale, clear } = place;
    const seed = line.startsAt / 1000 % 97;
    const near = resting ? 0 : forward.get(line) ?? 0;
    const calm = clear * (1 - .55 * (resting ? 0 : aside));
    const strength = (.26 + .7 * nearness) * (calm + (1.6 - calm) * near);
    if (strength < .012) continue;
    const width = (.9 + 2.5 * nearness) * (1 + .4 * near);
    const step = (scale > .5 ? 4 : 3) / unit;

    const trace = (from, to, drift = 0, push = 0) => {
      const end = place.left + place.length * to + push;
      context.beginPath();
      for (let x = place.left + place.length * from + push, first = true; ; x = Math.min(end, x + step), first = false) {
        const u = x / scale;
        const height = Math.sin(u * TAU / 76 + seed + time * .5) * .75 + Math.sin(u * TAU / 43 - time * .36 + seed * 2) * .25;
        const y = place.y + drift + height * place.tall * 6.5 * scale;
        if (first) context.moveTo(x * unit, y * unit); else context.lineTo(x * unit, y * unit);
        if (x >= end) break;
      }
      context.stroke();
    };

    // Those who sat with you lie close beside your line.
    context.lineWidth = Math.max(.6, width * .4) * unit;
    context.globalAlpha = Math.min(1, strength * .42);
    for (let other = 0; other < Math.min(6, othersIn(line)); other += 1) {
      const side = other % 2 ? -1 : 1;
      trace(.03, .97, side * (Math.floor(other / 2) + 1) * 6 * scale, side * (other + 1) * 2 * scale);
    }
    const gap = 5 * scale / place.length;
    for (const piece of piecesOf(line)) {
      context.lineWidth = width * (piece.beyond ? .6 : 1) * unit;
      context.globalAlpha = Math.min(1, strength * (piece.beyond ? .6 : 1));
      const from = piece.from + (piece.opens ? gap : 0);
      const to = piece.to - (piece.closes ? gap : 0);
      if (to > from) trace(from, to);
    }
  }
  context.globalAlpha = 1;
}

const canvas = $('lines');
const paint = canvas.getContext('2d');
const stillness = matchMedia('(prefers-reduced-motion: reduce)');
let size = { width: 0, height: 0 };
let last = -Infinity;
let drawnAt = 0;

function draw(now = 0) {
  if (!size.width || !size.height) return;
  turn(Math.min(.1, Math.max(0, now - drawnAt) / 1000));
  drawnAt = now;
  paint.clearRect(0, 0, size.width, size.height);
  drawSea(paint, size, { time: stillness.matches ? 0 : now / 1000, accent: getComputedStyle(document.documentElement).getPropertyValue('--accent').trim() });
}
function flow(now) {
  if (now - last >= 30) { last = now; draw(now); }
  if (!stillness.matches && lines.length) requestAnimationFrame(flow);
}
new ResizeObserver(([{ contentRect }]) => {
  const density = Math.min(2, devicePixelRatio || 1);
  size = { width: contentRect.width, height: contentRect.height };
  canvas.width = Math.round(size.width * density);
  canvas.height = Math.round(size.height * density);
  paint.setTransform(density, 0, 0, density, 0, 0);
  draw(performance.now());
}).observe($('water'));

// Remembering

function render() {
  const empty = !lines.length;
  $('water').hidden = $('controls').hidden = empty;
  $('begin').hidden = !empty;
  write('detail', empty ? 'Still water, for now. Every session you finish leaves a line.' : 'Every session leaves a line. The nearest is the latest.');
  const index = lines.indexOf(chosen);
  write('when', chosen ? `${dayText(chosen.startsAt)}, ${partOfDay(chosen.startsAt)}` : '');
  write('what', chosen ? describe(chosen) : 'Tap a line to remember it.');
  $('earlier').disabled = index === lines.length - 1;
  $('later').disabled = index <= 0;
  $('release').hidden = !chosen;
  $('question').hidden = !releasing;
  $('steps').hidden = $('whole').hidden = Boolean(releasing);
  if (stillness.matches) draw();
}
function choose(line) {
  if (releasing) return;
  chosen = line ?? null;
  render();
}
canvas.addEventListener('click', ({ offsetX, offsetY }) => {
  let nearest = null;
  let least = 34;
  lines.forEach((line, index) => {
    const { left, length, y } = placeOf(line, index, size);
    const distance = Math.abs(offsetY - y) + Math.max(0, left - offsetX, offsetX - left - length) * .5;
    if (distance < least) { least = distance; nearest = line; }
  });
  choose(nearest);
});
$('earlier').addEventListener('click', () => choose(lines[lines.indexOf(chosen) + 1]));
$('later').addEventListener('click', () => choose(lines[lines.indexOf(chosen) - 1]));

// Letting go

function ask(which, question, button) {
  releasing = which;
  write('question-title', question);
  render();
  $('keep').onclick = () => { releasing = null; render(); button.focus(); };
  $('keep').focus();
}
$('release').addEventListener('click', () => ask([chosen], 'Let this line go?', $('release')));
$('release-all').addEventListener('click', () => ask(lines, 'Let every line go?', $('release-all')));
$('question').addEventListener('keydown', event => { if (event.key === 'Escape') $('keep').click(); });
$('confirm').addEventListener('click', () => {
  // Read again first, since another page may have added a line in the meantime.
  const gone = one => releasing.some(line => line.startsAt === one.startsAt && line.id === one.id);
  const left = readLines(stored()).filter(one => !gone(one)).reverse();
  try {
    if (left.length) localStorage.setItem(KEY, JSON.stringify(left)); else localStorage.removeItem(KEY);
  } catch {}
  lines = readLines(stored());
  chosen = releasing = null;
  render();
  $('heading').focus();
});

$('save-picture').addEventListener('click', () => {
  const card = document.createElement('canvas');
  card.width = 2400;
  card.height = 3000;
  const context = card.getContext('2d');
  context.fillStyle = '#0c1120';
  context.fillRect(0, 0, card.width, card.height);
  context.save();
  const area = { width: 2160, height: 2300 };
  const unit = 4;
  // A young sea has open water above it, so it is raised towards the middle of the picture.
  const farthest = placeOf(lines.at(-1), lines.length - 1, { width: area.width / unit, height: area.height / unit });
  context.translate(120, 200 - (farthest.y * unit - area.height * .14) / 2);
  drawSea(context, area, { time: 0, accent: '#a6b6ff', unit, resting: true });
  context.restore();
  context.textAlign = 'center';
  context.fillStyle = '#eaf0ff';
  context.font = '92px Arial, Helvetica, sans-serif';
  context.fillText('My sea', 1200, 2705);
  context.fillStyle = '#a4aec6';
  context.font = '58px Arial, Helvetica, sans-serif';
  context.fillText(dayText(Date.now()), 1200, 2810);
  savePicture(card, Date.now());
  render();
});

addEventListener('storage', event => {
  if ((event.key !== KEY && event.key !== null) || releasing) return;
  const wasEmpty = !lines.length;
  lines = readLines(stored());
  chosen = null;
  render();
  if (wasEmpty) requestAnimationFrame(flow);
});
render();
requestAnimationFrame(flow);
