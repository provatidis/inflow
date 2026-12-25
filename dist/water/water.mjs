import { freshState, restore, begin, pause, resume, end, finish, advance, elapsed, remaining, deadline, settled, lineOf, spentText } from '../timer.mjs';
import { readLines, othersIn } from '../sea/lines.mjs';
import { savePicture } from '../sit/page.mjs';
import { coloursAt, css, skyHour, ownPlace, moonAge } from './hours.mjs';
import { OPEN, STEPS, stepOf, share, drawnLength, drawnFelt, lengthText, minutesOf, spanOf, reach, feltText, memoryOf } from './measure.mjs';
import { drawSky, drawSea, drawLine, drawNote, lightPlace, lineAt } from './scene.mjs';
import * as sound from './sound.mjs';

const $ = id => document.getElementById(id);
const stage = $('water');
const canvas = $('scene');
const paint = canvas.getContext('2d');
const stillness = matchMedia('(prefers-reduced-motion: reduce)');

// What this browser remembers

const KEY = 'in-flow-water';
const SEA = 'in-flow-sea';
const read = key => { try { return JSON.parse(localStorage.getItem(key)); } catch { return null; } };
const saved = read(KEY);
const due = saved?.session?.phase === 'running' && saved.session.mode === 'timed' ? saved.session.startedAt + saved.session.minutes * 60000 - saved.session.elapsedMs : null;
let session = { ...(saved?.session?.version === 3 ? restore(saved.session, null) : { ...freshState(), minutes: 20, chime: true }), softEnd: false, hideTime: true };
let known = saved?.known === true;
let withSea = saved?.withSea === true;
// The light follows the sky outside until somebody asks for the day or the night.
let light = ['day', 'night'].includes(saved?.light) ? saved.light : null;
let keeps = true;
function save() {
  try { localStorage.setItem(KEY, JSON.stringify({ session, known, withSea, light })); } catch { keeps = false; }
}

let lines = [];
function readSea() { try { lines = readLines(localStorage.getItem(SEA)); } catch { lines = []; } }
readSea();
const shared = () => lines.filter(line => othersIn(line) > 0);
function writeSea(change) {
  const all = read(SEA);
  const next = change(Array.isArray(all) ? all : []);
  try { if (next.length) localStorage.setItem(SEA, JSON.stringify(next.slice(-1000))); else localStorage.removeItem(SEA); } catch { keeps = false; }
  readSea();
}
// Every stay leaves a line at once. An answer that comes afterwards joins the line it belongs to.
function keepLine(line) {
  if (line) writeSea(all => [...all.filter(one => one.id || one.startsAt !== line.startsAt), line]);
}

// Where you are

let place = 'here';
let told = null; // how long it was and how long it felt, once both are known
let felt = null; // what has been drawn so far as an answer, in minutes
let chosen = null; // the line being remembered
let releasing = false;
let peek = false;
let looked = false;
let brief = false;
let lit = 0; // until when to say what the light has done
const view = () => told ? 'told' : { setup: place, running: 'staying', paused: 'paused', complete: 'felt', felt: 'felt' }[session.phase];

const minutes = () => session.mode === 'open' ? OPEN : session.minutes;
function setMinutes(length) {
  session = { ...session, mode: length === OPEN ? 'open' : 'timed', minutes: length === OPEN ? session.minutes : length };
  known = true;
  brief = false;
  save();
  tell();
}
const real = () => minutesOf(session.elapsedMs / 1000);
function leftText() {
  if (session.mode === 'open') return `${spentText(elapsed(session))} so far`;
  const left = remaining(session);
  return left < 60 ? 'Less than a minute left' : `${lengthText(Math.round(left / 60))} left`;
}
const sounds = () => withSea || (session.chime && session.mode === 'timed');
const needsSound = () => session.phase === 'running' && sounds() && !sound.ready();

function planSound() {
  const at = deadline(session);
  sound.plan(at === null ? Infinity : (at - Date.now()) / 1000, { withSea, withBell: session.chime });
}
async function wakeSound() {
  if (!sounds()) return;
  if (await sound.open() && session.phase === 'running') planSound();
  tell();
}

// Each moment has its words, and at most two things to do.
function moment() {
  switch (view()) {
    case 'here': return !known
      ? { words: 'Draw a line on the water', hint: 'The longer the line, the longer you stay.', other: ['Or choose a time', () => { setMinutes(20); $('go').focus(); }] }
      : { words: lengthText(minutes()), hint: brief ? 'That was only a moment, so it leaves no line.' : 'To sit, to read, to work.', choices: true, go: ['Begin', start] };
    case 'staying': return !peek
      ? { words: '', hint: needsSound() ? 'Touch the water once, so that its sound can come back.' : looked ? '' : session.mode === 'open' ? 'Touch the water when you want to stop.' : 'Touch the water to see how long is left.', mute: needsSound() }
      : { words: leftText(), hint: '', go: ['Pause', rest], other: ['Stop here', stop] };
    case 'paused': return { words: 'Paused', hint: `${leftText()}.`, go: ['Go on', goOn], other: ['Stop here', stop] };
    case 'felt': return felt === null
      ? { words: 'How long did that feel?', hint: 'Draw a line as long as it felt.', other: ['Skip', () => leave()] }
      : { words: lengthText(felt), hint: 'Draw it again if you like.', go: ['That’s how it felt', answer] };
    case 'told': return { words: `It was ${lengthText(told.real)}`, hint: feltText(told.felt, told.real), go: ['Leave it on the water', () => leave()] };
    case 'together': {
      const all = shared();
      if (chosen) { const [words, hint] = memoryOf(chosen, Date.now()); return { words, hint, go: ['Make a sit', () => visit('../sit/')], other: ['Sit for someone', () => visit('../sit/#for')] }; }
      return { words: 'Sit together', hint: all.length ? 'These people sat with you. Touch a line to remember when.' : 'At the same time or days apart, each from your own place. One link is all it takes.', go: ['Make a sit', () => visit('../sit/')], other: ['Sit for someone', () => visit('../sit/#for')] };
    }
    default: {
      if (!lines.length) return { words: 'Your sea', hint: 'Still water. Each time you stay will leave a line.' };
      if (!chosen) return { words: 'Your sea', hint: keeps ? 'Touch a line to remember it. They stay in this browser, just for you.' : 'This browser doesn’t let the page remember, so these lines go when you close it.', other: ['Keep a picture', keepPicture] };
      if (releasing) return { words: 'Let this line go?', hint: 'It can’t be brought back.', go: ['Keep it', () => { releasing = false; tell(); }], other: ['Let it go', letGo] };
      const [words, hint] = memoryOf(chosen, Date.now());
      return { words, hint, other: ['Let it go', () => { releasing = true; tell(); $('go').focus(); }] };
    }
  }
}

let shown = 1;
let dirty = true;
let now = {};
function put(element, text) { if (element.textContent !== text) element.textContent = text; }
function tell() {
  const here = view();
  now = moment();
  stage.className = ['ready', here, known && 'known', peek && 'peek', now.mute && 'mute', (lines.length || place !== 'here') && 'open'].filter(Boolean).join(' ');
  put($('words'), now.words);
  const saying = Date.now() < lit && here !== 'staying';
  put($('hint'), saying ? light === 'night' ? 'It stays night here. Touch the moon to follow the sky again.' : light === 'day' ? 'It stays day here. Touch the sun to follow the sky again.' : 'The light follows the sky outside again.' : now.hint);
  $('choices').hidden = !now.choices || saying;
  const open = session.mode === 'open';
  put($('under'), withSea ? 'The sea' : 'Silence');
  put($('then'), open ? ' until you say so' : session.chime ? ', then ' : ', and ');
  put($('ending'), session.chime ? 'a soft bell' : 'no bell');
  $('ending').hidden = open;
  $('under').setAttribute('aria-label', withSea ? 'The sea sounds while you stay. Change to silence' : 'Silence while you stay. Change to the sound of the sea');
  $('ending').setAttribute('aria-label', session.chime ? 'A soft bell at the end. Change to no bell' : 'No bell at the end. Change to a soft bell');
  for (const [id, act] of [['go', now.go], ['other', now.other]]) { $(id).hidden = !act; put($(id), act?.[0] ?? ''); }
  $('light').hidden = ['staying', 'paused'].includes(here);
  $('light').setAttribute('aria-pressed', String(Boolean(light)));
  $('light').setAttribute('aria-label', light ? 'Let the light follow the sky again' : hour >= 6 && hour < 18.6 ? 'Make it night here' : 'Make it day here');
  for (const button of $('places').children) button.setAttribute('aria-pressed', String(button.dataset.to === place));

  const range = $('length');
  const among = here === 'together' ? shared() : lines;
  const remembering = ['lines', 'together'].includes(here);
  range.disabled = !(remembering ? among.length : ['here', 'felt'].includes(here));
  range.min = here === 'felt' ? 1 : 0;
  range.max = here === 'felt' ? spanOf(real()) : remembering ? among.length : STEPS.length - 1;
  range.value = here === 'felt' ? felt ?? 1 : remembering ? among.indexOf(chosen) + 1 : stepOf(minutes());
  range.setAttribute('aria-label', here === 'felt' ? 'How long it felt' : remembering ? 'Lines, the latest first' : 'How long to stay');
  range.setAttribute('aria-valuetext', here === 'felt' ? felt === null ? 'Not drawn yet' : lengthText(felt) : remembering ? chosen ? `${now.words}. ${now.hint}` : 'No line touched' : known ? lengthText(minutes()) : 'Not drawn yet');
  dirty = true;
}
// Into another moment. Whoever moves by keyboard keeps their place.
function turn(focus = document.activeElement !== document.body) {
  shown = 0;
  peek = releasing = looked = false;
  chosen = null;
  save();
  tell();
  if (!focus) return;
  if (view() === 'staying') $('look').focus({ preventScroll: true });
  else if (!$('go').hidden) $('go').focus({ preventScroll: true });
  else if (!$('length').disabled) $('length').focus({ preventScroll: true });
}

async function start() {
  known = true;
  brief = false;
  session = begin(session);
  turn();
  sound.hushTastes();
  await wakeSound();
}
function rest() {
  session = pause(session);
  sound.stop();
  turn();
}
async function goOn() {
  session = resume(session);
  turn();
  await wakeSound();
}
function stop() {
  sound.stop();
  over();
}
// The line is safe on the water before anything is asked.
function over() {
  const line = lineOf(session);
  keepLine(line);
  felt = null;
  session = end(session);
  brief = !line;
  place = 'here';
  turn();
}
function answer() {
  session = { ...session, felt };
  keepLine(lineOf(session));
  told = { real: real(), felt };
  session = finish(session);
  turn();
}
function leave() {
  if (!told) session = finish(session);
  told = felt = null;
  place = 'lines';
  turn();
}
function letGo() {
  const gone = chosen;
  writeSea(all => all.filter(one => !(one?.startsAt === gone.startsAt && one.id === gone.id)));
  turn();
}
function visit(address) { location.href = address; }

$('go').addEventListener('click', () => now.go?.[1]());
$('other').addEventListener('click', () => now.other?.[1]());
const by = steps => setMinutes(STEPS[Math.min(STEPS.length - 1, Math.max(0, stepOf(minutes()) + steps))]);
$('less').addEventListener('click', () => by(-1));
$('more').addEventListener('click', () => by(1));
$('places').addEventListener('click', ({ target }) => { if (target.dataset.to) { place = target.dataset.to; brief = false; shown = 0; chosen = null; releasing = false; tell(); } });

// The sentence is its own settings: each of its two endings changes with a touch, and lets you hear it.
$('under').addEventListener('click', async () => {
  withSea = !withSea;
  save();
  tell();
  if (!withSea) sound.hushTastes(); else if (await sound.open()) sound.tasteSea();
});
$('ending').addEventListener('click', async () => {
  session = { ...session, chime: !session.chime };
  save();
  tell();
  if (!session.chime) sound.hushTastes(); else if (await sound.open()) sound.tasteBell();
});

// The light

const skyNow = () => light === 'night' ? 22.6 : light === 'day' ? 12.3 : skyHour(Date.now(), where);
const where = ownPlace(Date.now());
let hour = skyNow();
let colours = coloursAt(hour);
let sweep = null;
function shine(at) {
  hour = (at + 24) % 24;
  colours = coloursAt(hour);
  for (const name of ['water', 'deep', 'light', 'over']) document.documentElement.style.setProperty(`--${name}`, css(colours[name]));
  document.querySelector('meta[name=theme-color]').content = css(colours.high);
  dirty = true;
}
$('light').addEventListener('click', () => {
  const day = hour >= 6 && hour < 18.6;
  light = light ? null : day ? 'night' : 'day';
  lit = Date.now() + 5000;
  save();
  const from = hour;
  const goal = skyNow();
  // The sun goes down or comes up on its way there, whichever is nearer.
  sweep = { from, way: ((goal - from + 36) % 24) - 12, since: performance.now() };
  tell();
});

// Touching the water

const edge = () => Math.max(24, (canvas.clientWidth - 720) / 2);
const across = ({ clientX }) => (clientX - canvas.getBoundingClientRect().left - edge()) / (canvas.clientWidth - 2 * edge());
function drawTo(event) {
  if (view() === 'felt') { felt = drawnFelt(across(event), real()); tell(); } else setMinutes(drawnLength(across(event)));
}
const drawable = () => ['here', 'felt'].includes(view());
let from = null;
const zone = $('draw');
zone.addEventListener('pointerdown', event => { from = [event.clientX, event.clientY]; });
zone.addEventListener('pointermove', event => {
  if (!from || !drawable()) return;
  if (from !== true && Math.abs(event.clientX - from[0]) > 6) { from = true; zone.setPointerCapture(event.pointerId); }
  if (from === true) drawTo(event);
});
zone.addEventListener('pointercancel', () => { from = null; });
stage.addEventListener('pointerup', event => {
  const button = event.target.closest('button');
  if (view() === 'staying' && !button) lookAt();
  else if (from && zone.contains(event.target)) {
    if (from !== true && drawable()) drawTo(event);
    if (['lines', 'together'].includes(view()) && !releasing) {
      const box = canvas.getBoundingClientRect();
      chosen = lineAt(event.clientX - box.left, event.clientY - box.top, area(), view() === 'lines' ? lines : shared());
      tell();
    }
  }
  from = null;
});
$('length').addEventListener('input', ({ target }) => {
  const at = Number(target.value);
  if (view() === 'felt') felt = drawnFelt(at / spanOf(real()) * .96, real());
  else if (view() === 'here') { setMinutes(STEPS[at]); return; }
  else { releasing = false; chosen = (view() === 'together' ? shared() : lines)[at - 1] ?? null; }
  tell();
});

// While you stay, one touch shows how long is left and never stops anything by itself, so a phone
// that is only put aside keeps your time.
let sinking = null;
let since = 0;
function lookAt(byKeyboard = false) {
  // One touch can arrive twice when a hand is unsteady.
  if (!byKeyboard && performance.now() - since < 500) return;
  since = performance.now();
  if (needsSound()) wakeSound();
  peek = !peek;
  looked = true;
  clearTimeout(sinking);
  if (peek && !byKeyboard) sinking = setTimeout(sink, 7000);
  tell();
  if (byKeyboard) $(peek ? 'go' : 'look').focus({ preventScroll: true });
}
function sink() {
  if (!peek) return;
  peek = false;
  tell();
}
$('look').addEventListener('click', () => lookAt(true));
addEventListener('keydown', event => {
  const nowhere = document.activeElement === document.body && [' ', 'Enter'].includes(event.key);
  if (view() === 'staying' && (event.key === 'Escape' || nowhere)) { event.preventDefault(); lookAt(true); }
  if (releasing && event.key === 'Escape') { releasing = false; tell(); }
});

// Drawing

function area() {
  const box = zone.getBoundingClientRect();
  const top = canvas.getBoundingClientRect().top;
  const width = canvas.clientWidth;
  const height = canvas.clientHeight;
  return { width, height, edge: edge(), horizon: Math.max(box.top - top + 18, height * .2), near: box.bottom - top - 26 };
}
const opened = performance.now() / 1000;
let last = 0;
function frame(at) {
  requestAnimationFrame(frame);
  if (sweep) {
    const gone = stillness.matches ? 1 : Math.min(1, (at - sweep.since) / 2600);
    shine(sweep.from + sweep.way * gone * gone * (3 - 2 * gone));
    if (gone >= 1) { sweep = null; tell(); }
  }
  const resting = stillness.matches && shown >= 1 && view() !== 'staying';
  if (at - last < 30 && !dirty || resting && !dirty) return;
  shown = stillness.matches ? 1 : Math.min(1, shown + (at - last) / 900);
  last = at;
  dirty = false;
  draw(at / 1000);
}
function draw(clock) {
  const water = area();
  const { width, height, horizon, near } = water;
  const density = Math.min(2, devicePixelRatio || 1);
  if (canvas.width !== Math.round(width * density) || canvas.height !== Math.round(height * density)) {
    canvas.width = Math.round(width * density);
    canvas.height = Math.round(height * density);
  }
  paint.setTransform(density, 0, 0, density, 0, 0);
  const time = stillness.matches ? 2 : clock;
  const here = view();
  const staying = here === 'staying' ? shown : 0;
  const quiet = 1 - .8 * staying;
  drawSky(paint, water, { colours, hour, moon: moonAge(Date.now()), south: where.north < 0 }, time, quiet);
  const { x, y } = lightPlace(water, hour);
  $('light').style.left = `${Math.round(x)}px`;
  $('light').style.top = `${Math.round(Math.min(y, horizon - 14))}px`;

  // What was left here before stays on the water, faintly, wherever you are.
  if (here === 'together') drawSea(paint, water, shared(), { light: colours.light, time, strength: shown, chosen });
  else drawSea(paint, water, lines, { light: colours.light, time, chosen, strength: here === 'lines' ? .3 + .7 * shown : (here === 'here' ? .22 : .1) * quiet, newest: here === 'lines' ? shown : 1 });

  const { edge: start } = water;
  const full = width - start * 2;
  const middle = horizon + (near - horizon) * .62;
  const own = { from: start, y: middle, time, colour: css(colours.light), width: 4.5 };
  const ends = length => length > 120 ? width + 20 : start + full * share(length);
  if (here === 'here' && known) drawLine(paint, { ...own, to: ends(minutes()), rough: .22 });
  if (here === 'here' && !known) {
    // Until you have drawn one, the water shows now and then how it's done.
    const turnOf = stillness.matches ? 2.9 : (clock - opened) % 6.5;
    const grown = Math.min(1, Math.max(0, (turnOf - .9) / 1.9));
    const seen = stillness.matches ? .4 : .55 * (1 - Math.min(1, Math.max(0, (turnOf - 3.3) / 1.5)));
    if (grown > 0 && seen > 0) drawLine(paint, { ...own, to: start + Math.max(8, full * .52 * grown * (2 - grown)), rough: .22, colour: css(colours.light, seen) });
  }
  if (here === 'staying' || here === 'paused') {
    const calm = settled(session);
    drawLine(paint, { ...own, to: ends(minutes()), rough: 1.15 * (1 - calm) ** 1.3, time: here === 'paused' ? 2 : time * (1.1 - .7 * calm) });
  }
  if (here === 'felt' && felt !== null) drawLine(paint, { ...own, y: middle - 15, to: start + full * reach(felt, real()), rough: .06, time: time * .6 });
  if (here === 'told') {
    const answered = start + full * reach(told.felt, told.real);
    const truth = start + full * reach(told.real, told.real);
    drawLine(paint, { ...own, y: middle - 15, to: answered, time: time * .6 });
    drawLine(paint, { ...own, y: middle + 15, to: start + (truth - start) * shown * (2 - shown), time: time * .6, colour: css(colours.light, .62) });
    drawNote(paint, 'it felt', answered, middle - 15, width, css(colours.light));
    drawNote(paint, 'it was', truth, middle + 15, width, css(colours.light, .95 * Math.max(0, shown * 3 - 2)));
  }
}

function keepPicture() {
  const card = document.createElement('canvas');
  card.width = 1600;
  card.height = 2000;
  const context = card.getContext('2d');
  context.scale(4, 4);
  const water = { width: 400, height: 500, edge: 26, horizon: 130, near: 420 };
  drawSky(context, water, { colours, hour, moon: moonAge(Date.now()), south: where.north < 0 }, 2);
  drawSea(context, water, lines, { light: colours.light, time: 2 });
  context.setTransform(1, 0, 0, 1, 0, 0);
  savePicture(card, Date.now(), css(colours.light, .7));
}

// Keeping time

function tick() {
  const at = Date.now();
  if (lit && at >= lit) { lit = 0; tell(); }
  if (!sweep && Math.abs(skyNow() - hour) > .02) shine(skyNow());
  if (session.phase !== 'running') return;
  const ending = deadline(session);
  session = advance(session, at);
  if (session.phase === 'complete') { sound.arrive((at - ending) / 1000); over(); return; }
  if (sound.lagging()) planSound();
  if (peek) tell();
}
document.addEventListener('visibilitychange', () => {
  if (document.hidden) return;
  tick();
  if (needsSound()) wakeSound();
});
addEventListener('storage', event => {
  if (event.key !== SEA && event.key !== null) return;
  readSea();
  chosen = null;
  releasing = false;
  tell();
});
new ResizeObserver(() => { dirty = true; }).observe(canvas);

// A stay that ended while the page was closed keeps its line. Only a fresh one is asked about.
if (session.phase === 'complete') {
  keepLine(lineOf(session));
  session = due !== null && Date.now() - due > 3 * 3600000 ? finish(session) : end(session);
}
shine(hour);
save();
tell();
requestAnimationFrame(frame);
setInterval(tick, 500);
document.fonts?.load('16px Commissioner').catch(() => {});
navigator.serviceWorker?.register('sw.js').catch(() => {});
