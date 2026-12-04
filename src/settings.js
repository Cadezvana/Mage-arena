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
  quality: 'performance', // 'high' | 'balanced' | 'performance'
  invertY: false,
  // Cosmetics are kept beside the settings because they persist the same way,
  // but they never touch gameplay numbers — see src/cosmetics.js.
  look: { robe: 'scholar', wand: 'oak', sigil: 'common' },
};

/*
 * `bloomStrength` drives postfx.js: 0 means the composer is torn down and the
 * scene renders straight to the canvas, so the performance preset pays nothing
 * for bloom. `samples` is MSAA on the composer's scene target — with a
 * composer in the loop the canvas' own antialias flag no longer covers the
 * scene pass, so the target carries it instead.
 */
const QUALITY = {
  high: { label: 'High', pixelRatio: 2, shadows: true, antialias: true, bloomStrength: 0.6, samples: 4, grassCount: 5200, trailInterval: .018, note: 'Full detail' },
  balanced: { label: 'Balanced', pixelRatio: 1.25, shadows: true, antialias: true, bloomStrength: 0.45, samples: 4, grassCount: 3200, trailInterval: .03, note: 'Sharper frames' },
  performance: { label: 'Performance', pixelRatio: 1, shadows: false, antialias: false, bloomStrength: 0, samples: 0, grassCount: 1400, trailInterval: .07, note: 'Smoothest' },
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
    if (saved.look && typeof saved.look === 'object') {
      // Only accept strings; cosmetics.resolveLook() validates the ids
      // themselves and falls back per group, so a partial save is fine.
      const look = {};
      for (const key of ['robe', 'wand', 'sigil']) {
        if (typeof saved.look[key] === 'string') look[key] = saved.look[key];
      }
      state.look = { ...state.look, ...look };
    }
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
      if (key === 'look') next = { ...state.look, ...value };
      if (state[key] === next) return;
      state[key] = next;
      persist();
      emit([key]);
    },

    /**
     * Change one cosmetic without disturbing the others.
     *
     * Grouped separately from `set` so the menu can say "the robe changed"
     * rather than "the whole look changed", which is what subscribers need to
     * repaint only the part that moved.
     */
    setCosmetic(group, id) {
      if (!['robe', 'wand', 'sigil'].includes(group)) return;
      if (state.look[group] === id) return;
      state.look = { ...state.look, [group]: id };
      persist();
      emit(['look', group]);
    },

    /** Restore defaults and notify everything. */
    reset() {
      Object.assign(state, DEFAULTS, { look: { ...DEFAULTS.look } });
      persist();
      emit([...Object.keys(DEFAULTS), 'look']);
    },

    onChange(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },

    quality: (key) => QUALITY[key] || QUALITY.high,
  };
}
