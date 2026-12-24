import assert from 'node:assert/strict';
import { SEATS, STRENGTH, voice, voices, closing, spread } from '../dist/sit/bell.mjs';

const seats = Array.from({ length: SEATS }, (_, seat) => seat);
assert.equal(new Set(seats.map(seat => voice(seat).frequency)).size, SEATS, 'No two seats share exactly the same tone');

for (let people = 1; people <= SEATS; people += 1) {
  const tones = voices(seats.slice(0, people));
  assert.equal(tones.length, people);
  // More people make the bell fuller, never stronger.
  assert.ok(Math.abs(Math.hypot(...tones.map(({ level }) => level)) - STRENGTH) < 1e-9);
  // Your tone rings at once and the others follow in turn, never two at the same moment.
  assert.equal(tones[0].delay, 0);
  tones.slice(1).forEach((tone, index) => assert.ok(tone.delay > tones[index].delay));
}

// The bell that ends a sit without the sea is the same one, half as strong.
const last = closing([7, 0, 3]);
assert.deepEqual(last.map(({ frequency, delay }) => [frequency, delay]), voices([7, 0, 3]).map(({ frequency, delay }) => [frequency, delay]));
assert.ok(Math.abs(Math.hypot(...last.map(({ level }) => level)) - STRENGTH / 2) < 1e-9);
assert.deepEqual(closing([]), []);

// The bell passes through any real group in about a second.
for (const people of [10, 12, 20, 30]) assert.ok(Math.abs(spread(people) - 1) < .2);

// Your tone belongs to your seat, wherever the others are.
assert.equal(voices([7, 0, 3])[0].frequency, voice(7).frequency);
assert.equal(voices([7])[0].frequency, voices([7, 1, 2, 4])[0].frequency);

// Later seats pair closely with an earlier one, which is what makes the bell shimmer.
for (let seat = 12; seat < SEATS; seat += 1) {
  const apart = Math.abs(voice(seat).frequency - voice(seat % 12).frequency);
  assert.ok(apart > .1 && apart < 1.5);
}
console.log('Passed: one tone per seat, equal strength for any group, tones in turn over about a second, and paired voices.');
