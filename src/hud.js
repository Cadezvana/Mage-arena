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
import { ELEMENT_INFO, analyzeChant, isGenericCantrip } from './magic.js';
import { chantManaSurcharge } from './chant-power.js';
import { spellNameMatches, partialSpellName, chantNameOutcome } from './spellbook.js';
import { lineRefusal, checkComposition, isImmediateRepeat, lastWordOf } from './chant-shape.js';
import { wantsConsecutive } from './consecutive.js';
import { BASE_MAX_MANA, manaSpendStep } from './mana.js';
export { BASE_MAX_MANA, manaSpendStep } from './mana.js';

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
    manaLockout: $('#mana-lockout'),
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
    effectStrip: $('#effect-strip'),
    effectDebuffs: $('#effect-debuffs'),
    effectBuffs: $('#effect-buffs'),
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
  };

  let typing = false;
  let analysis = analyzeChant('');
  let heldSpell = null;
  let stats = { casts: 0, best: 0 };

  // ------------------------------------------------------------- notices
  /*
   * The notification column.
   *
   * Every transient message in the game goes through here: spell casts, mastery
   * levels, cooldowns, refusals, world events. The public API is `toast(text,
   * kind, duration)`, unchanged — dozens of call sites speak it, and none of
   * them should have to learn a new structure to keep working. What changed is
   * the shape of what lands on screen.
   *
   * Three behaviours do the work of keeping the column small:
   *
   *   - **Keyed replacement.** A message carries a key (default: its kind). A
   *     second message with the same key *replaces* the first in place rather
   *     than stacking under it, so a player casting the same spell four times
   *     gets one line that keeps its position, not four. Cooldowns are keyed to
   *     their spell, mastery to its school, casts to the spell's name.
   *   - **A four-line ceiling.** Beyond that the oldest is retired, however much
   *     time it had left. A column that can grow is a column that covers the
   *     game.
   *   - **Short durations.** A cast notice has done its job once it is read,
   *     which is under a second. Anything the caller asks for is capped, so no
   *     single message can hold the column.
   */
  const toastContainer = el.toasts;
  const MAX_NOTICES = 4;
  /** Longest any one notice may live, whatever the caller asked for. */
  const NOTICE_CEILING = 6000;
  /** Live notices, oldest first. */
  const notices = [];

  const KIND_GLYPHS = {
    good: '✧',
    warn: '!',
    bad: '✕',
    info: '·',
    mastery: '✶',
    spell: '✧',
    cooldown: '◷',
    fire: '✹',
    water: '❋',
    air: '⌁',
    earth: '❖',
    light: '☀',
    dark: '☾',
  };

  function retireNotice(record, immediate = false) {
    const { node } = record;
    const at = notices.indexOf(record);
    if (at !== -1) notices.splice(at, 1);
    clearTimeout(record.timer);
    node.classList.remove('show');
    node.classList.add('out');
    // A replaced line must go *now* — it is being swapped for its own successor
    // in the same slot, and two overlapping transitions there read as a flicker.
    if (immediate) node.remove();
    else setTimeout(() => node.remove(), 180);
  }

  /**
   * Split a message into a title and an optional detail.
   *
   * The call sites already write "Title · detail" and "Title — detail", because
   * that is how a toast reads well as one sentence. Rather than rewrite forty
   * of them, that separator is read here: the part before it is the line, the
   * part after it is the quiet second line. A message with no separator is a
   * title and nothing else, which is right — most of them are one short fact.
   */
  function splitNotice(text) {
    const raw = String(text == null ? '' : text).trim();
    const m = raw.match(/^(.{1,120}?)\s*(?:\u00b7|\u2014|\u2013|\||::)\s+(.+)$/);
    if (!m) return { title: raw, detail: '' };
    return { title: m[1].trim(), detail: m[2].trim() };
  }

  /**
   * Escape for the one place that writes markup.
   *
   * Everything here is a string the game composed itself, but some of it comes
   * from a player's own name or a chat message. `textContent` cannot be used for
   * the title/detail split because the detail carries `<b>` around its numbers,
   * so the untrusted halves are escaped on the way in instead.
   */
  function escapeNotice(str) {
    return String(str).replace(/[&<>"']/g, (c) => (
      { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
    ));
  }

  /** Emphasise the first number in a detail, since that is usually the fact. */
  function emphasiseNumbers(html) {
    return html.replace(/(\d+(?:\.\d+)?\s*(?:s|m|%|x)?)/, '<b>$1</b>');
  }

  /**
   * The identity a notice is filed under.
   *
   * Derived from its title with every digit and every mark of punctuation
   * removed, which makes "Fireball — 3.2s", "Fireball · 12m" and "Fireball
   * stored · ×1.20" the same notice: all three are about one cast of one spell,
   * and a player who presses a cooling key four times wants one line that keeps
   * counting down, not four that disagree. It also folds "Fire mastery 4 · +1
   * skill point" and its successor at level 5 together, so a school that levels
   * twice in a fight does not take two rows.
   *
   * Doing this here rather than at the call sites is deliberate: there are
   * dozens of `hud.toast` calls and they were written against a system where
   * every message was independent. Asking all of them to learn about keys would
   * guarantee that the next one written forgets.
   */
  function noticeKey(title) {
    const words = String(title)
      .toLowerCase()
      .replace(/[0-9]+(?:\.[0-9]+)?/g, ' ')
      .replace(/[^a-z\s]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    /*
     * One subject, one subject key.
     *
     * "Heaven's Gate stored" and "Heaven's Gate → slot 1" are the same event
     * reported twice — the receipt and the filing — and they used to sit on top
     * of each other saying the same name twice in different words. Dropping the
     * trailing verb ("stored", "→ slot 1", "now ready") and keeping the leading
     * proper noun makes both resolve to `heaven gate`, so the second replaces the
     * first instead of stacking under it.
     */
    const first = words.split(' ').filter(Boolean).slice(0, 2).join(' ');
    return first || 'notice';
  }

  function toast(text, kind = 'info', duration = 1800, key = null) {
    if (!toastContainer) return;
    const raw = String(text == null ? '' : text);
    if (!raw.trim()) return;
    const ms = Math.max(500, Math.min(NOTICE_CEILING, Number(duration) || 1800));
    const { title, detail } = splitNotice(raw);
    const slot = key || noticeKey(title);

    /*
     * A repeat of the same subject replaces its predecessor.
     *
     * Not merely a tidy-up: the cooldown line for a spell is re-sent on every
     * press, and without this a player mashing one key would paper the corner
     * with identical sentences all counting down slightly different amounts.
     * Replacing keeps the number honest — only the newest is on screen — and
     * keeps the column at the height it was.
     */
    for (let i = notices.length - 1; i >= 0; i--) {
      if (notices[i].key === slot) {
        retireNotice(notices[i], true);
        break;
      }
    }
    while (notices.length >= MAX_NOTICES) retireNotice(notices[0], true);

    const node = document.createElement('div');
    node.className = `nt nt-${kind}`;
    node.innerHTML = ''
      + '<span class="nt-glyph"></span>'
      + '<span class="nt-body">'
      + '  <span class="nt-title"></span>'
      + '  <span class="nt-detail"></span>'
      + '</span>'
      + '<span class="nt-drain"></span>';
    node.querySelector('.nt-glyph').textContent = KIND_GLYPHS[kind] || KIND_GLYPHS.info;
    node.querySelector('.nt-title').textContent = title;
    const detailEl = node.querySelector('.nt-detail');
    if (detail) {
      detailEl.innerHTML = emphasiseNumbers(escapeNotice(detail));
    } else {
      detailEl.remove();
    }
    toastContainer.appendChild(node);
    // Read the glyph we just wrote into the title tooltip too, so a truncation
    // is recoverable by hovering — the line is short, the sentence is not lost.
    node.title = raw;

    const record = { node, key: slot, timer: 0 };
    notices.push(record);
    /*
     * The hairline is given its lifetime inline, before the node is in the
     * document, so the animation and the timeout that retires the line are the
     * same number by construction rather than by two clocks agreeing.
     */
    node.querySelector('.nt-drain').style.animationDuration = `${ms}ms`;
    requestAnimationFrame(() => node.classList.add('show'));
    record.timer = setTimeout(() => retireNotice(record), ms);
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

  /*
   * The spell names the composer can recognise, supplied by the game.
   *
   * The HUD deliberately does not reach into the spellbook itself: which spells
   * exist is the game's business, and the composer only needs a list to light
   * up. An empty list simply means no name is ever highlighted.
   */
  let nameSources = [];

  function setNameSources(list) {
    nameSources = Array.isArray(list) ? list : [];
    highlightCache.clear();
    if (el.chantInput) renderMirror(el.chantInput.value);
  }

  /**
   * Paint the chant: known spell names in one colour, near-misses in another.
   *
   * Three things decide a word's colour, in priority order:
   *
   *   1. Is it part of a spell name? Then it is a *name* — the one thing a
   *      player most needs to see, because naming a spell is the difference
   *      between casting what you meant and casting an approximation of it.
   *   2. Is it the start of a name still being typed? Then it is a *partial*,
   *      which is a warning, not an error: finish the word.
   *   3. Otherwise fall back to the elemental reading — aligned words glow,
   *      off-key ones dim, and a word the lexicon half-recognises as a typo is
   *      called out so a misspelling is visible rather than merely weak.
   *
   * Names are resolved over the raw string rather than token by token, because
   * a name can be two words ("chain reaction") and a per-token lookup would
   * paint the halves and miss the whole.
   */
  function renderMirror(text) {
    const raw = String(text || '');
    const sig = `${raw}\u0000${nameSources.length}`;
    if (highlightCache.has(sig)) {
      el.chantMirror.innerHTML = highlightCache.get(sig);
      return;
    }

    const nameHits = spellNameMatches(raw, nameSources);
    const partial = partialSpellName(raw, nameSources);

    // Range lookups are linear scans over a handful of hits; a chant names one
    // or two spells at most, so there is nothing to index.
    const nameAt = (i) => nameHits.find((h) => i >= h.start && i < h.end) || null;

    const tokens = [];
    const re = /([A-Za-z][A-Za-z']*)|([^A-Za-z]+)/g;
    let m;
    while ((m = re.exec(raw))) {
      if (m[1]) tokens.push({ word: m[1].toLowerCase(), raw: m[1], index: m.index });
      else tokens.push({ separator: m[0], index: m.index });
    }

    // Map token start -> classification from analyzeChant.
    const classified = [];
    for (const t of analysis.tokens) classified.push({ start: t.start, cls: t });

    let html = '';
    let openName = null;

    for (const tok of tokens) {
      if (tok.separator) {
        html += escapeHtml(tok.separator);
        continue;
      }
      const c = classified.find((x) => x.start === tok.index);
      const hit = nameAt(tok.index);

      let cls = 'w-neutral';
      let title = '';

      if (hit) {
        cls = 'w-name';
        title = `${hit.spell.name} — a real spell`;
        // Open a wrapped run so a multi-word name is underlined as one phrase
        // and not as two words that happen to be adjacent.
        if (!openName || openName.spell !== hit.spell) {
          if (openName) html += '</span>';
          html += `<span class="w-name-run" data-spell="${escapeHtml(hit.spell.name)}">`;
          openName = hit;
        }
      } else {
        if (openName) {
          html += '</span>';
          openName = null;
        }
        if (c) {
          if (c.cls.aligned) cls = 'w-aligned';
          else if (c.cls.element) cls = 'w-off';
          else if (c.cls.type === 'intensify') cls = 'w-intensify';
          else if (c.cls.type === 'stop') cls = 'w-stop';
          else cls = 'w-foreign';
          // A word the lexicon guessed at is worth less than one spelled right;
          // say so in the paint rather than only in the damage number.
          if (c.cls.typo) {
            cls = 'w-typo';
            title = `Misspelled — read as ${c.cls.lexicon || 'a near miss'}`;
          }
        }
        /*
         * The trailing word that is on its way to a name but not there yet.
         *
         * Checked *after* the typo rule and allowed to override it: "fireb" is
         * one edit from "firefly" and the lexicon happily reads it as a typo,
         * but what the player is doing is typing a name. Warning about a
         * misspelling mid-word is both wrong and discouraging — this wins.
         */
        if (partial && tok.word === partial.word) {
          cls = 'w-partial';
          title = `Incomplete name — ${partial.spells.map((sp) => sp.name).join(' or ')}`;
        }
      }

      /*
       * The storm word glows gold in the mirror the moment it is typed.
       *
       * "consecutive" is not a spell word and not an element — it is the word
       * that turns a cast into a storm — so whatever the lexicon had to say
       * about it is overridden: gold, with a title that says what the word
       * does. The aliases glow too; they are the same instruction.
       */
      if (wantsConsecutive(tok.word)) {
        cls = 'w-consec';
        title = title || 'Consecutive — the storm word: double mana, twin sigils, a stream of echoes';
      }

      const attr = title ? ` title="${escapeHtml(title)}"` : '';
      /*
       * Carry the element on the word itself.
       *
       * The glow is per element — fire orange, air pale blue, water deep blue,
       * earth brown, dark purple, light yellow — and the painter needs to know
       * *which* element a word resolved to, not merely that it resolved. Passing
       * it as a data attribute keeps the CSS mechanical: one rule per element,
       * no per-word JavaScript, and no class explosion as the lexicon grows.
       */
      const elName = c && c.cls && c.cls.element ? c.cls.element : '';
      const elAttr = elName ? ` data-el="${escapeHtml(elName)}"` : '';
      html += `<span class="w ${cls}"${elAttr}${attr}>${escapeHtml(tok.raw)}</span>`;
    }
    if (openName) html += '</span>';

    if (highlightCache.size > 60) highlightCache.clear();
    highlightCache.set(sig, html);
    el.chantMirror.innerHTML = html || '<span class="w w-stop">…</span>';
  }

  /**
   * How the chant currently reads as a spell, for the composer's status line.
   *
   * Returns one of:
   *   `exact`   — a known name or recognised typo, so releasing Shift submits
   *   `partial` — the last word is the start of one, so keep typing
   *   `none`    — nothing recognisable
   *
   * Exact names are painted; recognised typos also display a power warning.
   */
  function chantOutcome() {
    return chantNameOutcome(el.chantInput?.value, nameSources);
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
    // Live chant analysis is generic until submission; don't label a recognised
    // named spell as an unbound cantrip just because its preview is in that band.
    const previewName = typing && isGenericCantrip(a) ? chantOutcome().recognized?.spell.name : null;
    el.chipTitle.textContent = previewName || a.title;

    const meta = [`${a.wordCount}w`, isGenericCantrip(a) ? (previewName ? 'Named' : 'Unbound') : a.tier];
    if (a.rhymePairs) meta.push(`${a.rhymePairs} rhyme${a.rhymePairs > 1 ? 's' : ''}`);
    meta.push(`${a.damage} dmg`);
    el.chipMeta.textContent = meta.join(' · ');

    el.chipPower.textContent = `${a.power.toFixed(2)}×`;
    el.chipPower.style.color = info.cssAccent;

    el.rhymeFlash.classList.toggle('active', a.rhymePairs > 0);
  }

  // ------------------------------------------------------------------ vitals
    // 200 health, so a fight is a resource to manage rather than two hits.
  // A fresh mage starts at the base cap; effects may raise or lower maxMana.
  let vitals = { health: MAX_HEALTH, maxHealth: MAX_HEALTH, mana: BASE_MAX_MANA, maxMana: BASE_MAX_MANA };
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
      vitals.maxMana = Math.max(1, Number(vitals.maxMana) || BASE_MAX_MANA);
      vitals.mana = Math.min(vitals.maxMana, Math.max(0, Number(vitals.mana) || 0));
      renderVitals();
    },

    /** Change the cap; optionally refill to it, otherwise clamp current mana. */
    setMaxMana(next, { refill = false } = {}) {
      vitals.maxMana = Math.max(1, Number(next) || BASE_MAX_MANA);
      vitals.mana = refill ? vitals.maxMana : Math.min(vitals.maxMana, vitals.mana);
      renderVitals();
      return vitals.maxMana;
    },

    set maxMana(next) {
      this.setMaxMana(next);
    },

    /** Spend mana; depletion is permitted and reported for the caller to penalize. */
    spendMana(amount) {
      const step = manaSpendStep(vitals.mana, amount, { max: vitals.maxMana });
      if (!step.allowed) return false;
      vitals.mana = step.remaining;
      renderVitals(false, true);
      return step;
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

    /**
     * Show or hide the "sealed" note beside the mana bar.
     *
     * The guard can also pause regeneration independently of the cast timer.
     * The HUD reports the active reason rather than deciding the mana rule.
     */
    setManaLockout(seconds, shielding = false) {
      const note = el.manaLockout;
      if (!note) return;
      const live = shielding || seconds > 0;
      note.hidden = !live;
      el.manaRow?.classList.toggle('is-sealed', live);
      if (live) note.textContent = shielding ? 'guard · regen paused' : `sealed · ${seconds.toFixed(1)}s`;
    },

    get maxHealth() {
      return vitals.maxHealth;
    },

    /*
     * The mana cap needs a getter for the same reason health's does: callers
     * refill by writing `mana: hud.vitals.maxMana`, and a missing getter makes
     * that `undefined` — which is how the bar came to read "NaN / 100" the first
     * time a duel started and reset the vitals.
     */
    get maxMana() {
      return vitals.maxMana;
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
    const extraMana = chantManaSurcharge(el.chantInput.value);
    if (extraMana) parts.push({ key: 'mana', label: 'chant mana', value: `+${extraMana}` });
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
    /*
     * The wheel.
     *
     * A suggestion is drawn as a *circle* rather than a row, because what the
     * player is choosing between is spells, and every spell in this game is
     * already a circle on the tree. The dial around each one carries its tier —
     * a basic is a plain ring, an ultimate is a full heavy dial — so the column
     * says how far up the tree a suggestion is without a label.
     *
     * The three sit on an arc and the whole list turns to bring whichever one the
     * chant is closest to to the front, so the wheel answers "what am I near?"
     * rather than presenting three equal options.
     */
    const tierRing = (it) => {
      const tier = it.tier || 'basic';
      // How far round the dial the tier is: 1 to 6 steps of 60°, so a basic is
      // a single arc and an ultimate nearly closed.
      const steps = ['basic', 'intermediate', 'advanced', 'master', 'ultimate', 'transformation'];
      const level = Math.max(0, steps.indexOf(tier));
      return `<span class="adv-dial adv-dial-${tier}" style="--level:${level}"></span>`;
    };
    const schoolPips = (it) => {
      const cols = it.schoolColors && it.schoolColors.length ? it.schoolColors : [it.color];
      // `--n` spaces the pips evenly: a two-school spell puts them opposite each
      // other, three make a triangle, one sits at the top.
      return cols.map((c) => `<i class="adv-pip" style="--pip:${c};--n:${cols.length}"></i>`).join('');
    };
    el.adviceList.innerHTML = items
      .map(
        (it, i) => `
        <li class="adv-cell" data-index="${i}" style="--adv:${it.color || '#e6dcff'}">
          <button type="button" class="adv-disc" aria-label="${it.name}">
            ${tierRing(it)}
            <span class="adv-ring">${schoolPips(it)}</span>
            <span class="adv-glyph">${it.glyph || '✧'}</span>
            ${it.tier === 'ultimate' || it.tier === 'transformation' ? '<span class="adv-crown">✦</span>' : ''}
          </button>
          <span class="adv-name">${it.name}</span>
          <span class="adv-meta">${(it.tier || 'basic')}${it.linesNeeded ? ` · ${it.linesNeeded} line${it.linesNeeded > 1 ? 's' : ''}` : ''}</span>
          ${it.why ? `<span class="adv-why">${it.why}</span>` : ''}
        </li>`,
      )
      .join('');
    /*
     * Turn the wheel so the strongest suggestion leads, and give the cells the
     * landing animation so the change reads as the wheel turning rather than as
     * text being replaced. Staggered by index so they settle in sequence.
     */
    el.adviceList.dataset.turn = String(items.length);
    el.adviceList.querySelectorAll('.adv-cell').forEach((cell, i) => {
      cell.style.setProperty('--stagger', `${i * 0.05}s`);
      cell.classList.add('landing');
    });
  }

  /**
   * Cached chip nodes, keyed by effect id, so a running effect is updated rather
   * than destroyed and rebuilt every frame.
   */
  const effectNodes = new Map();

  /**
   * Draw one row of effect chips.
   *
   * @param {HTMLElement} row
   * @param {Array} list   `{ id, def, remaining, duration, ratio, stacks }`
   * @param {string} kind  'debuff' | 'buff', for styling only
   * @param {Map} cache    shared between rows; ids never collide (EFFECTS and
   *                       BUFFS are separate id spaces, but a chip is keyed by
   *                       kind + id below to be safe)
   */
  function renderEffectRow(row, list, kind, cache) {
    if (!row) return;
    const items = list || [];
    const seen = new Set();

    for (const item of items) {
      const key = `${kind}:${item.id}`;
      seen.add(key);
      let node = cache.get(key);
      if (!node) {
        node = document.createElement('div');
        node.className = `fx-chip fx-${kind}`;
        node.innerHTML = ''
          + '<span class="fx-glyph"></span>'
          + '<span class="fx-body">'
          + '  <span class="fx-name"></span>'
          + '  <span class="fx-track"><span class="fx-fill"></span></span>'
          + '</span>'
          + '<span class="fx-time"></span>';
        cache.set(key, node);
      }
      // Re-parent if it ended up in the other row (an effect that changed kind).
      if (node.parentElement !== row) row.appendChild(node);

      const def = item.def;
      node.style.setProperty('--fx', def.color || '#fff');
      node.querySelector('.fx-glyph').textContent = def.glyph || '';
      node.querySelector('.fx-name').textContent = item.stacks > 1
        ? `${def.name} ×${item.stacks}`
        : def.name;
      node.querySelector('.fx-fill').style.width = `${Math.round((item.ratio || 0) * 100)}%`;
      node.querySelector('.fx-time').textContent = `${(item.remaining || 0).toFixed(1)}s`;
    }

    // Drop anything that is no longer running.
    for (const [key, node] of cache) {
      if (!key.startsWith(`${kind}:`)) continue;
      if (seen.has(key)) continue;
      node.remove();
      cache.delete(key);
    }
  }

  function refresh() {
    analysis = analyzeChant(el.chantInput.value);
    renderMirror(el.chantInput.value);
    renderBreakdown(analysis);
    renderAdvice(el.chantInput.value);
    const outcome = chantOutcome();
    if (typing && el.chantStatus) el.chantStatus.textContent = outcome.misspelled
      ? `${outcome.recognized.spell.name} recognised · misspelled −10% power`
      : 'Name a spell — release Shift to bind, click to cast';
    // Don't clobber the held-spell chip when the composer is closed.
    if (typing || !heldSpell) panelFromAnalysis(analysis);
    return analysis;
  }

  // ------------------------------------------------------------- typing mode
  /*
   * The chant survives being put down.
   *
   * A refused chant closes the composer — it must, because the composer is a
   * modal state that swallows movement and the whole point of a refusal is that
   * the player goes back to playing. But the words are the player's work, and
   * losing them because they made one mistake is the behaviour that makes people
   * stop chanting.
   *
   * So the text is kept here rather than in the caller: closing stashes it, and
   * the next opening restores it. `setTyping` is the only thing that turns the
   * composer on or off, so this is the only place the stash needs to live.
   */
  let draft = '';

  function setTyping(on) {
    typing = on;
    document.body.classList.toggle('typing', on);

    if (on) {
      el.chantInput.value = draft || '';
      heldSpell = null;
      document.body.classList.remove('holding');
      refresh();
      // Releasing Shift commits; clicking fires. Say both, in order.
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
      /*
       * Keep what was typed, and recall it next time.
       *
       * A successful cast clears the draft (nothing is left to correct) while a
       * refusal keeps it. The caller says which by clearing the input before
       * closing, so "close and the box is empty" means "this chant finished" and
       * "close with words still in the box" means "come back to this".
       */
      const text = String(el.chantInput.value || '');
      draft = text.trim() ? text : '';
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

  /** Show or hide the guard readout. */
  function setGuarding(on) {
    document.body.classList.toggle('guarding', !!on);
  }

  const api = {
    get typing() {
      return typing;
    },
    /** Words left over from the last chant, waiting to be resumed. */
    get draft() {
      return draft;
    },
    /** Throw the saved draft away (a fresh start, or a chant that succeeded). */
    clearDraft() {
      draft = '';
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

    /**
     * Say why a piece of chant composition was refused.
     *
     * The composer is the only place a player can see the reason: a toast fires
     * behind the overlay, and a newline that simply does not appear reads as a
     * broken keyboard. So the refusal goes in the line that already tells the
     * player what the composer does, and it fades back to that hint on its own.
     */
    rejectChant(reason, ms = 2200) {
      if (!el.chantStatus) return;
      el.chantStatus.textContent = reason;
      el.chantStatus.classList.add('is-refusal');
      clearTimeout(api._refusalTimer);
      api._refusalTimer = setTimeout(() => {
        el.chantStatus.classList.remove('is-refusal');
        if (typing) {
          el.chantStatus.textContent = 'Name a spell — release Shift to bind, click to cast';
        }
      }, ms);
    },

    /**
     * Draw the running status effects and self-buffs.
     *
     * Called every frame with the same lists the simulation ticks, so what is on
     * screen cannot drift from what is in effect. The DOM is only touched when
     * the *set* of effects changes; the bars are cheap enough to update in
     * place, which matters because this runs at 60 Hz and rebuilding three
     * chips per frame is how a HUD starts stuttering.
     */
    setEffects(debuffs, buffs) {
      renderEffectRow(el.effectDebuffs, debuffs, 'debuff', effectNodes);
      renderEffectRow(el.effectBuffs, buffs, 'buff', effectNodes);
      const any = (debuffs && debuffs.length) || (buffs && buffs.length);
      el.effectStrip?.classList.toggle('show', Boolean(any));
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

    /** Supply (or replace) the spell names the composer recognises. */
    setNameSources,

    /** `exact` / `partial` / `none` for the chant as it stands. */
    chantOutcome,

    /** Live preview of the analysis while composing. */
    updateLivePreview(live) {
      analysis = live;
      panelFromAnalysis(live);
    },

    /** Redraw the three slot cards. */
    renderBelt,

    setGuarding,

    /**
     * Show how far through a cast the mage is.
     *
     * A cast time is only fair if the player can see it: without a readout,
     * "the spell did not fire" and "the spell is still building" look identical,
     * and the second one is the game working correctly. `ratio` of null clears
     * it — that is what a completed or broken cast does.
     *
     * @param {number | null} ratio 0..1
     * @param {string} [stage] 'gathering' | 'shaping' | 'releasing'
     * @param {string} [title] the spell being cast
     */
    setCastProgress(ratio, stage, title) {
      const el = document.getElementById('cast-progress');
      if (!el) return;
      if (ratio == null) {
        el.classList.remove('is-on');
        el.style.setProperty('--k', '0');
        return;
      }
      el.classList.add('is-on');
      el.style.setProperty('--k', String(Math.max(0, Math.min(1, ratio))));
      const label = el.querySelector('.cast-label');
      if (label) {
        label.textContent = stage === 'releasing'
          ? `${title} · release`
          : stage === 'shaping'
            ? `${title} · shaping`
            : `${title} · gathering`;
      }
    },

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
  /*
   * The back-to-back repeat guard.
   *
   * Applied on `beforeinput` rather than on `input` so the offending word never
   * appears at all: catching it afterwards means deleting it, which is a visible
   * flicker and leaves the caret in the wrong place. `beforeinput` fires before
   * the text is inserted, and `preventDefault` cancels exactly that insertion.
   *
   * Only the space (or newline) that *completes* a repeated word is refused, so
   * typing "firef" after "fire" is untouched — the guard is about words, not
   * about the prefix of one.
   */
  el.chantInput.addEventListener('beforeinput', (e) => {
    const isBreak = e.inputType === 'insertText' && /^\s$/.test(e.data || '');
    const isLineBreak = e.inputType === 'insertLineBreak';
    if (!isBreak && !isLineBreak) return;
    const value = el.chantInput.value;
    const caret = el.chantInput.selectionStart ?? value.length;
    const typedBefore = value.slice(0, caret);
    // What the text would look like once this character lands.
    const typedAfter = isBreak ? `${typedBefore}${e.data}` : typedBefore;
    if (isImmediateRepeat(typedBefore, typedAfter)) {
      e.preventDefault();
      const word = lastWordOf(typedBefore);
      api.rejectChant(`You cannot repeat “${word}” back to back.`);
      return;
    }
    /*
     * A newline inside the composer is the same rule as Enter in `keydown`.
     * Both paths exist — Enter produces `insertLineBreak`, a paste of text with
     * newlines produces `insertLineBreak` per break too — and both have to
     * refuse a line that is too short to be one.
     */
    if (isLineBreak) {
      const lineStart = value.lastIndexOf('\n', Math.max(0, caret - 1)) + 1;
      const refusal = lineRefusal(value.slice(lineStart, caret));
      if (refusal) {
        e.preventDefault();
        api.rejectChant(refusal);
      }
    }
  });

  el.chantInput.addEventListener('input', () => {
    updatePlaceholder();
    refresh();
    /*
     * A paste or a programmatic edit can introduce a repeat that `beforeinput`
     * never saw. This catches that case and trims the chant back to its last
     * legal word, so the text in the box and the text that may be cast always
     * agree.
     */
    const verdict = checkComposition(el.chantInput.value);
    if (!verdict.ok) {
      api.rejectChant(verdict.reason);
    }
  });

  el.chantInput.addEventListener('scroll', () => {
    el.chantMirror.style.transform = `translateY(${-el.chantInput.scrollTop}px)`;
  });

  el.chantInput.addEventListener('keydown', (e) => {
    /*
     * Enter starts a new line — but only from a line that is worth calling one.
     *
     * A line is the unit that carries a rhyme and counts toward an advanced
     * spell's requirements, and a one-word line carries neither: "fire\nwater"
     * satisfied "two lines of verse" while saying nothing. So the newline is
     * refused here, before the browser inserts it, and the refusal is spoken in
     * the composer rather than silently swallowed.
     */
    if (e.key === 'Enter') {
      const value = el.chantInput.value;
      const caret = el.chantInput.selectionStart ?? value.length;
      // The line the caret is on: everything back to the previous newline.
      const lineStart = value.lastIndexOf('\n', Math.max(0, caret - 1)) + 1;
      const currentLine = value.slice(lineStart, caret);
      const refusal = lineRefusal(currentLine);
      if (refusal) {
        e.preventDefault();
        api.rejectChant?.(refusal);
        return;
      }
      // Let the browser insert the newline, then refresh.
      setTimeout(() => {
        el.chantInput.scrollTop = el.chantInput.scrollHeight;
        refresh();
      }, 0);
    }
    /*
     * Modifier keys are *not* swallowed.
     *
     * The composer stops propagation so that typing "f" opens no guard and "1"
     * recalls no slot — right for letters, and wrong for exactly the keys a
     * player reaches for when they want out. Swallowing Shift here meant a refused
     * chant had no exit that a player would ever find: pressing Shift again did
     * nothing, and letting go of it did nothing either, because the release only
     * fires for a keydown that was not swallowed. The game was left in a modal
     * typing state with no way back except Escape — which is what "it kept me in
     * the chanting phase" was.
     *
     * Shift and Escape are let through in the capture phase below, so the main
     * handler sees them whether focus is in the textarea or not.
     */
    if (e.key === 'Shift' || e.key === 'Escape' || e.code === 'ShiftLeft' || e.code === 'ShiftRight') {
      return;
    }
    e.stopPropagation();
  });

  el.chantInput.addEventListener('keyup', (e) => {
    // Same exception as keydown: a Shift release has to reach the game, because
    // that release is what ends a chant.
    if (e.key === 'Shift' || e.code === 'ShiftLeft' || e.code === 'ShiftRight') return;
    e.stopPropagation();
  });

  panelFromAnalysis(null);
  renderVitals();
  renderBelt([null, null, null]);

  return api;
}
