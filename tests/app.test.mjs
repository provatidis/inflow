import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import * as timer from '../dist/timer.mjs';
import { voices } from '../dist/sit/bell.mjs';

// Exercise the shipped app against its real HTML IDs and event handlers.
// This DOM harness does not replace visual or device testing.
const html = readFileSync(new URL('../dist/index.html', import.meta.url), 'utf8');
const read = name => readFileSync(new URL(`../dist/${name}`, import.meta.url), 'utf8');
const source = (read('waves.mjs') + read('sit/bell.mjs')).replace(/^export /gm, '') + read('app.mjs').replace(/^import[\s\S]*?from '\.\/timer\.mjs';\nimport .* from '\.\/waves\.mjs';\nimport .* from '\.\/sit\/bell\.mjs';/, '');

function app(saved = {}, { sound = false, saving = true, calm = false } = {}) {
  let now = 10000;
  let tick;
  const storage = new Map(Object.entries(saved));
  const tones = [];
  let frame = null;
  const doc = { hidden: false, activeElement: null, listeners: {} };
  class Element {
    constructor(tag, attrs = {}) {
      this.tag = tag;
      this.attrs = attrs;
      this.children = [];
      this.listeners = {};
      this.hidden = 'hidden' in attrs;
      this.checked = 'checked' in attrs;
      this.open = 'open' in attrs;
      this.value = attrs.value || '';
      this.dataset = Object.fromEntries(Object.entries(attrs).filter(([key]) => key.startsWith('data-')).map(([key, value]) => [key.slice(5), value]));
      this.style = {};
      this.textContent = '';
    }
    setAttribute(key, value) { this.attrs[key] = String(value); }
    getAttribute(key) { return this.attrs[key] ?? null; }
    addEventListener(type, handler) { (this.listeners[type] ??= []).push(handler); }
    focus() { doc.activeElement = this; }
    select() {}
    querySelector(selector) { return this.querySelectorAll(selector)[0] || null; }
    querySelectorAll(selector) {
      const match = node => selector.startsWith('.') ? (node.attrs.class || '').split(' ').includes(selector.slice(1))
        : selector.startsWith('[') ? selector.slice(1, -1) in node.attrs : node.tag === selector;
      return this.children.flatMap(node => [...(match(node) ? [node] : []), ...node.querySelectorAll(selector)]);
    }
    async emit(type, props = {}) {
      const event = { target: this, preventDefault() {}, ...props };
      for (const handler of this.listeners[type] || []) await handler(event);
      await Promise.resolve();
    }
  }
  const root = new Element('root');
  const stack = [root];
  const ids = new Map();
  const voids = new Set(['meta', 'link', 'input', 'br']);
  for (const match of html.replace(/<script[\s\S]*?<\/script>/g, '').matchAll(/<\/?([\w-]+)\b([^>]*)>/g)) {
    const [tagText, tag, attributes] = match;
    if (tagText.startsWith('</')) { stack.pop(); continue; }
    const attrs = Object.fromEntries([...attributes.matchAll(/([\w-]+)(?:="([^"]*)")?/g)].map(([, key, value]) => [key, value ?? '']));
    const node = new Element(tag, attrs);
    stack.at(-1).children.push(node);
    if (attrs.id) { assert.equal(ids.has(attrs.id), false, 'HTML IDs must be unique'); ids.set(attrs.id, node); }
    if (tag === 'body') doc.body = node;
    if (tag === 'html') doc.documentElement = node;
    if (!voids.has(tag) && !tagText.endsWith('/>')) stack.push(node);
  }
  doc.getElementById = id => ids.get(id) || null;
  doc.querySelectorAll = selector => root.querySelectorAll(selector);
  doc.addEventListener = (type, handler) => { doc.listeners[type] = handler; };
  class Audio {
    state = 'suspended';
    destination = {};
    get currentTime() { return now / 1000; }
    async resume() { this.state = 'running'; }
    createOscillator() {
      const tone = { frequency: { value: 0 }, connect: to => to, start(at) { tone.at = at; tones.push(tone); }, stop(at) { tone.until = at; } };
      return tone;
    }
    sampleRate = 100;
    createGain() { return { gain: { setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect: to => to }; }
    createConvolver() { return { connect: to => to }; }
    createBuffer(channels, length) { return { getChannelData: () => new Float32Array(length) }; }
  }
  const bindings = { ...timer };
  for (const name of ['elapsed', 'remaining', 'overtime', 'settled', 'advance', 'begin', 'pause', 'resume']) bindings[name] = (state, at = now) => timer[name](state, at);
  bindings.restore = (state, legacy, at = now) => timer.restore(state, legacy, at);
  const context = vm.createContext({
    ...bindings, document: doc, window: sound ? { AudioContext: Audio } : {},
    Date: { now: () => now },
    localStorage: { getItem: key => storage.get(key) ?? null, setItem: (key, value) => { if (!saving) throw Error('Storage unavailable'); storage.set(key, value); } },
    matchMedia: query => ({ matches: calm && query.includes('reduced-motion'), addEventListener() {} }),
    requestAnimationFrame: next => { assert.equal(frame, null, 'Only one frame is ever asked for'); frame = next; },
    setInterval: handler => { tick = handler; },
  });
  vm.runInContext(source, context, { filename: 'dist/app.mjs' });
  return {
    get: id => { assert.ok(ids.has(id), 'Missing HTML element: ' + id); return ids.get(id); },
    state: () => JSON.parse(storage.get('in-flow-v3')),
    storage: () => Object.fromEntries(storage), doc, tones,
    tick: milliseconds => { now += milliseconds; tick(); },
    // Lets the page draw for a while, and tells how many frames it asked for.
    draw: seconds => {
      let drawn = 0;
      for (const end = now + seconds * 1000; frame && now < end; now += 40) { const next = frame; frame = null; next(now); drawn += 1; }
      return drawn;
    },
  };
}

let ui = app({ 'in-flow-v3': JSON.stringify({ ...timer.freshState(), minutes: 1 }) });
ui.get('intention').value = 'Write chapter two';
await ui.get('intention').emit('input');
await ui.get('session-form').emit('submit');
assert.equal(ui.get('session').hidden, false);
assert.equal(ui.get('session-title').textContent, 'Write chapter two');
await ui.get('hide-time').emit('click');
assert.equal(ui.get('timer-face').hidden, true);
assert.equal(ui.get('quiet-face').hidden, false);
const focusBeforeMarker = ui.doc.activeElement;
ui.tick(60000);
assert.equal(ui.state().markerReached, true);
assert.equal(ui.get('session').hidden, false);
assert.equal(ui.get('complete').hidden, true);
assert.equal(ui.doc.activeElement, focusBeforeMarker, 'A gentle marker must not move keyboard focus');
ui.tick(2000);
assert.equal(ui.get('clock').textContent, '+00:02');
await ui.get('finish').emit('click');
assert.equal(ui.get('finish-question').hidden, false);
ui.get('next-step').value = 'Introduce the second character';
await ui.get('next-step').emit('input');
assert.equal(ui.get('confirm-finish').textContent, 'Save & finish');
await ui.get('confirm-finish').emit('click');
assert.equal(ui.get('returning').hidden, false, 'After a session with the time hidden comes one question');
await ui.get('felt-skip').emit('click');
assert.equal(ui.get('setup').hidden, false);
assert.equal(ui.get('return-note').hidden, false);
assert.equal(ui.get('return-step').textContent, 'Introduce the second character');
ui = app(ui.storage());
assert.equal(ui.get('return-step').textContent, 'Introduce the second character');
assert.equal(ui.get('first-step').value, 'Introduce the second character');
ui.get('intention').value = 'A different task';
await ui.get('intention').emit('input');
assert.equal(ui.get('return-note').hidden, true);
assert.equal(ui.get('first-step').value, '', 'A saved starting point must not follow an unrelated task');
ui.get('intention').value = 'Write chapter two';
await ui.get('intention').emit('input');
assert.equal(ui.get('first-step').value, 'Introduce the second character');
assert.equal(ui.get('return-note').hidden, false);
await ui.get('session-form').emit('submit');
assert.equal(ui.get('session-start').textContent, 'Introduce the second character');
await ui.get('finish').emit('click');
await ui.get('keep-session').emit('click');
assert.equal(ui.get('finish-question').hidden, true);
assert.equal(ui.state().phase, 'running');

ui = app();
await ui.get('custom-toggle').emit('click');
ui.get('custom-minutes').value = '1.5';
await ui.get('session-form').emit('submit');
assert.equal(ui.state().phase, 'setup');
assert.equal(ui.get('custom-minutes').getAttribute('aria-invalid'), 'true');
await ui.get('open-toggle').emit('click');
assert.equal(ui.get('custom-field').hidden, true);
assert.equal(ui.get('timed-settings').hidden, true);
await ui.get('session-form').emit('submit');
ui.tick(7200000);
assert.equal(ui.get('clock').textContent, '2:00:00');
assert.equal(ui.get('clock-label').textContent, 'Elapsed');
assert.equal(ui.get('timer-face').querySelector('.ring').style.display, 'none');
assert.equal(ui.state().phase, 'running');
assert.equal(ui.get('enable-chime').hidden, true);
await ui.get('pause').emit('click');
ui.tick(100000);
assert.equal(ui.get('clock').textContent, '2:00:00');
ui = app(ui.storage());
assert.equal(ui.get('pause').textContent, 'Resume');

ui = app({ 'in-flow-v3': JSON.stringify({ ...timer.freshState(), minutes: 1, softEnd: false }) });
await ui.get('session-form').emit('submit');
ui.tick(60000);
assert.equal(ui.get('complete').hidden, false);
ui.get('complete-next-step').value = 'Read section three';
await ui.get('complete-next-step').emit('input');
await ui.get('continue').emit('click');
assert.equal(ui.get('session').hidden, false);
assert.equal(ui.get('session-start').textContent, 'Read section three');
assert.equal(ui.get('clock').textContent, '01:00');

ui = app({ 'in-flow-v3': JSON.stringify({ ...timer.freshState(), minutes: 1, chime: true }) }, { sound: true });
await ui.get('session-form').emit('submit');
assert.deepEqual(ui.tones.map(tone => tone.frequency.value), voices([0, 1, 2, 3, 4]).map(tone => tone.frequency), 'The bell of a sit for five');
assert.ok(ui.tones.every(({ at }) => at >= 70 && at < 71), 'It rings when the minute is over');
ui.tick(61000);
await ui.doc.listeners.visibilitychange();
assert.equal(ui.tones.length, 5, 'Returning after the marker must not schedule another bell');
await ui.get('pause').emit('click');
await ui.get('pause').emit('click');
assert.equal(ui.tones.length, 5, 'Resuming beyond the marker must not schedule another bell');
ui = app({ 'in-flow-v3': JSON.stringify({ ...timer.freshState(), minutes: 1, chime: true }) }, { sound: true });
await ui.get('session-form').emit('submit');
ui.tick(20000);
await ui.get('pause').emit('click');
assert.ok(ui.tones.every(({ at, until }) => until < at), 'A pause takes the bell back before it rings');
await ui.get('pause').emit('click');
assert.equal(ui.tones.length, 10, 'and it is placed again afterwards');

// Felt time: with the time hidden, the clock tells only after you have said how long it felt.
const text = () => ['felt-title', 'felt-detail', 'felt-text'].map(id => ui.get(id).textContent).join(' ');
const slide = async index => { ui.get('felt').value = String(index); await ui.get('felt').emit('input'); };
const kept = { id: 'a-sit', startsAt: 5, seconds: 60, felt: 70, people: [[0, 70, '']] };
ui = app({ 'in-flow-v3': JSON.stringify({ ...timer.freshState(), mode: 'open', hideTime: true, intention: 'A private matter' }), 'in-flow-sea': JSON.stringify([kept]) });
await ui.get('session-form').emit('submit');
ui.tick(47 * 60000 + 12000);
await ui.get('finish').emit('click');
ui.tick(5 * 60000);
ui.get('next-step').value = 'Read on';
await ui.get('next-step').emit('input');
await ui.get('confirm-finish').emit('click');
assert.equal(ui.get('returning').hidden, false);
for (const id of ['setup', 'session', 'complete', 'felt-done']) assert.equal(ui.get(id).hidden, true, id);
assert.equal(ui.doc.activeElement, ui.get('felt-title'));
assert.doesNotMatch(text(), /\d/, 'Nothing gives the time away');
assert.equal(ui.get('clock-wave').style.strokeDashoffset, 1);
await ui.get('felt-form').emit('submit');
assert.equal(ui.state().felt, null, 'No answer is assumed');
const scale = ui.get('felt').getAttribute('max');
assert.equal(Number(scale), timer.FELT_LENGTHS.length - 1);
ui = app(ui.storage());
assert.equal(ui.get('returning').hidden, false, 'The question survives a reload');
assert.equal(ui.get('felt-answer').disabled, true);
await slide(timer.FELT_LENGTHS.indexOf(30));
assert.equal(ui.get('felt-text').textContent, '30 minutes');
ui.tick(500);
assert.equal(ui.get('felt-form').hidden, false);
await ui.get('felt-form').emit('submit');
assert.equal(ui.get('felt-title').textContent, 'It was 47 minutes.', 'Time spent on the finishing question does not count');
assert.equal(ui.get('felt-detail').textContent, 'It felt like 30 minutes to you.\nThe rest slipped by unnoticed.');
assert.equal(ui.get('felt-form').hidden, true);
assert.equal(ui.get('felt-done').hidden, false);
assert.equal(ui.get('clock-wave').style.strokeDashoffset, 0);
assert.ok(Math.abs(ui.get('felt-wave').style.strokeDashoffset - (1 - 30 / 47.2)) < .001);
assert.deepEqual(JSON.parse(ui.storage()['in-flow-sea']), [kept, { startsAt: 10000, seconds: 2832, felt: 1800 }]);
assert.doesNotMatch(ui.storage()['in-flow-sea'], /private/, 'What a session was for is not kept with it');
ui = app(ui.storage());
assert.equal(ui.get('felt-title').textContent, 'It was 47 minutes.');
await ui.get('felt-done').emit('click');
assert.equal(ui.get('setup').hidden, false);
assert.equal(ui.get('return-step').textContent, 'Read on');
assert.equal(ui.state().felt, null);
assert.equal(JSON.parse(ui.storage()['in-flow-sea']).length, 2, 'An answer is kept once');

await ui.get('session-form').emit('submit');
ui.tick(120000);
await ui.get('pause').emit('click');
ui.tick(600000);
await ui.get('finish').emit('click');
await ui.get('confirm-finish').emit('click');
assert.match(ui.get('felt-detail').textContent, /without the pauses/);
assert.equal(ui.get('felt-text').textContent, 'Slide to answer', 'Every session is asked afresh');
assert.equal(ui.get('felt-answer').disabled, true);
await slide(1);
await ui.get('felt-form').emit('submit');
assert.equal(text().includes('It was 2 minutes. It felt like 2 minutes to you.\nYou and the clock kept the same time.'), true);

for (const [hideTime, milliseconds] of [[false, 600000], [true, 59000]]) {
  ui = app({ 'in-flow-v3': JSON.stringify({ ...timer.freshState(), hideTime }) });
  await ui.get('session-form').emit('submit');
  ui.tick(milliseconds);
  await ui.get('finish').emit('click');
  await ui.get('confirm-finish').emit('click');
  assert.equal(ui.get('setup').hidden, false, 'No question when the time was in view, or hardly any passed');
}

// Every session leaves one line in the sea, whether or not the question is asked or answered.
const sea = () => JSON.parse(ui.storage()['in-flow-sea'] ?? '[]');
const finishNow = async () => { await ui.get('finish').emit('click'); await ui.get('confirm-finish').emit('click'); };
ui = app({ 'in-flow-v3': JSON.stringify({ ...timer.freshState(), minutes: 15, intention: 'A private matter' }) });
assert.equal(ui.get('sea-link').hidden, true, 'An empty sea is not offered');
assert.match(html, /<a class="door" href="sit\/">/, 'The way to sit together is always there');
await ui.get('session-form').emit('submit');
ui.tick(59000);
await finishNow();
assert.deepEqual(sea(), [], 'A moment leaves nothing');
assert.equal(ui.get('sea-link').hidden, true);
await ui.get('session-form').emit('submit');
ui.tick(600000);
await ui.get('pause').emit('click');
ui.tick(300000);
await ui.get('pause').emit('click');
ui.tick(600000);
await finishNow();
assert.deepEqual(sea(), [{ startsAt: 69000, seconds: 1200, chosen: 900, rests: [600] }]);
assert.doesNotMatch(ui.storage()['in-flow-sea'], /private/);
assert.equal(ui.get('sea-link').hidden, false);
ui = app(ui.storage());
assert.equal(ui.get('sea-link').hidden, false);
await ui.get('session-form').emit('submit');
await ui.get('hide-time').emit('click');
ui.tick(120000);
await finishNow();
assert.equal(sea().length, 2);
await ui.get('felt-skip').emit('click');
assert.equal(sea().length, 2, 'A question left unanswered leaves the line as it is');
assert.equal('felt' in sea()[1], false);
ui = app({ 'in-flow-v3': JSON.stringify({ ...timer.freshState(), minutes: 15, softEnd: false }) });
await ui.get('session-form').emit('submit');
ui.tick(900000);
await ui.get('continue').emit('click');
assert.deepEqual(sea(), [{ startsAt: 10000, seconds: 900 }], 'Going on for another stretch keeps the one before it');

ui = app({ 'in-flow-v3': JSON.stringify({ ...timer.freshState(), minutes: 15, softEnd: false, hideTime: true }) });
await ui.get('session-form').emit('submit');
ui.tick(900000);
assert.equal(ui.get('complete').hidden, false);
ui.tick(3600000);
await ui.get('complete-finish').emit('click');
await slide(timer.FELT_LENGTHS.indexOf(60));
await ui.get('felt-form').emit('submit');
assert.equal(ui.get('felt-title').textContent, 'It was 15 minutes.');
assert.equal(ui.get('felt-detail').textContent, 'It felt like 1 hour to you.\nIt held more than the clock could count.');

// The water keeps the time while the clock is hidden.
const waves = () => ['upper-wave', 'lower-wave'].map(id => ui.get(id).getAttribute('d'));
const roughness = () => {
  const heights = waves()[0].slice(1).split('L').map(point => Number(point.split(' ')[1]));
  return heights.slice(2).reduce((sum, height, i) => sum + Math.abs(height - 2 * heights[i + 1] + heights[i]), 0);
};
ui = app({ 'in-flow-v3': JSON.stringify({ ...timer.freshState(), minutes: 60 }) });
await ui.get('session-form').emit('submit');
ui.tick(500);
assert.equal(ui.draw(2), 0, 'No water is drawn while the clock is in view');
await ui.get('hide-time').emit('click');
assert.match(ui.get('quiet-label').textContent, /The water settles/);
assert.ok(ui.draw(2) > 40);
const atFirst = roughness();
ui.tick(30 * 60000);
ui.draw(10);
const halfway = roughness();
ui.tick(30 * 60000);
ui.draw(12);
const atLast = roughness();
assert.ok(atFirst > halfway * 1.5 && halfway > atLast * 2, `The water settles: ${atFirst}, ${halfway}, ${atLast}`);
assert.equal(ui.get('quiet-label').textContent, "Finish whenever you're ready.");
await ui.get('pause').emit('click');
assert.ok(ui.draw(20) < 200, 'When time stands still, so does the water');
const stopped = waves();
ui.tick(500);
assert.equal(ui.draw(5), 0);
assert.deepEqual(waves(), stopped);
await ui.get('pause').emit('click');
assert.ok(ui.draw(1) > 20);
assert.notDeepEqual(waves(), stopped);
await ui.get('hide-time').emit('click');
assert.ok(ui.draw(5) <= 1, 'Showing the time again lets the water go');

ui = app({ 'in-flow-v3': JSON.stringify({ ...timer.freshState(), hideTime: true }) }, { calm: true });
await ui.get('session-form').emit('submit');
assert.equal(ui.draw(5), 0, 'Someone who prefers less motion sees still water');
const before = roughness();
ui.tick(20 * 60000);
assert.ok(roughness() < before, 'It still settles as the time passes');

ui = app({}, { saving: false });
assert.match(ui.get('storage-note').textContent, /Saving is unavailable/);
const homeLink = ui.doc.querySelectorAll('.home-link')[0];
assert.ok(homeLink, 'Footer must include a link back to provatidis.com');
assert.equal(homeLink.getAttribute('href'), 'https://provatidis.com/');
await ui.get('open-toggle').emit('click');
await ui.get('session-form').emit('submit');
assert.equal(ui.get('session').hidden, false, 'The timer must work when storage is blocked');
console.log('Passed: app controls, quiet overtime, focus preservation, next-time notes across reload, open sessions, validation, firm endings, felt time, settling water, lines for the sea, single bell, blocked storage, and home link.');
