import { voice } from './bell.mjs';
import { LINES_STAY } from './link.mjs';

const TAU = Math.PI * 2;
const YOU = 'you';

// Everyone in a sit as lines on the water. Yours is the middle one, and the others lie around it.
// Before you take your seat it only waits for you, faintly, unless it is `lit`.
export function createWater(container, canvas, { lit = false } = {}) {
  const paint = canvas.getContext('2d');
  const stillness = matchMedia('(prefers-reduced-motion: reduce)');
  const lines = new Map();
  const pool = { spacing: 40, half: 1, centre: 0, width: 0 };
  let order = [YOU];
  let ages = new Map();
  let size = { width: 0, height: 0 };
  let rungAt = -Infinity;
  let felt = null;
  let feltMix = 0;
  let lastFrame = performance.now();

  function createLine(seat) {
    const { frequency, ring } = voice(seat === YOU ? 0 : seat);
    return {
      seed: ((seat === YOU ? 0 : seat) * 2.399) % TAU,
      waves: Math.round(7 + 3 * Math.log2(frequency / 264)),
      ring, delay: 0, offset: null, presence: 0, stir: 1, length: null, here: true,
    };
  }
  lines.set(YOU, createLine(YOU));

  new ResizeObserver(([{ contentRect }]) => {
    const density = Math.min(2, devicePixelRatio || 1);
    size = { width: contentRect.width, height: contentRect.height };
    canvas.width = Math.round(size.width * density);
    canvas.height = Math.round(size.height * density);
    paint.setTransform(density, 0, 0, density, 0, 0);
  }).observe(container);

  const placeOf = index => Math.ceil(index / 2) * (index % 2 ? -1 : 1);
  // Where along its line a word floats, as a share of the width.
  const acrossOf = seat => (28 + (seat * 61.8) % 44) / 100;
  const poolFor = (count, { width, height }) => ({
    spacing: Math.min(40, (height - 44) / (count + 1)),
    centre: count % 2 ? 0 : .5,
    half: count / 2 + .5,
    width: Math.min(width - 24, 330 + count * 18),
  });

  function settle(elapsed, still) {
    const ease = seconds => still ? 1 : 1 - Math.exp(-elapsed / seconds);
    const target = poolFor(order.length, size);
    for (const key of Object.keys(target)) {
      // Lines draw closer quickly, so that a crowd arriving at once never spills out of the water.
      const closing = key === 'spacing' && target.spacing < pool.spacing;
      pool[key] += (target[key] - pool[key]) * (pool.width ? ease(closing ? .06 : .7) : 1);
    }
    feltMix += ((felt ? 1 : 0) - feltMix) * ease(1.1);
    for (const [seat, line] of lines) {
      const index = order.indexOf(seat);
      line.here = index >= 0;
      if (line.here) {
        const place = placeOf(index);
        line.offset = line.offset === null ? place : line.offset + (place - line.offset) * ease(.9);
      }
      line.presence += ((line.here ? 1 : 0) - line.presence) * ease(line.here ? .5 : 1.6);
      line.stir *= Math.exp(-elapsed / 2.1);
      const answer = felt?.answers.get(seat) ?? felt?.actual ?? null;
      if (answer !== null) line.length = line.length === null ? answer : line.length + (answer - line.length) * ease(.9);
      if (!line.here && line.presence < .01) lines.delete(seat);
    }
  }

  // Each line ripples from the moment its own tone sounds until that tone has faded.
  function energy(line, now) {
    const since = (now - rungAt) / 1000 - line.delay;
    return since < 0 ? 0 : Math.min(1, since / .12) * Math.exp(-since * 4.2 / line.ring);
  }

  function draw(context, area, shape, { now, still, mix, accent, muted, scale = 1, margin = 12 }) {
    const time = still ? 0 : now / 1000;
    const bottom = 26 * scale * mix;
    const middle = (area.height - bottom) / 2;
    const span = Math.min(area.width - margin * 2 * scale, 640 * scale);
    const edge = (area.width - span) / 2;
    const longest = felt ? Math.max(felt.actual, ...felt.answers.values()) * 1.06 : 1;
    const swell = Math.min(11 * scale, shape.spacing * .4) * (1 - .45 * mix);
    context.lineCap = 'round';
    context.lineJoin = 'round';

    if (mix > .01 && felt) {
      const x = edge + felt.actual / longest * span;
      context.globalAlpha = mix * .55;
      context.strokeStyle = muted;
      context.lineWidth = scale;
      context.setLineDash([2 * scale, 6 * scale]);
      context.beginPath();
      context.moveTo(x, 6 * scale);
      context.lineTo(x, area.height - bottom);
      context.stroke();
      context.setLineDash([]);
      context.globalAlpha = mix;
      context.fillStyle = muted;
      context.font = `${13 * scale}px Arial, Helvetica, sans-serif`;
      context.textAlign = x > area.width - 70 * scale ? 'right' : 'center';
      context.fillText(felt.label, Math.min(x, area.width - 8 * scale), area.height - 6 * scale);
    }

    context.strokeStyle = accent;
    for (const [seat, line] of lines) {
      if (line.presence < .01 || line.offset === null) continue;
      const you = seat === order[0];
      const offset = line.offset + shape.centre;
      const reach = Math.min(1, Math.abs(offset) / shape.half);
      const calmLength = shape.width * Math.sqrt(1 - reach * reach * .86) * (.7 + .3 * line.presence);
      const calmLeft = (area.width - calmLength) / 2 + Math.sin(line.seed * 3) * Math.min(9 * scale, shape.width * .02);
      const length = calmLength + ((line.length ?? 0) / longest * span - calmLength) * mix;
      const left = calmLeft + (edge - calmLeft) * mix;
      const base = middle + offset * shape.spacing;
      const ringing = energy(line, now);
      const chop = still ? 0 : line.stir * Math.min(9 * scale, 2 + shape.spacing * .4);
      const hum = still ? 0 : ringing * Math.min(9 * scale, 2 + shape.spacing * .45) * Math.cos(time * (1.6 + line.waves * .16));
      const phase = line.offset * .42 + Math.sin(line.seed) * .35;
      context.beginPath();
      for (let along = 0; along <= length; along += 4) {
        const x = left + along;
        const u = x / scale;
        const y = base
          + swell * (Math.sin(u * TAU / 230 + phase + time * .38) * .72 + Math.sin(u * TAU / 131 - time * .24 + line.seed) * .28)
          + chop * Math.sin(u * TAU / 44 + time * 4.6 + line.seed) * Math.sin(u * TAU / 170 - time * 1.7)
          + hum * Math.sin(along / length * Math.PI * line.waves);
        if (along) context.lineTo(x, y); else context.moveTo(x, y);
      }
      const strength = seat === YOU && !lit ? .16 : Math.min(1, (you ? .88 : .34 * (1 - .7 * (ages.get(seat) ?? 0) / LINES_STAY)) + ringing * .5 + line.stir * .3);
      const silent = felt && !felt.answers.has(seat) ? 1 - .75 * mix : 1;
      const answered = felt && felt.answers.has(seat) && !you ? 1 + .6 * mix : 1;
      context.lineWidth = you ? 3.4 * scale : Math.max(1.5 * scale, Math.min(2.4 * scale, shape.spacing * .1));
      context.globalAlpha = Math.min(1, line.presence * strength * silent * answered);
      context.stroke();
    }
    context.globalAlpha = 1;
  }

  const colour = name => getComputedStyle(document.documentElement).getPropertyValue(name).trim();

  function frame() {
    const now = performance.now();
    const elapsed = Math.min(.1, (now - lastFrame) / 1000);
    lastFrame = now;
    if (size.width && size.height) {
      settle(elapsed, stillness.matches);
      paint.clearRect(0, 0, size.width, size.height);
      draw(paint, size, pool, { now, still: stillness.matches, mix: feltMix, accent: colour('--accent'), muted: colour('--muted') });
    }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);

  return {
    // `mine` is null until you have a seat. Everyone else keeps their place as others come and go.
    // `echoes` holds the lines of people who sat here before, with their age in days. They lie
    // calmly from the start, and are fainter the longer ago it was.
    gather(seats, mine, echoes = new Map()) {
      ages = echoes;
      const you = mine ?? YOU;
      if (you !== order[0]) {
        const line = lines.get(order[0]);
        lines.delete(order[0]);
        lines.delete(you);
        lines.set(you, { ...createLine(you), offset: line?.offset ?? 0, presence: line?.presence ?? 0 });
      }
      const others = seats.filter(seat => seat !== mine);
      const staying = order.slice(1).filter(seat => others.includes(seat));
      const arriving = others.filter(seat => !staying.includes(seat));
      order = [you, ...staying, ...arriving];
      for (const seat of arriving) {
        const line = createLine(seat);
        lines.set(seat, line);
        if (echoes.has(seat)) { line.stir = 0; continue; }
        for (const [other, near] of lines) if (other !== seat) near.stir = Math.max(near.stir, .16);
      }
    },
    // Seats in the order they lie on the water, yours first.
    seats: () => order.filter(seat => seat !== YOU),
    ring(tones) {
      order.filter(seat => seat !== YOU).forEach((seat, index) => { lines.get(seat).delay = tones[index]?.delay ?? 0; });
      rungAt = performance.now();
    },
    // Lets every line take the length that the sit felt.
    showFelt(answers, actual, label) { felt = { answers, actual, label }; },
    acrossOf,
    heightOf(seat) {
      const index = Math.max(0, order.indexOf(seat));
      const shape = poolFor(order.length, size);
      return size.height / 2 + (placeOf(index) + shape.centre) * shape.spacing;
    },
    picture({ title, detail, words = [] }) {
      const scale = 2;
      const card = document.createElement('canvas');
      card.width = 1080;
      card.height = 1350;
      const context = card.getContext('2d');
      context.fillStyle = '#0c1120';
      context.fillRect(0, 0, card.width, card.height);
      const area = { width: 1080, height: 940 };
      const shape = poolFor(order.length, { width: area.width / scale - 50, height: area.height / scale });
      context.save();
      context.translate(0, 110);
      const scaled = { spacing: shape.spacing * scale, centre: shape.centre, half: shape.half, width: shape.width * scale };
      draw(context, area, scaled, { now: performance.now(), still: true, mix: felt ? 1 : 0, accent: '#a6b6ff', muted: '#a4aec6', scale, margin: 50 });
      context.textAlign = 'center';
      context.lineJoin = 'round';
      context.lineWidth = 12;
      context.strokeStyle = '#0c1120';
      context.fillStyle = '#eaf0ff';
      context.font = `${Math.max(24, Math.min(34, scaled.spacing * .9))}px Arial, Helvetica, sans-serif`;
      for (const [seat, word] of words) {
        const y = area.height / 2 + (placeOf(order.indexOf(seat)) + shape.centre) * scaled.spacing - 8;
        const x = area.width * acrossOf(seat);
        context.strokeText(word, x, y);
        context.fillText(word, x, y);
      }
      context.restore();
      context.textAlign = 'center';
      context.fillStyle = '#eaf0ff';
      let titleSize = 46;
      do context.font = `${titleSize}px Arial, Helvetica, sans-serif`; while (context.measureText(title).width > 940 && (titleSize -= 2) > 24);
      context.fillText(title, 540, 1170);
      context.fillStyle = '#a4aec6';
      context.font = '30px Arial, Helvetica, sans-serif';
      context.fillText(detail, 540, 1226);
      return card;
    },
  };
}
