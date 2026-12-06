/**
 * Chatterer — synthesised Kerbal radio chatter using the Web Audio API.
 *
 * No audio assets: telemetry beeps, mission-control squelch clicks and
 * reversed-syllable Kerbal chatter are generated on demand. Everything is
 * lazily created on the first user gesture so browsers allow playback, and the
 * whole module is a no-op when audio is unavailable (headless, muted, etc).
 */

const state = {
  ctx: null,
  master: null,
  muted: false,
  volume: 0.5,
  lastPlay: 0,
  seed: 1,
};

const rand = () => {
  // deterministic-ish jitter so bursts differ but stay reproducible in a session
  state.seed = (state.seed * 16807) % 2147483647;
  return state.seed / 2147483647;
};

function ensureContext() {
  if (typeof window === 'undefined') return null;
  const Ctor = window.AudioContext || window.webkitAudioContext;
  if (!Ctor) return null;
  if (!state.ctx) {
    try {
      state.ctx = new Ctor();
      state.master = state.ctx.createGain();
      state.master.gain.value = state.volume;
      state.master.connect(state.ctx.destination);
    } catch {
      state.ctx = null;
      return null;
    }
  }
  if (state.ctx.state === 'suspended') state.ctx.resume().catch(() => {});
  return state.ctx;
}

export function setChattererOptions({ muted, volume } = {}) {
  if (typeof muted === 'boolean') state.muted = muted;
  if (typeof volume === 'number') state.volume = Math.max(0, Math.min(1, volume));
  if (state.master && state.ctx) {
    state.master.gain.setTargetAtTime(state.muted ? 0 : state.volume, state.ctx.currentTime, 0.05);
  }
}

export function getChattererOptions() {
  return { muted: state.muted, volume: state.volume };
}

/** Short sine/triangle beep. */
function beep(ctx, { freq = 880, duration = 0.09, type = 'sine', gain = 0.16, delay = 0 } = {}) {
  const osc = ctx.createOscillator();
  const env = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, ctx.currentTime + delay);
  env.gain.setValueAtTime(0.0001, ctx.currentTime + delay);
  env.gain.exponentialRampToValueAtTime(gain, ctx.currentTime + delay + 0.012);
  env.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + delay + duration);
  osc.connect(env);
  env.connect(state.master);
  osc.start(ctx.currentTime + delay);
  osc.stop(ctx.currentTime + delay + duration + 0.02);
}

/** Filtered noise burst — radio squelch / static click. */
function squelch(ctx, { duration = 0.12, gain = 0.1, delay = 0, cutoff = 1800 } = {}) {
  const frames = Math.max(1, Math.floor(ctx.sampleRate * duration));
  const buffer = ctx.createBuffer(1, frames, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < frames; i += 1) {
    const env = Math.pow(1 - i / frames, 2.2);
    data[i] = (Math.random() * 2 - 1) * env;
  }
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = cutoff;
  filter.Q.value = 1.4;
  const env = ctx.createGain();
  env.gain.value = gain;
  src.connect(filter);
  filter.connect(env);
  env.connect(state.master);
  src.start(ctx.currentTime + delay);
}

/**
 * Reversed-syllable Kerbal chatter: a short formant sweep played backwards
 * through a bandpass so it reads as a clipped alien sentence.
 */
function kerbalSyllables(ctx, { syllables = 4, gain = 0.12 } = {}) {
  let t = 0;
  for (let i = 0; i < syllables; i += 1) {
    const duration = 0.09 + rand() * 0.1;
    const osc = ctx.createOscillator();
    const formant = ctx.createBiquadFilter();
    const env = ctx.createGain();
    osc.type = rand() > 0.5 ? 'sawtooth' : 'square';
    const base = 150 + rand() * 190;
    osc.frequency.setValueAtTime(base, ctx.currentTime + t);
    osc.frequency.exponentialRampToValueAtTime(base * (0.55 + rand() * 1.1), ctx.currentTime + t + duration);
    formant.type = 'bandpass';
    formant.frequency.setValueAtTime(520 + rand() * 1400, ctx.currentTime + t);
    formant.Q.value = 4.5;
    env.gain.setValueAtTime(0.0001, ctx.currentTime + t);
    env.gain.exponentialRampToValueAtTime(gain, ctx.currentTime + t + duration * 0.35);
    env.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + t + duration);
    osc.connect(formant);
    formant.connect(env);
    env.connect(state.master);
    osc.start(ctx.currentTime + t);
    osc.stop(ctx.currentTime + t + duration + 0.02);
    t += duration + 0.03 + rand() * 0.05;
  }
}

const EVENTS = {
  launch(ctx) {
    beep(ctx, { freq: 660, duration: 0.1, type: 'square', gain: 0.1 });
    beep(ctx, { freq: 990, duration: 0.12, type: 'square', gain: 0.1, delay: 0.14 });
    squelch(ctx, { duration: 0.18, gain: 0.07, delay: 0.3, cutoff: 1400 });
    kerbalSyllables(ctx, { syllables: 3, gain: 0.1 });
  },
  stage(ctx) {
    squelch(ctx, { duration: 0.09, gain: 0.09, cutoff: 2600 });
    beep(ctx, { freq: 520, duration: 0.07, type: 'triangle', gain: 0.1, delay: 0.08 });
    kerbalSyllables(ctx, { syllables: 2, gain: 0.09 });
  },
  burn(ctx) {
    beep(ctx, { freq: 1180, duration: 0.07, type: 'sine', gain: 0.09 });
    beep(ctx, { freq: 1180, duration: 0.07, type: 'sine', gain: 0.09, delay: 0.12 });
  },
  orbit(ctx) {
    squelch(ctx, { duration: 0.14, gain: 0.08, cutoff: 2000 });
    beep(ctx, { freq: 784, duration: 0.1, gain: 0.1, delay: 0.16 });
    beep(ctx, { freq: 1046, duration: 0.14, gain: 0.1, delay: 0.28 });
    kerbalSyllables(ctx, { syllables: 4, gain: 0.11 });
  },
  reentry(ctx) {
    squelch(ctx, { duration: 0.2, gain: 0.1, cutoff: 900 });
    kerbalSyllables(ctx, { syllables: 2, gain: 0.13 });
  },
  warning(ctx) {
    beep(ctx, { freq: 440, duration: 0.1, type: 'square', gain: 0.11 });
    beep(ctx, { freq: 330, duration: 0.14, type: 'square', gain: 0.11, delay: 0.14 });
  },
  click(ctx) {
    squelch(ctx, { duration: 0.05, gain: 0.06, cutoff: 3200 });
  },
};

/**
 * Play a chatter event. Rate-limited so a busy flight loop cannot spam audio.
 * Returns true when something was actually scheduled.
 */
export function playChatter(event, { minGap = 0.35 } = {}) {
  if (state.muted || state.volume <= 0) return false;
  const ctx = ensureContext();
  if (!ctx) return false;
  const now = ctx.currentTime;
  if (now - state.lastPlay < minGap) return false;
  const handler = EVENTS[event];
  if (!handler) return false;
  state.lastPlay = now;
  try {
    handler(ctx);
    return true;
  } catch {
    return false;
  }
}

export function unlockChatterer() {
  ensureContext();
}

export function chattererSupported() {
  if (typeof window === 'undefined') return false;
  return Boolean(window.AudioContext || window.webkitAudioContext);
}
