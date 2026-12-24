import assert from 'node:assert/strict';
import { makeSit, makeDawn, noonOn, toHash, fromHash, toGift, fromGift, isName, isWord, endsAt, phaseAt, untilText, lengthText, peopleText, feltRange } from '../dist/sit/link.mjs';

const start = Date.UTC(2026, 11, 24, 18, 0, 0);
const sit = makeSit(start + 400, 20);
assert.equal(sit.startsAt, start);
assert.deepEqual(fromHash(toHash(sit)), sit, 'A link carries the whole sit');
assert.notEqual(makeSit(start, 20).id, sit.id, 'Every sit has its own private name');
for (const bad of ['', '#', '#abc', '#' + 'a'.repeat(20) + '.tj3abc.0', '#' + 'a'.repeat(20) + '.tj3abc.181', toHash(sit) + 'x', '#' + '<'.repeat(20) + '.tj3abc.20']) {
  assert.equal(fromHash(bad), null, bad);
}

for (const name of ['Maria', 'Γιαγιά Ελένη', 'my mother', "Anne-Marie O'Neil", 'José & Zoë', '李雷']) {
  const dear = makeSit(start, 20, name);
  assert.match(toHash(dear), /^#[\w.-]+\d$/, 'Nothing in a link that a message could cut short');
  assert.deepEqual(fromHash(toHash(dear)), dear, name);
}
for (const bad of ['', ' Maria', '<b>', 'a'.repeat(31), '1st']) assert.ok(!isName(bad), bad);
for (const bad of ['', 'two words', '<b>', 'a'.repeat(21), '7']) assert.ok(!isWord(bad), bad);
const secret = name => Buffer.from(name).toString('base64url');
assert.equal(fromHash(`#${sit.id}.tj3abc.${secret('<img src=x>')}.20`), null, 'A link cannot smuggle in anything but a name');

for (const name of ['', 'Γιαγιά Ελένη']) {
  const dawn = makeDawn('2026-12-25', 20, name);
  assert.match(toHash(dawn), /^#[\w.-]+\d$/);
  assert.deepEqual(fromHash(toHash(dawn)), dawn, 'A dawn is carried as its morning alone');
}
for (const bad of ['20261301', '20260231', '2026122', '202612255', '00000000']) assert.equal(fromHash(`#${sit.id}.dawn-${bad}.20`), null, bad);
assert.equal(new Date(noonOn('2026-12-25')).getHours(), 12);

const gift = { startsAt: start, minutes: 20, people: [[4, 'φως'], [0, ''], [29, 'rain'], [11, "l'eau"]] };
assert.deepEqual(fromGift(toGift(gift)), gift, 'A gift is carried whole by its link');
assert.deepEqual(fromGift(toGift({ dawn: '2026-12-25', minutes: 20, people: gift.people })), { dawn: '2026-12-25', minutes: 20, people: gift.people });
const everyone = { startsAt: start, minutes: 45, people: Array.from({ length: 30 }, (_, seat) => [seat, 'ευγνωμοσύνη']) };
assert.deepEqual(fromGift(toGift(everyone)), everyone);
assert.ok(toGift(everyone).length < 1200, 'Even the fullest gift fits in a message');
for (const bad of ['#gift', '#gift.tj3abc..20', `#gift.tj3abc.${secret('0rain.0sun')}.20`, `#gift.tj3abc.${secret('0<b>')}.20`, `#gift.tj3abc.${secret('zrain')}.20`, toHash(sit)]) {
  assert.equal(fromGift(bad), null, bad);
}
assert.equal(fromHash(toGift(gift)), null);
assert.equal(peopleText(1), 'One person');
assert.equal(peopleText(7), 'Seven people');
assert.equal(peopleText(13), '13 people');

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
console.log('Passed: links carry a whole sit, whom it is for, and a gift; bad links are refused; phases and wording.');
