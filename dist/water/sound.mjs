import { openSound } from '../sit/page.mjs';
import { voices, strike } from '../sit/bell.mjs';
import { createSea } from '../sit/sea.mjs';

// The bell as five people would ring it together.
const FIVE = [0, 1, 2, 3, 4];
const BELL = voices(FIVE);

let sound = null;
let sea = null;
let bell = null;
let taste = null;
let hum = null;
let anchor = 0;

const drift = () => Date.now() / 1000 - sound.audio.currentTime;
export async function open() {
  sound = await openSound() ?? sound;
  return Boolean(ready());
}
export const ready = () => sound?.audio.state === 'running';

const strikeAt = at => ({ at, ...strike(sound.audio, sound.room, BELL, at) });
// A bell still to come is taken back, and one that is ringing fades away.
const quiet = one => one?.fade(one.at > sound.audio.currentTime ? .05 : 1);

// A phone with a dark screen soon puts silent pages to sleep, and their bell with them. So a page
// that has a bell to ring keeps sounding: forty hertz, sixty decibels below full, which no phone
// speaker can play and no ear would notice.
function keepSounding(seconds) {
  const { audio } = sound;
  if (!hum) {
    const tone = audio.createOscillator();
    const level = audio.createGain();
    tone.frequency.value = 40;
    level.gain.setValueAtTime(0, audio.currentTime);
    level.gain.linearRampToValueAtTime(.0015, audio.currentTime + 1);
    tone.connect(level).connect(audio.destination);
    tone.start();
    hum = { tone, level };
    tone.addEventListener('ended', () => { if (hum?.tone === tone) hum = null; });
  }
  if (Number.isFinite(seconds)) hum.tone.stop(audio.currentTime + seconds + 30);
}

// Lays the whole stay on the audio clock at once, so that it holds while the page is asleep.
// `left` is in seconds, and endless when no time was chosen.
export function plan(left, { withSea, withBell }) {
  if (!ready()) return;
  const now = sound.audio.currentTime;
  anchor = drift();
  quiet(bell);
  quiet(taste);
  bell = taste = null;
  const ends = Number.isFinite(left);
  if (withBell && ends) bell = strikeAt(now + Math.max(.02, left));
  if (withSea) {
    sea ??= createSea(sound.audio, sound.room);
    sea.gather(FIVE, 1);
    const fallFor = Math.min(12, left * .2);
    sea.plan({ riseAt: now, riseFor: Math.min(10, left * .2), fallAt: now + (ends ? left - fallFor - 2 : 864000), fallFor });
  } else sea?.hush(2);
  if (withBell || withSea) keepSounding(left);
}
// After an interruption the audio clock lags behind, and everything ahead has to be placed again.
export const lagging = () => ready() && Math.abs(drift() - anchor) > .35;

export function stop() {
  if (!sound) return;
  quiet(bell);
  bell = null;
  sea?.hush(2);
  try { hum?.tone.stop(sound.audio.currentTime + 1); } catch {}
}
// The time has come. A bell the phone slept through still rings, unless it is long past.
export function arrive(late) {
  if (!bell || !ready()) return;
  if (bell.at > sound.audio.currentTime + .5) {
    quiet(bell);
    bell = late < 600 ? strikeAt(sound.audio.currentTime + .05) : null;
  }
}

export function tasteBell() { if (ready()) { quiet(taste); taste = strikeAt(sound.audio.currentTime + .02); } }
export function tasteSea() {
  if (!ready()) return;
  sea ??= createSea(sound.audio, sound.room);
  sea.gather(FIVE, .5);
  sea.listen();
}
export function hushTastes() { if (sound) { quiet(taste); taste = null; sea?.hush(1); } }
