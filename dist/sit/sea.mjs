import { voice } from './bell.mjs';

const LOUDNESS = .5;

// Ten seconds of soft noise whose end melts into its beginning, so that it can loop unnoticed.
function createNoise(context) {
  const rate = context.sampleRate;
  const length = rate * 10;
  const seam = rate * 2;
  const raw = new Float32Array(length + seam);
  let low = 0;
  for (let i = 0; i < raw.length; i += 1) {
    const white = Math.random() * 2 - 1;
    low += (white - low) * .08;
    raw[i] = low * 2.4 + white * .12;
  }
  const buffer = context.createBuffer(1, length, rate);
  const samples = buffer.getChannelData(0);
  for (let i = 0; i < length; i += 1) {
    const mix = Math.min(1, i / seam);
    samples[i] = raw[i] * Math.sqrt(mix) + (i < seam ? raw[length + i] * Math.sqrt(1 - mix) : 0);
  }
  return buffer;
}

// The sound under a sit. Each person is one slow wave, tuned to the tone they bring to the bell,
// so the sea thins a little when somebody leaves and nobody is singled out.
export function createSea(context, destination) {
  const all = context.createGain();
  const master = context.createGain();
  const taste = context.createGain();
  for (const way of [master, taste]) {
    way.gain.value = 0;
    all.connect(way).connect(destination);
  }
  const noise = context.createBufferSource();
  noise.buffer = createNoise(context);
  noise.loop = true;
  noise.start();
  const waves = new Map();

  function addWave(seat) {
    const { frequency } = voice(seat);
    const band = context.createBiquadFilter();
    band.type = 'bandpass';
    band.frequency.value = Math.min(900, frequency);
    band.Q.value = 3.2;
    const swell = context.createGain();
    swell.gain.value = .55;
    const tide = context.createOscillator();
    tide.frequency.value = .045 + (seat * .618 % 1) * .05;
    const depth = context.createGain();
    depth.gain.value = .4;
    tide.connect(depth).connect(swell.gain);
    const presence = context.createGain();
    presence.gain.value = 0;
    noise.connect(band).connect(swell).connect(presence);
    if (context.createStereoPanner) {
      const panner = context.createStereoPanner();
      panner.pan.value = Math.sin(seat * 2.399) * .7;
      presence.connect(panner).connect(all);
    } else {
      presence.connect(all);
    }
    tide.start(context.currentTime);
    return { presence, tide };
  }

  function ramp(param, value, seconds) {
    const now = context.currentTime;
    param.cancelScheduledValues(now);
    param.setValueAtTime(param.value, now);
    param.linearRampToValueAtTime(value, now + seconds);
  }

  return {
    // Balanced on energy, with a little more for a fuller sea.
    gather(seats, seconds = 5) {
      const share = seats.length ? LOUDNESS * (1 + .25 * Math.log2(seats.length) / 5) / Math.sqrt(seats.length) : 0;
      for (const seat of seats) if (!waves.has(seat)) waves.set(seat, addWave(seat));
      for (const [seat, wave] of waves) ramp(wave.presence.gain, seats.includes(seat) ? share : 0, seconds);
    },
    // Times are on the audio clock, so the sea keeps its course even while the page is asleep.
    plan({ riseAt, riseFor, fallAt, fallFor }) {
      const now = context.currentTime;
      const start = Math.max(now, riseAt);
      const silentAt = fallAt + fallFor;
      const level = master.gain.value;
      master.gain.cancelScheduledValues(now);
      master.gain.setValueAtTime(level, now);
      if (silentAt <= start) return;
      // Someone who joins while the sea is drawing back meets it as low as it has become.
      const fullAt = Math.min(start + riseFor, (start + silentAt) / 2);
      master.gain.setValueAtTime(level, start);
      master.gain.linearRampToValueAtTime(Math.min(1, (silentAt - fullAt) / fallFor), fullAt);
      if (fullAt < fallAt) master.gain.setValueAtTime(1, fallAt);
      master.gain.linearRampToValueAtTime(0, silentAt);
    },
    // A few seconds of it beforehand, apart from the course it will take during the sit.
    listen() {
      ramp(taste.gain, .9, 1.2);
      taste.gain.setValueAtTime(.9, context.currentTime + 4);
      taste.gain.linearRampToValueAtTime(0, context.currentTime + 6.5);
    },
    hush(seconds) { ramp(master.gain, 0, seconds); ramp(taste.gain, 0, Math.min(1, seconds)); },
    stop() {
      noise.stop();
      for (const { tide } of waves.values()) tide.stop();
      all.disconnect();
    },
  };
}
