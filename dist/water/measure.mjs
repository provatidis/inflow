import { spentText } from '../timer.mjs';
import { describe, partOfDay } from '../sea/lines.mjs';

// One plain scale: the width of the water is an hour, so half the line is half the time. Past the
// edge there is no measure any more, and you stay as long as you like.
const EDGE = .96;
export const OPEN = Infinity;
export const share = minutes => minutes > 120 ? 1.3 : minutes > 60 ? 1.03 : Math.max(.03, minutes / 60 * EDGE);
export const neat = minutes => Math.max(1, minutes < 10 ? Math.round(minutes) : Math.round(minutes / 5) * 5);
export const drawnLength = across => across > 1.02 ? OPEN : Math.min(60, neat(across / EDGE * 60));

// The lengths − and + go through, for anyone who would rather choose than draw.
export const STEPS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55, 60, 75, 90, 105, 120, OPEN];
export const stepOf = minutes => STEPS.findIndex(step => step >= minutes);

export const lengthText = minutes => minutes === OPEN ? 'As long as you like'
  : minutes === 60 ? '1 hour' : minutes === 120 ? '2 hours' : minutes > 60 && minutes < 120 ? `1 hour ${minutes - 60}` : spentText(minutes * 60);

// Afterwards the water comes closer, so that a short stay has room too. It leaves room on both
// sides of the truth, and nothing on it says how long the stay was.
export const spanOf = real => [10, 20, 40, 60, 120, 240, 480, 960].find(span => span >= real * 1.6) ?? 2400;
export const reach = (minutes, real) => Math.min(1.1, minutes / spanOf(real) * EDGE);
export const drawnFelt = (across, real) => Math.min(spanOf(real), neat(across / EDGE * spanOf(real)));

export const minutesOf = seconds => Math.max(1, Math.round(seconds / 60));
export function feltText(felt, real) {
  if (felt === real || felt === neat(real)) return 'You and the clock kept the same time.';
  return `It felt like ${felt < 60 ? felt : lengthText(felt)}. ${felt < real ? 'The rest slipped by unnoticed.' : 'It held more than the clock could count.'}`;
}

// What a line says when it is touched: its length, and then everything else about it.
export function memoryOf(line, now) {
  const all = describe(line);
  const end = all.search(/ together|[,.]/);
  const rest = all.slice(end);
  return [all.slice(0, end), `${whenText(line.startsAt, now)}${rest.startsWith(' ') ? ',' : ''}${rest}`];
}
export function whenText(time, now) {
  const start = new Date(now).setHours(0, 0, 0, 0);
  const today = time >= start;
  const yesterday = !today && time >= new Date(start).setDate(new Date(start).getDate() - 1);
  const date = new Date(time);
  const day = today ? 'Today' : yesterday ? 'Yesterday'
    : new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', ...(date.getFullYear() !== new Date(now).getFullYear() && { year: 'numeric' }) }).format(date);
  return `${day} ${partOfDay(time)}`;
}
