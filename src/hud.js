/**
 * MAGE ARENA — HUD & chant composer UI.
 *
 * Handles:
 *  - the chant input (a real <textarea> overlaid in typing mode)
 *  - live highlight mirror of the chant (aligned keywords glow, off-key words dim)
 *  - a live power meter with a breakdown (length / element / rhyme / off-key)
 *  - element badge, spell title, tier
 *  - toast messages, damage numbers, boss/health UI
 */
import { ELEMENT_INFO, analyzeChant } from './magic.js';

const $ = (sel) => document.querySelector(sel);

/** Health restored per second once out of combat. */
export const REGEN_PER_SECOND = 2;
/** Seconds without taking damage before regeneration starts. */
export const REGEN_DELAY = 5;
/** The mage's maximum health. */
export const MAX_HEALTH = 200;

/**
 * The out-of-combat health regeneration, as a pure stepper.
 *
 * Kept independent of the HUD so "2 health per second after 5 seconds without
 * damage" is a fact a test can prove rather than a behaviour that has to be
 * watched in a browser. `state` is `{ sinceHurt, health }`.
 *
 * Returns the health to add this step.
 */
export function regenStep(state, dt, { maxHealth = MAX_HEALTH } = {}) {
  state.sinceHurt = Math.min(state.sinceHurt + dt, 1e9);
  if (state.sinceHurt < REGEN_DELAY) return 0;
  if (state.health >= maxHealth) return 0;
  return Math.min(maxHealth - state.health, REGEN_PER_SECOND * dt);
}

function escapeHtml(s) {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

export function createHud() {
  const root = $('#ui');

  /*
   * The suggestion column is fed from outside: the HUD knows how to draw three
   * spells, but only the game knows which spells exist and what the player has
   * mastered. `setAdvisor` installs the callback; it is called on every keystroke
   * with the raw text and is expected to answer with ready-to-render entries.
   */
  let advisor = null;

  const el = {
    root,
    crosshair: $('#crosshair'),
    chantOverlay: $('#chant-overlay'),
    healthRow: $('.vit-health'),
    healthFill: $('#health-fill'),
    healthText: $('#health-text'),
    manaRow: $('.vit-mana'),
    manaFill: $('#mana-fill'),
    manaText: $('#mana-text'),
    chipGlyph: $('#chip-glyph'),
    chipTitle: $('#chip-title'),
    chipMeta: $('#chip-meta'),
    chipPower: $('#chip-power'),
    chantMirror: $('#chant-mirror'),
    chantInput: $('#chant-input'),
    chantStatus: $('#chant-status'),
    chantHints: $('#chant-hints'),
    breakdown: $('#breakdown'),
    advice: $('#chant-advice'),
    adviceList: $('#advice-list'),
    meterFill: $('#meter-fill'),
    toasts: $('#toasts'),
    damageLayer: $('#damage-layer'),
    lockHint: $('#lock-hint'),
    startScreen: $('#start-screen'),
    startButton: $('#start-button'),
    menuScreen: $('#menu-screen'),
    resumeButton: $('#resume-button'),
    stats: $('#stats'),
    castsCount: $('#casts-count'),
    bestCast: $('#best-cast'),
    sigil: $('#sigil'),
    rhymeFlash: $('#rhyme-flash'),
    fps: $('#fps'),
    belt: $('#spell-belt'),
    basicBar: $('#basic-bar'),
  };

  let typing = false;
  let analysis = analyzeChant('');
  let heldSpell = null;
  let stats = { casts: 0, best: 0 };

  // ------------------------------------------------------------------ toasts
  const toastContainer = el.toasts;
  function toast(text, kind = 'info', duration = 1800) {
    const div = document.createElement('div');
    div.className = `toast toast-${kind}`;
    div.textContent = text;
    toastContainer.appendChild(div);
    requestAnimationFrame(() => div.classList.add('show'));
    setTimeout(() => {
      div.classList.remove('show');
      setTimeout(() => div.remove(), 300);
    }, duration);
  }

  function damageNumber(worldPos, screenPos, amount, element) {
    const div = document.createElement('div');
    div.className = 'damage-number';
    const info = ELEMENT_INFO[element] || ELEMENT_INFO.arcane;
    div.style.color = info.cssAccent;
    div.style.textShadow = `0 0 12px ${info.css}, 0 2px 4px rgba(0,0,0,0.85)`;
    div.textContent = typeof amount === 'number' ? Math.round(amount).toString() : amount;
    div.style.left = `${screenPos.x + (Math.random() - 0.5) * 40}px`;
    div.style.top = `${screenPos.y - 12}px`;
    el.damageLayer.appendChild(div);
    requestAnimationFrame(() => div.classList.add('show'));
    setTimeout(() => {
      div.classList.remove('show');
      setTimeout(() => div.remove(), 450);
    }, 750);
  }

  // -------------------------------------------------------- chant composer
  const highlightCache = new Map();

  function renderMirror(text) {
    const sig = text;
    if (highlightCache.has(sig)) {
      el.chantMirror.innerHTML = highlightCache.get(sig);
      return;
    }
    const tokens = [];
    const re = /([A-Za-z][A-Za-z']*)|([^A-Za-z]+)/g;
    let m;
    while ((m = re.exec(text))) {
      if (m[1]) tokens.push({ word: m[1].toLowerCase(), raw: m[1], index: m.index });
      else tokens.push({ separator: m[0], index: m.index });
    }

    // Map token start -> classification from analyzeChant.
    const classified = [];
    for (const t of analysis.tokens) classified.push({ start: t.start, cls: t });

    let html = '';
    for (const tok of tokens) {
      if (tok.separator) {
        html += escapeHtml(tok.separator);
        continue;
      }
      const c = classified.find((x) => x.start === tok.index);
      let cls = 'w-neutral';
      if (c) {
        if (c.cls.type === 'name') cls = 'w-name';
        else if (c.cls.aligned) cls = 'w-aligned';
        else if (c.cls.element) cls = 'w-off';
        else if (c.cls.type === 'intensify') cls = 'w-intensify';
        else if (c.cls.type === 'stop') cls = 'w-stop';
        else cls = 'w-foreign';
      }
      html += `<span class="w ${cls}">${escapeHtml(tok.raw)}</span>`;
    }
    if (highlightCache.size > 60) highlightCache.clear();
    highlightCache.set(sig, html);
    el.chantMirror.innerHTML = html || '<span class="w w-stop">…</span>';
  }

  /**
   * Updates the composer sigil and the bottom-right held-spell chip.
   * `a` is an analysis, or null when nothing is held/composed.
   */
  function panelFromAnalysis(a) {
    const info = (a && a.elementInfo) || ELEMENT_INFO.arcane;

    // Composer sigil (only visible while chanting).
    el.sigil.textContent = info.glyph;
    el.sigil.style.color = info.cssAccent;
    el.sigil.style.textShadow = `0 0 20px ${info.css}`;

    const empty = !a || !a.wordCount;
    if (empty) {
      el.chipTitle.textContent = 'No spell held';
      el.chipMeta.textContent = 'Hold Shift to chant';
      el.chipPower.textContent = '—';
      el.chipGlyph.textContent = '✧';
      el.chipGlyph.style.color = '#e6dcff';
      el.rhymeFlash.classList.remove('active');
      return;
    }

    el.chipGlyph.textContent = info.glyph;
    el.chipGlyph.style.color = info.cssAccent;
    el.chipGlyph.style.textShadow = `0 0 14px ${info.css}`;
    el.chipTitle.textContent = a.title;

    const meta = [`${a.wordCount}w`, a.tier];
    if (a.rhymePairs) meta.push(`${a.rhymePairs} rhyme${a.rhymePairs > 1 ? 's' : ''}`);
    meta.push(`${a.damage} dmg`);
    el.chipMeta.textContent = meta.join(' · ');

    el.chipPower.textContent = `${a.power.toFixed(2)}×`;
    el.chipPower.style.color = info.cssAccent;

    el.rhymeFlash.classList.toggle('active', a.rhymePairs > 0);
  }

  // ------------------------------------------------------------------ vitals
    // 200 health, so a fight is a resource to manage rather than two hits.
  let vitals = { health: MAX_HEALTH, maxHealth: MAX_HEALTH, mana: 100, maxMana: 100 };
  // Seconds since the last damage taken. Drives the out-of-combat regeneration,
  // which only starts after a quiet spell.
  let sinceHurt = Infinity;

  function pulseRow(row) {
    if (!row) return;
    row.classList.remove('flash');
    void row.offsetWidth; // restart the animation
    row.classList.add('flash');
  }

  function renderVitals(animateHealth = false, animateMana = false) {
    const hp = Math.max(0, Math.min(1, vitals.health / vitals.maxHealth));
    const mp = Math.max(0, Math.min(1, vitals.mana / vitals.maxMana));

    el.healthFill.style.width = `${hp * 100}%`;
    el.manaFill.style.width = `${mp * 100}%`;
    el.healthText.textContent = `${Math.round(vitals.health)} / ${vitals.maxHealth}`;
    el.manaText.textContent = `${Math.round(vitals.mana)} / ${vitals.maxMana}`;

    el.healthRow.classList.toggle('low', hp < 0.3);

    if (animateHealth) pulseRow(el.healthRow);
    if (animateMana) pulseRow(el.manaRow);
  }

  const vitalsApi = {
    get health() {
      return vitals.health;
    },
    get mana() {
      return vitals.mana;
    },

    setVitals(next) {
      vitals = { ...vitals, ...next };
      renderVitals();
    },

    /** Spend mana; returns false when there isn't enough. */
    spendMana(amount) {
      if (vitals.mana < amount) return false;
      vitals.mana = Math.max(0, vitals.mana - amount);
      renderVitals(false, true);
      return true;
    },

    restoreMana(amount) {
      const before = vitals.mana;
      vitals.mana = Math.min(vitals.maxMana, vitals.mana + amount);
      if (vitals.mana !== before) renderVitals();
    },

    damage(amount) {
      if (!(amount > 0)) return;
      vitals.health = Math.max(0, vitals.health - amount);
      // Any damage restarts the quiet timer, so regeneration is genuinely
      // "out of combat" rather than a trickle that outlasts a beating.
      sinceHurt = 0;
      renderVitals(true, false);
    },

    /** Seconds since the last damage. Infinity before the first hit. */
    get sinceHurt() {
      return sinceHurt;
    },

    /**
     * Tick the out-of-combat regeneration.
     *
     * Called once per frame with the elapsed time. Health returns at
     * `REGEN_PER_SECOND` once `REGEN_DELAY` seconds have passed with no damage,
     * and stops the moment anything lands.
     */
    tick(dt) {
      const probe = { sinceHurt, health: vitals.health };
      const add = regenStep(probe, dt, { maxHealth: vitals.maxHealth });
      sinceHurt = probe.sinceHurt;
      if (add > 0) {
        vitals.health = Math.min(vitals.maxHealth, vitals.health + add);
        renderVitals();
      }
    },

    get maxHealth() {
      return vitals.maxHealth;
    },

    heal(amount) {
      vitals.health = Math.min(vitals.maxHealth, vitals.health + amount);
      renderVitals();
    },

    render: renderVitals,
  };

  // ------------------------------------------------------------------ breakdown
  function renderBreakdown(a) {
    if (!a || !a.wordCount) {
      el.breakdown.innerHTML = '';
      document.body.classList.remove('chanting-words');
      el.meterFill.style.width = '0%';
      return;
    }

    document.body.classList.add('chanting-words');

    const b = a.breakdown;
    const parts = [];
    parts.push({ key: 'length', label: 'words', value: a.wordCount });
    if (b.element > 0.02) {
      parts.push({ key: 'element', label: a.element, value: `+${b.element.toFixed(2)}` });
    }
    if (b.rhyme > 0.02) {
      parts.push({ key: 'rhyme', label: 'rhyme', value: `+${b.rhyme.toFixed(2)}` });
    }
    if (b.offkey > 0.02) {
      parts.push({ key: 'offkey', label: 'off-key', value: `+${b.offkey.toFixed(2)}` });
    }
    if (b.name > 0.02) {
      parts.push({ key: 'name', label: a.title, value: 'named' });
    }
    parts.push({ key: 'power', label: 'power', value: `${a.power.toFixed(2)}×` });

    el.breakdown.innerHTML = parts
      .map(
        (p) =>
          `<span class="bd-item" data-key="${p.key}">${p.label} <b>${p.value}</b></span>`,
      )
      .join('');

    // The hairline meter tracks charge, tinted by the element.
    const info = a.elementInfo || ELEMENT_INFO.arcane;
    el.meterFill.style.width = `${Math.round((a.charge || 0) * 100)}%`;
    el.meterFill.style.background = `linear-gradient(90deg, ${info.css}44, ${info.css})`;
    el.meterFill.style.boxShadow = `0 0 10px ${info.css}`;
  }

  /**
   * Draw the three suggestions for the words typed so far.
   *
   * Rebuilt wholesale rather than diffed: three items, at most one per
   * keystroke, is far cheaper than the bookkeeping a diff would need. The list
   * is hidden outright when the advisor has nothing useful to say, so an empty
   * chant does not show three arbitrary spells as though they were advice.
   */
  function renderAdvice(text) {
    if (!el.advice || !el.adviceList) return;
    const items = advisor ? advisor(String(text || '')) : [];
    if (!items || !items.length) {
      el.advice.classList.remove('show');
      el.adviceList.innerHTML = '';
      return;
    }
    el.advice.classList.add('show');
    el.adviceList.innerHTML = items
      .map(
        (it) => `
        <li class="advice-item" style="--adv:${it.color || '#e6dcff'}">
          <span class="advice-glyph">${it.glyph || '✧'}</span>
          <span class="advice-body">
            <span class="advice-name">${it.name}</span>
            <span class="advice-why">${it.why || ''}</span>
          </span>
          <span class="advice-shape">${it.shape || ''}</span>
        </li>`,
      )
      .join('');
  }

  function refresh() {
    analysis = analyzeChant(el.chantInput.value);
    renderMirror(el.chantInput.value);
    renderBreakdown(analysis);
    renderAdvice(el.chantInput.value);
    // Don't clobber the held-spell chip when the composer is closed.
    if (typing || !heldSpell) panelFromAnalysis(analysis);
    return analysis;
  }

  // ------------------------------------------------------------- typing mode
  function setTyping(on) {
    typing = on;
    document.body.classList.toggle('typing', on);

    if (on) {
      el.chantInput.value = '';
      heldSpell = null;
      document.body.classList.remove('holding');
      refresh();
      // Shift no longer commits, so say what does.
      el.chantStatus.textContent = 'Speak your chant — click to bind it';
      // Focus synchronously, then once more on the next frame. Focusing an
      // element inside a `visibility: hidden` subtree is a no-op in some
      // browsers, so we retry after the overlay has begun to appear.
      el.chantInput.focus({ preventScroll: true });
      requestAnimationFrame(() => {
        if (typing) el.chantInput.focus({ preventScroll: true });
      });
      // A short safety net: if focus was lost to the pointer-lock teardown,
      // grab it again immediately so the first keystrokes land in the chant.
      setTimeout(() => {
        if (typing && document.activeElement !== el.chantInput) {
          el.chantInput.focus({ preventScroll: true });
        }
      }, 0);
    } else {
      el.chantInput.blur();
      el.chantMirror.innerHTML = '<span class="w w-stop">…</span>';
      el.chantStatus.textContent = '';
    }
    updatePlaceholder();
  }

  /**
   * Grows the textarea to fit its content. A fixed-height box scrolled away from
   * the caret, which made long chants feel like they were vanishing.
   */
  function autoGrow() {
    const input = el.chantInput;
    input.style.height = 'auto';
    input.style.height = `${Math.min(input.scrollHeight, 168)}px`;
    // Keep the coloured mirror perfectly aligned with the real text.
    el.chantMirror.style.minHeight = input.style.height;
    el.chantMirror.style.transform = `translateY(${-input.scrollTop}px)`;
  }

  function updatePlaceholder() {
    autoGrow();
  }

  // -------------------------------------------------------------- spell belt
  /**
   * Draw the three slot cards.
   *
   * `cards` is the store's array (nulls for empty slots) and `active` is the
   * slot index the mage is holding, so the card that is ready to fire reads as
   * lit while the others sit back. Everything here is plain DOM: the belt must
   * stay readable at 2 fps as well as 144, so it never touches the render loop.
   */
  function renderBelt(cards, active = -1) {
    if (!el.belt) return;
    const nodes = el.belt.querySelectorAll('.slot');
    for (let i = 0; i < nodes.length; i++) {
      const node = nodes[i];
      const card = cards[i];
      const info = (card && ELEMENT_INFO[card.element]) || null;

      node.classList.toggle('is-filled', !!card);
      node.classList.toggle('is-active', i === active);

      const glyph = node.querySelector('.slot-glyph');
      const name = node.querySelector('.slot-name');
      const meta = node.querySelector('.slot-meta');

      if (!card) {
        name.textContent = 'Empty';
        meta.textContent = '—';
        glyph.textContent = '✧';
        glyph.style.color = '';
        glyph.style.textShadow = '';
        node.style.removeProperty('--el');
        node.removeAttribute('title');
        continue;
      }

      glyph.textContent = info ? info.glyph : '✧';
      glyph.style.color = info ? info.cssAccent : '#fff';
      glyph.style.textShadow = info ? `0 0 12px ${info.css}` : '';
      node.style.setProperty('--el', info ? info.css : '#e6dcff');
      name.textContent = card.title;

      const bits = [card.tier];
      if (card.rhymePairs) bits.push(`${card.rhymePairs} rhyme${card.rhymePairs > 1 ? 's' : ''}`);
      // A heal has no damage to show; state what it restores instead, so the
      // card never reads as a useless zero.
      if (card.healTotal > 0) bits.push(`${card.healTotal} heal`);
      else bits.push(`${card.rhymePairs ? card.damage : Math.round(card.damage)} dmg`);
      meta.textContent = bits.join(' · ');

      node.setAttribute('title', `${card.title} — ${card.text || 'no words kept'}`);
    }
  }

  // ------------------------------------------------------------ basic bar
  const basicNodes = {};
  if (el.basicBar) {
    for (const node of el.basicBar.querySelectorAll('.bs')) {
      basicNodes[node.dataset.basic] = node;
    }
  }

  /**
   * Paint the basic kit.
   *
   * `states` maps a spell id to `{ cooling, ratio }`, `ratio` being the fraction
   * of the cooldown still to run, and `guard` says whether F is currently held.
   * The bar is redrawn from this alone, so nothing here needs a game loop.
   */
  function renderBasics(states = {}, guard = false) {
    for (const [id, node] of Object.entries(basicNodes)) {
      if (id === 'shield') {
        node.classList.toggle('is-raised', !!guard);
        continue;
      }
      const st = states[id];
      const cooling = !!(st && st.cooling);
      node.classList.toggle('is-cooling', cooling);
      node.style.setProperty('--cool', cooling ? `${Math.round((st.ratio || 0) * 100)}%` : '0%');
    }
  }

  /** A short pulse on one card when its spell leaves the hand. */
  function pulseBasic(id) {
    const node = basicNodes[id];
    if (!node) return;
    node.classList.remove('is-firing');
    void node.offsetWidth;
    node.classList.add('is-firing');
    setTimeout(() => node.classList.remove('is-firing'), 320);
  }

  /** Show or hide the guard readout. */
  function setGuarding(on) {
    document.body.classList.toggle('guarding', !!on);
  }

  const api = {
    get typing() {
      return typing;
    },
    get analysis() {
      return analysis;
    },
    get stats() {
      return stats;
    },
    el,
    refresh,
    setTyping,
    toast,
    damageNumber,
    setAdvisor(fn) {
      advisor = typeof fn === 'function' ? fn : null;
      renderAdvice(el.chantInput ? el.chantInput.value : '');
    },
    /** Re-run the advisor for the current text (e.g. after binding a node). */
    refreshAdvice() {
      renderAdvice(el.chantInput ? el.chantInput.value : '');
    },
    updatePlaceholder,

    /**
     * Put the caret back in the composer without clearing it.
     *
     * Used when a chant is refused (no element named): the player's words must
     * survive so they can add a force to them, and the composer must keep
     * swallowing keystrokes so the next letter is not eaten by the world.
     */
    refocus() {
      if (!typing) return;
      el.chantInput.focus({ preventScroll: true });
      const end = el.chantInput.value.length;
      try {
        el.chantInput.setSelectionRange(end, end);
      } catch {
        /* ignore */
      }
    },

    /** Select-all so the first keystroke replaces any leftover chant. */
    primeInput() {
      el.chantInput.value = '';
      el.chantInput.focus({ preventScroll: true });
      try {
        el.chantInput.setSelectionRange(0, 0);
      } catch {
        /* ignore */
      }
      refresh();
    },

    setPlaying(playing) {
      document.body.classList.toggle('playing', playing);
    },

    showStartScreen(show) {
      el.startScreen.classList.toggle('hidden', !show);
    },

    showMenu(show) {
      el.menuScreen.classList.toggle('hidden', !show);
    },

    setLockHint(show, text) {
      el.lockHint.classList.toggle('show', show);
      if (text) el.lockHint.querySelector('.lock-text').textContent = text;
    },

    setFps(value) {
      el.fps.textContent = value;
    },

    /** Live preview of the analysis while composing. */
    updateLivePreview(live) {
      analysis = live;
      panelFromAnalysis(live);
    },

    /** Redraw the three slot cards. */
    renderBelt,

    renderBasics,
    pulseBasic,
    setGuarding,

    /** Reflect the spell the mage is holding in the preview panel. */
    setHeldSpell(spellAnalysis) {
      heldSpell = spellAnalysis;
      document.body.classList.toggle('holding', !!spellAnalysis);
      panelFromAnalysis(spellAnalysis);
    },

    vitals: vitalsApi,

    registerCast(analysis) {
      stats.casts += 1;
      stats.best = Math.max(stats.best, analysis.power);
      el.castsCount.textContent = stats.casts;
      el.bestCast.textContent = `${stats.best.toFixed(2)}×`;
    },

    /** Flash the whole screen in an element colour (cast feedback). */
    flashScreen(cssColor) {
      const f = document.createElement('div');
      f.className = 'screen-flash';
      f.style.background = `radial-gradient(circle at 50% 55%, ${cssColor}00 20%, ${cssColor}55 70%, ${cssColor}00 100%)`;
      el.root.appendChild(f);
      requestAnimationFrame(() => f.classList.add('show'));
      setTimeout(() => {
        f.classList.remove('show');
        setTimeout(() => f.remove(), 320);
      }, 60);
    },

    /** Highlight the rhyme lines in the composer. */
    pulseRhyme() {
      el.rhymeFlash.classList.remove('active');
      void el.rhymeFlash.offsetWidth;
      el.rhymeFlash.classList.add('active');
    },

    resetChant() {
      el.chantInput.value = '';
      refresh();
      updatePlaceholder();
    },
  };

  // Events
  el.chantInput.addEventListener('input', () => {
    updatePlaceholder();
    refresh();
  });

  el.chantInput.addEventListener('scroll', () => {
    el.chantMirror.style.transform = `translateY(${-el.chantInput.scrollTop}px)`;
  });

  el.chantInput.addEventListener('keydown', (e) => {
    // Enter inserts a newline (default behaviour) — we explicitly do NOT submit.
    if (e.key === 'Enter') {
      // Let the browser insert the newline, then refresh.
      setTimeout(() => {
        el.chantInput.scrollTop = el.chantInput.scrollHeight;
        refresh();
      }, 0);
    }
    e.stopPropagation();
  });

  el.chantInput.addEventListener('keyup', (e) => {
    e.stopPropagation();
  });

  panelFromAnalysis(null);
  renderVitals();
  renderBelt([null, null, null]);
  renderBasics({}, false);

  return api;
}
