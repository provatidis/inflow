import { SEATS, voices, closing, greeting, strike } from './bell.mjs';
import { createSea } from './sea.mjs';
import { createWater } from './water.mjs';
import { joinRelay } from './relay.mjs';
import { receive } from './gift.mjs';
import { ownDawn, keepDawn, dawnOn, dawnNow, journeyOf } from './dawn.mjs';
import { LENGTHS, makeSit, makeDawn, noonOn, toHash, fromHash, toGift, fromGift, isName, isWord, endsAt, phaseAt, untilText, lengthText, numberText, peopleText, feltRange, LINES_STAY } from './link.mjs';
import { $, write, show, dayText, openSound, float, share, remind, savePicture } from './page.mjs';

const sit = fromHash(location.hash);
const gift = fromGift(location.hash);
const page = location.origin + location.pathname;
addEventListener('hashchange', () => location.reload());

const systemTheme = matchMedia('(prefers-color-scheme: dark)');
systemTheme.addEventListener('change', () => {
  let saved;
  try { saved = localStorage.getItem('next-thirty-theme'); } catch {}
  if (saved !== 'light' && saved !== 'dark') document.documentElement.dataset.theme = systemTheme.matches ? 'dark' : 'light';
});

if (gift) receive(gift); else if (sit) attend(sit); else make();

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
    $('dawn-field').hidden = start !== 'dawn';
    $('time-error').textContent = '';
    if (start === 'time') {
      if (!$('time').value) {
        const next = new Date(Math.ceil((Date.now() + 300000) / 3600000) * 3600000);
        $('time').value = new Date(next - next.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
      }
      $('time').focus();
    }
    if (start === 'dawn' && !$('morning').value) {
      const today = isoDay(new Date());
      const tomorrow = new Date();
      tomorrow.setDate(tomorrow.getDate() + 1);
      $('morning').value = ownDawn('', today).time > Date.now() ? today : isoDay(tomorrow);
    }
  });
  $('make').addEventListener('submit', event => {
    event.preventDefault();
    const dawn = start === 'dawn';
    const startsAt = dawn ? ($('morning').value ? ownDawn('', $('morning').value).time : NaN)
      : start === 'time' ? new Date($('time').value).getTime() : Date.now() + Number(start) * 60000;
    if (!(startsAt > Date.now()) || startsAt > Date.now() + 60 * 86400000) {
      $('time-error').textContent = !dawn ? 'Choose a time in the next two months.'
        : $('morning').value === isoDay(new Date()) ? 'Today the sun has already risen where you are. Choose another morning.' : 'Choose a morning in the next two months.';
      $(dawn ? 'morning' : 'time').focus();
      return;
    }
    const name = $('name').value.trim().replace(/\s+/g, ' ');
    if (name && !isName(name)) {
      $('name-note').textContent = 'Just a name, beginning with a letter.';
      $('name').focus();
      return;
    }
    location.hash = toHash(dawn ? makeDawn($('morning').value, minutes, name) : makeSit(startsAt, minutes, name));
  });
  if (location.hash === '#for') $('name').focus();
}

// A day as a date field writes it, on the local calendar.
function isoDay(date) {
  return [date.getFullYear(), date.getMonth() + 1, date.getDate()].map(part => String(part).padStart(2, '0')).join('-');
}

// Attending a sit, or sitting later with the lines of those who did

const SETTLING = 16000;

function attend({ id, startsAt: start, dawn, minutes, name }) {
  // A sit at dawn has no single start. It begins for each person at their own sunrise.
  let sunrise = dawn ? ownDawn(id, dawn) : null;
  let firstStart = dawn ? sunrise.time : start;
  let firstEnding = endsAt({ startsAt: firstStart, minutes });
  let startsAt = firstStart;
  let ending = firstEnding;
  const length = lengthText(minutes * 60);
  const together = name ? `for ${name}` : 'together';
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
  const words = new Map();
  // Everyone who was there when the silence came. They stay on the water when they close the page.
  let sitters = null;
  // The lines left by everyone who has sat here, with their age in days.
  let echoes = new Map();
  let echoing = false;
  const cameLater = () => startsAt > firstStart;
  const clock = () => Date.now() + clockOffset;
  const journey = dawn ? journeyOf(dawn) : null;
  const passing = () => Boolean(dawn) && clock() < journey.ends;
  // At dawn nobody's time runs on without you, so you always get the full length.
  const missed = () => clock() >= (dawn ? firstStart : firstEnding);

  $('make').hidden = true;
  $('water').hidden = false;
  $('controls').hidden = false;
  const water = createWater($('water'), $('lines'));

  let token;
  try { token = sessionStorage.getItem(`in-flow-seat-${id}`); } catch {}
  token ||= crypto.randomUUID();
  try { sessionStorage.setItem(`in-flow-seat-${id}`, token); } catch {}

  // Afterwards the page can be closed and opened again, and the sit is still there.
  const kept = recall(id);
  if (kept) {
    seated = true;
    ({ seat: mine, seatedAt, startsAt, felt } = kept);
    ending = endsAt({ startsAt, minutes });
    sitters = kept.people.map(([seat]) => seat);
    for (const [seat, long, word] of kept.people) {
      if (long !== null) answers.set(seat, long);
      if (word) words.set(seat, word);
    }
  }

  // Sound. Everything is placed ahead of time on the audio clock, so that the bell and the
  // silence arrive when they should even if the page is slow to wake.

  let audio = null;
  let room = null;
  let sea = null;
  let bell = null;
  let lastBell = null;
  let lateBell = null;
  let anchor = 0;
  let nextGreeting = 0;

  async function readyAudio() {
    const sound = await openSound();
    if (sound) ({ audio, room } = sound);
    return Boolean(sound);
  }
  const onAudio = moment => audio.currentTime + (moment - clock()) / 1000;
  const drift = () => audio.currentTime - clock() / 1000;

  // While you sit you hear the sea, and the silence after it is the end. Or you hear nothing but the
  // bell, which then comes back softly to end the sit.
  let withSea = true;
  try { withSea = localStorage.getItem('in-flow-sit-sound') !== 'bell'; } catch {}
  function renderSound() {
    $('with-sea').setAttribute('aria-pressed', String(withSea));
    $('bell-only').setAttribute('aria-pressed', String(!withSea));
    write('quiet-sea', withSea ? 'Quiet the sea' : 'Bring back the sea');
    $('sounds').hidden = $('quiet-sea').hidden = !audio;
  }
  function chooseSound(sea) {
    withSea = sea;
    try { localStorage.setItem('in-flow-sit-sound', sea ? 'sea' : 'bell'); } catch {}
    renderSound();
    // Brought back in the middle of a sit, the sea returns soon after the touch that asked for it.
    compose(clock() < startsAt ? undefined : 3);
    update();
  }
  $('with-sea').addEventListener('click', () => {
    chooseSound(true);
    // A few seconds of it, unless the bell is about to ring.
    if (startsAt - clock() > 8000) sea?.listen();
  });
  $('bell-only').addEventListener('click', () => chooseSound(false));
  $('quiet-sea').addEventListener('click', () => { chooseSound(!withSea); stir(); });

  function compose(riseFor = Math.min(14, seconds * .2)) {
    if (!seated || kept || audio?.state !== 'running') return;
    const now = clock();
    anchor = drift();
    if (now < startsAt) {
      bell?.fade(.05);
      bell = strike(audio, room, voices(water.seats()), onAudio(startsAt));
    }
    if (now < ending) {
      lastBell?.fade(.05);
      lastBell = null;
      if (withSea) {
        sea ??= createSea(audio, room);
        sea.gather(water.seats(), now < startsAt ? .5 : 5);
        sea.plan({ riseAt: onAudio(startsAt + 3000), riseFor, fallAt: onAudio(ending) - recede, fallFor: recede });
      } else {
        sea?.hush(2);
        lastBell = strike(audio, room, closing(water.seats()), onAudio(ending), .05);
      }
      // If your eyes are still closed well after the end, your own tone calls you softly.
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
    lastBell?.fade(.05);
    lateBell?.fade(.05);
    sea?.hush(2);
    bell = lastBell = lateBell = null;
  }

  let wakeLock = null;
  async function stayAwake() {
    try { wakeLock ??= await navigator.wakeLock?.request('screen'); wakeLock?.addEventListener('release', () => { wakeLock = null; }); } catch {}
  }
  function mayRest() { wakeLock?.release().catch(() => {}); wakeLock = null; }

  // The others

  function gather() {
    const shown = new Set(sitters ?? present);
    if (mine !== null) shown.add(mine);
    if (felt !== null) for (const seat of answers.keys()) shown.add(seat);
    const before = new Map([...echoes].filter(([seat]) => !shown.has(seat)));
    water.gather([...shown, ...before.keys()], mine, before);
  }

  const relay = joinRelay(id, {
    clock(offset) { clockOffset = offset; },
    reach(now) {
      reached = now;
      if (view === 'telling') $('stay-note').hidden = !now;
      update();
    },
    echoes(lines) {
      echoes = new Map(lines);
      gather();
      compose();
      if (kept) tell();
      if (name && view === 'telling') offer();
      update();
    },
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
      } else if (seated && phase === 'sitting') {
        if (withSea) sea?.gather(water.seats(), 6); else compose();
      }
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
      hear(seat, word);
    },
  });

  function hear(seat, word) {
    // While you still sit, a word belongs to the people it was left among.
    if (seated && !kept && clock() < ending) return;
    if (name) words.set(seat, word);
    if (view !== 'telling') {
      if (view === 'asking') waitingWords.push([seat, word]);
      return;
    }
    float(water, seat, word);
    if (name) { offer(); keep(); }
  }

  // Taking and leaving a seat

  $('take-seat').addEventListener('click', async () => {
    await readyAudio();
    renderSound();
    stayAwake();
    if (missed()) settleAmongEchoes();
    seated = true;
    stoodUp = false;
    seatedAt = clock();
    relay.sit(token);
    update(true);
    // Without the others, you still have a seat of your own.
    setTimeout(() => {
      if (!seated || mine !== null) return;
      mine = Array.from({ length: SEATS }, (_, seat) => seat).find(seat => !echoes.has(seat)) ?? 0;
      gather();
      if (view === 'here') greet(mine);
      compose();
    }, 1500);
  });
  // The sit is over, but its lines are still here: you get the same length, beginning shortly.
  function settleAmongEchoes() {
    echoing = true;
    startsAt = clock() + SETTLING;
    ending = endsAt({ startsAt, minutes });
    token = crypto.randomUUID();
    try { sessionStorage.setItem(`in-flow-seat-${id}`, token); } catch {}
    rippling = false;
    sitters = null;
  }
  function stand() {
    echoing = false;
    startsAt = firstStart;
    ending = firstEnding;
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

  for (const button of [$('share'), $('share-again')]) {
    button.addEventListener('click', () => share({
      title: name ? `Sit for ${name}` : 'Sit together',
      text: passing() ? `${length} ${together}, each of us at our own sunrise, on ${dayText(noonOn(dawn))}.`
        : !missed() ? `${length} ${together}, ${when()}.` : `${length} ${together}, whenever you like. The lines of those who sat are still there.`,
      url: page + location.hash,
    }, button));
  }

  $('remind').addEventListener('click', () => remind({ id, startsAt, minutes, title: `${name ? `Sit for ${name}` : 'Sit together'}${dawn ? ' at dawn' : ''}`, url: page + location.hash }));

  // Your own sunrise

  function riseAt(found) {
    sunrise = keepDawn(id, found);
    if (seated) return;
    startsAt = firstStart = found.time;
    ending = firstEnding = endsAt({ startsAt, minutes });
    update();
  }
  // How the search for it is going: 'looking', 'found', 'refused' or 'lost'.
  let search = '';
  function byHand(why) {
    search = why;
    $('own-dawn').value = new Date(firstStart - new Date(firstStart).getTimezoneOffset() * 60000).toISOString().slice(11, 16);
    $('dawn-by-hand').hidden = false;
    update();
    $('dawn-by-hand').scrollIntoView({ block: 'nearest' });
  }
  if (dawn) {
    document.body.classList.add('dawn');
    document.body.style.setProperty('--length', `${seconds}s`);
    $('dawn-help').hidden = false;
    $('find-dawn').addEventListener('click', () => {
      if (!navigator.geolocation) { byHand('lost'); return; }
      search = 'looking';
      update();
      navigator.geolocation.getCurrentPosition(({ coords }) => {
        search = 'found';
        $('dawn-by-hand').hidden = true;
        riseAt(dawnOn(dawn, { north: coords.latitude, east: coords.longitude }));
      }, ({ code }) => byHand(code === 1 ? 'refused' : 'lost'), { maximumAge: 86400000, timeout: 15000 });
    });
    $('own-dawn').addEventListener('change', () => {
      const time = new Date(`${dawn}T${$('own-dawn').value}`).getTime();
      if (!Number.isFinite(time)) return;
      search = 'set';
      riseAt({ time, sun: 'rises' });
    });
  }
  const place = () => sunrise.name ? `in ${sunrise.name}` : 'where you are';
  function dawnText(until) {
    const where = place()[0].toUpperCase() + place().slice(1);
    const soon = until === 'in a moment' ? until : `${until}, ${when()}`;
    return sunrise.sun === 'below' ? `${where} the sun stays below the horizon that day. You sit when it comes closest, ${soon}.`
      : sunrise.sun === 'above' ? `${where} the sun never sets that day. You sit when it is lowest, ${soon}.`
      : sunrise.name || sunrise.exact ? `${where} the sun rises ${soon}.`
      : `Your browser doesn't say where you are, so this is a guess: the sun rises ${soon}.`;
  }
  const dawnToday = () => new Date(firstStart).toDateString() === new Date(clock()).toDateString();
  function passedText() {
    if (!dawnToday()) return `This dawn was on ${dayText(noonOn(dawn))}. `;
    if (!sunrise.name && !sunrise.exact) return 'The sun has probably risen where you are. ';
    return sunrise.sun === 'rises' ? `The sun rose ${place()} at ${timeText(firstStart)}. ` : 'Your time in this dawn has passed. ';
  }
  // Where the dawn is at this moment, looked up once a minute.
  let dawnIs = '';
  let lookedAt = -Infinity;
  function whereDawnIs() {
    const now = clock();
    if (Math.abs(now - lookedAt) >= 60000) { lookedAt = now; dawnIs = now < journey.begins ? `This dawn begins over the Pacific ${untilText(journey.begins - now)}.` : dawnNow(now); }
    return dawnIs;
  }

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
    waitingWords.splice(0).forEach(([seat, word]) => float(water, seat, word));
  });

  function tell() {
    const actual = lengthText(sat());
    water.showFelt(answers, sat(), actual);
    const different = new Set(answers.values()).size;
    // Coming back to a sit, the first thing to know is that others have been here since.
    const since = kept ? [...echoes.keys()].filter(seat => !kept.people.some(([one]) => one === seat)).length : 0;
    write('heading', since ? `${peopleText(since)} ${since === 1 ? 'has' : 'have'} sat with your ${kept.people.length === 1 ? 'line' : 'lines'} since.` : `It was ${actual}.`);
    write('detail', `${since ? `It was ${actual}. ` : ''}It felt like ${lengthText(felt)} to you.` + (answers.size < 2 ? ''
      : different === 1 ? ' It felt the same to everyone here.'
      : ` The same ${sat() === 60 ? 'minute' : actual}, ${numberText(different)} different lengths.`));
    if (name) offer();
    $('stay-note').hidden = !reached;
    write('stay-text', passing() && !cameLater() ? `${whereDawnIs()} Whoever it reaches next will sit with your line too, and it stays for ${LINES_STAY} days.`
      : cameLater() || dawn ? `Whoever comes next will sit with your line too, for ${LINES_STAY} days.`
      : `Someone missed it? The same link stays open, and they can sit with your ${water.seats().length === 1 ? 'line' : 'lines'}. Each line stays for ${LINES_STAY} days.`);
    keep();
  }

  // When the sit was for someone, it can be given to them.

  const people = () => water.seats().map(seat => [seat, answers.get(seat) ?? null, words.get(seat) ?? '']);
  function offer() {
    const all = people();
    const link = page + toGift({ startsAt, dawn: cameLater() ? undefined : dawn, minutes, people: all.map(([seat, , word]) => [seat, word]) });
    $('see-gift').href = link;
    const spoken = all.filter(([, , word]) => word).length;
    const lines = all.length === 1 ? 'your line' : `${numberText(all.length)} lines`;
    const left = spoken ? `, ${numberText(spoken)} ${spoken === 1 ? 'word' : 'words'}` : '';
    write('give-note', all.length === 1 ? `A page with ${lines}${left} and your bell.`
      : `A page with your ${lines}${left} so far, and the bell you make together. ${cameLater() ? `${name} may already have one from before you came.` : "It's enough if one of you sends it."}`);
    return link;
  }
  if (name) {
    $('giving').hidden = false;
    $('give').textContent = `Give it to ${name}`;
    $('save-picture').className = 'secondary';
    $('word-label').textContent = `Leave one word for ${name}`;
    $('word-note').textContent = `It floats for a minute, and goes with what you give ${name}.`;
    $('give').addEventListener('click', () => share({ title: 'For you', text: 'This is for you.', url: offer() }, $('give')));
  }

  // Your own sea stays in this browser, together with everything else in flow remembers.
  function keep() {
    if (kept) return;
    try {
      const others = pastSits().filter(one => one.id !== id);
      const lines = [...answers].filter(([seat]) => seat !== mine).map(([, long]) => long);
      const sitting = { id, startsAt, seconds: sat(), felt, lines, seat: mine, seatedAt, people: people(), ...(name && { name }) };
      localStorage.setItem('in-flow-sea', JSON.stringify([...others, sitting].slice(-1000)));
    } catch {}
  }
  $('word-form').addEventListener('submit', event => {
    event.preventDefault();
    const word = $('word').value.trim();
    if (!isWord(word)) {
      $('word-note').textContent = 'Just one word, in letters.';
      $('word').focus();
      return;
    }
    if (reached) relay.word(word); else hear(mine, word);
    $('word-form').hidden = true;
    $('announcement').textContent = `Your word is on the water: ${word}`;
  });

  $('save-picture').addEventListener('click', () => {
    const everyone = water.seats().length;
    const day = dawn && !cameLater() ? `at dawn, ${dayText(startsAt)}` : dayText(startsAt);
    savePicture(water.picture(name
      ? { title: `${peopleText(everyone)} sat for ${name}`, detail: `${length}, ${day}` }
      : { title: `${lengthText(sat())}${everyone > 1 ? ', together' : ''}`, detail: day[0].toUpperCase() + day.slice(1) }), startsAt);
  });
  $('another').addEventListener('click', () => { location.href = location.pathname; });

  // What is on the page right now

  function when() {
    const date = new Date(startsAt);
    const today = date.toDateString() === new Date().toDateString();
    const time = timeText(startsAt);
    return today ? `at ${time}` : `${new Intl.DateTimeFormat(undefined, { weekday: 'long', day: 'numeric', month: 'long' }).format(date)} at ${time}`;
  }

  function update(focus = false) {
    const now = clock();
    const phase = kept ? 'over' : phaseAt({ startsAt, minutes }, now);
    const next = phase === 'arriving' ? (seated ? 'here' : 'arriving')
      : phase === 'sitting' ? (seated ? 'sitting' : dawn ? 'over' : 'begun')
      : seated && mine !== null ? (felt === null ? 'asking' : 'telling') : 'over';
    if (phase === 'over' && seated && mine !== null && !sitters) {
      sitters = present;
      gather();
      if (!kept) relay.sat();
    }
    const until = untilText(startsAt - now);
    if (next === 'arriving') {
      write('heading', stoodUp ? 'You left quietly.' : 'Your place is waiting.');
      write('detail', dawn ? `${length} ${together}, each at your own sunrise. ${dawnText(until)}`
        : `${length} ${together}, ${until === 'in a moment' ? 'beginning in a moment' : `beginning ${until}, ${when()}`}.`);
    } else if (next === 'here') {
      write('heading', "You're here.");
      write('detail', until === 'in a moment' ? 'The bell rings in a moment. Let your eyes close.' : `Settle in. The bell rings ${sunrise?.sun === 'rises' ? 'with the sunrise, ' : ''}${until}, ${when()}.`);
    } else if (next === 'sitting') {
      write('heading', 'Sitting.');
      write('detail', withSea ? 'The silence will tell you when it ends.' : 'The bell will come back softly when it ends.');
    } else if (next === 'begun') {
      write('heading', stoodUp ? 'You left quietly.' : 'The sit has begun.');
      write('detail', stoodUp ? 'The others are still sitting. Your place is here if you want it.' : `${name ? `This one is for ${name}. ` : ''}You can still join, quietly.`);
    } else if (next === 'asking') {
      write('heading', 'How long did that feel?');
      write('detail', 'Go with your first guess.');
    } else if (next === 'over') {
      const before = echoes.size;
      const now = present.filter(seat => !echoes.has(seat)).length;
      write('heading', stoodUp ? 'You left quietly.' : before ? `${peopleText(before)} sat here${name ? ` for ${name}` : ''}.` : dawn ? 'Your dawn has passed.' : 'This sit has ended.');
      write('detail', (dawn ? passedText() : '') + (before ? `Their ${before === 1 ? 'line is' : 'lines are'} still on the water. Sit the same ${minutes === 1 ? 'minute' : length}, and yours will stay with ${before === 1 ? 'it' : 'them'}.`
        : reached === null ? 'Looking for the lines of those who sat here.'
        : `${reached ? (dawn && dawnToday() ? 'No lines are on the water yet' : 'No lines are left on the water') : "You can't sense those who sat here right now"}, but you can still sit here for ${length}.`)
        + (now === 0 ? '' : now === 1 ? ` Someone is ${dawn ? '' : 'sitting '}here now.` : ` ${peopleText(now)} are ${dawn ? '' : 'sitting '}here now.`));
    }
    write('take-seat', next === 'over' ? (echoes.size ? 'Sit with them' : 'Sit here')
      : next === 'begun' ? (stoodUp ? 'Come back quietly' : 'Join quietly') : 'Take your seat');
    $('take-seat').disabled = full;
    if (['arriving', 'here', 'begun', 'over'].includes(next)) {
      write('note', full ? 'Every place in this sit is taken.'
        : next === 'over' ? ''
        : reached === false ? "You can't sense the others right now. The sit still begins on time."
        : next === 'here' && !audio ? 'Sound is unavailable in this browser. The sit will still begin and end on time.'
        : next === 'here' ? 'Keep this page open, with the sound on. The screen will go dark. Touch it to change the sound or to leave.' : '');
    }
    $('remind').hidden = next !== 'arriving' || startsAt - now < 1800000;
    if (dawn) {
      const early = echoes.size;
      const where = passing() ? whereDawnIs() : '';
      const about = next === 'arriving' && early ? `${peopleText(early)} ${early === 1 ? 'has' : 'have'} sat with this dawn already.` : '';
      $('wave').hidden = !['arriving', 'here', 'over'].includes(next) || echoing || !(about || where);
      write('wave', [about, where].filter(Boolean).join(' '));
      // Time zones are wide, so your own sunrise may still be ahead when the guess has passed.
      const tooLate = now > firstStart + 10800000;
      write('find-text', {
        looking: 'Looking for where you are…',
        found: `Found it. ${sunrise.sun === 'rises' ? `The sun rises at ${timeText(firstStart)} where you are.` : 'Your time in this dawn is above.'}`,
        refused: "This page isn't allowed to see your location. You can set your sunrise yourself instead.",
        lost: "Your location couldn't be found just now. You can set your sunrise yourself instead.",
        set: 'Your sunrise is set.',
      }[search] ?? (sunrise.exact ? '' : `${sunrise.name ? `Not in ${sunrise.name}? ` : ''}Your location never leaves this page.`));
      write('find-dawn', ['refused', 'lost'].includes(search) ? 'Try again' : sunrise.exact ? 'Find my sunrise again' : 'Find my own sunrise');
      $('find-dawn').hidden = search === 'looking';
      if (tooLate) $('dawn-by-hand').hidden = true;
      $('find-note').hidden = tooLate;
    }
    if (next === view) return;
    const before = view;
    view = next;
    show(view);
    if (echoing) $('sharing').hidden = true;
    if (['sitting', 'asking', 'telling'].includes(view) && !kept) write('note', '');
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
  if (kept) {
    $('word-form').hidden = true;
    gather();
  }
  update();
  if (kept) tell();
  setInterval(tick, 200);
}

function timeText(time) {
  return new Intl.DateTimeFormat(undefined, { hour: '2-digit', minute: '2-digit' }).format(time);
}
function pastSits() {
  try { return JSON.parse(localStorage.getItem('in-flow-sea')) ?? []; } catch { return []; }
}
function recall(id) {
  return pastSits().find(one => one.id === id && one.people) ?? null;
}
