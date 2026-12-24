export const MAX_PEOPLE = 30;

// The strike note. in flow's own chime is this note's second and third partials (528 and 792 Hz).
const ROOT = 264;

// The first twelve people each bring one partial of the bell, in order of arrival.
// `ring` is how many seconds the tone takes to fade.
const PARTIALS = [
  { ratio: 1, level: 1, ring: 11 },
  { ratio: 2, level: .55, ring: 8 },
  { ratio: 1.5, level: .5, ring: 9 },
  { ratio: 3, level: .3, ring: 5.5 },
  { ratio: .5, level: .9, ring: 16 },
  { ratio: 2.5, level: .24, ring: 6 },
  { ratio: 1.2, level: .34, ring: 9 },
  { ratio: 4.1, level: .16, ring: 3.6 },
  { ratio: .75, level: .45, ring: 13 },
  { ratio: 5.4, level: .1, ring: 2.4 },
  { ratio: 6, level: .07, ring: 1.9 },
  { ratio: 6.8, level: .06, ring: 1.5 },
];

// Real bells shimmer because their tones come in pairs that sit slightly apart.
// Everyone after the twelfth pairs with an earlier voice, a fraction of a hertz away.
export function voice(index) {
  const place = index % PARTIALS.length;
  const round = Math.floor(index / PARTIALS.length);
  const { ratio, level, ring } = PARTIALS[place];
  const beat = .28 + place * .09;
  const drift = round === 0 ? 0 : round === 1 ? beat : -beat * .62;
  const side = index === 0 ? 0 : index % 2 ? -1 : 1;
  return {
    frequency: ROOT * ratio + drift,
    level: level * (round === 0 ? 1 : .7),
    ring: ring * (round === 0 ? 1 : .92),
    pan: side * Math.min(.75, .15 + Math.ceil(index / 2) * .05),
  };
}

// The combined strength of the bell, the same for one person as for thirty.
export const STRENGTH = .2;

// The usual delay in seconds between one person's tone and the next.
export const GAP = .16;

// How long the bell takes to pass through everyone. Larger groups ring closer together,
// so that a crowd is a longer ripple but never a long wait.
export function spread(people, gap = GAP) {
  const others = people - 1;
  return gap * others / (1 + others / 14);
}

// Your tone rings first and the others follow outwards, slightly uneven, as people would be.
export function voices(people, gap = GAP) {
  const all = Array.from({ length: people }, (_, index) => voice(index));
  const scale = STRENGTH / Math.hypot(...all.map(({ level }) => level));
  const step = people > 1 ? spread(people, gap) / (people - 1) : 0;
  return all.map((tone, index) => ({
    ...tone,
    level: tone.level * scale,
    delay: index * step + (index ? Math.sin(index * 2.4) * step * .25 : 0),
  }));
}

// A short, soft room so that the tones don't end against a wall of silence.
export function createRoom(context, destination) {
  const seconds = 3.2;
  const length = Math.floor(context.sampleRate * seconds);
  const impulse = context.createBuffer(2, length, context.sampleRate);
  for (let channel = 0; channel < 2; channel += 1) {
    const samples = impulse.getChannelData(channel);
    let smooth = 0;
    for (let i = 0; i < length; i += 1) {
      smooth += ((Math.random() * 2 - 1) - smooth) * .35;
      samples[i] = smooth * (1 - i / length) ** 3;
    }
  }
  const input = context.createGain();
  const reverb = context.createConvolver();
  const wet = context.createGain();
  reverb.buffer = impulse;
  wet.gain.value = .3;
  input.connect(destination);
  input.connect(reverb).connect(wet).connect(destination);
  return input;
}

// Strikes each tone after its own delay and returns a handle that can fade them early.
export function strike(context, destination, tones, at, attack = .018) {
  const bus = context.createGain();
  bus.connect(destination);
  const oscillators = tones.map(({ frequency, level, ring, pan, delay = 0 }) => {
    const start = at + delay;
    const osc = context.createOscillator();
    const gain = context.createGain();
    osc.frequency.value = frequency;
    gain.gain.setValueAtTime(0, start);
    gain.gain.linearRampToValueAtTime(level, start + attack);
    gain.gain.exponentialRampToValueAtTime(.0001, start + ring);
    osc.connect(gain);
    if (context.createStereoPanner) {
      const panner = context.createStereoPanner();
      panner.pan.value = pan;
      gain.connect(panner).connect(bus);
    } else {
      gain.connect(bus);
    }
    osc.start(start);
    osc.stop(start + ring + .05);
    return osc;
  });
  return {
    fade(seconds = .5) {
      const now = context.currentTime;
      bus.gain.setValueAtTime(1, now);
      bus.gain.linearRampToValueAtTime(0, now + seconds);
      for (const osc of oscillators) {
        try { osc.stop(now + seconds + .05); } catch {}
      }
    },
  };
}
