import { SEATS } from './bell.mjs';

export const LENGTHS = [1, 10, 20, 30, 45, 60];

// How many days a line stays on the water for those who come later. The relay keeps the same count.
export const LINES_STAY = 30;

const letters = 'abcdefghijkmnpqrstuvwxyz23456789';

// Links carry names and words themselves, so that no server ever has to know them.
const pack = text => btoa(String.fromCharCode(...new TextEncoder().encode(text))).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
function unpack(data) {
  try {
    const bytes = Uint8Array.from(atob(data.replaceAll('-', '+').replaceAll('_', '/')), letter => letter.charCodeAt(0));
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch { return null; }
}

export const isWord = text => /^\p{L}[\p{L}\p{M}'’-]{0,19}$/u.test(text);
export const isName = text => /^\p{L}[\p{L}\p{M}\p{N} .,&'’-]{0,29}$/u.test(text);

// A sit is nothing more than its link: a private id, a start, a length, and sometimes whom it is for.
export function makeSit(startsAt, minutes, name = '') {
  const id = Array.from(crypto.getRandomValues(new Uint8Array(20)), byte => letters[byte % letters.length]).join('');
  return { id, startsAt: Math.round(startsAt / 1000) * 1000, minutes, name };
}

export function toHash({ id, startsAt, minutes, name }) {
  return `#${id}.${(startsAt / 1000).toString(36)}.${name ? `${pack(name)}.` : ''}${minutes}`;
}

export function fromHash(hash) {
  const match = /^#([a-z0-9]{20})\.([a-z0-9]{6,7})\.(?:([\w-]{1,200})\.)?(\d{1,3})$/.exec(hash);
  if (!match) return null;
  const minutes = Number(match[4]);
  const name = match[3] ? unpack(match[3]) : '';
  if (minutes < 1 || minutes > 180 || (match[3] && !isName(name ?? ''))) return null;
  return { id: match[1], startsAt: parseInt(match[2], 36) * 1000, minutes, name };
}

// What someone receives when others have sat for them: who was there, as seats, and the words
// they left. It says nothing of names, nor of how long the sit felt to anyone.
export function toGift({ startsAt, minutes, people }) {
  const all = people.map(([seat, word = '']) => seat.toString(36) + word).join('.');
  return `#gift.${(startsAt / 1000).toString(36)}.${pack(all)}.${minutes}`;
}

export function fromGift(hash) {
  const match = /^#gift\.([a-z0-9]{6,7})\.([\w-]{1,5000})\.(\d{1,3})$/.exec(hash);
  const all = match && unpack(match[2]);
  if (!all) return null;
  const minutes = Number(match[3]);
  const people = all.split('.').map(one => [parseInt(one[0], 36), one.slice(1)]);
  if (minutes < 1 || minutes > 180 || new Set(people.map(([seat]) => seat)).size !== people.length) return null;
  if (!people.every(([seat, word]) => seat >= 0 && seat < SEATS && (!word || isWord(word)))) return null;
  return { startsAt: parseInt(match[1], 36) * 1000, minutes, people };
}

export const endsAt = ({ startsAt, minutes }) => startsAt + minutes * 60000;

export function phaseAt(sit, now) {
  return now < sit.startsAt ? 'arriving' : now < endsAt(sit) ? 'sitting' : 'over';
}

// Never a ticking countdown: the last minute is simply "in a moment".
export function untilText(milliseconds) {
  const minutes = Math.round(milliseconds / 60000);
  if (milliseconds < 60000) return 'in a moment';
  if (minutes < 60) return `in ${minutes} ${minutes === 1 ? 'minute' : 'minutes'}`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `in about ${hours} ${hours === 1 ? 'hour' : 'hours'}`;
  const days = Math.round(hours / 24);
  return `in ${days} ${days === 1 ? 'day' : 'days'}`;
}

export function lengthText(seconds) {
  if (seconds < 60) return `${seconds} seconds`;
  const minutes = Math.floor(seconds / 60);
  const rest = seconds % 60;
  const whole = `${minutes} ${minutes === 1 ? 'minute' : 'minutes'}`;
  return rest ? `${whole} ${rest} seconds` : whole;
}

const small = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'];
export const numberText = number => small[number] ?? String(number);
export function peopleText(number) {
  const text = numberText(number);
  return `${text[0].toUpperCase()}${text.slice(1)} ${number === 1 ? 'person' : 'people'}`;
}

// The range offered for "How long did that feel?", in seconds.
export function feltRange(minutes) {
  const step = minutes <= 5 ? 10 : 60;
  return { min: step, max: minutes * 120, step };
}
