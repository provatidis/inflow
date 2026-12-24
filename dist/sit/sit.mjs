import { MAX_PEOPLE, GAP, voice, voices, spread, createRoom, strike } from './bell.mjs';

const $ = id => document.getElementById(id);
const TAU = Math.PI * 2;
const ARRIVAL_GAP = 70;

let people = 1;
let gap = GAP;

// Sound

let audioContext = null;
let room = null;
let bell = null;
const greetings = new Map();

async function readyAudio() {
  try {
    const Audio = window.AudioContext || window.webkitAudioContext;
    if (!Audio) return false;
    audioContext ??= new Audio();
    room ??= createRoom(audioContext, audioContext.destination);
    await audioContext.resume();
    return audioContext.state === 'running';
  } catch { return false; }
}

// A soft touch of someone's tone as their line reaches the water.
async function greet(index, arrivesAt) {
  if (!await readyAudio()) return;
  const wait = (arrivesAt - performance.now()) / 1000;
  if (lines[index].arrivesAt !== arrivesAt || wait < -.6) return;
  const tone = voice(index);
  const soft = { ...tone, level: .035 + tone.level * .05, ring: Math.min(2.4, tone.ring) };
  greetings.set(index, strike(audioContext, room, [soft], audioContext.currentTime + Math.max(0, wait), .03));
}

// Water

// You are the middle line. Others arrive around you, above and below in turn.
const lines = Array.from({ length: MAX_PEOPLE }, (_, index) => {
  const { frequency, ring } = voice(index);
  return {
    place: Math.ceil(index / 2) * (index % 2 ? -1 : 1),
    seed: (index * 2.399) % TAU,
    waves: Math.round(7 + 3 * Math.log2(frequency / 264)),
    ring,
    delay: 0,
    arrivesAt: index === 0 ? 0 : Infinity,
    arrived: index === 0,
    presence: 0,
    stir: index === 0 ? 1 : 0,
  };
});
const pool = { spacing: 40, centre: 0, half: 1, width: 0 };
const canvas = $('lines');
const paint = canvas.getContext('2d');
const stillness = matchMedia('(prefers-reduced-motion: reduce)');
const systemTheme = matchMedia('(prefers-color-scheme: dark)');
let size = { width: 0, height: 0 };
let accent = '';
let nextArrival = 0;
let rungAt = -Infinity;
let lastFrame = performance.now();

function readColour() { accent = getComputedStyle(document.documentElement).getPropertyValue('--accent').trim(); }
systemTheme.addEventListener('change', () => {
  let saved;
  try { saved = localStorage.getItem('next-thirty-theme'); } catch {}
  if (saved !== 'light' && saved !== 'dark') document.documentElement.dataset.theme = systemTheme.matches ? 'dark' : 'light';
  readColour();
});
readColour();

new ResizeObserver(([{ contentRect }]) => {
  const density = Math.min(2, devicePixelRatio || 1);
  size = { width: contentRect.width, height: contentRect.height };
  canvas.width = Math.round(size.width * density);
  canvas.height = Math.round(size.height * density);
  paint.setTransform(density, 0, 0, density, 0, 0);
}).observe($('water'));

function settle(now, elapsed, still) {
  const ease = seconds => still ? 1 : 1 - Math.exp(-elapsed / seconds);
  const here = lines.filter(line => now >= line.arrivesAt).length;
  const target = {
    spacing: Math.min(40, (size.height - 44) / (here + 1)),
    centre: here % 2 ? 0 : .5,
    half: here / 2 + .5,
    width: Math.min(size.width - 24, 330 + here * 18),
  };
  for (const key of Object.keys(target)) {
    // Lines draw closer quickly, so that a crowd arriving at once never spills out of the water.
    const closing = key === 'spacing' && target.spacing < pool.spacing;
    pool[key] += (target[key] - pool[key]) * (pool.width ? ease(closing ? .06 : .7) : 1);
  }
  for (const line of lines) {
    const present = now >= line.arrivesAt;
    if (present && !line.arrived) {
      line.stir = 1;
      for (const other of lines) if (other !== line) other.stir = Math.max(other.stir, .16);
    }
    line.arrived = present;
    line.presence += ((present ? 1 : 0) - line.presence) * ease(present ? .45 : .25);
    line.stir *= Math.exp(-elapsed / 2.1);
  }
}

// Each line ripples from the moment its own tone sounds until that tone has faded.
function energy(line, now) {
  const since = (now - rungAt) / 1000 - line.delay;
  return since < 0 ? 0 : Math.min(1, since / .12) * Math.exp(-since * 4.2 / line.ring);
}

function draw(now, still) {
  const time = still ? 0 : now / 1000;
  paint.clearRect(0, 0, size.width, size.height);
  paint.strokeStyle = accent;
  paint.lineCap = 'round';
  paint.lineJoin = 'round';
  const swell = Math.min(11, pool.spacing * .4);
  lines.forEach((line, index) => {
    if (line.presence < .01) return;
    const offset = line.place + pool.centre;
    const reach = Math.min(1, Math.abs(offset) / pool.half);
    const length = pool.width * Math.sqrt(1 - reach * reach * .86) * (.7 + .3 * line.presence);
    const left = (size.width - length) / 2 + Math.sin(line.seed * 3) * Math.min(9, pool.width * .02);
    const base = size.height / 2 + offset * pool.spacing;
    const ringing = energy(line, now);
    const chop = still ? 0 : line.stir * Math.min(9, 2 + pool.spacing * .4);
    const hum = still ? 0 : ringing * Math.min(9, 2 + pool.spacing * .45) * Math.cos(time * (1.6 + line.waves * .16));
    const phase = line.place * .42 + Math.sin(line.seed) * .35;
    paint.beginPath();
    for (let along = 0; along <= length; along += 5) {
      const x = left + along;
      const y = base
        + swell * (Math.sin(x * TAU / 230 + phase + time * .38) * .72 + Math.sin(x * TAU / 131 - time * .24 + line.seed) * .28)
        + chop * Math.sin(x * TAU / 44 + time * 4.6 + line.seed) * Math.sin(x * TAU / 170 - time * 1.7)
        + hum * Math.sin(along / length * Math.PI * line.waves);
      if (along) paint.lineTo(x, y); else paint.moveTo(x, y);
    }
    const you = index === 0;
    paint.lineWidth = you ? 3.4 : Math.max(1.5, Math.min(2.4, pool.spacing * .1));
    paint.globalAlpha = line.presence * Math.min(1, (you ? .88 : .34) + ringing * .5 + line.stir * .3);
    paint.stroke();
  });
  paint.globalAlpha = 1;
}

function frame() {
  const now = performance.now();
  const elapsed = Math.min(.1, (now - lastFrame) / 1000);
  lastFrame = now;
  if (size.width && size.height) {
    settle(now, elapsed, stillness.matches);
    draw(now, stillness.matches);
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// Controls

function company(count) {
  return count === 1 ? 'Just you' : count === 2 ? 'You and one other' : `You and ${count - 1} others`;
}

$('people').addEventListener('input', event => {
  const now = performance.now();
  const count = Number(event.target.value);
  for (let index = people; index < count; index += 1) {
    const arrivesAt = Math.max(now, nextArrival);
    nextArrival = arrivesAt + ARRIVAL_GAP;
    lines[index].arrivesAt = arrivesAt;
    greet(index, arrivesAt);
  }
  for (let index = count; index < people; index += 1) {
    lines[index].arrivesAt = Infinity;
    greetings.get(index)?.fade(.2);
    greetings.delete(index);
    nextArrival = now;
  }
  people = count;
  $('gathering').textContent = company(people);
  event.target.setAttribute('aria-valuetext', company(people));
  showPassing();
});

function showPassing() {
  const passing = gap === 0 ? 'All at once' : people === 1 ? 'Once others join' : `${spread(people, gap).toFixed(1)} s in all`;
  $('passing').textContent = passing;
  $('gap').setAttribute('aria-valuetext', passing);
}
$('gap').addEventListener('input', event => {
  gap = Number(event.target.value);
  showPassing();
});
$('gap').value = gap;
showPassing();

$('ring').addEventListener('click', async () => {
  const tones = voices(people, gap);
  if (await readyAudio()) {
    bell?.fade(.5);
    bell = strike(audioContext, room, tones, audioContext.currentTime + .02);
  } else {
    $('sound-note').textContent = 'Sound is unavailable in this browser.';
  }
  lines.forEach((line, index) => { line.delay = tones[index]?.delay ?? Infinity; });
  rungAt = performance.now();
});
