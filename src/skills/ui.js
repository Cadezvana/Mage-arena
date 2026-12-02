/**
 * MAGE ARENA — the single skill tree screen.
 *
 * There are no tabs and no per-school pages. The screen is one enormous map,
 * pannable and zoomable, with the six schools at the centre branching outward
 * and the hybrids sitting where two schools meet. Selecting a circle fills the
 * panel on the right with that ability's full contract.
 *
 * The screen is deliberately thin: layout lives in world.js, camera and
 * interaction in canvas.js, and this file only wires them to progression.
 */
import {
  ELEMENTS,
  ELEMENT_META,
  TREE,
  TIERS,
  FUSION_STAGES,
  MAX_MASTERY,
  treeStats,
} from './index.js';
import { layoutWorld } from './world.js';
import { createSkillMap } from './canvas.js';

const $ = (sel, root = document) => root.querySelector(sel);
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
};

/** Short, human-readable combat summary for a node. */
function contractRows(node) {
  const e = node.effect;
  if (!e) return [];
  const rows = [];
  if (e.damage > 0) rows.push(['Damage', String(e.damage)]);
  if (e.range > 0) rows.push(['Range', `${e.range} m`]);
  if (e.cooldown > 0) rows.push(['Cooldown', `${e.cooldown}s`]);
  if (e.mana >= 0) rows.push(['Mana', String(e.mana)]);
  if (e.radius > 0) rows.push(['Area', `${e.radius} m`]);
  if (e.duration > 0) rows.push(['Duration', `${e.duration}s`]);
  if (e.status) rows.push(['Effect', e.status]);
  return rows;
}

export function createSkillTreeUi({ progression, onClose, onChanged } = {}) {
  const screen = $('#skill-screen');
  const host = $('#tree-canvas');
  const detail = $('#tree-detail');
  const pointsEl = $('#tree-points');
  const boundEl = $('#tree-bound');
  const levelEl = $('#tree-level');
  const xpIntoEl = $('#tree-xp-into');
  const xpNeedEl = $('#tree-xp-need');
  const xpBarEl = $('#tree-xp-bar');
  const stageEl = $('#tree-stage');
  const hintEl = $('#tree-hint');
  const legendEl = $('#map-legend');
  const zoomEl = $('#map-zoom');

  const index = TREE.__index;
  const stats = treeStats();

  const displayNames = Object.fromEntries(ELEMENTS.map((id) => [id, ELEMENT_META[id].name]));
  const world = layoutWorld(TREE, displayNames);

  let selectedId = null;
  let anchorNode = null;
  let open = false;

  const isOpen = () => open;

  /** Colour for a node on the map. */
  function colorOf(node) {
    if (node.kind === 'fusion') {
      const pair = TREE.fusions.find((p) => p.id === node.pair);
      return pair ? pair.css : '#e8cd94';
    }
    if (node.kind === 'secret') return '#e8cd94';
    if (node.element && ELEMENT_META[node.element]) return ELEMENT_META[node.element].css;
    return '#e8cd94';
  }

  /** State of a node for the map's painter. */
  function stateOf(node, prog) {
    if (node.kind === 'core') {
      // A core is a landmark, not an ability — it is never "bound".
      return { bound: false, available: false, selected: selectedId === node.id };
    }
    const bound = prog.isUnlocked(node.id);
    const check = prog.checkUnlock(node.id);
    return {
      bound,
      available: check.ok,
      selected: selectedId === node.id,
    };
  }

  // -------------------------------------------------------------------- map
  const map = createSkillMap({
    world,
    stateOf,
    colorOf,
    onSelect: (node) => {
      /*
       * A core is a landmark, not an ability, so it gets its own panel: what the
       * school is for, how attuned you are, and a way in to its first circle.
       * Jumping straight to an arbitrary ability hid the school behind a random
       * spell and made the six cores feel like decoration.
       */
      selectedId = node.id;
      // Where the circle is on screen decides where the card sits beside it.
      anchorNode = node;
      renderDetail();
      paintMap();
    },
  });

  host.replaceChildren(map.root);

  // The camera reports its own zoom, so the readout stays right whether you
  // used the buttons, the wheel or a pinch.
  map.onCamera((pct) => {
    if (zoomEl) zoomEl.textContent = `${pct}%`;
  });

  function paintMap() {
    map.paint(progression);
  }

  // ----------------------------------------------------------- toolbar bits

  function renderLegend() {
    if (!legendEl) return;
    legendEl.replaceChildren();
    const item = (cls, label) => {
      const w = el('span', 'ml-item');
      w.append(el('i', cls));
      w.append(el('span', null, label));
      legendEl.append(w);
    };
    item('bound', 'Bound');
    item('available', 'Available');
    item('locked', 'Locked');
    item('secret', 'Triple');
  }

  // ---------------------------------------------------------- detail panel
  /**
   * The panel for a school core: what the element is, how far it is attuned, and
   * the first circle of each of its four branches as a way in.
   */
  function renderCoreDetail(core) {
    const meta = ELEMENT_META[core.element];
    const school = TREE.schools.find((s) => s.id === core.element);
    if (!meta) return;

    const head = el('div', 'dt-head dt-core-head');
    head.style.setProperty('--el', colorOf(core));
    head.append(el('span', 'dt-type', 'School'));
    head.append(el('h3', null, meta.name));
    head.append(el('span', 'dt-owner', `${school ? school.branches.length : 4} branches`));
    detail.append(head);

    detail.append(el('p', 'dt-desc', meta.blurb));

    const level = progression.masteryOf(core.element);
    const lp = progression.masteryProgress(core.element);
    const dl = el('dl', 'dt-stats');
    dl.append(el('dt', null, 'Mastery'));
    dl.append(el('dd', null, `${level} / ${MAX_MASTERY}`));
    dl.append(el('dt', null, 'Bound here'));
    dl.append(el('dd', null, String(progression.unlockedIn(core.element))));
    dl.append(el('dt', null, 'Next'));
    dl.append(el('dd', null, lp.level >= MAX_MASTERY ? 'Mastered' : `${lp.need - lp.into} xp`));
    detail.append(dl);

    // A way in: the opening circle of each branch, so a school is never a dead
    // end you can only leave by hunting the map.
    const entries = el('div', 'dt-req');
    entries.append(el('span', 'dt-sub', 'Branches'));
    const ul = el('ul');
    for (const branch of school?.branches || []) {
      const first = branch.nodes[0];
      if (!first) continue;
      const li = el('li', 'clickable', `${branch.name}`);
      li.addEventListener('click', () => {
        const target = world.nodes.find((n) => n.id === first.id);
        if (target) map.focus(target, undefined);
        selectedId = first.id;
        renderDetail();
        paintMap();
      });
      ul.append(li);
    }
    entries.append(ul);
    detail.append(entries);

    const action = el('button', 'tree-bind');
    action.textContent = 'Centre on school';
    action.addEventListener('click', () => {
      map.frameElements();
      paintMap();
    });
    detail.append(action);
    placePopup(core);
  }

  /**
   * Put the popup beside the circle it describes: to the right when there is
   * room, otherwise to the left, and always inside the map. Clamping is what
   * keeps a circle near an edge from pushing the card off-screen.
   */
  function placePopup(node) {
    if (!node || !map?.screenOf) return;
    const hostRect = host.getBoundingClientRect();
    const pos = map.screenOf(node);
    const gap = Math.max(pos.r + 14, 26);
    const width = detail.offsetWidth || 300;
    const height = detail.offsetHeight || 260;

    let left = pos.x + gap;
    if (left + width > hostRect.width - 10) left = pos.x - gap - width;
    left = Math.max(10, Math.min(left, hostRect.width - width - 10));

    let top = pos.y - height * 0.28;
    top = Math.max(10, Math.min(top, hostRect.height - height - 10));

    detail.style.left = `${Math.round(left)}px`;
    detail.style.top = `${Math.round(top)}px`;
  }

  function renderDetail() {
    detail.replaceChildren();
    // The sheet scrolls, so a new selection must start at its head.
    detail.scrollTop = 0;
    if (!selectedId) {
      // Nothing selected means the card is closed — not an empty card with an
      // instruction in it. CSS hides an empty popup, so leave it empty.
      return;
    }
    // Cores are layout landmarks, not ability records: they are not in the
    // progression index, so they resolve against the placed world instead.
    const node = progression.node(selectedId) || world.nodes.find((n) => n.id === selectedId);
    if (!node) return;

    if (node.kind === 'core') {
      renderCoreDetail(node);
      placePopup(node);
      return;
    }

    const unlocked = progression.isUnlocked(node.id);
    const check = progression.checkUnlock(node.id);

    const head = el('div', 'dt-head');
    head.style.setProperty('--el', colorOf(node));
    // Dismiss the sheet. On wide screens the panel is a fixture and this reads
    // as "clear selection"; on narrow screens it is how you get the map back.
    const shut = el('button', 'dt-close', '✕');
    shut.type = 'button';
    shut.setAttribute('aria-label', 'Clear selection');
    shut.addEventListener('click', () => {
      selectedId = null;
      anchorNode = null;
      renderDetail();
      paintMap();
    });
    head.append(shut);
    head.append(el('span', 'dt-type', `${node.type} · ${TIER_LABEL[node.tier] || node.tier}`));
    head.append(el('h3', null, node.name));
    const owners =
      node.kind === 'fusion'
        ? index.pairs.get(node.pair)?.name
        : node.element
          ? `${ELEMENT_META[node.element].name}${node.branch ? ` · ${node.branch}` : ''}`
          : node.elements?.map((e) => ELEMENT_META[e].name).join(' + ') || 'Triple';
    head.append(el('span', 'dt-owner', owners));
    detail.append(head);

    detail.append(el('p', 'dt-desc', node.desc));

    const rows = contractRows(node);
    if (rows.length) {
      const dl = el('dl', 'dt-stats');
      for (const [k, v] of rows) {
        dl.append(el('dt', null, k));
        dl.append(el('dd', null, v));
      }
      detail.append(dl);
    }

    if (node.passive) {
      const box = el('div', 'dt-passive');
      box.append(el('span', 'dt-sub', node.type === 'transformation' ? 'Form' : 'Passive effect'));
      const ul = el('ul');
      for (const [k, v] of Object.entries(node.passive)) {
        const label =
          {
            damage: 'Damage',
            manaCost: 'Mana cost',
            cooldown: 'Cooldown',
            range: 'Range',
            aoe: 'Area',
            duration: 'Duration',
            crit: 'Critical chance',
            lifesteal: 'Lifesteal',
            healPower: 'Healing',
            moveSpeed: 'Move speed',
            manaRegen: 'Mana regen',
            burn: 'Burn damage',
            statusPower: 'Status strength',
          }[k] || k;
        const shown = ['crit', 'lifesteal', 'burn'].includes(k)
          ? `+${Math.round(v * 100)}%`
          : `${v >= 1 ? '+' : ''}${Math.round((v - 1) * 100)}%`;
        ul.append(el('li', null, `${label} ${shown}`));
      }
      box.append(ul);
      detail.append(box);
    }

    // Requirements --------------------------------------------------------
    const reqBox = el('div', 'dt-req');
    reqBox.append(el('span', 'dt-sub', unlocked ? 'Bound' : 'To bind'));
    if (!unlocked) {
      const need = node.requiredLevel ?? 1;
      const ok = progression.level >= need;
      reqBox.append(
        el(
          'p',
          ok ? 'dt-level met' : 'dt-level',
          `Level ${need}${ok ? '' : ` — you are level ${progression.level}`}`,
        ),
      );
    }
    if (node.requires && node.requires.length) {
      const ul = el('ul');
      for (const r of node.requires) {
        const parent = progression.node(r);
        const held = progression.isUnlocked(r);
        const li = el('li', held ? 'met' : 'unmet', `${held ? '✓' : '·'} ${parent ? parent.name : r}`);
        if (parent) {
          li.classList.add('clickable');
          li.addEventListener('click', () => {
            const target = world.nodes.find((n) => n.id === r);
            if (target) map.focus(target, undefined);
            paintMap();
          });
        }
        ul.append(li);
      }
      reqBox.append(ul);
    }
    if (!unlocked) {
      for (const b of check.blockers) reqBox.append(el('p', 'dt-blocker', b));
    }
    detail.append(reqBox);

    // Action --------------------------------------------------------------
    const action = el('button', 'tree-bind');
    if (unlocked) {
      action.textContent = 'Already bound';
      action.disabled = true;
    } else if (check.ok) {
      action.textContent = `Bind · ${check.cost} point${check.cost === 1 ? '' : 's'}`;
      action.addEventListener('click', () => {
        const res = progression.unlock(node.id);
        if (res.ok) {
          onChanged?.(res);
          refresh();
        }
      });
    } else {
      const need = node.requiredLevel ?? 1;
      action.textContent = progression.level < need ? `Unlocks at level ${need}` : 'Locked';
      action.disabled = true;
    }
    detail.append(action);
  }

  // ------------------------------------------------------------------ chrome
  function renderSummary() {
    pointsEl.textContent = String(progression.points);
    boundEl.replaceChildren(
      document.createTextNode(String(progression.unlocked().length)),
      Object.assign(el('span', 'th-of'), { textContent: `/${stats.total}` }),
    );

    // Character level: one wallet shared by all six schools.
    const lp = progression.levelProgress();
    if (levelEl) levelEl.textContent = String(lp.level);
    if (xpIntoEl) xpIntoEl.textContent = lp.max ? 'MAX' : String(lp.into);
    if (xpNeedEl) xpNeedEl.textContent = lp.max ? 'MAX' : String(lp.need);
    if (xpBarEl) xpBarEl.style.width = `${Math.round(lp.ratio * 100)}%`;
  }

  /**
   * Deliberately does nothing.
   *
   * There used to be an auto-select here that pre-filled the panel with the first
   * affordable ability. That made the panel already-open and already-populated
   * before you touched anything, so clicking a circle only swapped text in a
   * sidebar you were not looking at — it read as "clicking does nothing". The
   * popup now opens only from a click, and only for the circle you clicked.
   */
  function autoSelect() {}

  function render() {
    autoSelect();
    renderLegend();
    renderSummary();
    renderDetail();
    paintMap();

    if (stageEl) {
      const found = progression.secretsFound().length;
      stageEl.textContent = `${found} of ${TREE.secrets.length} triples · ${stats.pairs} pairs · ${stats.total} abilities`;
    }
  }

  function refresh() {
    render();
    hintEl.textContent =
      progression.points > 0
        ? 'Points available — drag the map and bind a circle'
        : 'Earn mastery by casting to unlock more of the tree';
  }

  function sync() {
    if (open) refresh();
  }

  function show(showIt = true) {
    open = showIt;
    screen.classList.toggle('hidden', !showIt);
    screen.setAttribute('aria-hidden', showIt ? 'false' : 'true');
    if (showIt) {
      refresh();
      // The map has no size until it is visible. Open on the six elements.
      requestAnimationFrame(() => {
        map.frameElements();
        paintMap();
      });
    }
  }

  function close() {
    show(false);
    onClose?.();
  }

  // ------------------------------------------------------------------- wire
  $('#tree-close')?.addEventListener('click', close);
  $('#map-zoom-in')?.addEventListener('click', () => {
    map.zoomIn();
    paintMap();
  });
  $('#map-zoom-out')?.addEventListener('click', () => {
    map.zoomOut();
    paintMap();
  });
  // "Everything" frames the whole tree; "Elements" returns to the opening view.
  $('#map-fit')?.addEventListener('click', () => {
    map.fit();
    paintMap();
  });
  $('#map-elements')?.addEventListener('click', () => {
    map.frameElements();
    paintMap();
  });
  screen?.addEventListener('click', (e) => {
    if (e.target === screen) close();
  });
  document.addEventListener(
    'keydown',
    (e) => {
      if (!open) return;
      if (e.key === 'Escape') {
        e.stopPropagation();
        e.preventDefault();
        close();
        return;
      }
      // Keyboard panning and zooming, so the map is usable without a mouse.
      const step = 90;
      const pan = { ArrowLeft: [step, 0], ArrowRight: [-step, 0], ArrowUp: [0, step], ArrowDown: [0, -step] }[e.key];
      if (pan) {
        e.preventDefault();
        map.nudge(pan[0], pan[1]);
        return;
      }
      if (e.key === '+' || e.key === '=') {
        e.preventDefault();
        map.zoomIn();
        paintMap();
      } else if (e.key === '-' || e.key === '_') {
        e.preventDefault();
        map.zoomOut();
        paintMap();
      } else if (e.key === '0') {
        e.preventDefault();
        map.fit();
        paintMap();
      }
    },
    true,
  );

  render();

  return { show, close, isOpen, refresh, sync, render, map };
}
