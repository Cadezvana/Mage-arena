/**
 * MAGE ARENA — procedural audio.
 *
 * Everything is synthesised with the WebAudio API, so the game ships no audio
 * assets. Sounds are per-element so each school of magic has its own voice.
 */

const ELEMENT_TONE = {
  fire: { root: 146.8, type: 'sawtooth', noise: 0.35, bright: 1.0 },
  water: { root: 196.0, type: 'sine', noise: 0.5, bright: 0.45 },
  air: { root: 293.7, type: 'triangle', noise: 0.7, bright: 1.5 },
  earth: { root: 98.0, type: 'square', noise: 0.2, bright: 0.5 },
  light: { root: 329.6, type: 'sine', noise: 0.15, bright: 1.3 },
  dark: { root: 110.0, type: 'triangle', noise: 0.4, bright: 0.4 },
  arcane: { root: 220.0, type: 'sine', noise: 0.25, bright: 0.8 },
};

export function createAudio() {
  let ctx = null;
  let master = null;
  let noiseBuffer = null;
  let enabled = true;
  let masterVolume = 0.5;

  function ensure() {
    if (ctx) return ctx;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) {
      enabled = false;
      return null;
    }
    ctx = new AudioCtx();
    master = ctx.createGain();
    master.gain.value = masterVolume;
    master.connect(ctx.destination);

    // Reusable white-noise buffer for whooshes and impacts.
    const length = Math.floor(ctx.sampleRate * 2);
    noiseBuffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
    return ctx;
  }

  function resume() {
    const c = ensure();
    if (c && c.state === 'suspended') c.resume();
  }

  function noise(duration, { gain = 0.3, filter = 1200, q = 1, sweep = null, type = 'lowpass' } = {}) {
    const c = ensure();
    if (!c || !noiseBuffer) return;
    const src = c.createBufferSource();
    src.buffer = noiseBuffer;
    const biquad = c.createBiquadFilter();
    biquad.type = type;
    biquad.frequency.setValueAtTime(filter, c.currentTime);
    biquad.Q.value = q;
    if (sweep !== null) {
      biquad.frequency.exponentialRampToValueAtTime(
        Math.max(60, sweep),
        c.currentTime + duration,
      );
    }
    const g = c.createGain();
    g.gain.setValueAtTime(gain, c.currentTime);
    g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + duration);
    src.connect(biquad).connect(g).connect(master);
    src.start();
    src.stop(c.currentTime + duration);
  }

  function tone(freq, duration, { gain = 0.16, type = 'sine', slideTo = null, delay = 0 } = {}) {
    const c = ensure();
    if (!c) return;
    const t0 = c.currentTime + delay;
    const osc = c.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + duration);
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(gain, t0 + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
    osc.connect(g).connect(master);
    osc.start(t0);
    osc.stop(t0 + duration + 0.02);
  }

  /** Soft keyclick while composing — very quiet, just tactile. */
  function type() {
    const c = ensure();
    if (!c) return;
    tone(1400 + Math.random() * 500, 0.03, { gain: 0.012, type: 'sine' });
  }

  /** Entering chant mode: a rising shimmer as the circle forms. */
  function openChant() {
    noise(0.5, { gain: 0.12, filter: 300, sweep: 3200, q: 2 });
    tone(392, 0.45, { gain: 0.05, type: 'sine', slideTo: 587 });
    tone(587, 0.5, { gain: 0.03, type: 'sine', slideTo: 880, delay: 0.06 });
  }

  /** Every time the chant's element or power changes noticeably. */
  function charge(amount = 0.5) {
    tone(220 + amount * 440, 0.16, { gain: 0.035, type: 'sine' });
  }

  /** A rhyme landed: bright two-note chime. */
  function rhyme() {
    tone(880, 0.22, { gain: 0.07, type: 'sine' });
    tone(1174.7, 0.3, { gain: 0.055, type: 'sine', delay: 0.07 });
    tone(1568, 0.36, { gain: 0.035, type: 'sine', delay: 0.14 });
  }

  /** Spell bound and held. */
  function hold(element = 'arcane') {
    const t = ELEMENT_TONE[element] || ELEMENT_TONE.arcane;
    tone(t.root, 0.4, { gain: 0.11, type: t.type, slideTo: t.root * 1.5 });
    tone(t.root * 2, 0.5, { gain: 0.05, type: 'sine', slideTo: t.root * 3 });
    noise(0.35, { gain: 0.07, filter: 800 * t.bright, sweep: 2400 * t.bright });
  }

  /** Casting: a whoosh plus an element-flavoured crack. */
  function cast(element = 'arcane', power = 1) {
    const t = ELEMENT_TONE[element] || ELEMENT_TONE.arcane;
    const p = Math.min(2.2, 0.6 + power * 0.22);
    noise(0.42 * p, {
      gain: 0.22,
      filter: 400 * t.bright,
      sweep: 4000 * t.bright,
      q: 0.8,
    });
    tone(t.root, 0.4, { gain: 0.12 * p, type: t.type, slideTo: t.root * 0.55 });
    tone(t.root * 3, 0.25, { gain: 0.05 * p, type: 'triangle', slideTo: t.root * 1.2 });

    if (element === 'air') {
      // crackling electric ticks
      for (let i = 0; i < 5; i++) {
        tone(2200 + Math.random() * 1800, 0.05, {
          gain: 0.03,
          type: 'square',
          delay: 0.04 + i * 0.035,
        });
      }
    }
    if (element === 'earth') {
      tone(70, 0.5, { gain: 0.14, type: 'sine', slideTo: 40 });
    }
    if (element === 'water') tone(620, 0.3, { gain: 0.045, type: 'sine', slideTo: 240 });
    if (element === 'light') {
      tone(t.root * 2, 0.32, { gain: 0.07, type: 'sine', slideTo: t.root * 3 });
      tone(t.root * 3, 0.38, { gain: 0.04, type: 'sine', delay: 0.08 });
    }
    if (element === 'dark') {
      tone(83, 0.48, { gain: 0.09, type: 'triangle', slideTo: 45 });
      tone(111, 0.4, { gain: 0.06, type: 'sine', slideTo: 72, delay: 0.06 });
    }
  }

  /** Impact at a distance; quieter with range. */
  function impact(element = 'arcane', power = 1, distance = 10) {
    const t = ELEMENT_TONE[element] || ELEMENT_TONE.arcane;
    const falloff = Math.max(0.12, 1 - distance / 55);
    const p = Math.min(2, 0.5 + power * 0.25) * falloff;
    noise(0.55, { gain: 0.26 * p, filter: 900 * t.bright, sweep: 120 * t.bright + 60, q: 1.2 });
    tone(t.root * 0.75, 0.5, { gain: 0.16 * p, type: t.type, slideTo: t.root * 0.32 });
    if (element === 'earth') tone(58, 0.7, { gain: 0.2 * p, type: 'sine', slideTo: 34 });
    if (element === 'fire') {
      noise(0.9, { gain: 0.12 * p, filter: 2600, sweep: 500, q: 0.4 });
    }
  }

  /** Short, restrained confirmation, played only after damage is confirmed. */
  function hitConfirmed() {
    tone(920, 0.09, { gain: 0.055, type: 'sine', slideTo: 680 });
    tone(1380, 0.11, { gain: 0.025, type: 'triangle', delay: 0.025 });
  }

  /** Feedback for an invalid action. */
  function deny() {
    tone(180, 0.16, { gain: 0.06, type: 'square', slideTo: 120 });
  }

  /** Footstep — soft, randomized. */
  function step(sprinting = false) {
    noise(sprinting ? 0.13 : 0.1, {
      gain: sprinting ? 0.05 : 0.032,
      filter: 500 + Math.random() * 350,
      sweep: 140,
      q: 0.7,
    });
  }

  function ui() {
    tone(660, 0.09, { gain: 0.045, type: 'sine', slideTo: 880 });
  }

  return {
    resume,
    type,

    /** Master volume, 0..1. Safe to call before the audio context exists. */
    setVolume(v) {
      masterVolume = Math.max(0, Math.min(1, v));
      if (master) master.gain.value = masterVolume;
    },

    openChant,
    charge,
    rhyme,
    hold,
    cast,
    impact,
    hitConfirmed,
    deny,
    step,
    ui,
    get enabled() {
      return enabled;
    },
  };
}
