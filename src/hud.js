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
import { ELEMENT_INFO, analyzeChant, detectSpellName } from './magic.js';

const $ = (sel) => document.querySelector(sel);

function escapeHtml(s) {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

export function createHud() {
  const root = $('#ui');

  const el = {
    root,
    crosshair: $('#crosshair'),
    powerMeter: $('#power-meter'),
    meterFill: $('#meter-fill'),
    meterLabel: $('#meter-label'),
    elementBadge: $('#element-badge'),
    spellPreview: $('#spell-preview'),
    spellPreviewTitle: $('#spell-preview-title'),
    spellPreviewStats: $('#spell-preview-stats'),
    chantOverlay: $('#chant-overlay'),
    chantMirror: $('#chant-mirror'),
    chantInput: $('#chant-input'),
    chantPlaceholder: $('#chant-placeholder'),
    chantStatus: $('#chant-status'),
    chantHints: $('#chant-hints'),
    breakdown: $('#breakdown'),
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
    elementOrb: $('#element-orb'),
    hintBar: $('#hint-bar'),
    fps: $('#fps'),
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
   * Renders the bottom preview panel. Pass null when nothing is held/composed.
   * Shared by the live composer and the held-spell view so the two can never
   * disagree about what the mage is about to cast.
   */
  function panelFromAnalysis(a) {
    const info = (a && a.elementInfo) || ELEMENT_INFO.arcane;

    el.elementBadge.textContent = info.name;
    el.elementBadge.style.color = info.cssAccent;
    el.elementBadge.style.borderColor = info.css;
    el.elementBadge.style.boxShadow = `0 0 18px ${info.glow}`;

    el.elementOrb.textContent = info.glyph;
    el.elementOrb.style.color = info.cssAccent;
    el.elementOrb.style.textShadow = `0 0 18px ${info.css}, 0 0 40px ${info.css}`;

    el.sigil.textContent = info.glyph;
    el.sigil.style.color = info.cssAccent;
    el.sigil.style.textShadow = `0 0 24px ${info.css}`;

    const empty = !a || !a.wordCount;
    if (empty) {
      el.spellPreviewTitle.textContent = typing
        ? 'Chant your spell…'
        : heldSpell
          ? heldSpell.title
          : 'No spell held';
      el.spellPreviewStats.textContent = '';
      el.meterLabel.textContent = '—';
      el.meterFill.style.width = '0%';
      el.meterFill.style.boxShadow = 'none';
      el.meterFill.style.background = `linear-gradient(90deg, ${info.css}, ${info.cssAccent})`;
      el.rhymeFlash.classList.remove('active');
      return;
    }

    el.spellPreviewTitle.textContent = a.title;
    el.rhymeFlash.classList.toggle('active', a.rhymePairs > 0);

    const parts = [`${a.wordCount} words`, `${a.keywordCount} aligned`];
    if (a.rhymePairs) parts.push(`${a.rhymePairs} rhyme${a.rhymePairs > 1 ? 's' : ''}`);
    parts.push(a.tier, `${a.damage} dmg`);
    el.spellPreviewStats.textContent = parts.join(' · ');

    el.meterLabel.textContent = `${a.power.toFixed(2)}× power`;
    const pct = Math.min(100, (a.power / 8.5) * 100);
    el.meterFill.style.width = `${pct}%`;
    el.meterFill.style.background = `linear-gradient(90deg, ${info.css}, ${info.cssAccent})`;
    el.meterFill.style.boxShadow = `0 0 22px ${info.glow}`;

    const b = a.breakdown;
    const rows = [
      ['Length', b.length, 1.2, 'length'],
      ['Aligned words', b.element, 2.2, 'element'],
      ['Rhyme', b.rhyme, 1.6, 'rhyme'],
      ['Other words', b.offkey, 0.45, 'offkey'],
      ['Named spell', b.name, 0.5, 'name'],
    ];
    el.breakdown.innerHTML = rows
      .map(([label, value, max, key]) => {
        const width = Math.max(0, Math.min(100, (value / max) * 100));
        return `
          <div class="bd-row" data-key="${key}">
            <span class="bd-label">${label}</span>
            <span class="bd-track"><span class="bd-fill" style="width:${width}%"></span></span>
            <span class="bd-value">+${value.toFixed(2)}</span>
          </div>`;
      })
      .join('');
  }

  function refresh() {
    analysis = analyzeChant(el.chantInput.value);
    renderMirror(el.chantInput.value);
    // Don't clobber the held-spell panel when the composer is closed.
    if (typing || !heldSpell) panelFromAnalysis(analysis);
    return analysis;
  }

  // ------------------------------------------------------------- typing mode
  function setTyping(on) {
    typing = on;
    document.body.classList.toggle('typing', on);

    if (on) {
      el.chantInput.value = '';
      refresh();
      el.chantStatus.textContent = 'Type to compose · Enter = new line · release Shift to hold';
      // Focus synchronously, then once more on the next frame. Focusing an
      // element inside a `visibility: hidden` subtree is a no-op in some
      // browsers, so we retry after the overlay has begun to appear.
      el.chantInput.focus({ preventScroll: true });
      requestAnimationFrame(() => {
        if (typing) el.chantInput.focus({ preventScroll: true });
      });
    } else {
      el.chantInput.blur();
      el.chantMirror.innerHTML = '<span class="w w-stop">…</span>';
      el.chantStatus.textContent = '';
    }
    updatePlaceholder();
  }

  function updatePlaceholder() {
    const value = el.chantInput.value;
    el.chantPlaceholder.style.display = value.length ? 'none' : 'block';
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
    updatePlaceholder,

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

    /** Reflect the spell the mage is holding in the preview panel. */
    setHeldSpell(spellAnalysis) {
      heldSpell = spellAnalysis;
      document.body.classList.toggle('holding', !!spellAnalysis);
      panelFromAnalysis(spellAnalysis);
    },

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

  return api;
}
