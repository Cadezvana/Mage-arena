import { deliveryOf } from '../spellbook.js';
import { abilityRoles } from './roles.js';
import { CONSTRUCTS } from '../constructs.js';
import { moveKind, moveVector } from '../movement.js';
/**
 * MAGE ARENA — the ability popup.
 *
 * One job: given an ability, show what it is, what it does, and let you buy it.
 *
 * This is deliberately built on the native HTML popover API rather than a
 * positioned <div> inside the map. Everything else in this screen is a descendant
 * of layers that set `pointer-events` and `z-index` for their own reasons, and
 * every attempt to float a panel inside those layers has, at some point, been
 * invisible or unhittable for reasons that had nothing to do with the panel.
 *
 * A popover element is promoted to the browser's top layer: it paints above every
 * stacking context, it cannot be clipped by an ancestor's `overflow`, and no
 * ancestor's `pointer-events` or `z-index` can affect it. If it is open, it is
 * visible and it receives clicks. That is the property this feature needs.
 */

const SVG_NS = 'http://www.w3.org/2000/svg';

const el = (tag, cls, text) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
};

const TIER_LABEL = {
  basic: 'Basic',
  intermediate: 'Intermediate',
  advanced: 'Advanced',
  master: 'Master',
  ultimate: 'Ultimate',
  transformation: 'Transformation',
  ancient: 'Ancient',
};

/**
 * The stat block for an ability, in the order a player reads it.
 *
 * Only fields the ability actually uses are listed — a passive has no range, and
 * printing "Range 0 m" would be noise. Anything genuinely absent is omitted
 * rather than shown as a placeholder.
 */
export function statRows(node) {
  if (node.type === 'passive') return [];
  const e = node.effect || {};
  const rows = [];
  const num = (v) => typeof v === 'number' && Number.isFinite(v);

  if (num(e.damage) && e.damage > 0) rows.push(['Base damage', String(e.damage)]);
  if (num(e.mana) && e.mana >= 0) rows.push(['Mana cost', String(e.mana)]);
  if (num(e.cooldown) && e.cooldown > 0) rows.push(['Cooldown', `${e.cooldown}s`]);
  if (num(e.range) && e.range > 0) rows.push(['Range', `${e.range} m`]);
  if (num(e.radius) && e.radius > 0) rows.push(['Area', `${e.radius} m`]);
  if (num(e.duration) && e.duration > 0) rows.push(['Duration', `${e.duration}s`]);
  if (e.status) rows.push(['Effect', e.status]);
  return rows;
}

/** Actual delivery rules, kept alongside the authored flavour and numeric stats. */
export function mechanicsFor(node) {
  const construct = CONSTRUCTS[node.id];
  if (node.ancient) return 'Chant five lines and five keywords, naming at least one element. The domain boosts and protects its caster, damages enemies, and grants spells while active.';
  if (construct?.kind === 'wall') return 'Creates a temporary solid wall in front of you. It blocks movement and projectiles; constructs are available in the practice yard only.';
  if (construct) return `Summons ${construct.count} ${construct.kind}${construct.count === 1 ? '' : 's'} to seek nearby enemies. Their attacks share this cast’s damage per target; summons can be destroyed and are available in the practice yard only.`;
  if (node.type === 'passive' || node.type === 'transformation') return 'Its unlocked stat bonuses apply passively, subject to the game’s passive caps. Transformation-specific active effects are not yet simulated.';
  const movement = { name: node.name, status: node.effect?.status, blurb: node.desc, detail: node.combat };
  if (moveKind(movement)) {
    const vector = moveVector(movement);
    return vector === 'up' ? 'Launches the caster upward.' : vector === 'behind' ? 'Moves the caster behind the aimed target when one is in range.' : 'Moves the caster in the aimed or movement direction, subject to range and terrain.';
  }
  const descriptions = {
    bolt: 'An aimed strike along a line; enemies in its path can be hit.',
    slash: 'A travelling horizontal arc hits each enemy it crosses once.',
    beam: 'A sustained line hits up to four times over 1.6 seconds. Those hits share the listed base damage per target.',
    spear: 'Three narrow shards fan out. Their hits share the listed base damage per target.',
    zone: `An aimed field hits on placement and pulses every half second for ${node.effect?.duration || 3.2} seconds. The hits share its listed base damage per target.`,
    cone: 'Hits enemies in a forward cone; damage falls with distance.',
    nova: 'Bursts around the caster; damage falls with distance.',
    chain: 'Jumps between nearby enemies, dealing less damage on later links.',
    self: 'A self-directed effect. Its active buff or healing depends on the spell.',
  };
  if (node.id === 'fire-flame-burst') return 'An immediate eruption at the aimed target, damaging enemies in its area once.';
  if (node.id === 'fire-fireball') return 'An aimed fireball bursts at its first target, splashing nearby enemies with damage that falls off from the impact.';
  return descriptions[deliveryOf(node)] || '';
}

/** A one-line "what kind of thing is this" caption. */
export function subtitleFor(node, index) {
  const tier = TIER_LABEL[node.tier] || node.tier || '';
  const type = node.type ? node.type[0].toUpperCase() + node.type.slice(1) : '';
  const head = [type, tier].filter(Boolean).join(' · ');

  let owner = '';
  if (node.kind === 'fusion') owner = index?.pairs?.get(node.pair)?.name || '';
  else if (node.element) owner = node.element;
  else if (node.elements) owner = node.elements.join(' + ');
  return { head, owner };
}

/**
 * Create the popup.
 *
 * @param {object} args
 * @param {object} args.progression  progression handle
 * @param {object} args.index        TREE.__index
 * @param {Function} args.colorOf    node -> css colour
 * @param {Function} args.onChange   called after a successful unlock
 */
export function createAbilityPanel({ progression, index, colorOf, onChange }) {
  const pop = el('div', 'ab-card');
  // The top-layer card owns pointer and scroll input; close it to use the map beneath it.
  pop.style.pointerEvents = 'auto';
  pop.style.userSelect = 'text';
  pop.tabIndex = 0;
  pop.addEventListener('wheel', (event) => event.stopPropagation(), { passive: true });
  const closeBtn = el('button', 'ab-close', '✕');
  closeBtn.type = 'button';
  closeBtn.style.pointerEvents = 'auto';
  closeBtn.setAttribute('aria-label', 'Close');

  closeBtn.style.pointerEvents = 'auto';
  pop.append(closeBtn);
  pop.popover = 'auto';
  pop.setAttribute('role', 'dialog');
  pop.setAttribute('aria-label', 'Ability details');
  document.body.append(pop);

  let current = null;

  closeBtn.addEventListener('click', () => close());

  function close() {
    if (pop.matches(':popover-open')) pop.hidePopover();
    current = null;
  }

  function isOpen() {
    return pop.matches(':popover-open');
  }

  /**
   * Position the card beside its circle, in viewport coordinates.
   *
   * Popovers are laid out in the top layer, so `position: fixed` on the card is
   * measured against the viewport — not against the map. The caller passes the
   * circle's client rect and the card is placed next to it, flipping sides when
   * it would otherwise run off the window.
   */
  /**
   * Place the card in a fixed corner of the screen.
   *
   * It deliberately does NOT sit beside the clicked circle. Everything that
   * floats over the map risks covering another circle, and when it does, that
   * circle's click hits the card instead — which presented as "some circles do
   * nothing". A card docked to one corner never overlaps the map's click
   * targets for long enough to matter, and the clicked circle is always visible
   * because the card is only 340px wide.
   *
   * `anchorRect` is accepted for API symmetry but only used to choose which
   * corner: the card goes to the side of the screen the circle is NOT on, so the
   * circle you clicked stays in view.
   */
  function place(anchorRect) {
    pop.style.transform = 'none';
    const w = pop.offsetWidth || 340;
    const h = pop.offsetHeight || 320;
    const pad = 16;

    const onRightHalf = anchorRect ? anchorRect.left + anchorRect.width / 2 > window.innerWidth / 2 : false;
    const left = onRightHalf ? pad : Math.max(pad, window.innerWidth - w - pad);

    // Vertically: prefer the top unless the circle is near the top, in which
    // case drop to the bottom so the circle is not hidden behind the card.
    const nearTop = anchorRect ? anchorRect.top < window.innerHeight * 0.5 : false;
    let top = nearTop ? Math.max(pad, window.innerHeight - h - pad) : pad;
    top = Math.max(pad, Math.min(top, window.innerHeight - h - pad));

    pop.style.left = `${Math.round(left)}px`;
    pop.style.top = `${Math.round(top)}px`;
  }

  /**
   * Render an ability into the card and open it.
   *
   * `anchorRect` is the clicked circle's bounding rect, so the card can appear
   * beside it. Every call re-opens the card, which is what makes a second click
   * feel like a response rather than a no-op.
   */
  function show(node, anchorRect) {
    if (!node) return;
    current = node;
    pop.scrollTop = 0;
    pop.replaceChildren(closeBtn);
    pop.style.setProperty('--el', colorOf ? colorOf(node) : '#e8cd94');

    const { head, owner } = subtitleFor(node, index);

    const header = el('div', 'ab-head');
    header.append(el('span', 'ab-kicker', head));
    header.append(el('h2', 'ab-name', node.name));

    if (node.kind === 'core') {
      header.append(el('span', 'ab-owner', 'Elemental school'));
    } else if (owner) {
      header.append(el('span', 'ab-owner', owner));
    }
    pop.append(header);

    // ---- core: describe the school rather than an ability ------------------
    if (node.kind === 'core') {
      renderCore(node);
      open();
      place(anchorRect);
      return;
    }

    /*
     * ---- description ------------------------------------------------------
     *
     * Two fields, and the panel used to show only the first. `desc` is flavour —
     * what the spell looks like — and `combat` is the one that tells you what it
     * actually does: range, whether it is a bolt or a ground burst, what the
     * splash does, how the status lands. Showing flavour alone is why every
     * ability read as a broad one-liner.
     *
     * The flavour stays, set quieter, above the mechanical line.
     */
    pop.append(el('p', 'ab-role', `Role hints · ${abilityRoles(node).join(' / ')}`));
    if (node.desc) pop.append(el('p', 'ab-desc', node.desc));
    if (node.combat) {
      pop.append(el('h3', 'ab-mechanics-title', 'Spell lore'));
      pop.append(el('p', 'ab-combat', node.combat));
    }
    const mechanics = mechanicsFor(node);
    if (mechanics) {
      if (!node.ancient && node.type !== 'passive') pop.append(el('p', 'ab-desc', 'Lore may describe effects not yet implemented; the current delivery is listed below.'));
      pop.append(el('h3', 'ab-mechanics-title', 'How it works'));
      pop.append(el('p', 'ab-combat', mechanics));
    }

    // ---- base stats --------------------------------------------------------
    const rows = statRows(node);
    if (rows.length) {
      const dl = el('dl', 'ab-stats');
      for (const [k, v] of rows) {
        dl.append(el('dt', null, k));
        dl.append(el('dd', null, v));
      }
      pop.append(dl);
    }
    if (node.passive) {
      const dl = el('dl', 'ab-stats');
      for (const [k, v] of Object.entries(node.passive)) {
        const label = k.replace(/([A-Z])/g, ' $1').replace(/^./, (c) => c.toUpperCase());
        const shown = ['crit', 'lifesteal', 'burn'].includes(k)
          ? `+${Math.round(v * 100)}%`
          : `${v >= 1 ? '+' : ''}${Math.round((v - 1) * 100)}%`;
        dl.append(el('dt', null, label));
        dl.append(el('dd', null, shown));
      }
      pop.append(dl);
    }

    // ---- requirements ------------------------------------------------------
    const bound = progression.isUnlocked(node.id);
    const check = progression.checkUnlock(node.id);

    const req = el('div', 'ab-req');
    const needLevel = node.requiredLevel ?? 1;
    const levelOk = progression.level >= needLevel;
    req.append(
      el(
        'span',
        levelOk ? 'ab-gate met' : 'ab-gate',
        `Level ${needLevel}${levelOk ? '' : ` · you are ${progression.level}`}`,
      ),
    );
    if (node.requires && node.requires.length) {
      for (const r of node.requires) {
        const parent = progression.node(r);
        const held = progression.isUnlocked(r);
        req.append(el('span', held ? 'ab-reqline met' : 'ab-reqline', `${held ? '✓' : '·'} ${parent ? parent.name : r}`));
      }
    }
    if (!bound && check.blockers?.length) {
      for (const blocker of check.blockers) req.append(el('span', 'ab-reqline', blocker));
    }
    pop.append(req);

    // ---- the button --------------------------------------------------------
    const cost = node.cost ?? 0;
    const btn = el('button', 'ab-bind');
    btn.type = 'button';

    if (bound) {
      btn.textContent = 'Already bound';
      btn.disabled = true;
    } else if (check.ok) {
      btn.textContent = `Unlock · ${cost} point${cost === 1 ? '' : 's'}`;
      btn.addEventListener('click', () => {
        const res = progression.unlock(node.id);
        if (res.ok) {
          onChange?.(node, res);
          // Re-render in place so the card reflects the purchase immediately.
          const rect = pop.getBoundingClientRect();
          show(node, { left: rect.left, right: rect.left, top: rect.top });
        }
      });
    } else {
      // Say the single most useful reason, not a wall of them.
      const reason = check.blockers?.[0] || 'Locked';
      btn.textContent = reason;
      btn.disabled = true;
    }
    btn.style.pointerEvents = 'auto';
    pop.append(btn);

    open();
    place(anchorRect);
  }

  function renderCore(core) {
    const meta = index?.meta?.[core.element];
    if (meta?.blurb) pop.append(el('p', 'ab-desc', meta.blurb));

    const level = progression.masteryOf(core.element);
    const dl = el('dl', 'ab-stats');
    dl.append(el('dt', null, 'Mastery'));
    dl.append(el('dd', null, `${level} / 10`));
    dl.append(el('dt', null, 'Bound here'));
    dl.append(el('dd', null, String(progression.unlockedIn(core.element))));
    pop.append(dl);

    const btn = el('button', 'ab-bind', 'Close');
    btn.type = 'button';
    btn.style.pointerEvents = 'auto';
    btn.addEventListener('click', close);
    pop.append(btn);
  }

  function open() {
    // Keep the reading surface interactive on every open.
    pop.style.pointerEvents = 'auto';
    if (!pop.matches(':popover-open')) {
      // The popover API throws if the element is already showing; the guard
      // above makes that impossible, but the try keeps a re-open safe.
      try {
        pop.showPopover();
      } catch {
        /* already open */
      }
    }
  }

  return { show, close, isOpen, element: pop };
}

export { SVG_NS };
