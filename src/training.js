/**
 * MAGE ARENA — the training yard.
 *
 * A second mode beside the arena proper. The difference is not the map, it is
 * the *feedback*: in training every spell you land reports what it did, in
 * numbers, so a player can see that their bare "fireball" hits for half what a
 * full line does without reading a changelog.
 *
 * The readout is deliberately a running ledger rather than a per-hit number :
 * the per-hit number already floats over the dummy, and what a test dummy is
 * actually for is comparison — "was that chant better than the last one".
 */
import { ELEMENT_INFO } from './magic.js';

/** How many casts the ledger keeps before dropping the oldest. */
const LEDGER_LIMIT = 6;

export function createTraining() {
  const panel = document.getElementById('training-panel');
  const listEl = document.getElementById('training-ledger');
  const totalEl = document.getElementById('training-total');
  const bestEl = document.getElementById('training-best');
  const critEl = document.getElementById('training-verdict');

  let active = false;
  let entries = [];
  let total = 0;
  let best = 0;

  /**
   * Record one landed spell.
   *
   * Called with the summed damage of a cast rather than per-dummy, because a
   * cone that clips three targets is one cast and should read as one line.
   */
  function record({ title, element, damage, strength, bare, targets }) {
    if (!active) return;
    const amount = Math.round(damage);
    if (amount <= 0) return;

    entries.unshift({
      title: title || 'Spell',
      element: element || 'arcane',
      damage: amount,
      strength: typeof strength === 'number' ? strength : null,
      bare: !!bare,
      targets: targets || 1,
    });
    if (entries.length > LEDGER_LIMIT) entries.length = LEDGER_LIMIT;

    total += amount;
    best = Math.max(best, amount);
    render();
  }

  /** A cast that hit nothing still deserves a line, or the ledger lies. */
  function recordMiss({ title, element }) {
    if (!active) return;
    entries.unshift({ title: title || 'Spell', element: element || 'arcane', damage: 0, miss: true, targets: 0 });
    if (entries.length > LEDGER_LIMIT) entries.length = LEDGER_LIMIT;
    render();
  }

  function render() {
    if (!listEl) return;
    if (!entries.length) {
      listEl.innerHTML = '<li class="tr-empty">Nothing landed yet — chant and cast at a dummy.</li>';
    } else {
      listEl.innerHTML = entries
        .map((e) => {
          const info = ELEMENT_INFO[e.element] || ELEMENT_INFO.arcane;
          const strength = e.strength != null ? `×${e.strength.toFixed(2)}` : '';
          const tag = e.miss ? 'missed' : e.bare ? ['short', strength].filter(Boolean).join(' · ') : strength;
          const extra = e.targets > 1 ? ` · ${e.targets} targets` : '';
          return `
            <li class="tr-row${e.miss ? ' is-miss' : ''}" style="--el:${info.css}">
              <span class="tr-name">${e.title}</span>
              <span class="tr-tag">${tag}${extra}</span>
              <span class="tr-dmg">${e.miss ? '—' : e.damage}</span>
            </li>`;
        })
        .join('');
    }
    if (totalEl) totalEl.textContent = String(Math.round(total));
    if (bestEl) bestEl.textContent = String(Math.round(best));
    if (critEl) {
      /*
       * The verdict is the whole point of the mode: compare the last cast with
       * the best ever, so a player can tell whether they are improving.
       */
      const last = entries.find((e) => !e.miss);
      if (!last) critEl.textContent = 'Cast something to begin.';
      else if (best > 0 && last.damage >= best) critEl.textContent = 'Your strongest cast yet.';
      else if (last.bare) critEl.textContent = 'Short chant — try a longer line.';
      else critEl.textContent = `${Math.round((last.damage / Math.max(1, best)) * 100)}% of your best cast.`;
    }
  }

  function setActive(on) {
    active = !!on;
    if (!panel) return;
    panel.classList.toggle('show', active);
    panel.setAttribute('aria-hidden', active ? 'false' : 'true');
    if (active) render();
  }

  function reset() {
    entries = [];
    total = 0;
    best = 0;
    render();
  }

  setActive(false);

  return {
    record,
    recordMiss,
    setActive,
    reset,
    get active() {
      return active;
    },
    get total() {
      return total;
    },
    get best() {
      return best;
    },
  };
}
