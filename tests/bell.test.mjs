import assert from 'node:assert/strict';
import { MAX_PEOPLE, STRENGTH, GAP, voice, voices, spread } from '../dist/sit/bell.mjs';

const full = voices(MAX_PEOPLE).map(({ frequency }) => frequency);
assert.equal(new Set(full).size, MAX_PEOPLE, 'No two people share exactly the same tone');

for (let people = 1; people <= MAX_PEOPLE; people += 1) {
  const tones = voices(people);
  // One person is one tone, and other people arriving never change its pitch.
  assert.deepEqual(tones.map(({ frequency }) => frequency), full.slice(0, people));
  // More people make the bell fuller, never stronger.
  assert.ok(Math.abs(Math.hypot(...tones.map(({ level }) => level)) - STRENGTH) < 1e-9);
  // Your tone rings at once and the others follow in turn, never two at the same moment.
  assert.equal(tones[0].delay, 0);
  tones.slice(1).forEach((tone, index) => assert.ok(tone.delay > tones[index].delay));
  if (people > 1) assert.ok(spread(people) > spread(people - 1));
}
assert.ok(spread(MAX_PEOPLE) < GAP * 10, 'A crowd must not turn the bell into a long wait');

// Without a gap everyone rings together.
assert.ok(voices(12, 0).every(({ delay }) => delay === 0));

// Later arrivals pair closely with an earlier voice, which is what makes the bell shimmer.
for (let index = 12; index < MAX_PEOPLE; index += 1) {
  const apart = Math.abs(voice(index).frequency - voice(index % 12).frequency);
  assert.ok(apart > .1 && apart < 1.5);
}
console.log('Passed: one tone per person, steady pitches, equal strength for any group, tones in turn, and paired voices.');
