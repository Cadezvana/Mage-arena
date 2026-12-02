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
  const buildEl = $('#tree-build');
  const stageEl = $('#tree-stage');
  const hintEl = $('#tree-hint');
  const jumpEl = $('#map-jump');
  const legendEl = $('#map-legend');
  const zoomEl = $('#map-zoom');

  const index = TREE.__index;
  const stats = treeStats();

  const displayNames = Object.fromEntries(ELEMENTS.map((id) => [id, ELEMENT_META[id].name]));
  const world = layoutWorld(TREE, displayNames);

  let selectedId = null;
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
      if (node.kind === 'core') {
        // A school core is a camera target as well as a readable label.
        const school = TREE.schools.find((s) => s.id === node.element);
        selectedId = school ? school.branches[0].nodes[0].id : null;
        map.focus(node, undefined);
        renderDetail();
        paintMap();
        return;
      }
      selectedId = node.id;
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
  function renderJump() {
    if (!jumpEl) return;
    jumpEl.replaceChildren();
    jumpEl.append(el('span', 'map-caption', 'Schools'));
    for (const id of ELEMENTS) {
      const meta = ELEMENT_META[id];
      const b = el('button', 'map-chip');
      b.type = 'button';
      b.style.setProperty('--el', meta.css);
      b.append(el('span', 'mc-glyph', meta.glyph));
      b.append(el('span', 'mc-name', meta.name));
      b.append(el('span', 'mc-level', String(progression.masteryOf(id))));
      b.addEventListener('click', () => {
        const core = world.cores.find((c) => c.element === id);
        if (core) map.focus(core, undefined);
        paintMap();
      });
      jumpEl.append(b);
    }

    jumpEl.append(el('span', 'map-caption', 'Pairs'));
    for (const pair of TREE.fusions) {
      const stage = progression.pairStage(pair.id);
      const b = el('button', 'map-chip small');
      b.type = 'button';
      b.style.setProperty('--el', pair.css);
      const first = world.nodes.find((n) => n.kind === 'fusion' && n.pair === pair.id);
      b.append(el('span', 'mc-name', pair.name));
      b.append(el('span', 'stage-pips', ''));
      const pips = b.querySelector('.stage-pips');
      for (let i = 0; i < 5; i++) pips.append(el('i', i < stage ? 'on' : ''));
      b.title = `${pair.name} · ${FUSION_STAGES[stage].label}`;
      b.addEventListener('click', () => {
        if (first) map.focus(first, undefined);
        paintMap();
      });
      jumpEl.append(b);
    }
  }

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
  function renderDetail() {
    detail.replaceChildren();
    if (!selectedId) {
      detail.append(
        el('p', 'dt-empty', 'Select a circle to see its full contract, prerequisites and cost.'),
      );
      return;
    }
    const node = progression.node(selectedId);
    if (!node) return;

    const unlocked = progression.isUnlocked(node.id);
    const check = progression.checkUnlock(node.id);

    const head = el('div', 'dt-head');
    head.style.setProperty('--el', colorOf(node));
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
      action.textContent = 'Locked';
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
    buildEl.textContent = progression.buildIdentity().label;
  }

  /** Pick the first affordable node so the panel is never empty on open. */
  function autoSelect() {
    if (selectedId) return;
    for (const n of world.nodes) {
      if (n.kind === 'core') continue;
      if (progression.checkUnlock(n.id).ok) {
        selectedId = n.id;
        return;
      }
    }
    for (const n of world.nodes) {
      if (n.kind !== 'core' && progression.isUnlocked(n.id)) {
        selectedId = n.id;
        return;
      }
    }
  }

  function render() {
    autoSelect();
    renderJump();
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
  $('#map-fit')?.addEventListener('click', () => {
    map.fit();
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
