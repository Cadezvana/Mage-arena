/**
 * MAGE ARENA — the skill tree screen.
 *
 * One screen: a zoomable, pannable map of every ability, and a popup that tells
 * you about the circle you clicked and lets you buy it.
 *
 * This replaces the previous skill-tree UI wholesale. The layout, camera and
 * drawing are unchanged (they were not the problem); what is new is that this
 * module owns the entire screen — its markup, its panel, and its event wiring —
 * instead of sharing a DOM tree with the HUD and the world renderer.
 *
 * The panel is a native popover (see tree-panel.js), so nothing about the map's
 * stacking, overflow or pointer-events can stop it appearing.
 */
import { ELEMENTS, ELEMENT_META, TREE, treeStats, MAX_MASTERY } from './index.js';
import { layoutWorld } from './world.js';
import { createSkillMap } from './canvas.js';
import { createAbilityPanel } from './tree-panel.js';

const $ = (sel, root = document) => root.querySelector(sel);
const el = (tag, cls, text) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
};

export function createSkillTreeUi({ progression, onClose, onChanged } = {}) {
  const index = TREE.__index;
  const stats = treeStats();
  const displayNames = Object.fromEntries(ELEMENTS.map((id) => [id, ELEMENT_META[id].name]));
  const world = layoutWorld(TREE, displayNames);

  const screen = $('#skill-screen');
  const host = $('#tree-canvas');

  let selectedId = null;
  let open = false;

  const isOpen = () => open;

  function colorOf(node) {
    if (node.kind === 'fusion') {
      const pair = TREE.fusions.find((p) => p.id === node.pair);
      return pair ? pair.css : '#e8cd94';
    }
    if (node.kind === 'secret') return '#e8cd94';
    if (node.element && ELEMENT_META[node.element]) return ELEMENT_META[node.element].css;
    return '#e8cd94';
  }

  function stateOf(node, prog) {
    if (node.kind === 'core') {
      return { bound: false, available: false, selected: selectedId === node.id };
    }
    const bound = prog.isUnlocked(node.id);
    const check = prog.checkUnlock(node.id);
    return { bound, available: check.ok, selected: selectedId === node.id };
  }

  // -------------------------------------------------------------------- panel
  const panel = createAbilityPanel({
    progression,
    index: { pairs: index.pairs, meta: ELEMENT_META },
    colorOf,
    onChange: () => {
      refresh();
      onChanged?.();
    },
  });

  // ---------------------------------------------------------------------- map
  const map = createSkillMap({
    world,
    stateOf,
    colorOf,
    onSelect: (node) => {
      selectedId = node.id;
      /*
       * The circle's own screen rect is the anchor, read here at click time so it
       * is current even after a pan or zoom. This is the whole interaction: click
       * a circle, get a card beside it.
       */
      const nodeEl = host.querySelector(`.mnode[data-node="${CSS.escape(node.id)}"]`);
      const rect = nodeEl ? nodeEl.getBoundingClientRect() : null;
      panel.show(node, rect);
      paintMap();
    },
  });

  host.replaceChildren(map.root);

  const zoomEl = $('#map-zoom');
  map.onCamera((pct) => {
    if (zoomEl) zoomEl.textContent = `${pct}%`;
  });

  function paintMap() {
    map.paint(progression);
  }

  // ------------------------------------------------------------------ counters
  function renderSummary() {
    const points = $('#tree-points');
    const bound = $('#tree-bound');
    if (points) points.textContent = String(progression.points);
    if (bound) {
      bound.replaceChildren(
        document.createTextNode(String(progression.unlocked().length)),
        Object.assign(el('span', 'th-of'), { textContent: `/${stats.total}` }),
      );
    }

    const lp = progression.levelProgress();
    const levelEl = $('#tree-level');
    if (levelEl) levelEl.textContent = String(lp.level);
    const into = $('#tree-xp-into');
    if (into) into.textContent = lp.max ? 'MAX' : String(lp.into);
    const need = $('#tree-xp-need');
    if (need) need.textContent = lp.max ? 'MAX' : String(lp.need);
    const bar = $('#tree-xp-bar');
    if (bar) bar.style.width = `${Math.round((lp.ratio || 0) * 100)}%`;
  }

  function renderFooter() {
    const hint = $('#tree-hint');
    if (hint) {
      hint.textContent =
        progression.points > 0
          ? `${progression.points} point${progression.points === 1 ? '' : 's'} to spend · click any circle`
          : 'No points left · cast spells to earn more';
    }
    const stage = $('#tree-stage');
    if (stage) {
      const found = progression.secretsFound().length;
      stage.textContent = `${found} of ${TREE.secrets.length} triples · ${stats.pairs} pairs · ${stats.total} abilities`;
    }
  }

  function refresh() {
    renderSummary();
    renderFooter();
    paintMap();
  }

  function sync() {
    if (open) refresh();
  }

  // --------------------------------------------------------------- open/close
  function show(showIt = true) {
    open = showIt;
    screen.classList.toggle('hidden', !showIt);
    screen.setAttribute('aria-hidden', showIt ? 'false' : 'true');
    if (showIt) {
      refresh();
      requestAnimationFrame(() => {
        map.frameElements();
        paintMap();
      });
    } else {
      panel.close();
      selectedId = null;
      paintMap();
    }
  }

  function close() {
    show(false);
    onClose?.();
  }

  // -------------------------------------------------------------------- wiring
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
        // Close the card first, then the screen.
        if (panel.isOpen()) {
          e.stopPropagation();
          e.preventDefault();
          panel.close();
          return;
        }
        e.stopPropagation();
        e.preventDefault();
        close();
        return;
      }
      const step = 90;
      const pan = { ArrowLeft: [step, 0], ArrowRight: [-step, 0], ArrowUp: [0, step], ArrowDown: [0, -step] }[
        e.key
      ];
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

  refresh();

  return { show, close, isOpen, refresh, sync, map, panel, render: refresh };
}

export { MAX_MASTERY };
