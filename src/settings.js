/**
 * MAGE ARENA — player settings.
 *
 * Persisted to localStorage and broadcast through subscribers so the menu, the
 * player controller, the audio engine and the renderer can all stay in sync
 * without knowing about each other.
 */
const STORAGE_KEY = 'mage-arena.settings.v1';

export const DEFAULTS = {
  sensitivity: 0.0021, // radians per pixel of mouse movement
  volume: 0.5, // 0..1, master gain
  quality: 'high', // 'high' | 'balanced' | 'performance'
  invertY: false,
};

const QUALITY = {
  high: { label: 'High', pixelRatio: 2, shadows: true, antialias: true, note: 'Full detail' },
  balanced: { label: 'Balanced', pixelRatio: 1.25, shadows: true, antialias: true, note: 'Sharper frames' },
  performance: { label: 'Performance', pixelRatio: 1, shadows: false, antialias: false, note: 'Smoothest' },
};

export const QUALITY_PRESETS = QUALITY;

function clamp(n, lo, hi) {
  return Math.min(hi, Math.max(lo, n));
}

function load() {
  const state = { ...DEFAULTS };
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return state;
    const saved = JSON.parse(raw);
    if (typeof saved.sensitivity === 'number') {
      state.sensitivity = clamp(saved.sensitivity, 0.0004, 0.008);
    }
    if (typeof saved.volume === 'number') state.volume = clamp(saved.volume, 0, 1);
    if (saved.quality in QUALITY) state.quality = saved.quality;
    if (typeof saved.invertY === 'boolean') state.invertY = saved.invertY;
  } catch {
    /* a corrupt or unavailable store just means defaults */
  }
  return state;
}

export function createSettings() {
  const state = load();
  const listeners = new Set();

  function persist() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      /* private mode / quota: settings simply won't survive a reload */
    }
  }

  function emit(changed) {
    for (const fn of listeners) fn(state, changed);
  }

  return {
    get all() {
      return { ...state };
    },
    get(key) {
      return state[key];
    },

    set(key, value) {
      if (!(key in DEFAULTS)) return;
      let next = value;
      if (key === 'sensitivity') next = clamp(value, 0.0004, 0.008);
      if (key === 'volume') next = clamp(value, 0, 1);
      if (state[key] === next) return;
      state[key] = next;
      persist();
      emit([key]);
    },

    /** Restore defaults and notify everything. */
    reset() {
      Object.assign(state, DEFAULTS);
      persist();
      emit(Object.keys(DEFAULTS));
    },

    onChange(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },

    quality: (key) => QUALITY[key] || QUALITY.high,
  };
}
