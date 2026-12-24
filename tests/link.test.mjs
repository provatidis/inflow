import assert from 'node:assert/strict';
import { makeSit, toHash, fromHash, endsAt, phaseAt, untilText, lengthText, feltRange } from '../dist/sit/link.mjs';

const start = Date.UTC(2026, 11, 24, 18, 0, 0);
const sit = makeSit(start + 400, 20);
assert.equal(sit.startsAt, start);
assert.deepEqual(fromHash(toHash(sit)), sit, 'A link carries the whole sit');
assert.notEqual(makeSit(start, 20).id, sit.id, 'Every sit has its own private name');
for (const bad of ['', '#', '#abc', '#' + 'a'.repeat(20) + '.tj3abc.0', '#' + 'a'.repeat(20) + '.tj3abc.181', toHash(sit) + 'x', '#' + '<'.repeat(20) + '.tj3abc.20']) {
  assert.equal(fromHash(bad), null, bad);
}

assert.equal(phaseAt(sit, start - 1), 'arriving');
assert.equal(phaseAt(sit, start), 'sitting');
assert.equal(phaseAt(sit, endsAt(sit) - 1), 'sitting');
assert.equal(phaseAt(sit, endsAt(sit)), 'over');

assert.equal(untilText(20000), 'in a moment');
assert.equal(untilText(60000), 'in 1 minute');
assert.equal(untilText(600000), 'in 10 minutes');
assert.equal(untilText(3 * 3600000), 'in about 3 hours');
assert.equal(untilText(48 * 3600000), 'in 2 days');
assert.equal(lengthText(40), '40 seconds');
assert.equal(lengthText(60), '1 minute');
assert.equal(lengthText(90), '1 minute 30 seconds');
assert.equal(lengthText(1200), '20 minutes');
assert.deepEqual(feltRange(1), { min: 10, max: 120, step: 10 });
assert.deepEqual(feltRange(20), { min: 60, max: 2400, step: 60 });
console.log('Passed: links carry a whole sit, bad links are refused, phases, and wording.');
