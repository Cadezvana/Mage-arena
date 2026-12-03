/**
 * MAGE ARENA — the cosmetics panel.
 *
 * A drawer on the title page and in the pause menu. It lists the three
 * customisable surfaces as rows of swatches; picking one applies it live, so the
 * change is visible on the mage standing behind the menu.
 *
 * The markup is generated here rather than written out in index.html: there are
 * twenty options across three groups, and hand-writing them would guarantee the
 * day one of them disagreed with src/cosmetics.js.
 */
import { COSMETIC_GROUPS, COSMETICS, cosmeticSwatch, resolveLook } from './cosmetics.js';
import { SUMMON_COST, RARITY, RARITIES, PITY_LIMIT } from './wardrobe.js';
import { createCharacterView } from './charview.js';

const $ = (sel) => document.querySelector(sel);

export function createCosmeticsUi(settings, { wardrobe, onSummon } = {}) {
  const panel = $('#cosmetics-panel');
  const body = $('#cosmetics-body');
  const closeBtn = $('#cosmetics-close');
  const resetBtn = $('#cosmetics-reset');
  const purseCount = $('#fragments-count');

  let open = false;
  let tab = 'summon';
  // Which surface the Summon tab is currently pulling for. Pulls are always
  // slot-specific: this is the slot that will be paid for, and the only one that
  // can answer. It persists across repaints so a run of pulls stays on one slot.
  let slot = 'hat';
  let busy = false;
  let charView = null;

  // ------------------------------------------------------------ fragments
  function paintPurse() {
    if (purseCount) purseCount.textContent = String(wardrobe.fragments);
  }

  // --------------------------------------------------------------- summon
  function summonSection() {
    const el = document.createElement('section');
    el.className = 'cos-summon';

    // Four surfaces, four wallets. The chosen slot is the only thing a summon can
    // answer with, which is the whole point of pulling for a category.
    const pick = document.createElement('div');
    pick.className = 'cos-pick';
    pick.setAttribute('role', 'tablist');
    pick.setAttribute('aria-label', 'What to summon for');
    for (const group of COSMETIC_GROUPS) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `cos-pickbtn${group.id === slot ? ' active' : ''}`;
      btn.dataset.summonSlot = group.id;
      btn.setAttribute('role', 'tab');
      btn.setAttribute('aria-selected', group.id === slot ? 'true' : 'false');
      btn.innerHTML = `<span class="cos-pick-name">${group.name}</span>
        <span class="cos-pick-count">${wardrobe.ownedIn(group.id).length} / ${wardrobe.totalIn(group.id)}</span>`;
      btn.addEventListener('click', () => {
        if (busy) return;
        slot = group.id;
        repaint();
      });
      pick.appendChild(btn);
    }
    el.appendChild(pick);

    // The odds, so nothing about the currency is hidden from the player.
    const odds = document.createElement('div');
    odds.className = 'cos-odds';
    odds.innerHTML = RARITIES
      .map((r) => `<span style="--r:${RARITY[r].color}">${RARITY[r].name} <b>${RARITY[r].weight}%</b></span>`)
      .join('');
    el.appendChild(odds);

    const group = COSMETIC_GROUPS.find((g) => g.id === slot) || COSMETIC_GROUPS[0];
    const go = document.createElement('button');
    go.type = 'button';
    go.className = 'cos-summon-btn';
    go.id = 'summon-button';
    go.disabled = busy || wardrobe.fragments < SUMMON_COST;
    go.innerHTML = `<span class="csb-glyph">✧</span>
      <span class="csb-label">Summon a ${group.name} · <b>${SUMMON_COST}</b> ✧</span>`;
    go.addEventListener('click', doSummon);
    el.appendChild(go);

    const left = Math.max(0, PITY_LIMIT - wardrobe.pityFor(slot));
    const pity = document.createElement('p');
    pity.className = 'cos-pity';
    pity.textContent =
      wardrobe.fragments < SUMMON_COST
        ? 'Not enough fragments. Gain a level to earn more.'
        : left === 0
          ? `A legendary or better is guaranteed on the next ${group.name.toLowerCase()} summon.`
          : `Guaranteed legendary or better in ${left} ${group.name.toLowerCase()} summon${left === 1 ? '' : 's'}.`;
    el.appendChild(pity);

    el.appendChild(poolPanel());

    const note = document.createElement('p');
    note.className = 'cos-note-block';
    note.innerHTML =
      'Every summon is a look, never a stat. A skin you already own pays its fragments back.';
    el.appendChild(note);

    return el;
  }

  /**
   * What is still out there, per slot.
   *
   * A full screen has room to answer the question a summon actually raises —
   * "what am I still missing?" — so the altar shows the pool instead of leaving
   * a screen's worth of empty vellum below it. Unknown names stay hidden: the
   * point is to show the shape of the collection, not to spoil the reveal.
   */
  function poolPanel() {
    const wrap = document.createElement('section');
    wrap.className = 'cos-pool';

    const head = document.createElement('div');
    head.className = 'cos-pool-head';
    const found = wardrobe.ownedCount();
    head.innerHTML = `<h3>Still to find</h3>
      <span>${found} of ${wardrobe.totalIn('hat') + wardrobe.totalIn('robe') + wardrobe.totalIn('wand')} collected</span>`;
    wrap.appendChild(head);

    const cols = document.createElement('div');
    cols.className = 'cos-pool-cols';
    for (const group of COSMETIC_GROUPS) {
      const col = document.createElement('div');
      col.className = 'cos-pool-col';
      const owned = wardrobe.ownedIn(group.id);
      col.innerHTML = `<h4>${group.name}</h4>`;
      for (const item of COSMETICS[group.id]) {
        const has = owned.some((o) => o.id === item.id);
        const row = document.createElement('div');
        row.className = `cos-pool-row${has ? ' owned' : ''}`;
        const swatch = cosmeticSwatch(group.id, item.id);
        row.innerHTML = `
          <span class="cos-pool-dot" style="--dot:${RARITY[item.rarity]?.color || '#ccc'};--chip-a:${swatch.primary};--chip-b:${swatch.secondary}"></span>
          <span class="cos-pool-name">${has ? item.name : '???'}</span>
          <span class="cos-pool-rar" style="--r:${RARITY[item.rarity]?.color || '#ccc'}">${RARITY[item.rarity]?.name || ''}</span>
        `;
        col.appendChild(row);
      }
      cols.appendChild(col);
    }
    wrap.appendChild(cols);
    return wrap;
  }

  async function doSummon() {
    if (busy) return;
    const result = wardrobe.summon(slot);
    if (!result.ok) {
      repaint();
      return;
    }
    busy = true;
    paintPurse();
    try {
      if (onSummon) await onSummon(result);
    } finally {
      busy = false;
      paintPurse();
      repaint();
    }
  }

  // ------------------------------------------------------------ inventory
  function inventorySection() {
    const el = document.createElement('section');
    el.className = 'cos-inv';

    for (const group of COSMETIC_GROUPS) {
      const owned = wardrobe.ownedIn(group.id);
      const wrapping = wardrobe.wearing[group.id];

      const block = document.createElement('div');
      block.className = 'cos-inv-group';

      const head = document.createElement('div');
      head.className = 'cos-inv-head';
      head.innerHTML = `<h3>${group.name}</h3><span>${owned.length} / ${wardrobe.totalIn(group.id)}</span>`;
      block.appendChild(head);

      if (!owned.length) {
        const empty = document.createElement('p');
        empty.className = 'cos-inv-empty';
        empty.textContent = 'Nothing summoned yet.';
        block.appendChild(empty);
      }

      const row = document.createElement('div');
      row.className = 'cos-inv-row';
      for (const item of owned) {
        const swatch = cosmeticSwatch(group.id, item.id);
        const worn = wrapping === item.id;
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `cos-inv-item${worn ? ' active' : ''}`;
        btn.title = `${item.name} — ${item.blurb}`;
        btn.innerHTML = `
          <span class="cos-chip" style="--chip-a:${swatch.primary};--chip-b:${swatch.secondary}"></span>
          <span class="cos-inv-name">${item.name}</span>
          <span class="cos-inv-rarity" style="--r:${RARITY[item.rarity]?.color || '#ccc'}">${RARITY[item.rarity]?.name || ''}</span>
          ${worn ? '<span class="cos-inv-worn">worn</span>' : ''}
        `;
        btn.addEventListener('click', () => {
          wardrobe.wear(group.id, item.id);
          applyLook();
          repaint();
        });
        row.appendChild(btn);
      }
      block.appendChild(row);
      el.appendChild(block);
    }
    return el;
  }

  /**
   * The Character view: the mage, from outside.
   *
   * The canvas is created once and moved between repaints rather than rebuilt,
   * because a WebGL context is expensive and the wardrobe repaints on every wear.
   * Each slot gets a row of chips so you can change the outfit without leaving
   * the view — the point of a turntable is to see the change you are making.
   */
  function characterSection() {
    const el = document.createElement('section');
    el.className = 'cos-char';

    const stage = document.createElement('div');
    stage.className = 'cos-char-stage';
    stage.id = 'charview-host';
    stage.setAttribute('aria-label', 'Your mage, from outside. Drag to turn.');
    el.appendChild(stage);

    const hint = document.createElement('p');
    hint.className = 'cos-char-hint';
    hint.textContent = 'Drag to turn · scroll to zoom';
    stage.appendChild(hint);

    // If the view already exists, it is re-parented straight away; only the
    // first visit builds a renderer.
    if (charView) charView.attach(stage);

    const reset = document.createElement('button');
    reset.type = 'button';
    reset.className = 'cos-char-reset';
    reset.textContent = 'Reset view';
    reset.addEventListener('click', () => charView?.resetView());
    stage.appendChild(reset);

    // A strip per slot under the viewer: what is worn, and what else you own.
    const tray = document.createElement('div');
    tray.className = 'cos-char-tray';
    for (const group of COSMETIC_GROUPS) {
      const owned = wardrobe.ownedIn(group.id);
      if (!owned.length) continue;
      const row = document.createElement('div');
      row.className = 'cos-char-row';
      row.innerHTML = `<span class="cos-char-row-label">${group.name}</span>`;
      const chips = document.createElement('div');
      chips.className = 'cos-char-chips';
      for (const item of owned) {
        const swatch = cosmeticSwatch(group.id, item.id);
        const worn = wardrobe.wearing[group.id] === item.id;
        const chip = document.createElement('button');
        chip.type = 'button';
        chip.className = `cos-char-chip${worn ? ' active' : ''}`;
        chip.title = `${item.name} — ${item.blurb}`;
        chip.setAttribute(
          'aria-label',
          `${item.name}${worn ? ' (worn)' : ''}`,
        );
        chip.innerHTML = `<span class="cos-chip" style="--chip-a:${swatch.primary};--chip-b:${swatch.secondary}"></span>`;
        chip.addEventListener('click', () => {
          wardrobe.wear(group.id, item.id);
          applyLook();
          repaint();
        });
        chips.appendChild(chip);
      }
      row.appendChild(chips);
      tray.appendChild(row);
    }
    el.appendChild(tray);

    /*
     * Mount after the node is in the document: the view measures its host to set
     * the camera aspect, and an element that is still detached measures 0x0.
     */
    requestAnimationFrame(() => {
      const host = document.getElementById('charview-host');
      if (!host) return;
      if (!charView) charView = createCharacterView(host);
      else charView.attach(host);
      charView.pose(resolveLook(settings.get('look') || {}));
      charView.show();
    });

    return el;
  }

  // ---------------------------------------------------------------- paint
  function repaint() {
    if (!body) return;
    /*
     * Park the canvas before the body is emptied. `innerHTML = ''` would take the
     * view's canvas out of the document with it, leaving a live renderer drawing
     * into an orphan — which is how the mage disappeared from the stage.
     */
    if (charView && charView.canvas && charView.canvas.parentElement) {
      charView.canvas.remove();
    }
    body.innerHTML = '';
    body.appendChild(
      tab === 'summon' ? summonSection() : tab === 'character' ? characterSection() : inventorySection(),
    );
    paintPurse();
    applyLook();

    // A repaint rebuilds the stage, so put the view back into it and let it
    // measure the element it has just landed in.
    if (tab === 'character' && charView) {
      requestAnimationFrame(() => {
        const host = document.getElementById('charview-host');
        if (!host) return;
        charView.attach(host);
        charView.show();
      });
    }
  }

  function applyLook() {
    const look = wardrobe.wearing;
    // Keep the turntable in step with whatever was just worn.
    charView?.pose(resolveLook(look));
    settings.set('look', {
      hat: look.hat,
      robe: look.robe,
      wand: look.wand,
      aura: look.aura || 'none',
      sigil: look.sigil || 'common',
    });
  }

  function setTab(next) {
    tab = next;
    for (const btn of document.querySelectorAll('.cos-tab')) {
      const on = btn.dataset.cosTab === next;
      btn.classList.toggle('active', on);
      btn.setAttribute('aria-selected', on ? 'true' : 'false');
    }
    repaint();
  }

  function setOpen(next) {
    open = !!next;
    if (!panel) return;
    panel.classList.toggle('open', open);
    panel.setAttribute('aria-hidden', open ? 'false' : 'true');
    document.body.classList.toggle('cosmetics-open', open);
    if (open) {
      repaint();
      if (tab === 'character') charView?.show();
      const first = body && body.querySelector('button');
      if (first) first.focus({ preventScroll: true });
    } else {
      charView?.hide();
    }
  }

  // --------------------------------------------------------------- events
  for (const btn of document.querySelectorAll('[data-cosmetics-open]')) {
    btn.addEventListener('click', () => setOpen(!open));
  }
  closeBtn?.addEventListener('click', () => setOpen(false));

  for (const btn of document.querySelectorAll('.cos-tab')) {
    btn.addEventListener('click', () => setTab(btn.dataset.cosTab));
  }

  resetBtn?.addEventListener('click', () => {
    wardrobe.reset();
    setTab('summon');
    repaint();
  });

  window.addEventListener(
    'keydown',
    (e) => {
      if (e.key !== 'Escape' || !open) return;
      /*
       * Escape also skips the summon reveal, and both listeners are on `window`,
       * so the drawer has to stand down while one is playing — otherwise the
       * first Escape after a summon dismisses the animation *and* the wardrobe
       * behind it, which reads as the whole menu falling over.
       */
      if (document.body.classList.contains('summoning')) return;
      e.stopPropagation();
      setOpen(false);
    },
    true,
  );

  applyLook();

  return {
    open: () => setOpen(true),
    close: () => setOpen(false),
    toggle: () => setOpen(!open),
    isOpen: () => open,
    refresh: repaint,
    setTab,
    /** Called by the game when a level is gained, to note the new purse. */
    refreshPurse: paintPurse,
    get charView() {
      return charView;
    },
  };
}
