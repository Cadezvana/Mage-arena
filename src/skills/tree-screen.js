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
import { TIERS, filterFor, describeTier } from './tiers.js';
import { createSkillMap } from './canvas.js';
import { createAbilityPanel } from './tree-panel.js';
import { abilityRoles } from './roles.js';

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
  /*
   * The everything-layout is built on first use, not at boot.
   *
   * Building the UI used to lay out the whole wheel eagerly, every page load,
   * for a map that no register ever shows: the tabs are registers 1–3, and
   * each of those lays itself out separately. That was a large synchronous
   * freeze before the title screen could even appear. Laid out lazily here it
   * costs nothing until something actually asks for register 0.
   */
  let baseWorld = null;
  const baseLayout = () => (baseWorld ??= layoutWorld(TREE, displayNames));

  const screen = $('#skill-screen');
  const host = $('#tree-canvas');

  let selectedId = null;
  let open = false;
  /** Which complexity register is on show. 1 is single-element. */
  let tier = 1;
  let role = '';
  function currentFilter() {
    const tierFilter = filterFor(tier);
    return (node) => tierFilter(node) && (!role || node.kind === 'core' || abilityRoles(node).includes(role));
  }

  const isOpen = () => open;

  /** Paint the tab strip and say what the current register holds. */
  function renderTabs() {
    for (const btn of document.querySelectorAll('.tier-tab')) {
      const id = Number(btn.dataset.tier);
      const def = TIERS.find((t) => t.id === id);
      if (!def) continue;
      const selected = id === tier;
      btn.setAttribute('aria-selected', selected ? 'true' : 'false');
      btn.tabIndex = selected ? 0 : -1;
      if (def) btn.title = def.blurb;
      const detail = btn.querySelector('.tier-detail');
      if (detail) detail.textContent = describeTier(id, TREE).line;
    }
  }

  /**
   * Switch register.
   *
   * The map does the hiding; this only decides which predicate to hand it and
   * keeps the tab strip honest. A selection from another register is cleared,
   * because a circle you can no longer see must not stay selected.
   */
  function setTier(next) {
    if (!TIERS.some((t) => t.id === next)) return;
    tier = next;
    renderTabs();
    selectedId = null;
    panel.close();
    /*
     * Swap in the map laid out for this register.
     *
     * The maps are per-register because each register has its own shape, so this
     * is a straight replacement rather than a filter change — and the new map
     * gets the camera callback the old one had, since that wiring lives on the
     * map and not on the screen.
     */
    map = registerMap(tier);
    host.replaceChildren(map.root);
    map.onCamera((pct) => {
      const zoomEl = $('#map-zoom');
      if (zoomEl) zoomEl.textContent = `${pct}%`;
    });
    /*
     * Frame on the *next* frame, not this one.
     *
     * A map that has just been inserted has no layout yet: its viewport reports
     * a zero-sized rect, and framing against that produced a wildly wrong zoom —
     * the two-element register opened at 29x, showing six enormous cores and none
     * of the pairs it exists to show. Waiting one frame means the viewport has a
     * measured size and the fit is computed from real numbers.
     */
    requestAnimationFrame(() => {
      // Open on the middle: the hub and the first ring, close enough to read.
      map.setFilter(currentFilter(), { focus: role ? 'visible' : 'centre' });
      paintMap();
    });
    const def = TIERS.find((t) => t.id === tier);
    if (def) paintHint(def, progression.points);
  }

  /**
   * Build the status line.
   *
   * This used to be one interpolated sentence in the body font, which read as
   * unstyled text in a panel where every other label is small mono caps. The
   * register name and the point count are now separate elements so the count can
   * sit in a pill and the instruction can recede — what you have to spend is the
   * only thing down here you actually need to notice.
   */
  function paintHint(def, points) {
    const hint = $('#tree-hint');
    if (!hint) return;
    hint.textContent = '';
    const tierName = document.createElement('span');
    tierName.className = 'tf-tier';
    tierName.textContent = def.name;
    hint.append(tierName);

    const sep = document.createElement('span');
    sep.className = 'tf-sep';
    sep.textContent = '·';
    hint.append(sep);

    const pill = document.createElement('span');
    pill.className = 'tf-points';
    if (points > 0) {
      const n = document.createElement('b');
      n.textContent = String(points);
      pill.append(n, document.createTextNode(points === 1 ? 'point to spend' : 'points to spend'));
    } else {
      pill.classList.add('is-empty');
      pill.textContent = 'no points left';
    }
    hint.append(pill);

    const action = document.createElement('span');
    action.className = 'tf-action';
    action.textContent = role ? `${role} hints · prerequisites still apply` : (points > 0 ? 'click any circle' : 'cast spells to earn more');
    hint.append(action);
  }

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

  /*
   * ------------------------------------------------------------------ maps
   *
   * One map per register, built on first use and kept.
   *
   * Each register is laid out for itself — a schools-only map has its wedges at
   * schools-only radii, a pairs map puts the pairs near the hub — because a
   * filtered view of one shared wheel left the visible nodes bunched against the
   * hub with most of the canvas empty, and their edges running out across that
   * emptiness. Building four maps is the price of four shapes being right; they
   * are built lazily, so opening the tree costs one.
   */
  const maps = new Map();
  let map = null;

  function registerMap(tierId) {
    const key = tierId ?? 0;
    if (maps.has(key)) return maps.get(key);
    const built = createSkillMap({
      world: key === 0 ? baseLayout() : layoutWorld(TREE, displayNames, { register: key }),
      stateOf,
      colorOf,
      onSelect: (node) => {
        selectedId = node.id;
        /*
         * The circle's own screen rect is the anchor, read here at click time so
         * it is current even after a pan or zoom. This is the whole interaction:
         * click a circle, get a card beside it.
         */
        const nodeEl = host.querySelector(`.mnode[data-node="${CSS.escape(node.id)}"]`);
        const rect = nodeEl ? nodeEl.getBoundingClientRect() : null;
        panel.show(node, rect);
        paintMap();
      },
    });
    maps.set(key, built);
    return built;
  }

  map = registerMap(tier);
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
    const def = TIERS.find((t) => t.id === tier) || TIERS[0];
    paintHint(def, progression.points);
    const stage = $('#tree-stage');
    if (stage) {
      const found = progression.secretsFound().length;
      stage.textContent = `${found} of ${TREE.secrets.length} triples · ${stats.pairs} pairs · ${stats.total} abilities`;
    }
  }

  function refresh() {
    renderSummary();
    renderTabs();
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
        /*
         * Order matters: frame first, filter second. `setFilter` re-frames on the
         * surviving nodes, and calling `frameElements` after it put the camera
         * back on the whole wheel — so the second register opened on nothing but
         * six empty cores, scrolled far off screen.
         */
        /*
         * Switching register re-centres.
         *
         * It is a new map to look at, not a new filter on the map you were
         * studying, so it opens on its own middle rather than inheriting a zoom
         * chosen for a different register — a scale that framed the six-core
         * school wheel shows a single pair in the corner of the two-element one.
         */
        map.setFilter(currentFilter(), { focus: role ? 'visible' : 'centre' });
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
  // Complexity tabs. Arrow keys move between them, as a tablist should.
  const tabButtons = [...document.querySelectorAll('.tier-tab')];
  for (const btn of tabButtons) {
    btn.addEventListener('click', () => {
      setTier(Number(btn.dataset.tier));
    });
    btn.addEventListener('keydown', (e) => {
      const i = tabButtons.indexOf(btn);
      if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
        e.preventDefault();
        const next = tabButtons[(i + 1) % tabButtons.length];
        next.focus();
        setTier(Number(next.dataset.tier));
      } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
        e.preventDefault();
        const prev = tabButtons[(i - 1 + tabButtons.length) % tabButtons.length];
        prev.focus();
        setTier(Number(prev.dataset.tier));
      }
    });
  }

  $('#tree-role')?.addEventListener('change', (event) => {
    role = event.target.value;
    selectedId = null; panel.close();
    map.setFilter(currentFilter(), { focus: role ? 'visible' : 'centre' });
    renderFooter();
    paintMap();
  });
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
      // Let the focused details card use arrows and Page Up/Down for scrolling.
      if (e.key !== 'Escape' && e.target.closest?.('.ab-card')) return;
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

  return {
    show,
    close,
    isOpen,
    refresh,
    sync,
    /*
     * A live getter, not a captured value.
     *
     * `map` is reassigned every time the register changes, and this object is
     * built once. Exporting it by value handed every caller the map that happened
     * to exist at construction — which was `null` — so anything asking the tree
     * "where is the camera" addressed a detached map.
     */
    get map() {
      return map;
    },
    panel,
    render: refresh,
    // The register API, so the pause menu and the tests can read and set it.
    setTier,
    get tier() {
      return tier;
    },
  };
}

export { MAX_MASTERY };
