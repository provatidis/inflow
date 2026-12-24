import { voices, greeting, createRoom, strike } from './bell.mjs';
import { createSea } from './sea.mjs';
import { createWater } from './water.mjs';
import { joinRelay } from './relay.mjs';
import { LENGTHS, makeSit, toHash, fromHash, endsAt, phaseAt, untilText, lengthText, feltRange } from './link.mjs';

const $ = id => document.getElementById(id);
const sit = fromHash(location.hash);
addEventListener('hashchange', () => location.reload());

const systemTheme = matchMedia('(prefers-color-scheme: dark)');
systemTheme.addEventListener('change', () => {
  let saved;
  try { saved = localStorage.getItem('next-thirty-theme'); } catch {}
  if (saved !== 'light' && saved !== 'dark') document.documentElement.dataset.theme = systemTheme.matches ? 'dark' : 'light';
});

if (sit) attend(sit); else make();

// Making a sit

function make() {
  let minutes = 20;
  let start = '10';
  $('lengths').innerHTML = LENGTHS.map(length => `<button type="button" data-length="${length}" aria-pressed="${length === minutes}">${length} <span>min</span></button>`).join('');
  const press = (group, chosen) => group.querySelectorAll('button').forEach(button => button.setAttribute('aria-pressed', String(button === chosen)));
  $('lengths').addEventListener('click', event => {
    const button = event.target.closest('button');
    if (!button) return;
    minutes = Number(button.dataset.length);
    press($('lengths'), button);
  });
  $('starts').addEventListener('click', event => {
    const button = event.target.closest('button');
    if (!button) return;
    start = button.dataset.start;
    press($('starts'), button);
    $('time-field').hidden = start !== 'time';
    $('time-error').textContent = '';
    if (start === 'time') {
      if (!$('time').value) {
        const next = new Date(Math.ceil((Date.now() + 300000) / 3600000) * 3600000);
        $('time').value = new Date(next - next.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
      }
      $('time').focus();
    }
  });
  $('make').addEventListener('submit', event => {
    event.preventDefault();
    const startsAt = start === 'time' ? new Date($('time').value).getTime() : Date.now() + Number(start) * 60000;
    if (!(startsAt > Date.now()) || startsAt > Date.now() + 60 * 86400000) {
      $('time-error').textContent = 'Choose a time in the next two months.';
      $('time').focus();
      return;
    }
    location.hash = toHash(makeSit(startsAt, minutes));
  });
}

// Attending a sit

function attend({ id, startsAt, minutes }) {
  const ending = endsAt({ startsAt, minutes });
  const length = lengthText(minutes * 60);
  const seconds = minutes * 60;
  const recede = Math.min(40, seconds * .3);
  let clockOffset = 0;
  let view = '';
  let seated = false;
  let seatedAt = 0;
  let stoodUp = false;
  let mine = null;
  let present = [];
  let reached = null;
  let full = false;
  let felt = null;
  let answers = new Map();
  let waitingWords = [];
  const clock = () => Date.now() + clockOffset;

  $('make').hidden = true;
  $('water').hidden = false;
  $('controls').hidden = false;
  const water = createWater($('water'), $('lines'));

  let token;
  try { token = sessionStorage.getItem(`in-flow-seat-${id}`); } catch {}
  token ||= crypto.randomUUID();
  try { sessionStorage.setItem(`in-flow-seat-${id}`, token); } catch {}

  // Sound. Everything is placed ahead of time on the audio clock, so that the bell and the
  // silence arrive when they should even if the page is slow to wake.

  let audio = null;
  let room = null;
  let sea = null;
  let bell = null;
  let lateBell = null;
  let anchor = 0;
  let nextGreeting = 0;

  async function readyAudio() {
    try {
      const Audio = window.AudioContext || window.webkitAudioContext;
      if (!Audio) return false;
      // Lets an iPhone play the bell even when its silent switch is on.
      if (navigator.audioSession) navigator.audioSession.type = 'playback';
      audio ??= new Audio();
      room ??= createRoom(audio, audio.destination);
      await audio.resume();
      return audio.state === 'running';
    } catch { return false; }
  }
  const onAudio = moment => audio.currentTime + (moment - clock()) / 1000;
  const drift = () => audio.currentTime - clock() / 1000;

  function compose() {
    if (!seated || audio?.state !== 'running') return;
    const now = clock();
    anchor = drift();
    if (now < startsAt) {
      bell?.fade(.05);
      bell = strike(audio, room, voices(water.seats()), onAudio(startsAt));
    }
    if (now < ending) {
      sea ??= createSea(audio, room);
      sea.gather(water.seats(), 5);
      sea.plan({ riseAt: onAudio(startsAt + 3000), riseFor: Math.min(14, seconds * .2), fallAt: onAudio(ending) - recede, fallFor: recede });
      // If your eyes are still closed well after the silence, your own tone calls you softly.
      lateBell?.fade(.05);
      lateBell = strike(audio, room, [greeting(mine)], onAudio(ending + 45000), .05);
    }
  }

  function greet(seat) {
    if (audio?.state !== 'running') return;
    const order = water.seats();
    const index = Math.max(0, order.indexOf(seat));
    const at = Math.max(audio.currentTime + .02, nextGreeting);
    nextGreeting = at + .13;
    strike(audio, room, [greeting(seat, index ? voices(order)[index].pan : 0)], at, .03);
  }

  function hush() {
    bell?.fade(1);
    lateBell?.fade(.05);
    sea?.hush(2);
    bell = lateBell = null;
  }

  let wakeLock = null;
  async function stayAwake() {
    try { wakeLock ??= await navigator.wakeLock?.request('screen'); wakeLock?.addEventListener('release', () => { wakeLock = null; }); } catch {}
  }
  function mayRest() { wakeLock?.release().catch(() => {}); wakeLock = null; }

  // The others

  function gather() {
    const shown = new Set(present);
    if (mine !== null) shown.add(mine);
    if (felt !== null) for (const seat of answers.keys()) shown.add(seat);
    water.gather([...shown], mine);
  }

  const relay = joinRelay(id, {
    clock(offset) { clockOffset = offset; },
    reach(now) { reached = now; update(); },
    seats(seats) {
      const before = present;
      present = seats;
      gather();
      const phase = phaseAt({ startsAt, minutes }, clock());
      if (seated && phase === 'arriving') {
        const arrived = seats.filter(seat => !before.includes(seat) && seat !== mine);
        arrived.forEach(greet);
        if (arrived.length) $('announcement').textContent = 'Someone has arrived.';
        compose();
      } else if (seated && phase === 'sitting') sea?.gather(water.seats(), 6);
      update();
    },
    seat(seat) {
      const first = mine === null;
      mine = seat;
      gather();
      if (first && view === 'here') greet(seat);
      compose();
    },
    full() {
      full = true;
      seated = false;
      mine = null;
      hush();
      mayRest();
      gather();
      update();
    },
    felt(all) {
      answers = new Map(all.map(({ seat, seconds: long }) => [seat, long]));
      if (felt !== null) { gather(); tell(); }
    },
    word(seat, word) {
      if (view === 'telling') float(seat, word); else waitingWords.push([seat, word]);
    },
  });

  // Taking and leaving a seat

  $('take-seat').addEventListener('click', async () => {
    const sound = await readyAudio();
    stayAwake();
    seated = true;
    stoodUp = false;
    seatedAt = clock();
    relay.sit(token);
    update(true);
    if (!sound) $('note').textContent = 'Sound is unavailable in this browser. The sit will still begin and end on time.';
    // Without the others, you still have a seat of your own.
    setTimeout(() => {
      if (!seated || mine !== null) return;
      mine = 0;
      gather();
      if (view === 'here') greet(0);
      compose();
    }, 1500);
  });
  function stand() {
    seated = false;
    stoodUp = true;
    mine = null;
    relay.rise();
    hush();
    mayRest();
    gather();
    update(true);
  }
  $('stand').addEventListener('click', stand);
  $('leave').addEventListener('click', stand);

  let settling;
  function stir() {
    $('night').classList.add('stirred');
    clearTimeout(settling);
    settling = setTimeout(() => $('night').classList.remove('stirred'), 5000);
  }
  $('night').addEventListener('pointerup', event => { if (event.target === $('night')) stir(); });
  for (const type of ['pointerdown', 'keydown']) {
    addEventListener(type, () => {
      if (clock() >= ending) { lateBell?.fade(.05); lateBell = null; }
      if (seated && audio && audio.state !== 'running') readyAudio().then(ready => ready && compose());
    });
  }
  document.addEventListener('visibilitychange', () => {
    if (document.hidden || !seated) return;
    if (clock() < ending) { stayAwake(); audio?.resume().then(compose, () => {}); }
  });

  $('share').addEventListener('click', async () => {
    const shared = { title: 'Sit together', text: `${length} together, ${when()}.`, url: location.href };
    try {
      if (navigator.share) { await navigator.share(shared); return; }
      await navigator.clipboard.writeText(location.href);
      $('share').textContent = 'Link copied';
      setTimeout(() => { $('share').textContent = 'Share the link'; }, 2500);
    } catch (error) {
      if (error.name !== 'AbortError') $('note').textContent = `Copy this link: ${location.href}`;
    }
  });

  // Returning

  const range = feltRange(minutes);
  Object.assign($('felt'), { min: range.min, max: range.max, step: range.step });
  $('felt').value = range.min;
  $('felt').setAttribute('aria-valuetext', 'Not answered yet');
  $('felt').addEventListener('input', () => {
    const text = lengthText(Number($('felt').value));
    $('felt-text').textContent = text;
    $('felt').setAttribute('aria-valuetext', text);
    $('answer').disabled = false;
  });
  // Someone who came late sat for less than the others, so their time is theirs alone.
  const late = () => seatedAt > startsAt + 60000;
  const sat = () => late() ? Math.max(range.step, Math.round((ending - seatedAt) / 1000 / range.step) * range.step) : seconds;
  $('ask').addEventListener('submit', event => {
    event.preventDefault();
    if ($('answer').disabled) return;
    felt = Number($('felt').value);
    if (late()) answers = new Map([[mine, felt]]);
    else {
      answers.set(mine, felt);
      relay.felt(felt);
    }
    gather();
    update(true);
    tell();
    waitingWords.splice(0).forEach(([seat, word]) => float(seat, word));
  });

  const small = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'];
  function tell() {
    const actual = lengthText(sat());
    water.showFelt(answers, sat(), actual);
    const different = new Set(answers.values()).size;
    write('heading', `It was ${actual}.`);
    write('detail', `It felt like ${lengthText(felt)} to you.` + (answers.size < 2 ? ''
      : different === 1 ? ' It felt the same to everyone here.'
      : ` The same ${sat() === 60 ? 'minute' : actual}, ${small[different] ?? different} different lengths.`));
    keep();
  }

  // Your own sea stays in this browser, together with everything else in flow remembers.
  function keep() {
    try {
      const saved = JSON.parse(localStorage.getItem('in-flow-sea')) ?? [];
      const others = saved.filter(one => one.id !== id);
      const sitting = { id, startsAt, seconds: sat(), felt, lines: [...answers].filter(([seat]) => seat !== mine).map(([, long]) => long) };
      localStorage.setItem('in-flow-sea', JSON.stringify([...others, sitting].slice(-1000)));
    } catch {}
  }

  function float(seat, word) {
    const drop = document.createElement('span');
    drop.textContent = word;
    drop.style.top = `${water.heightOf(seat)}px`;
    drop.style.left = `${28 + (seat * 61.8) % 44}%`;
    drop.addEventListener('animationend', () => drop.remove());
    $('words').append(drop);
  }
  $('word-form').addEventListener('submit', event => {
    event.preventDefault();
    const word = $('word').value.trim();
    if (!/^\p{L}[\p{L}\p{M}'’-]{0,19}$/u.test(word)) {
      $('word-note').textContent = 'Just one word, in letters.';
      $('word').focus();
      return;
    }
    if (reached) relay.word(word); else float(mine, word);
    $('word-form').hidden = true;
    $('announcement').textContent = `Your word is on the water: ${word}`;
  });

  $('save-picture').addEventListener('click', () => {
    const day = new Intl.DateTimeFormat(undefined, { dateStyle: 'long' }).format(startsAt);
    const card = water.picture({ title: `${lengthText(sat())}${answers.size > 1 ? ', together' : ''}`, detail: day });
    card.toBlob(async blob => {
      const file = new File([blob], `in-flow-${new Date(startsAt).toISOString().slice(0, 10)}.png`, { type: 'image/png' });
      if (navigator.canShare?.({ files: [file] }) && matchMedia('(pointer: coarse)').matches) {
        try { await navigator.share({ files: [file] }); return; } catch (error) { if (error.name === 'AbortError') return; }
      }
      const link = document.createElement('a');
      link.href = URL.createObjectURL(blob);
      link.download = file.name;
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 10000);
    });
  });
  $('another').addEventListener('click', () => { location.href = location.pathname; });

  // What is on the page right now

  function when() {
    const date = new Date(startsAt);
    const today = date.toDateString() === new Date().toDateString();
    const time = new Intl.DateTimeFormat(undefined, { hour: '2-digit', minute: '2-digit' }).format(date);
    return today ? `at ${time}` : `${new Intl.DateTimeFormat(undefined, { weekday: 'long', day: 'numeric', month: 'long' }).format(date)} at ${time}`;
  }
  function write(element, text) { if ($(element).textContent !== text) $(element).textContent = text; }

  function update(focus = false) {
    const now = clock();
    const phase = phaseAt({ startsAt, minutes }, now);
    const next = phase === 'arriving' ? (seated ? 'here' : 'arriving')
      : phase === 'sitting' ? (seated ? 'sitting' : 'begun')
      : seated && mine !== null ? (felt === null ? 'asking' : 'telling') : 'over';
    const until = untilText(startsAt - now);
    if (next === 'arriving') {
      write('heading', stoodUp ? 'You left quietly.' : 'Your place is waiting.');
      write('detail', `${length} together, ${until === 'in a moment' ? 'beginning in a moment' : `beginning ${until}, ${when()}`}.`);
    } else if (next === 'here') {
      write('heading', "You're here.");
      write('detail', until === 'in a moment' ? 'The bell rings in a moment. Let your eyes close.' : `Settle in. The bell rings ${until}, ${when()}.`);
    } else if (next === 'sitting') {
      write('heading', 'Sitting.');
      write('detail', 'The silence will tell you when it ends.');
    } else if (next === 'begun') {
      write('heading', stoodUp ? 'You left quietly.' : 'The sit has begun.');
      write('detail', stoodUp ? 'The others are still sitting. Your place is here if you want it.' : 'You can still join, quietly.');
    } else if (next === 'asking') {
      write('heading', 'How long did that feel?');
      write('detail', 'Go with your first guess.');
    } else if (next === 'over') {
      write('heading', 'This sit has ended.');
      write('detail', 'Begin another whenever you like.');
    }
    write('take-seat', next === 'begun' ? (stoodUp ? 'Come back quietly' : 'Join quietly') : 'Take your seat');
    $('take-seat').disabled = full;
    if (['arriving', 'here', 'begun'].includes(next)) {
      write('note', full ? 'Every place in this sit is taken.'
        : reached === false ? "You can't sense the others right now. The sit still begins on time."
        : next === 'here' ? 'Keep this page open, with the sound on.' : '');
    }
    if (next === view) return;
    const before = view;
    view = next;
    document.body.dataset.view = view;
    document.querySelectorAll('[data-view]').forEach(part => {
      if (part !== document.body) part.hidden = !part.dataset.view.split(' ').includes(view);
    });
    if (!['arriving', 'here', 'begun'].includes(view)) write('note', '');
    if (view === 'sitting' && before === 'begun') compose();
    if (view === 'asking') { $('night').classList.remove('stirred'); mayRest(); }
    if (focus || before) $('heading').focus({ preventScroll: true });
    if (before) scrollTo({ top: 0 });
  }

  let rippling = false;
  function tick() {
    const now = clock();
    if (seated && !rippling && startsAt - now < 400 && startsAt > now) {
      rippling = true;
      setTimeout(() => { if (seated) water.ring(voices(water.seats())); }, startsAt - now);
    }
    // After an interruption the audio clock lags behind, and everything ahead has to be placed again.
    if (seated && audio?.state === 'running' && now < ending && Math.abs(drift() - anchor) > .35) compose();
    update();
  }
  update();
  setInterval(tick, 200);
}
