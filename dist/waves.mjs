// The water that keeps the time while the clock is hidden. A session begins as two restless lines,
// out of step with each other. The chop fades first, then the lines fall into step, and when the
// time has come they lie together as the two waves of in flow's own mark.

export const WATER = { width: 300, height: 130 };
const EDGE = 4;
const STEP = 4;
const TAU = Math.PI * 2;

const smooth = (from, to, value) => {
  const share = Math.min(1, Math.max(0, (value - from) / (to - from)));
  return share * share * (3 - 2 * share);
};

// How high one of the two lines lies at a point along it. `settled` runs from 0 to 1, and the
// phases of the slow swell and of the chop carry the movement.
export function heightAt(line, x, settled, swell, chop) {
  const restless = 1 - settled;
  const apart = 1 - smooth(.15, 1, settled);
  const side = line ? 1 : -1;
  const middle = WATER.height / 2 + side * (17 + 5 * apart);
  const slow = Math.sin(x * TAU / 208 - swell + side * apart * 1.35);
  const gust = .62 + .38 * Math.sin(x * TAU / 190 + chop * .23 + line * 2.1);
  const quick = Math.sin(x * TAU / 47 + chop + line * 1.7) * .62 + Math.sin(x * TAU / 29 - chop * 1.3 + line * 4) * .38;
  return middle - slow * (12 - 3.5 * apart) + quick * gust * 12 * restless;
}

export function linePath(line, settled, swell, chop) {
  const points = [];
  for (let x = EDGE; x <= WATER.width - EDGE; x += STEP) points.push(`${x} ${heightAt(line, x, settled, swell, chop).toFixed(2)}`);
  return `M${points.join('L')}`;
}

// Moves the two lines for as long as they are shown. Slow water needs few frames, and none at all
// while the session is paused, the page is out of sight, or the visitor prefers no motion.
export function createWater(lines) {
  const stillness = matchMedia('(prefers-reduced-motion: reduce)');
  let wanted = null;
  let settled = 0;
  let speed = 1;
  let swell = 0;
  let chop = 0;
  let last = null;
  let waiting = false;

  const draw = () => lines.forEach((path, line) => path.setAttribute('d', linePath(line, settled, swell, chop)));

  function flow(now) {
    waiting = false;
    if (!wanted || stillness.matches) { last = null; return; }
    last ??= now;
    if (now - last >= 30) {
      const seconds = Math.min(.1, (now - last) / 1000);
      last = now;
      // After an absence the water settles before your eyes instead of jumping.
      settled += (wanted.settled - settled) * (1 - Math.exp(-seconds / 1.4));
      speed += ((wanted.still ? 0 : 1) - speed) * (1 - Math.exp(-seconds / .8));
      swell = (swell + seconds * speed * (.42 - .2 * settled)) % TAU;
      chop += seconds * speed * 1.15;
      draw();
    }
    if (wanted.still && speed < .01) { last = null; return; }
    waiting = true;
    requestAnimationFrame(flow);
  }

  return {
    // Takes how settled the water should be and whether time is standing still, or null to hide it.
    show(next) {
      const opening = next && !wanted;
      wanted = next;
      if (!next) return;
      if (opening) speed = next.still ? 0 : 1;
      if (opening || stillness.matches) { settled = next.settled; draw(); }
      if (waiting || stillness.matches || (next.still && speed < .01)) return;
      waiting = true;
      requestAnimationFrame(flow);
    },
  };
}
