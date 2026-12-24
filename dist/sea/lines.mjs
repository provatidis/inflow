import { spentText } from '../timer.mjs';
import { lengthText, numberText } from '../sit/link.mjs';

const real = number => Number.isFinite(number) && number > 0;

// Every session and sit kept in this browser, the latest first.
export function readLines(text) {
  let all;
  try { all = JSON.parse(text); } catch {}
  return (Array.isArray(all) ? all : []).filter(one => one && real(one.startsAt) && real(one.seconds)).sort((a, b) => b.startsAt - a.startsAt);
}

const hourOf = time => new Date(time).getHours() + new Date(time).getMinutes() / 60;

// Where a line lies. The latest is nearest, and the older ones recede towards the horizon in the
// order they came, however long the days between them were: time away leaves no gap. From left to
// right is the day, from early morning to deep night, and a longer line is a longer session.
export function placeOf(line, index, { width, height }) {
  const nearness = 1 / (1 + index * .14);
  const scale = .3 + .7 * nearness;
  const horizon = height * .14;
  const edge = 14;
  const longest = (width - edge * 2) * .92 * scale;
  const length = Math.max(12 * scale, longest * Math.min(1, line.seconds / 7200) ** .6);
  const day = ((hourOf(line.startsAt + line.seconds * 500) + 20) % 24) / 24;
  return {
    nearness, scale, length,
    left: edge + (width - edge * 2 - length) * day,
    y: horizon + (height - 30 - horizon) * nearness,
    // Far out the lines crowd together, so each grows fainter and the oldest dissolve into the horizon.
    clear: Math.min(1, (height - 30 - horizon) * .14 * nearness ** 2 / 1.2) ** .5,
    // A session that held more than the clock could count makes a higher wave.
    tall: line.felt ? Math.min(2, Math.max(.45, line.felt / line.seconds)) ** .7 : 1,
  };
}

// The parts of a line, as shares of its length: broken where the session paused, and lighter
// beyond the time that was chosen.
export function piecesOf({ seconds, rests = [], chosen = seconds }) {
  const inside = share => share > .01 && share < .99;
  const gaps = rests.map(rest => rest / seconds).filter(inside);
  const cuts = [...new Set([0, ...gaps, ...[chosen / seconds].filter(inside), 1])].sort((a, b) => a - b);
  return cuts.slice(1).map((to, i) => ({ from: cuts[i], to, beyond: cuts[i] >= chosen / seconds, opens: gaps.includes(cuts[i]), closes: gaps.includes(to) }));
}

export const othersIn = line => Array.isArray(line.people) ? line.people.length - 1 : line.lines?.length ?? 0;

export function partOfDay(time) {
  const hour = hourOf(time);
  return hour < 4 || hour >= 22 ? 'at night' : hour < 12 ? 'in the morning' : hour < 17 ? 'in the afternoon' : 'in the evening';
}

export function describe(line) {
  const text = line.id ? lengthText : spentText;
  const others = othersIn(line);
  const beyond = line.chosen ? line.seconds - line.chosen : 0;
  const pauses = line.rests?.length ?? 0;
  return [
    text(line.seconds),
    others > 0 ? ` together with ${numberText(others)} ${others === 1 ? 'other' : 'others'}` : '',
    line.name ? `, for ${line.name}` : '',
    beyond >= 60 ? `, ${text(beyond)} longer than you had chosen` : '',
    pauses ? `, with ${pauses === 1 ? 'a pause' : `${numberText(pauses)} pauses`}` : '',
    '.',
    line.felt ? ` It felt like ${text(line.felt)}.` : '',
  ].join('');
}
