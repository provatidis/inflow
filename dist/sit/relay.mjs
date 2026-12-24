const local = ['localhost', '127.0.0.1'].includes(location.hostname);
const RELAY = local ? 'ws://localhost:8787' : 'wss://in-flow-relay.provatidis.workers.dev';

// Keeps a quiet connection to the others in a sit, and finds its way back when it drops.
export function joinRelay(id, on) {
  let socket = null;
  let token = null;
  let answer = null;
  let done = false;
  let retry = 0;
  let timer = null;
  let heardAt = 0;
  let finished = false;

  const open = () => socket?.readyState === WebSocket.OPEN;
  const say = message => { if (open()) socket.send(JSON.stringify(message)); };

  function connect() {
    clearTimeout(timer);
    if (finished || open() || socket?.readyState === WebSocket.CONNECTING) return;
    let current;
    try { current = new WebSocket(`${RELAY}/${id}`); } catch { return again(); }
    socket = current;
    current.addEventListener('message', ({ data }) => {
      if (current !== socket) return;
      heardAt = Date.now();
      if (data === 'pong') return;
      const message = JSON.parse(data);
      if (message.type === 'hello') {
        retry = 0;
        on.reach(true);
        on.clock(message.now - Date.now());
        on.echoes(message.echoes ?? []);
        on.seats(message.seats);
        if (token) say({ type: 'sit', token });
      } else if (message.type === 'seats') on.seats(message.seats);
      else if (message.type === 'echoes') on.echoes(message.echoes);
      else if (message.type === 'seat') {
        on.seat(message.seat);
        if (done) say({ type: 'sat' });
        if (answer !== null) say({ type: 'felt', seconds: answer });
      } else if (message.type === 'full') on.full();
      else if (message.type === 'felt') on.felt(message.all);
      else if (message.type === 'word') on.word(message.seat, message.word);
    });
    current.addEventListener('close', ({ code }) => {
      if (current !== socket) return;
      socket = null;
      if (code === 4000) finished = true;
      if (finished) return;
      on.reach(false);
      again();
    });
  }

  function again() {
    retry += 1;
    clearTimeout(timer);
    timer = setTimeout(connect, Math.min(15000, 500 * 2 ** retry) * (.7 + Math.random() * .6));
  }

  // A phone can lose its connection without ever being told, so silence counts as a loss.
  function renew() {
    const lost = socket;
    socket = null;
    lost?.close();
    connect();
  }
  function check(patience) {
    if (open() && Date.now() - heardAt > patience) { on.reach(false); renew(); }
    else if (open()) socket.send('ping');
    else connect();
  }
  const pulse = setInterval(check, 20000, 55000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) check(70000); });
  addEventListener('online', renew);
  connect();

  return {
    sit(mine) {
      token = mine;
      answer = null;
      done = false;
      say({ type: 'sit', token });
    },
    // You sat to the end, and your line stays on the water.
    sat() { done = true; say({ type: 'sat' }); },
    felt(seconds) { answer = seconds; say({ type: 'felt', seconds }); },
    word(word) { say({ type: 'word', word }); },
    // Gives up the seat but keeps watching, so that you can come back.
    rise() {
      token = null;
      renew();
    },
    finish() { finished = true; clearInterval(pulse); clearTimeout(timer); socket?.close(); },
  };
}
