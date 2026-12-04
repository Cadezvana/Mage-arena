/** Device-local cast journal. The supplied storage may be an account-scoped proxy. */
export const JOURNAL_KEY = 'mage-arena.discovery.v1';
const SCHOOLS = new Set(['fire', 'water', 'earth', 'air', 'light', 'dark']);

function clean(entry) {
  if (!entry || typeof entry !== 'object' || typeof entry.id !== 'string' || !/^[\w+:-]{1,100}$/.test(entry.id)) return null;
  if (typeof entry.name !== 'string' || !entry.name.trim() || entry.name.length > 100) return null;
  if (!SCHOOLS.has(entry.element)) return null;
  const casts = Number(entry.casts);
  if (!Number.isSafeInteger(casts) || casts < 1) return null;
  return { id: entry.id, name: entry.name.trim(), element: entry.element, casts: Math.min(casts, 1000000) };
}

export function createDiscovery({ storage } = {}) {
  // Read every time: the active account can change without rebuilding the app.
  function list() {
    try {
      const data = JSON.parse(storage?.getItem(JOURNAL_KEY) || '[]');
      if (!Array.isArray(data)) return [];
      const unique = new Map();
      for (const item of data.slice(0, 1000)) {
        const entry = clean(item);
        if (entry && !unique.has(entry.id)) unique.set(entry.id, entry);
      }
      return [...unique.values()];
    } catch { return []; }
  }
  // Keep a session fallback when storage is unavailable, without mixing accounts:
  // the normal account proxy handles account changes whenever storage exists.
  let transient = [];
  function read() { return storage ? list() : transient.slice(); }
  function record({ id, name, element }) {
    const entry = clean({ id, name, element, casts: 1 });
    if (!entry) return false;
    const items = read();
    const existing = items.find((item) => item.id === entry.id);
    if (existing) { existing.casts = Math.min(1000000, existing.casts + 1); existing.name = entry.name; existing.element = entry.element; }
    else items.push(entry);
    if (!storage) transient = items;
    else try { storage.setItem(JOURNAL_KEY, JSON.stringify(items)); } catch { /* gameplay must not fail if storage is full */ }
    return true;
  }
  return { list: read, record };
}

/** The lesson never advances from unrelated or failed actions. */
export function createPracticeLesson() {
  let step = -1;
  return {
    start() { step = 0; },
    stop() { step = -1; },
    get step() { return step; },
    action(event) {
      const type = typeof event === 'string' ? event : event?.type;
      const fireballCast = type === 'cast' && event.spellId === 'fireball';
      if (step === 0 && type === 'move') step = 1;
      else if (step === 1 && type === 'bind-fireball') step = 2;
      else if (step === 2 && fireballCast) step = 3;
      else if (step === 3 && type === 'guard-raised') step = 4;
      else if (step === 4 && fireballCast && Number.isFinite(event.keywordWeight) && event.keywordWeight > 0) step = 5;
      else if (step === 5 && fireballCast && event.consecutive === true) { step = -1; return 'complete'; }
      else return false;
      return true;
    },
  };
}
