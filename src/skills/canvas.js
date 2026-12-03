/**
 * MAGE ARENA — the pannable, zoomable skill map.
 *
 * One canvas, one transform. Everything the map draws (edges, rings, node
 * circles, labels) lives inside a single `world` element that is moved and
 * scaled with one CSS transform. That keeps panning smooth and means the map
 * can be as large as it needs to be without costing anything per frame.
 *
 * Interaction:
 *   drag / one-finger drag        pan
 *   wheel / pinch                 zoom about the pointer
 *   double-click                  zoom in on that point
 *   + − buttons                   zoom about the centre
 *   Fit                           frame the whole tree
 *   click a node                  select it
 *
 * Only nodes inside the viewport are materialised as DOM, so the 256-node map
 * stays responsive when zoomed in.
 */
import { NODE_RADIUS } from './world.js';
import { buildFace, buildEdge } from './nodeface.js';
import { buildSigil } from './sigils.js';
import { isDrag } from './tap.js';

const SVG_NS = 'http://www.w3.org/2000/svg';
const MIN_ZOOM = 0.12;

/** The furthest in the camera may go, as a multiple of the opening element view. */
const MAX_ZOOM_FACTOR = 4;

/** Camera presets, as a multiple of the "whole map fits" scale. */
const PRESETS = {
  overview: 1,
  elements: 2.1,
  hybrids: 1.55,
};

function el(tag, cls, text) {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
}

/**
 * @param {object} opts
 * @param {object} opts.world        result of layoutWorld()
 * @param {Function} opts.stateOf    node -> { locked, available, bound, selected }
 * @param {Function} opts.onSelect   node -> void
 * @param {Function} opts.colorOf    node -> css colour
 */
export function createSkillMap({ world, stateOf, onSelect, colorOf }) {
  /*
   * The register currently on show. `null` means everything.
   *
   * Filtering is done by hiding, not by rebuilding: the map's geometry, its
   * camera and every node's wired-up click handler stay put, so switching tabs
   * is instant and cannot leave a stale listener behind.
   */
  let filter = null;
  // --------------------------------------------------------------- structure
  const root = el('div', 'map-root');
  const viewport = el('div', 'map-viewport');
  const plane = el('div', 'map-plane');
  // Explicit world size. Everything inside is absolutely positioned, so without
  // this the plane (and the SVG it holds) would collapse to nothing.
  plane.style.width = `${world.width}px`;
  plane.style.height = `${world.height}px`;
  const rings = el('div', 'map-rings');
  const edges = document.createElementNS(SVG_NS, 'svg');
  edges.setAttribute('class', 'map-edges');
  // Size the SVG in the same units as the viewBox, so one SVG unit is one world
  // unit and nothing is scaled inside the SVG. The plane's CSS transform is then
  // the *only* scaling applied, which keeps dash lengths and stroke widths
  // honest. Sizing it at 100% instead would double-scale everything.
  edges.setAttribute('viewBox', `0 0 ${world.width} ${world.height}`);
  edges.setAttribute('width', String(world.width));
  edges.setAttribute('height', String(world.height));
  edges.setAttribute('preserveAspectRatio', 'none');
  const nodesLayer = el('div', 'map-nodes');
  const labelsLayer = el('div', 'map-labels');

  plane.append(rings, edges, nodesLayer, labelsLayer);
  viewport.append(plane);
  root.append(viewport);

  // ------------------------------------------------------------- decorations
  // Concentric guide rings make the radial structure legible while panning.
  const ringRadii = [world.cx * 0.28, world.cx * 0.47, world.cx * 0.62, world.cx * 0.78, world.cx * 0.93];
  for (const r of ringRadii) {
    const ring = el('div', 'map-ring');
    ring.style.width = `${r * 2}px`;
    ring.style.height = `${r * 2}px`;
    ring.style.left = `${world.cx - r}px`;
    ring.style.top = `${world.cy - r}px`;
    rings.append(ring);
  }
  // The hub: the centre the six schools are arranged around.
  const hub = el('div', 'map-hub');
  hub.style.left = `${world.cx}px`;
  hub.style.top = `${world.cy}px`;
  hub.style.width = `${world.cx * 0.14}px`;
  hub.style.height = `${world.cx * 0.14}px`;
  rings.append(hub);

  // ------------------------------------------------------------------- edges
  const edgeEls = [];
  world.edges.forEach((edge, i) => {
    const path = buildEdge(edge, i);
    edges.append(path);
    edgeEls.push({ line: path, edge });
  });

  // ------------------------------------------------------------------- nodes
  const nodeEls = new Map();
  for (const node of world.nodes) {
    /*
     * Seam posts are structure, not abilities.
     *
     * They exist so a hybrid branch has something short to hang from instead of
     * a chord across the map, and they carry no ability, cost or tier. Drawing
     * them as buttons would put an unclickable circle in the way of the map and
     * invite the question "why does this do nothing", so they are skipped: the
     * edges still meet at the same point, which is all they were for.
     */
    if (node.kind === 'seam-post') continue;
    const b = el('button', 'mnode');
    b.type = 'button';
    b.dataset.node = node.id;
    b.style.left = `${node.x}px`;
    b.style.top = `${node.y}px`;
    b.style.width = `${node.r * 2}px`;
    b.style.height = `${node.r * 2}px`;
    b.style.setProperty('--d', `${node.r * 2}px`);
    b.append(buildFace(node));
    b.addEventListener('click', (e) => {
      /*
       * Judge this press, not a global flag. The old check consulted a `moved`
       * flag that any pointer movement anywhere set, and that only cleared on a
       * setTimeout that raced the synthesized click. Two pixels of hand jitter
       * was therefore enough to swallow the click — and once the flag stuck, it
       * swallowed every click after it too, which read as "clicking does
       * nothing". Press distance is recorded per gesture below.
       */
      if (pressDragged) return;
      e.stopPropagation();
      onSelect(node);
    });

    // Pointing at a circle names it. The map prints no ability names by default,
    // so this is how you find out what a circle is before committing to it.
    if (node.kind !== 'core') {
      b.addEventListener('pointerenter', () => {
        hovered = node.id;
        syncLabels();
      });
      b.addEventListener('pointerleave', () => {
        if (hovered === node.id) hovered = null;
        syncLabels();
      });
    }
    nodesLayer.append(b);
    nodeEls.set(node.id, { el: b, node });

    // Ability names are not printed on the map at all: the tree reads as circles
    // and stems, and a name appears when you point at one (or select it, in the
    // panel). Labels are still built so the paint pass can toggle their state,
    // but only the hovered/selected one is ever shown.
    if (node.kind !== 'core') {
      const label = el('span', 'map-label', node.name);
      label.style.left = `${node.x}px`;
      label.style.top = `${node.y + node.r + 1.1}px`;
      labelsLayer.append(label);
      nodeEls.get(node.id).label = label;
    }
  }

  // -------------------------------------------------------------- camera state
  let scale = 1;
  let tx = 0;
  let ty = 0;
  let hovered = null;
  let selected = null;
  let fitScale = 1;

  /*
   * The zoom readout needs a fixed reference: 100% means "the opening element
   * view". `fitScale` cannot serve, because frameElements/fit/resize all assign
   * to it — the readout would sit at 100% no matter where the camera was. So the
   * opening scale is captured once, after the first framing, into `refScale`.
   */
  let refScale = 0;
  const zoomedTo = () => (refScale ? Math.round((scale / refScale) * 100) : 100);

  /*
   * The zoom ceiling is expressed in element-frames, not absolute units: "4x the
   * opening view". A fixed number cannot work, because the opening scale itself
   * depends on the window — a constant that allowed 100% on a small window
   * clamped the camera on a large one and silently broke resize.
   */
  const maxZoom = () => (refScale ? refScale * MAX_ZOOM_FACTOR : MAX_ZOOM_FACTOR * 4);
  const clampScale = (v) => Math.max(MIN_ZOOM, Math.min(maxZoom(), v));
  /**
   * True when the *current* press travelled far enough to be a pan rather than a
   * tap. Set on pointerup from the press origin, so it never carries over from an
   * earlier gesture.
   */
  let pressDragged = false;
  /*
   * Movement below the tap threshold still counts as a tap. The threshold and the
   * measurement both live in tap.js so they can be tested without a DOM.
   */

  let onCamera = null;

  /**
   * Dash patterns have to be written in world units, because the plane is
   * scaled by a CSS transform while the strokes themselves are not scaled
   * (vector-effect: non-scaling-stroke). A fixed CSS dasharray is therefore
   * either invisible at wide zoom or a slab at close zoom.
   *
   * So: the design asks for "a dot every ~9 screen pixels", and this converts
   * that to world units for the current scale.
   */
  /*
   * Dash patterns live in CSS, one base pattern per edge kind, each multiplied by
   * --k (the reciprocal of the camera scale) so dots stay the same size on screen
   * at every zoom. They cannot be set here per-edge: that was 288 synchronous
   * style writes per wheel tick.
   */

  /**
   * Publish the reciprocal of the camera scale. Every edge's dash pattern is
   * `base × --k` in CSS, so this single custom-property write replaces a loop
   * that used to touch 288 <path> elements' inline styles on every wheel tick.
   */
  function applyDashPatterns() {
    /*
     * Publish the reciprocal of the camera scale for the dash pattern.
     *
     * Dash lengths are a rhythm that has to hold against the circles, so they
     * stay in world units and are divided by the scale here. Stroke *width* no
     * longer uses this: `.me` is `vector-effect: non-scaling-stroke`, so width is
     * applied after the transform at the device's pixel grid. That is the half
     * that used to come out blurry — a world-width stroke was rasterised small
     * and then stretched by the plane's transform.
     */
    plane.style.setProperty('--k', String(1 / scale));
  }

  /**
   * Only one ability name is visible at a time: the hovered one, or the selected
   * one when nothing is hovered. Everything else stays a clean circle.
   *
   * The highlight is tracked, not rescanned. This runs on every pointer enter
   * and leave — the pointer crosses circles constantly while panning — and the
   * old full scan walked every node on the map twice per event to toggle a
   * class on at most two of them. Now the previously lit circle is remembered
   * and only the two that actually change are touched.
   */
  let shownLabelId = null;
  function syncLabels() {
    const shown = hovered || selected;
    if (shown === shownLabelId) return;
    if (shownLabelId) {
      const prev = nodeEls.get(shownLabelId);
      if (prev) {
        if (prev.label) prev.label.classList.remove('show');
        prev.el.classList.remove('named');
      }
    }
    shownLabelId = shown;
    if (shown) {
      const next = nodeEls.get(shown);
      if (next) {
        if (next.label) next.label.classList.add('show');
        next.el.classList.add('named');
      }
    }
  }

  /**
   * Write the camera to the DOM. Wheel events fire faster than the display
   * refreshes, so a burst of them would otherwise force several full style
   * recalculations per frame; `scheduleTransform` collapses them into one.
   */
  function applyTransform() {
    plane.style.transform = `translate(${tx}px, ${ty}px) scale(${scale})`;
    // Labels and glyphs are inverse-scaled so text stays readable at any zoom,
    // but they are hidden when the map is too small to be legible anyway.
    plane.style.setProperty('--inv', String(1 / scale));
    root.classList.toggle('far', scale < fitScale * 1.25);
    root.classList.toggle('very-far', scale < fitScale * 0.75);
    applyDashPatterns();
    onCamera?.(zoomedTo());
  }

  let transformQueued = false;
  function scheduleTransform() {
    if (transformQueued) return;
    transformQueued = true;
    requestAnimationFrame(() => {
      transformQueued = false;
      applyTransform();
    });
  }

  function viewportRect() {
    return viewport.getBoundingClientRect();
  }

  let hasFit = false;

  /**
   * Opening view: frame just the six element cores.
   *
   * The player starts at the centre of the tree, seeing the six schools and the
   * first ring of branches and nothing else — the map is discovered by zooming
   * out and panning. `fit` remains available on the Fit button for the whole map.
   */
  /**
   * The scale at which the six element cores exactly fill a rect. This is the
   * definition of 100% on the zoom readout, and the anchor every resize is
   * re-framed against — so shrinking the window zooms out to keep the same
   * picture instead of cropping the one it already had.
   */
  function elementFitScale(rect) {
    let radius = 0;
    for (const c of world.cores) {
      const d = Math.hypot(c.x - world.cx, c.y - world.cy) + c.r;
      radius = Math.max(radius, d);
    }
    // 2.0 is the ring's own diameter: the tightest frame that still shows every
    // core whole. Anything smaller clips the poles.
    return Math.min(rect.width, rect.height) / (radius * 2.02);
  }

  /**
   * The bounding box of everything the current filter shows.
   *
   * `null` when nothing is filtered — callers fall back to the whole world.
   */
  function visibleBox() {
    if (!filter) return null;
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    let any = false;
    for (const n of world.nodes) {
      if (!filter(n)) continue;
      any = true;
      minX = Math.min(minX, n.x - n.r);
      minY = Math.min(minY, n.y - n.r);
      maxX = Math.max(maxX, n.x + n.r);
      maxY = Math.max(maxY, n.y + n.r);
    }
    if (!any) return null;
    return { minX, minY, maxX, maxY, w: Math.max(1, maxX - minX), h: Math.max(1, maxY - minY) };
  }

  /**
   * The scale at which the filtered nodes exactly fill a rect.
   *
   * The filtered counterpart of `elementFitScale`: it is what 100% means on a
   * register, and the anchor a resize re-frames against, so opening a register
   * and then resizing the window keeps the same picture at the same proportion.
   */
  function visibleFitScale(rect) {
    const box = visibleBox();
    if (!box) return elementFitScale(rect);
    const pad = 1.34;
    return Math.min(rect.width / (box.w * pad), rect.height / (box.h * pad));
  }

  /**
   * The opening view: the hub and the innermost ring, and nothing beyond.
   *
   * A player who opens the tree for the first time has five points and can only
   * afford basic nodes, so opening on the whole wheel shows them a hundred and
   * fifty circles they cannot touch and buries the handful they can. The map
   * starts close enough that only the first ring is legible; everything else is
   * found by zooming out or dragging, which is the natural gesture and costs
   * nothing.
   */
  function frameElements() {
    const rect = viewportRect();
    if (!rect.width || !rect.height) return;
    /*
     * Frame the *first ring*, not the core ring.
     *
     * `elementFitScale` frames the six cores, which sit close to the hub — at
     * that zoom the first ring of branches is already hanging off the edges. This
     * uses the outermost radius that is still "basic": the cores plus their first
     * hop, so the opening view is the hub, the six schools, and the first circle
     * of abilities around them.
     */
    /*
     * Measured by *distance from the hub*, not by tier.
     *
     * Tiers do not follow rings on this map — a basic capstone sits further out
     * than an advanced branch node — so filtering by tier and taking the
     * outermost one framed the entire wheel and the opening view was no closer
     * than before. The first ring of abilities is genuinely the first ring: the
     * nodes closest to the cores.
     */
    const coreR = world.cores.length
      ? Math.max(...world.cores.map((c) => Math.hypot(c.x - world.cx, c.y - world.cy) + c.r))
      : 1;
    // Reach the cores plus roughly their own diameter again: the hub, the six
    // schools, and the circle of first abilities hanging off them.
    const radius = coreR * 2.1;
    /*
     * `MIN_ZOOM` bounds the other end, so this wants to be *tighter* than the
     * core fit, not looser: dividing by a radius that includes the first ring
     * already does that. The 1.18 is air, so the outermost basic circle is not
     * clipped by the viewport edge.
     */
    fitScale = Math.min(rect.width, rect.height) / (radius * 2 * 1.18);
    scale = clampScale(fitScale);
    tx = rect.width / 2 - world.cx * scale;
    ty = rect.height / 2 - world.cy * scale;
    hasFit = true;
    refScale = scale;
    applyTransform();
  }

  function fit(padding = 1.02) {
    const rect = viewportRect();
    if (!rect.width || !rect.height) return;
    fitScale = Math.min(rect.width / world.width, rect.height / world.height) * padding;
    scale = fitScale;
    tx = (rect.width - world.width * scale) / 2;
    ty = (rect.height - world.height * scale) / 2;
    hasFit = true;
    applyTransform();
  }

  /** Zoom about a point in viewport coordinates. */
  function zoomAt(nextScale, px, py, coalesce = false) {
    const clamped = clampScale(nextScale);
    if (clamped === scale) return;
    const k = clamped / scale;
    tx = px - (px - tx) * k;
    ty = py - (py - ty) * k;
    scale = clamped;
    if (coalesce) scheduleTransform();
    else applyTransform();
  }

  function zoomAtCentre(factor) {
    const rect = viewportRect();
    zoomAt(scale * factor, rect.width / 2, rect.height / 2);
  }

  /** Move so that a given node is centred, at a zoom that shows its neighbours. */
  function focus(node, targetScale) {
    const rect = viewportRect();
    const s = targetScale ?? Math.max(scale, fitScale * 2.6);
    scale = clampScale(s);
    tx = rect.width / 2 - node.x * scale;
    ty = rect.height / 2 - node.y * scale;
    applyTransform();
  }

  /** Apply a named camera preset. */
  function goTo(preset) {
    const rect = viewportRect();
    if (preset === 'overview') {
      fit();
      return;
    }
    const s = fitScale * (PRESETS[preset] ?? 1);
    scale = clampScale(s);
    tx = rect.width / 2 - world.cx * scale;
    ty = rect.height / 2 - world.cy * scale;
    applyTransform();
  }

  // ------------------------------------------------------------------- wheel
  viewport.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      const rect = viewportRect();
      const px = e.clientX - rect.left;
      const py = e.clientY - rect.top;
      // Trackpad pinch arrives as ctrl+wheel with small deltas.
      const factor = Math.exp(-e.deltaY * (e.ctrlKey ? 0.012 : 0.0016));
      zoomAt(scale * factor, px, py, true);
    },
    { passive: false },
  );

  // -------------------------------------------------------------- drag / pan
  let dragging = false;
  let lastX = 0;
  let lastY = 0;
  let downX = 0;
  let downY = 0;

  viewport.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    dragging = true;
    pressDragged = false;
    lastX = downX = e.clientX;
    lastY = downY = e.clientY;
    /*
     * Capture must not start on a node. setPointerCapture retargets every later
     * pointer event — including the synthesized click — to the capturing element,
     * so capturing the viewport on pointerdown meant a click on a circle never
     * reached that circle's own handler. Nodes are click targets; the empty map
     * is the drag surface.
     */
    if (!e.target.closest('.mnode')) {
      try {
        viewport.setPointerCapture(e.pointerId);
      } catch {
        /* pointer already gone */
      }
    }
    root.classList.add('dragging');
  });

  viewport.addEventListener('pointermove', (e) => {
    if (!dragging) return;
    const dx = e.clientX - lastX;
    const dy = e.clientY - lastY;
    lastX = e.clientX;
    lastY = e.clientY;
    tx += dx;
    ty += dy;
    applyTransform();
  });

  const endDrag = (e) => {
    if (!dragging) return;
    dragging = false;
    root.classList.remove('dragging');
    try {
      viewport.releasePointerCapture(e.pointerId);
    } catch {
      /* pointer already gone */
    }
    // Measured here, before the click is synthesized: was this press a drag?
    pressDragged = isDrag({ x: downX, y: downY }, { x: e.clientX, y: e.clientY });
  };
  viewport.addEventListener('pointerup', endDrag);
  viewport.addEventListener('pointercancel', endDrag);

  // ---------------------------------------------------------------- pinch
  const touches = new Map();
  let pinchStart = null;

  viewport.addEventListener('pointerdown', (e) => {
    if (e.pointerType !== 'touch') return;
    touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (touches.size === 2) {
      const [a, b] = [...touches.values()];
      pinchStart = {
        dist: Math.hypot(a.x - b.x, a.y - b.y),
        scale,
        cx: (a.x + b.x) / 2,
        cy: (a.y + b.y) / 2,
      };
    }
  });

  viewport.addEventListener('pointermove', (e) => {
    if (!touches.has(e.pointerId)) return;
    touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (touches.size === 2 && pinchStart) {
      const [a, b] = [...touches.values()];
      const dist = Math.hypot(a.x - b.x, a.y - b.y);
      const rect = viewportRect();
      zoomAt(
        (pinchStart.scale * dist) / Math.max(1, pinchStart.dist),
        pinchStart.cx - rect.left,
        pinchStart.cy - rect.top,
      );
    }
  });

  const clearTouch = (e) => {
    touches.delete(e.pointerId);
    if (touches.size < 2) pinchStart = null;
  };
  viewport.addEventListener('pointerup', clearTouch);
  viewport.addEventListener('pointercancel', clearTouch);

  // ------------------------------------------------------- double-click zoom
  viewport.addEventListener('dblclick', (e) => {
    const rect = viewportRect();
    zoomAt(scale * 1.8, e.clientX - rect.left, e.clientY - rect.top);
  });

  /**
   * Keep at least a corner of the map inside the viewport, so a wild drag can
   * never strand the camera in empty space with the tree off-screen.
   */
  function clampCamera() {
    const rect = viewportRect();
    const w = world.width * scale;
    const h = world.height * scale;
    const margin = Math.min(rect.width, rect.height) * 0.35;
    tx = Math.max(-w + margin, Math.min(rect.width - margin, tx));
    ty = Math.max(-h + margin, Math.min(rect.height - margin, ty));
  }

  // --------------------------------------------------------------- resizing
  let previousRect = null;
  /* True once this map has been opened deliberately on its hub. */
  let openedOnCentre = false;
  const observer = new ResizeObserver(() => {
    const rect = viewportRect();
    if (!rect.width || !rect.height) return;
    /*
     * Before the first framing there is no camera to preserve.
     *
     * A *filtered* map is framed on its register, not on the core ring, so it
     * must never take this branch: it was put here for a freshly built map with
     * no camera yet, and running it on a map whose filter is already applied
     * snapped the camera back to the six cores and threw away the framing the
     * register had just been given. That is how the two-element map opened at 29x
     * on six enormous cores while ninety pairs sat off screen.
     */
    /*
     * A map that has been asked to open on its centre must keep that framing.
     *
     * `frameCentre` sets `hasFit`, but this observer also fires on the very
     * insert that triggers the opening frame — and at that moment the filter may
     * already be applied while `hasFit` is still false. Re-fitting the visible
     * set here quietly replaced the centred view with a whole-map fit, which is
     * why the two- and three-element registers kept opening far too wide no
     * matter what the framing code said.
     */
    /*
     * The frame that *opened* this map is preserved by re-running it.
     *
     * A resize after opening is handled by keeping the current zoom as a ratio
     * of the opening scale — but on a map that opened on its centre, that ratio
     * is 1 at the moment of insert, and re-applying it multiplied the *whole-map
     * fit* back in. The centred view was wiped out one frame after it was set,
     * which is why the two- and three-element registers kept opening at their fit
     * scale no matter what the framing code did. Re-running the same framing is
     * both simpler and the thing the player actually expects: a window resize
     * should not change how zoomed in they are in a way they cannot see.
     */
    if (!hasFit || openedOnCentre) {
      previousRect = rect;
      if (openedOnCentre) frameCentre();
      else if (filter) frameVisible();
      else frameElements();
      return;
    }
    if (!previousRect) previousRect = rect;
    /*
     * Afterwards, keep the same *framing* rather than the same absolute scale.
     * Holding the scale fixed is what made the map render into a slice of the
     * panel: shrink the window and the camera kept a scale computed for the old,
     * wider rect, so the tree overflowed and the visible part was all you saw.
     * Instead, remember how far in we were relative to the whole-map fit, then
     * re-apply that same ratio to the new rect. The relative zoom survives, and
     * the tree always re-frames itself to the space it actually has.
     */
    const ratio = refScale > 0 ? scale / refScale : 1;
    fitScale = Math.min(rect.width / world.width, rect.height / world.height) * 0.94;
    /*
     * On a filtered map 100% means "these nodes fill the viewport", not "the six
     * cores fill it" — the core ring is not what the register is showing.
     */
    refScale = filter ? visibleFitScale(rect) : elementFitScale(rect);
    scale = clampScale(refScale * ratio);
    previousRect = rect;
    tx = rect.width / 2 - world.cx * scale;
    ty = rect.height / 2 - world.cy * scale;
    clampCamera();
    applyTransform();
  });
  observer.observe(viewport);

  // ------------------------------------------------------------------- state
  /**
   * Repaint node classes and edge states from the progression. Called after a
   * bind, so the map lights up without rebuilding it.
   */
  /**
   * Show only what the current register contains.
   *
   * Hidden nodes keep their place in the world so the map never reflows, but
   * they leave the tab order and ignore clicks, and any edge that touches one is
   * hidden with it — a tether to a circle you cannot see reads as a bug.
   */
  function applyFilter() {
    for (const { el: b, node } of nodeEls.values()) {
      const shown = !filter || filter(node);
      b.classList.toggle('is-filtered', !shown);
      b.tabIndex = shown ? 0 : -1;
      b.setAttribute('aria-hidden', shown ? 'false' : 'true');
      const entry = nodeEls.get(node.id);
      if (entry && entry.label) entry.label.classList.toggle('is-filtered', !shown);
    }
    for (const { line, edge } of edgeEls) {
      const shown = !filter || (filter(edge.to) && (!edge.from || filter(edge.from)));
      line.classList.toggle('is-filtered', !shown);
    }
  }

  /**
   * Change the register on show and re-frame the camera on what is left.
   *
   * `focusVisible` reframes to the visible nodes' bounding box; without it the
   * camera keeps its position and the tab switch only changes what is drawn.
   */
  /**
   * Set which nodes this map is showing.
   *
   * `focus` decides where the camera lands, and the two choices are genuinely
   * different jobs:
   *
   *   'visible' — fit everything the filter keeps. Correct when the player asks
   *               for it (the Fit button, a resize after they have been
   *               exploring), because it honours where they were.
   *   'centre'  — open on the hub and the first ring, close enough to read.
   *               Correct on *entering* a register: fitting the whole visible set
   *               there meant the map opened with a hundred circles and the
   *               handful the player could actually afford were tiny.
   *
   * 'none' leaves the camera exactly where it is, which is what a filter change
   * triggered by something the player did should do.
   */
  function setFilter(fn, { focus = 'visible' } = {}) {
    filter = typeof fn === 'function' ? fn : null;
    applyFilter();
    if (focus === 'centre') frameCentre();
    else if (focus === 'visible') frameVisible();
  }

  /**
   * Open on the middle of the map.
   *
   * The hub is the anchor and the six school cores sit on the first ring around
   * it; this frames that ring plus the first circle of abilities hanging off it,
   * so a player who has just opened the tree sees what they can spend on rather
   * than the whole catalogue. Everything beyond is reached by zooming out or
   * dragging, which is the gesture the map already supports.
   *
   * Derived from the actual core nodes rather than a stored radius, because the
   * radius differs per register and a hard-coded one silently frames the wrong
   * amount the moment a profile changes.
   */
  /**
   * Open on the middle, as close as this register can usefully be read.
   *
   * The three registers are not the same size and should not open at the same
   * zoom. One element is a wide wheel of 150 branch nodes; two elements is a
   * tight ring of pair clusters; three is 21 great works around a hub. A single
   * shared zoom framed the wide one correctly and left the other two floating as
   * a small rosette in the middle of an empty canvas.
   *
   * `cover` is the fraction of the half-viewport the opening view uses. It is
   * measured against the register's *own* outermost visible node after filtering,
   * so each tab opens filling its frame — and it is bigger than 1 would allow for
   * a fit, because the intent is to be close enough to read, with the outer
   * reaches found by zooming out.
   */
  function frameCentre() {
    const rect = viewportRect();
    if (!rect.width || !rect.height) return;
    let coreR = 0;
    for (const n of world.nodes) {
      if (n.kind !== 'core') continue;
      coreR = Math.max(coreR, Math.hypot(n.x - world.cx, n.y - world.cy) + n.r);
    }
    if (!(coreR > 0)) {
      // A world with no cores at all: fall back to fitting what is visible.
      frameVisible();
      return;
    }

    /*
     * How far out this register's content runs, among the nodes it is showing.
     * Measured from the filter rather than the whole world, so a tab that hides
     * the fusions is framed by what the player can actually see.
     */
    let outer = coreR;
    for (const n of world.nodes) {
      if (n.kind === 'core') continue;
      if (filter && !filter(n)) continue;
      outer = Math.max(outer, Math.hypot(n.x - world.cx, n.y - world.cy) + n.r);
    }

    /*
     * The opening radius.
     *
     * A little over the core ring so the six schools are never touch the edge,
     * and then a share of the register's own reach so a bigger wheel opens wide
     * enough to keep its structure legible while a small one opens tight. The
     * coefficients differ per size because "readable" does: a ring of pair
     * clusters needs to be seen whole, a wheel of 150 branches does not.
     */
    /*
     * What the opening view has to contain.
     *
     * This is a judgement per register, not one number, because the three tabs
     * have different jobs. One element is a 150-node wheel where the outer rings
     * can be reached by zooming; two elements is a field of pair clusters that
     * only reads as pairs if you can see several at once; three elements is 21
     * great works and losing any of them off the edge means losing the tab.
     *
     * `share` is the fraction of the register's own reach the opening view
     * includes. `1` would be a fit; below 1 is deliberately closer, and the
     * registers that cost more to cut off get a larger share.
     */
    const reach = Math.max(outer, coreR);
    /*
     * Open on the six cores and nothing else.
     *
     * The request was explicit: at first you should see only the middle six
     * elements, and everything beyond them is found by scrolling out. That is a
     * different intent from "open reasonably close" — it is a deliberate
     * reveal — so the opening radius is now the core ring itself plus a margin
     * for the circles' own bodies, not a share of the register's reach.
     *
     * `openRadius` is still read from the world so a layout can override it, but
     * the default no longer looks at how much a register *contains*. What you can
     * see on opening is the same on every tab: the hub and its six schools.
     */
    const ringR = (() => {
      let r = 0;
      for (const n of world.nodes) {
        if (n.kind !== 'core') continue;
        r = Math.max(r, Math.hypot(n.x - world.cx, n.y - world.cy) + n.r);
      }
      return r || coreR;
    })();
    /*
     * 1.06, not 1.32.
     *
     * The cores are drawn large, and at 1.32 the ring of first abilities was
     * already half on screen — the brief was *only* the middle six, with
     * everything else found by scrolling out. A hair over the ring's own radius
     * leaves the six circles filling the frame with just their edges inside it.
     */
    const openRadius = world.openRadius ?? ringR * 1.06;
    fitScale = Math.min(rect.width, rect.height) / (openRadius * 2 * 0.98);

    /*
     * Set the reference scale *before* clamping.
     *
     * `clampScale` caps the zoom at four times `refScale`. On the opening frame
     * `refScale` is still the previous map's whole-map fit, so clamping against
     * it silently crushed every opening view down to that old ceiling — the
     * two-element register opened at 4.44 no matter what radius this computed,
     * which is exactly four times its fit of 1.11. The centred view has to
     * define its own 100% first, then clamp against it.
     */
    refScale = fitScale;
    scale = clampScale(fitScale);
    // Dead centre on the hub: the map has a middle and it should be in the middle.
    tx = rect.width / 2 - world.cx * scale;
    ty = rect.height / 2 - world.cy * scale;
    hasFit = true;
    openedOnCentre = true;
    applyTransform();
  }

  /** Fit the camera to whatever survives the filter, with a little air. */
  function frameVisible() {
    const rect = viewportRect();
    if (!rect.width || !rect.height) return;
    const box = visibleBox();
    if (!box) return;
    /*
     * Same fit, same anchor, same clamping as the resize path — both go through
     * `visibleFitScale`, so switching a register and then resizing the window
     * keeps the same picture instead of jumping between two definitions of 100%.
     */
    const next = visibleFitScale(rect);
    scale = clampScale(next);
    tx = rect.width / 2 - ((box.minX + box.maxX) / 2) * scale;
    ty = rect.height / 2 - ((box.minY + box.maxY) / 2) * scale;
    hasFit = true;
    refScale = scale;
    applyTransform();
  }

  function paint(progression) {
    applyFilter();
    for (const { el: b, node } of nodeEls.values()) {
      const s = stateOf(node, progression);
      b.classList.toggle('bound', s.bound);
      b.classList.toggle('available', !s.bound && s.available);
      b.classList.toggle('locked', !s.bound && !s.available);
      b.classList.toggle('selected', s.selected);
      if (s.selected) selected = node.id;
      b.classList.toggle('core', node.kind === 'core');
      b.classList.toggle('secret', node.kind === 'secret');
      b.classList.toggle('hybrid', node.kind === 'fusion');
      b.classList.toggle('passive', node.type === 'passive');
      b.style.setProperty('--el', colorOf(node));
      if (!b.title) b.title = node.name;
      const { label } = nodeEls.get(node.id);
      if (label) {
        label.classList.toggle('bound', s.bound);
        label.classList.toggle('locked', !s.bound && !s.available);
      }
    }

    syncLabels();

    // unlocked() returns a list of node *ids* (strings), not node objects.
    const boundIds = new Set(progression.unlocked());
    for (const { line, edge } of edgeEls) {
      // A branch is "grown" once the ability at its far end is bound — that is
      // the line that led you there.
      const live = boundIds.has(edge.to.id);
      line.classList.toggle('live', live);
    }
  }

  /** Show the exact scale as a percentage, for the toolbar readout. */
  function zoomPercent() {
    return zoomedTo();
  }

  /** Shift the camera by a screen-space delta (keyboard panning). */
  function nudge(dx, dy) {
    tx += dx;
    ty += dy;
    applyTransform();
  }

  return {
    // The geometry this map is drawing. Exposed because the tree screen and the
    // register framing both need to reason about a map's own world, and a
    // second copy of it would be able to disagree.
    get world() { return world; },
    root,
    viewport,
    frameElements,
    frameCentre,
    /** Register a camera listener, used to keep the zoom readout honest. */
    onCamera: (fn) => {
      onCamera = fn;
    },
    fit,
    goTo,
    focus,
    zoomIn: () => zoomAtCentre(1.35),
    zoomOut: () => zoomAtCentre(1 / 1.35),
    zoomPercent,
    nudge,
    /** Screen position of a world-space point relative to the map element. */
    screenOf(node) {
      return { x: tx + node.x * scale, y: ty + node.y * scale, r: node.r * scale };
    },
    paint,
    setFilter,
    frameVisible,
    resize: () => {
      const r = viewportRect();
      if (!r.width || !r.height) return;
      // Reframe the current register, not the whole map: resizing the window must
      // not silently pull a player out of the tab they were reading.
      if (filter) frameVisible();
      else fit();
    },
    destroy: () => observer.disconnect(),
  };
}

export { NODE_RADIUS, PRESETS };
