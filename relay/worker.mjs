import { DurableObject } from 'cloudflare:workers';

const SEATS = 30;
const CONNECTIONS = 60;
const FORGET_AFTER = 2 * 60 * 60 * 1000;
const LONGEST_FELT = 2 * 180 * 60;
const DAY = 24 * 60 * 60 * 1000;
const LINES_STAY = 30;

const today = () => Math.floor(Date.now() / DAY);

export default {
  async fetch(request, env) {
    const match = /^\/([a-z0-9]{20})$/.exec(new URL(request.url).pathname);
    if (!match) return new Response('Not found', { status: 404 });
    if (request.headers.get('Upgrade') !== 'websocket') return new Response('Expected a WebSocket', { status: 426 });
    if (!env.ALLOWED_ORIGINS.split(',').includes(request.headers.get('Origin'))) return new Response('Not allowed', { status: 403 });
    return env.SITS.getByName(match[1]).fetch(request);
  },
};

// One sit. It knows which seats are taken and, afterwards, which lines were left on the water:
// their seat, how long the sit felt from there, and the day. Each line stays for 30 days, for
// anyone who opens the link later. It holds no names, addresses, lengths or start times, and
// words pass through without being kept.
export class Sit extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
    this.createTable();
  }

  createTable() {
    // A seat has a day once someone has sat there to the end.
    this.ctx.storage.sql.exec('CREATE TABLE IF NOT EXISTS sitters (token TEXT PRIMARY KEY, seat INTEGER NOT NULL, felt INTEGER, spoke INTEGER NOT NULL DEFAULT 0, day INTEGER)');
  }

  async fetch() {
    // The table goes when a sit is forgotten, and someone may still come back to its link.
    this.createTable();
    this.fade();
    if (this.ctx.getWebSockets().length >= CONNECTIONS) return new Response('This sit is full', { status: 503 });
    const { 0: client, 1: server } = new WebSocketPair();
    this.ctx.acceptWebSocket(server);
    server.serializeAttachment({ token: null, seat: null, answered: false });
    server.send(JSON.stringify({ type: 'hello', now: Date.now(), seats: this.seats(), echoes: this.echoes() }));
    await this.ctx.storage.setAlarm(Date.now() + FORGET_AFTER);
    return new Response(null, { status: 101, webSocket: client });
  }

  sockets(except) {
    return this.ctx.getWebSockets().filter(socket => socket !== except && socket.readyState === WebSocket.OPEN);
  }

  seats(except) {
    const taken = this.sockets(except).map(socket => socket.deserializeAttachment()?.seat).filter(seat => Number.isInteger(seat));
    return [...new Set(taken)].sort((a, b) => a - b);
  }

  fade() {
    this.ctx.storage.sql.exec('DELETE FROM sitters WHERE day <= ?', today() - LINES_STAY);
  }

  // The lines left on the water, each with its age in days.
  echoes() {
    return this.ctx.storage.sql.exec('SELECT seat, day FROM sitters WHERE day IS NOT NULL ORDER BY seat').toArray().map(({ seat, day }) => [seat, today() - day]);
  }

  tell(message, { except, only = () => true } = {}) {
    const text = JSON.stringify(message);
    for (const socket of this.sockets(except)) {
      if (!only(socket.deserializeAttachment())) continue;
      try { socket.send(text); } catch {}
    }
  }

  webSocketMessage(socket, data) {
    if (typeof data !== 'string' || data.length > 256) return;
    let message;
    try { message = JSON.parse(data); } catch { return; }
    if (message?.type === 'sit') this.sit(socket, message.token);
    else if (message?.type === 'sat') this.sat(socket);
    else if (message?.type === 'felt') this.felt(socket, message.seconds);
    else if (message?.type === 'word') this.word(socket, message.word);
  }

  sit(socket, token) {
    const me = socket.deserializeAttachment();
    if (me.seat !== null || typeof token !== 'string' || !/^[a-z0-9-]{16,40}$/.test(token)) return;
    // Someone whose connection dropped may return before the old one is noticed as gone.
    for (const other of this.sockets(socket)) {
      if (other.deserializeAttachment()?.token !== token) continue;
      other.serializeAttachment({ token: null, seat: null, answered: false });
      other.close(4000, 'Continued elsewhere');
    }
    const sql = this.ctx.storage.sql;
    const taken = this.seats();
    const before = sql.exec('SELECT seat, felt FROM sitters WHERE token = ?', token).toArray()[0];
    // Lines left on the water keep their seats, so that two people never share one.
    const lines = sql.exec('SELECT seat FROM sitters WHERE day IS NOT NULL AND token != ? ORDER BY day, seat', token).toArray().map(row => row.seat);
    const free = Array.from({ length: SEATS }, (_, seat) => seat).filter(seat => !taken.includes(seat) && !lines.includes(seat));
    if (!free.length) {
      // On crowded water, the oldest line makes room.
      const oldest = lines.find(seat => !taken.includes(seat));
      if (oldest === undefined) {
        socket.send(JSON.stringify({ type: 'full' }));
        return;
      }
      sql.exec('DELETE FROM sitters WHERE seat = ? AND day IS NOT NULL', oldest);
      free.push(oldest);
      this.tell({ type: 'echoes', echoes: this.echoes() });
    }
    const seat = before && free.includes(before.seat) ? before.seat : free[0];
    sql.exec('INSERT INTO sitters (token, seat) VALUES (?, ?) ON CONFLICT (token) DO UPDATE SET seat = excluded.seat', token, seat);
    const answered = Number.isInteger(before?.felt);
    socket.serializeAttachment({ token, seat, answered });
    socket.send(JSON.stringify({ type: 'seat', seat }));
    this.tell({ type: 'seats', seats: this.seats() });
    if (answered) socket.send(JSON.stringify(this.answers()));
  }

  answers() {
    return { type: 'felt', all: this.ctx.storage.sql.exec('SELECT seat, felt AS seconds FROM sitters WHERE felt IS NOT NULL ORDER BY seat').toArray() };
  }

  // Someone has sat to the end, and their line stays.
  sat(socket) {
    const me = socket.deserializeAttachment();
    if (me.seat === null) return;
    const changed = this.ctx.storage.sql.exec('UPDATE sitters SET day = ? WHERE token = ? AND day IS NULL', today(), me.token);
    if (changed.rowsWritten) this.tell({ type: 'echoes', echoes: this.echoes() });
  }

  // Only people who have answered see the other answers, so that nobody is swayed.
  felt(socket, seconds) {
    const me = socket.deserializeAttachment();
    if (me.seat === null || me.answered || !Number.isInteger(seconds) || seconds < 1 || seconds > LONGEST_FELT) return;
    this.sat(socket);
    this.ctx.storage.sql.exec('UPDATE sitters SET felt = ? WHERE token = ?', seconds, me.token);
    socket.serializeAttachment({ ...me, answered: true });
    this.tell(this.answers(), { only: person => person?.answered });
  }

  word(socket, word) {
    const me = socket.deserializeAttachment();
    if (me.seat === null || typeof word !== 'string' || !/^\p{L}[\p{L}\p{M}'’-]{0,19}$/u.test(word)) return;
    const changed = this.ctx.storage.sql.exec('UPDATE sitters SET spoke = 1 WHERE token = ? AND spoke = 0', me.token);
    if (changed.rowsWritten) this.tell({ type: 'word', seat: me.seat, word });
  }

  async webSocketClose(socket) {
    await this.left(socket);
    // Answering the goodbye lets a dropped browser know at once, so that it can find its way back.
    try { socket.close(1000); } catch {}
  }

  async webSocketError(socket) { await this.left(socket); }

  async left(socket) {
    if (socket.deserializeAttachment()?.seat !== null) this.tell({ type: 'seats', seats: this.seats(socket) }, { except: socket });
    await this.ctx.storage.setAlarm(Date.now() + FORGET_AFTER);
  }

  async alarm() {
    const { sql } = this.ctx.storage;
    this.fade();
    if (this.sockets().length) {
      await this.ctx.storage.setAlarm(Date.now() + FORGET_AFTER);
      return;
    }
    // Nobody is here any more. Only the lines stay, with nothing that ties them to a browser.
    sql.exec('DELETE FROM sitters WHERE day IS NULL');
    sql.exec("UPDATE sitters SET token = 'line-' || seat, spoke = 0");
    const { oldest } = sql.exec('SELECT MIN(day) AS oldest FROM sitters').one();
    if (oldest === null) await this.ctx.storage.deleteAll();
    else await this.ctx.storage.setAlarm((oldest + LINES_STAY) * DAY);
  }
}
