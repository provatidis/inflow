// Walks several people through one sit on a running relay:
//   node relay/check.mjs ws://localhost:8787 http://localhost:8765
//   node relay/check.mjs wss://in-flow-relay.provatidis.workers.dev https://provatidis.com
import assert from 'node:assert/strict';
import { makeSit } from '../dist/sit/link.mjs';

const [relay = 'ws://localhost:8787', origin = 'http://localhost:8765'] = process.argv.slice(2);
const room = makeSit(Date.now(), 1).id;

async function person(token = crypto.randomUUID(), { id = room, from = origin } = {}) {
  const socket = new WebSocket(`${relay}/${id}`, { headers: { Origin: from } });
  const heard = [];
  const waiting = [];
  socket.addEventListener('message', ({ data }) => {
    heard.push(data === 'pong' ? { type: 'pong' } : JSON.parse(data));
    waiting.splice(0).forEach(look => look());
  });
  await new Promise((resolve, reject) => {
    socket.addEventListener('open', resolve);
    socket.addEventListener('error', () => reject(Error('refused')));
  });
  return {
    socket, token, heard,
    say: message => socket.send(typeof message === 'string' ? message : JSON.stringify(message)),
    async hears(test, what) {
      const until = Date.now() + 5000;
      for (;;) {
        const found = heard.findIndex(test);
        if (found >= 0) return heard.splice(found, 1)[0];
        assert.ok(Date.now() < until, `Never heard: ${what}`);
        await new Promise(resolve => { waiting.push(resolve); setTimeout(resolve, 100); });
      }
    },
  };
}
const quiet = () => new Promise(resolve => setTimeout(resolve, 400));
const seats = (...expected) => message => message.type === 'seats' && message.seats.join() === expected.join();

await assert.rejects(person(undefined, { from: 'https://elsewhere.example' }), 'Other sites are refused');

const ana = await person();
const hello = await ana.hears(message => message.type === 'hello', 'hello');
assert.deepEqual(hello.seats, []);
assert.ok(Math.abs(hello.now - Date.now()) < 60000);
ana.say({ type: 'sit', token: ana.token });
assert.equal((await ana.hears(message => message.type === 'seat', 'a seat')).seat, 0);

const [ben, eva] = await Promise.all([person(), person()]);
ben.say({ type: 'sit', token: ben.token });
await ana.hears(seats(0, 1), 'Ben arriving');
eva.say({ type: 'sit', token: eva.token });
await ana.hears(seats(0, 1, 2), 'Eva arriving');

const goodbye = new Promise(resolve => ben.socket.addEventListener('close', () => resolve(true)));
ben.socket.close();
assert.ok(await Promise.race([goodbye, new Promise(resolve => setTimeout(resolve, 3000))]), 'A goodbye is answered, so that a dropped browser can return');
await ana.hears(seats(0, 2), 'Ben leaving');
const benAgain = await person(ben.token);
benAgain.say({ type: 'sit', token: ben.token });
assert.equal((await benAgain.hears(message => message.type === 'seat', 'the same seat')).seat, 1, 'A dropped connection returns to its own seat');

const benTwice = await person(ben.token);
benTwice.say({ type: 'sit', token: ben.token });
assert.equal((await benTwice.hears(message => message.type === 'seat', 'the same seat again')).seat, 1, 'A second connection takes over the seat');

ana.heard.length = 0;
ana.say({ type: 'felt', seconds: 50 });
assert.deepEqual((await ana.hears(message => message.type === 'felt', 'her own answer')).all, [{ seat: 0, seconds: 50 }]);
await quiet();
assert.ok(!eva.heard.some(message => message.type === 'felt'), 'Nobody sees answers before giving their own');
eva.say({ type: 'felt', seconds: 80 });
const both = [{ seat: 0, seconds: 50 }, { seat: 2, seconds: 80 }];
assert.deepEqual((await eva.hears(message => message.type === 'felt', 'both answers')).all, both);
assert.deepEqual((await ana.hears(message => message.type === 'felt', 'both answers')).all, both);

ana.say({ type: 'word', word: 'Ησυχία' });
assert.equal((await eva.hears(message => message.type === 'word', 'a word')).word, 'Ησυχία');
eva.heard.length = 0;
ana.say({ type: 'word', word: 'again' });
eva.say({ type: 'word', word: '<b>loud</b>' });
eva.say({ type: 'word', word: 'two words' });
eva.say({ type: 'felt', seconds: 10 });
eva.say('not json');
eva.say('x'.repeat(5000));
await quiet();
assert.ok(!eva.heard.some(message => message.type === 'word' || message.type === 'felt'), 'One plain word and one answer each');
eva.say('ping');
await eva.hears(message => message.type === 'pong', 'a pong');

// Lines stay on the water, and someone who comes later sits among them.
const lines = message => message.type === 'echoes';
eva.heard.length = 0;
benTwice.say({ type: 'sat' });
assert.deepEqual((await eva.hears(lines, 'the lines left so far')).echoes, [[0, 0], [1, 0], [2, 0]]);
for (const one of [ana, benTwice, eva]) one.socket.close();
await quiet();
const lea = await person();
const found = await lea.hears(message => message.type === 'hello', 'hello');
assert.deepEqual([found.seats, found.echoes], [[], [[0, 0], [1, 0], [2, 0]]], 'The lines are still there when everyone has gone');
lea.say({ type: 'sit', token: lea.token });
assert.equal((await lea.hears(message => message.type === 'seat', 'a seat of her own')).seat, 3, 'Nobody takes a seat whose line is still there');
await quiet();
assert.ok(!lea.heard.some(message => message.type === 'felt'), 'Earlier answers stay hidden until she gives her own');
lea.say({ type: 'felt', seconds: 70 });
assert.deepEqual((await lea.hears(message => message.type === 'felt', 'every answer')).all, [...both, { seat: 3, seconds: 70 }]);
assert.equal((await lea.hears(lines, 'her own line')).echoes.length, 4);

const stranger = await person(undefined, { id: makeSit(Date.now(), 1).id });
assert.deepEqual((await stranger.hears(message => message.type === 'hello', 'hello')).seats, [], 'Sits never mix');

const crowd = await Promise.all(Array.from({ length: 30 }, () => person()));
crowd.forEach(one => one.say({ type: 'sit', token: one.token }));
const placed = await Promise.all(crowd.map(one => one.hears(message => message.type === 'seat' || message.type === 'full', 'a seat or full')));
const given = placed.filter(({ type }) => type === 'seat').map(({ seat }) => seat);
assert.equal(new Set([3, ...given]).size, 30, 'Thirty people at once, thirty different seats, the oldest lines making room');
assert.equal(placed.filter(({ type }) => type === 'full').length, 1, 'The thirty-first is told the sit is full');

for (const one of [lea, stranger, ...crowd]) one.socket.close();
console.log('Passed: arriving, leaving, returning to a seat, private answers, single plain words, separate sits, lines that stay for later, and a full sit.');
process.exit(0);
