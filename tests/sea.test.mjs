import assert from 'node:assert/strict';
import { readLines, placeOf, piecesOf, othersIn, partOfDay, describe } from '../dist/sea/lines.mjs';

const at = (hour, day = 5, minute = 0) => new Date(2026, 2, day, hour, minute).getTime();
const area = { width: 390, height: 420 };

// Only whole lines are read, the latest first, and nothing broken stops the page.
for (const text of [null, '', '{', '{}', '7', 'null']) assert.deepEqual(readLines(text), []);
const some = [{ startsAt: 5, seconds: 60 }, null, 'x', { startsAt: 9, seconds: 0 }, { startsAt: 7, seconds: 90 }, { seconds: 90 }];
assert.deepEqual(readLines(JSON.stringify(some)).map(one => one.startsAt), [7, 5]);

// Every line lies inside the water, for any hour, length and age, on any screen.
for (const size of [area, { width: 280, height: 320 }, { width: 1200, height: 500 }]) {
  for (let index = 0; index < 1000; index += 7) {
    for (const seconds of [60, 1500, 7200, 86400]) {
      for (let hour = 0; hour < 24; hour += 1) {
        const { left, length, y } = placeOf({ startsAt: at(hour), seconds }, index, size);
        assert.ok(left >= 13.9 && left + length <= size.width - 13.9 && y > 20 && y <= size.height - 20, `${size.width} ${index} ${seconds} ${hour}`);
      }
    }
  }
}
const place = (line, index = 0) => placeOf({ startsAt: at(9), seconds: 1500, ...line }, index, area);
assert.ok(place({}, 0).y > place({}, 1).y && place({}, 1).y > place({}, 30).y, 'Older lines lie farther out');
assert.ok(place({}, 5).clear === 1 && place({}, 900).clear < .1, 'and the oldest dissolve into the horizon');
assert.deepEqual(place({ startsAt: at(9, 1) }, 1), place({ startsAt: at(9, 28) }, 1), 'Days away leave no gap');
assert.ok(place({ startsAt: at(6) }).left < place({}).left && place({}).left < place({ startsAt: at(21) }).left, 'The day runs from left to right');
assert.ok(place({ startsAt: at(23, 5, 30) }).left > place({ startsAt: at(21) }).left, 'and the night ends it');
assert.ok(place({ seconds: 600 }).length < place({}).length && place({}).length < place({ seconds: 7200 }).length);
assert.ok(place({ felt: 700 }).tall < 1 && place({}).tall === 1 && place({ felt: 3000 }).tall > 1);

// A line breaks where the session paused, and goes on lighter past the chosen time.
assert.deepEqual(piecesOf({ seconds: 1500 }), [{ from: 0, to: 1, beyond: false, opens: false, closes: false }]);
assert.deepEqual(piecesOf({ seconds: 1000, chosen: 800, rests: [500, 500] }).map(({ from, to, beyond, opens, closes }) => [from, to, beyond, opens, closes]),
  [[0, .5, false, false, true], [.5, .8, false, true, false], [.8, 1, true, false, false]]);
assert.equal(piecesOf({ seconds: 1000, rests: [1000, 0] }).length, 1, 'A pause at the very end breaks nothing');

// What a line says when it is touched.
assert.equal(describe({ seconds: 1500 }), '25 minutes.');
assert.equal(describe({ seconds: 7200, chosen: 3600 }), '2 hours, 1 hour longer than you had chosen.');
assert.equal(describe({ seconds: 1510, chosen: 1500 }), '25 minutes.');
assert.equal(describe({ seconds: 2820, chosen: 1500, rests: [600], felt: 1800 }), '47 minutes, 22 minutes longer than you had chosen, with a pause. It felt like 30 minutes.');
const sat = { id: 'a', seconds: 1200, felt: 900, people: [[0, 900, ''], [1, 800, ''], [2, 700, '']], name: 'Maria', lines: [800, 700] };
assert.equal(othersIn(sat), 2);
assert.equal(describe(sat), '20 minutes together with two others, for Maria. It felt like 15 minutes.');
assert.equal(describe({ id: 'b', seconds: 1200, people: [[0, 900, '']] }), '20 minutes.');
assert.equal(describe({ id: 'c', seconds: 1200, lines: [500] }), '20 minutes together with one other.');
assert.deepEqual([2, 6, 13, 18, 23].map(hour => partOfDay(at(hour))), ['at night', 'in the morning', 'in the afternoon', 'in the evening', 'at night']);
console.log('Passed: every line stays in the water, older ones recede without gaps, pauses and extra time show, and words are right.');
