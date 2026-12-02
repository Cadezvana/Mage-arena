/**
 * MAGE ARENA — the summon sequence.
 *
 * The reveal is the point, so it is deliberately slow and staged rather than a
 * toast: an astral tear opens, a column of light answers, the rarity announces
 * itself in colour, and only then does the skin resolve out of the light. The
 * whole thing is CSS-driven on one overlay so it can be skipped, and so the
 * game loop is never blocked by it.
 *
 * The animation never decides anything. `wardrobe.summon()` has already run and
 * returned what was found; this only performs it.
 */

const STAGE_MS = {
  tear: 900, // the rift opens
  call: 1100, // light answers, fragments gather
  reveal: 900, // the rarity is named
  settle: 400, // the card resolves
};

const RARITY_STARS = { common: 3, rare: 4, epic: 5, legendary: 6 };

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

  /**
   * Play the sequence for a summon result.
   *
   * Resolves when the sequence finishes or the player skips it, so the caller
   * can re-enable the summon button at the right moment.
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
      const info = result.item || {};
      overlay.dataset.rarity = rarity;
      overlay.classList.remove('running', 'done');
      overlay.classList.add('running');
      overlay.setAttribute('aria-hidden', 'false');
      document.body.classList.add('summoning');

      if (stage) {
        stage.querySelector('.sum-name').textContent = info.name || 'Unknown';
        stage.querySelector('.sum-slot').textContent = result.slot || '';
        stage.querySelector('.sum-rarity').textContent = rarity;
        stage.querySelector('.sum-stars').textContent = '✦'.repeat(RARITY_STARS[rarity] || 3);
        stage.querySelector('.sum-dup').textContent = result.duplicate
          ? `Already in your collection · ${result.refund} Astral Fragments returned`
          : 'Added to your collection';
      }

      // Drive the stage with a class per beat so each one can be styled and
      // timed separately.
      later(() => overlay.classList.add('beat-tear'), 30);
      later(() => overlay.classList.add('beat-call'), STAGE_MS.tear);
      later(() => overlay.classList.add('beat-reveal'), STAGE_MS.tear + STAGE_MS.call);
      later(() => overlay.classList.add('beat-settle'), STAGE_MS.tear + STAGE_MS.call + STAGE_MS.reveal);
      later(
        () => finish(),
        STAGE_MS.tear + STAGE_MS.call + STAGE_MS.reveal + STAGE_MS.settle + 900,
      );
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
    // Clicking anywhere outside the card skips; clicking the card itself does
    // not, so a stray click does not cut the reveal short mid-way.
    if (card && card.contains(e.target)) return;
    finish();
  });
  window.addEventListener('keydown', (e) => {
    if (!running) return;
    if (e.key === 'Escape' || e.key === ' ' || e.key === 'Enter') {
      e.preventDefault();
      /*
       * While the reveal is playing it owns the keyboard. `stopImmediatePropagation`
       * rather than `stopPropagation`: the wardrobe behind it also listens for
       * Escape on `window`, and in the capture phase that listener is a sibling,
       * not a descendant — so stopping the bubble is not enough to keep the
       * drawer open when the player skips the animation.
       */
      e.stopImmediatePropagation();
      finish();
    }
  }, true);

  return {
    play,
    skip: finish,
    get running() {
      return running;
    },
  };
}
