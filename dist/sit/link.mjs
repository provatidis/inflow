export const LENGTHS = [1, 10, 20, 30, 45, 60];

const letters = 'abcdefghijkmnpqrstuvwxyz23456789';

// A sit is nothing more than its link: a private name, a start and a length.
export function makeSit(startsAt, minutes) {
  const id = Array.from(crypto.getRandomValues(new Uint8Array(20)), byte => letters[byte % letters.length]).join('');
  return { id, startsAt: Math.round(startsAt / 1000) * 1000, minutes };
}

export function toHash({ id, startsAt, minutes }) {
  return `#${id}.${(startsAt / 1000).toString(36)}.${minutes}`;
}

export function fromHash(hash) {
  const match = /^#([a-z0-9]{20})\.([a-z0-9]{6,7})\.(\d{1,3})$/.exec(hash);
  if (!match) return null;
  const minutes = Number(match[3]);
  if (minutes < 1 || minutes > 180) return null;
  return { id: match[1], startsAt: parseInt(match[2], 36) * 1000, minutes };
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

// The range offered for "How long did that feel?", in seconds.
export function feltRange(minutes) {
  const step = minutes <= 5 ? 10 : 60;
  return { min: step, max: minutes * 120, step };
}
