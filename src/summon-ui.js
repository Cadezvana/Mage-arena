/**
 * MAGE ARENA — the summon sequence.
 *
 * A summon is the most expensive thing a player does with fragments, so it gets
 * an actual sequence rather than a toast. It runs in five beats:
 *
 *   1. gather   fragments are pulled out of the dark into the centre
 *   2. tear     a rift opens, cracks spreading from a point of light
 *   3. call     a column of light answers and the rings lock into place
 *   4. burst    everything collapses inward, then detonates
 *   5. reveal   the card resolves out of the light, and the rarity is named
 *
 * The whole thing is CSS-driven on one overlay, with only the beat classes
 * sequenced from JS. That keeps it skippable at any instant without leaving a
 * half-drawn state behind — the animation must never be load-bearing.
 *
 * The animation never decides anything. `wardrobe.summon()` has already run and
 * returned what was found; this only performs it.
 */

/** When each beat begins, in ms from the start of the sequence. */
const BEATS = [
  { name: 'gather', at: 0 },
  { name: 'tear', at: 820 },
  { name: 'call', at: 1700 },
  { name: 'burst', at: 2950 },
  { name: 'reveal', at: 3350 },
];

/** How long after the reveal the sequence closes itself, per rarity. */
const HOLD_MS = {
  common: 1500,
  rare: 1750,
  epic: 2100,
  legendary: 2600,
  mythic: 3200,
};

const RARITY_STARS = { common: 3, rare: 4, epic: 5, legendary: 6, mythic: 7 };

export function createSummonUi() {
  const overlay = document.getElementById('summon-overlay');
  const stage = overlay && overlay.querySelector('.summon-stage');
  const card = overlay && overlay.querySelector('.summon-card');
  const skip = overlay && overlay.querySelector('.summon-skip');

  let timers = [];
  let resolveRun = null;
  let running = false;

  function clearTimers() {
    for (const t of timers) clearTimeout(t);
    timers = [];
  }

  function later(fn, ms) {
    timers.push(setTimeout(fn, ms));
  }

  /** Set the text the reveal will show. Done up front so a skip is never blank. */
  function fill(result) {
    if (!stage) return;
    const info = result.item || {};
    const rarity = result.rarity || 'common';
    const slotName = String(result.slot || '').toUpperCase();

    stage.querySelector('.sum-slot').textContent = slotName;
    stage.querySelector('.sum-name').textContent = info.name || 'Unknown';
    stage.querySelector('.sum-rarity').textContent = rarity;
    stage.querySelector('.sum-stars').textContent = '✦'.repeat(RARITY_STARS[rarity] || 3);
    stage.querySelector('.sum-dup').textContent = result.duplicate
      ? `Already in your collection · ${result.refund} Astral Fragments returned`
      : 'Added to your collection';
  }

  /**
   * Play the sequence for a summon result.
   *
   * Resolves when it finishes or the player skips, so the caller can re-enable
   * the summon button at the right moment.
   */
  function play(result) {
    return new Promise((resolve) => {
      if (!overlay) {
        resolve();
        return;
      }
      resolveRun = resolve;
      running = true;
      clearTimers();

      const rarity = result.rarity || 'common';
      overlay.dataset.rarity = rarity;
      overlay.className = 'running';
      overlay.setAttribute('aria-hidden', 'false');
      document.body.classList.add('summoning');
      fill(result);

      // Reflow so re-running the sequence restarts every animation rather than
      // resuming the previous one mid-frame.
      void overlay.offsetWidth;

      for (const beat of BEATS) {
        later(() => overlay.classList.add(`beat-${beat.name}`), beat.at);
      }

      const revealAt = BEATS[BEATS.length - 1].at;
      later(() => finish(), revealAt + (HOLD_MS[rarity] || 1500));
    });
  }

  function finish() {
    if (!running) return;
    running = false;
    clearTimers();
    overlay.classList.remove('running');
    overlay.classList.add('done');
    overlay.setAttribute('aria-hidden', 'true');
    document.body.classList.remove('summoning');
    const done = resolveRun;
    resolveRun = null;
    if (done) done();
  }

  skip?.addEventListener('click', finish);
  overlay?.addEventListener('click', (e) => {
    // Clicking the card itself does not skip: a stray click should not cut the
    // reveal short at the moment it finally arrives.
    if (card && card.contains(e.target)) return;
    finish();
  });

  window.addEventListener(
    'keydown',
    (e) => {
      if (!running) return;
      if (e.key === 'Escape' || e.key === ' ' || e.key === 'Enter') {
        e.preventDefault();
        /*
         * While the reveal is playing it owns the keyboard.
         *
         * The wardrobe behind it listens for Escape on `window` too, in the same
         * capture phase, where `stopPropagation()` does nothing between sibling
         * listeners — only `stopImmediatePropagation()` stops both. This has to
         * happen *before* finish() runs, because finish() clears the `summoning`
         * body class, and the wardrobe reads that class to decide whether to
         * stand down. Finishing first would let the same Escape close the menu
         * underneath the animation.
         */
        e.stopImmediatePropagation();
        finish();
      }
    },
    true,
  );

  return {
    play,
    skip: finish,
    get running() {
      return running;
    },
  };
}
