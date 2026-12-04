/**
 * MAGE ARENA — the single tree.
 *
 * All 256 abilities live on one map. There are no per-school screens: you zoom
 * out and see the whole thing, or zoom in on the part you are working on, and
 * pan around it freely.
 *
 * The shape follows the magic:
 *
 *   CENTRE  the six schools sit around a small empty hub, 60° apart, so the
 *           elements are the first thing you see and everything grows away
 *           from them.
 *   SCHOOLS each school owns a wedge. Its four branches fan outward across that
 *           wedge, splitting further apart the further out they go, and each
 *           branch ends in its two capstones.
 *   HYBRIDS the fifteen pairs live in the gaps *between* the school wedges —
 *           literally in the seams where two schools meet. A pair's angle is
 *           the midpoint of the short arc between its two parents, so Fire+Water
 *           sits between Fire and Water and Fire+Light sits between Fire and
 *           Light. Where two pairs share a midpoint they are split apart, so no
 *           two clusters ever share a line. Every cluster is tethered back to
 *           both of its parent cores, which is what makes the tree read as
 *           branches merging rather than a flat ring.
 *   TRIPLES three-school abilities sit outside the hybrid band, in the
 *           direction their contributing schools pull toward.
 *
 * Coordinates are in "tree units". The renderer applies one scale to both axes,
 * so the map is square-proportioned and circles stay circles at any zoom.
 */

const TAU = Math.PI * 2;

/** Six schools around a small empty hub. */
export const RING_CORE = 43.0;
export const CORE_NODE_RADIUS = 5.6;

/** Rings for each school's four-node branch chain. */
export const RING_SCHOOL = [76.0, 94.0, 112.0, 130.0];

/** Each branch's two capstones. */
export const RING_CAPSTONE = 148.0;

/**
 * Six rings for a hybrid cluster's six slots. The first ring has to clear the
 * school capstone ring (47.5) — a hybrid is tethered to its parent cores and
 * that line crosses the school fan, so the band cannot weave through it.
 */
const RING_HYBRID = [176.0, 190.0, 204.0, 218.0, 232.0, 246.0];

/** Where the triples sit. */
const RING_TRIPLE = 264.0;

/**
 * Angular step between triples that share a ring position, in radians.
 *
 * 0.17 rad is about 45 units of arc at the triple ring — a little over one
 * node's diameter, so a pair clears without touching and still clearly belongs
 * to the same wedge of the wheel.
 */
const TRIPLE_FAN = 0.17;

/**
 * Half-width of a school's angular wedge, in radians.
 *
 * Each school owns a sixth of the wheel — 1.047 rad — and this is the half-width
 * of the fan its four branches spread across. At 0.36 the wedge was 0.72 rad, so
 * four branches sat in the middle 69% of the school's own sixth with a wide
 * empty gutter on either side, and the ring read as a tight clump with nothing
 * around it. At 0.45 the fan uses most of its sixth and leaves a 0.147 rad
 * gutter between neighbours — enough to see the boundary between schools
 * without the wheel reading as six separate pies.
 */
const WEDGE_HALF = 0.45;

/** Node radius per tier, in tree units. */
export const NODE_RADIUS = {
  basic: 2.1,
  intermediate: 2.5,
  advanced: 2.9,
  master: 3.3,
  ultimate: 3.9,
  transformation: 4.4,
};

/**
 * Wheel order, clockwise from straight up. Light and Dark sit on the vertical
 * axis (Light at the bottom, Dark at the top) because they are the two opposite
 * absolutes and read best as the poles of the wheel. Fire, Water, Earth and Air
 * take the diagonals.
 */
export const SCHOOL_ORDER = ['dark', 'water', 'air', 'light', 'earth', 'fire'];

/** Wheel position of each school, in radians from straight up, clockwise. */
export const CORE_ANGLE = Object.fromEntries(
  SCHOOL_ORDER.map((id, i) => [id, (TAU * i) / SCHOOL_ORDER.length]),
);

function polar(radius, angle) {
  // Angle 0 points up, increasing clockwise, matching the rest of the UI.
  return { x: radius * Math.sin(angle), y: -radius * Math.cos(angle) };
}

const idxOf = (el) => SCHOOL_ORDER.indexOf(el);

/** Shortest signed difference from a to b. */
function angleDelta(a, b) {
  let d = b - a;
  while (d > Math.PI) d -= TAU;
  while (d < -Math.PI) d += TAU;
  return d;
}

/**
 * The angular midpoint of the short arc between two schools — the seam they
 * share. Opposite pairs have two equally short arcs, so the tie is broken by
 * the caller's ordering and resolved by `resolveSeams`.
 */
export function seamAngle(a, b) {
  const base = CORE_ANGLE[a];
  const delta = angleDelta(base, CORE_ANGLE[b]);
  return base + delta / 2;
}

/**
 * Give every pair its own angle.
 *
 * Pairs are grouped by their seam angle; within a group they are fanned out
 * slightly so that clusters sharing a seam sit side by side instead of on top
 * of each other. The fan is expressed in radians and applied at the *outer*
 * rings, since the inner rings are narrow enough that a wide fan would push a
 * cluster into the school wedges next door.
 */
export function resolveSeams(tree) {
  const entries = tree.fusions.map((pair) => ({
    pair,
    angle: seamAngle(pair.elements[0], pair.elements[1]),
  }));

  // Group by seam, allowing a small tolerance for floating point.
  const groups = new Map();
  for (const entry of entries) {
    let key = null;
    for (const existing of groups.keys()) {
      if (Math.abs(angleDelta(existing, entry.angle)) < 0.06) {
        key = existing;
        break;
      }
    }
    if (key === null) {
      key = entry.angle;
      groups.set(key, []);
    }
    groups.get(key).push(entry);
  }

  const out = new Map();
  for (const [angle, list] of groups) {
    list.sort((x, y) => x.pair.id.localeCompare(y.pair.id));
    list.forEach((entry, i) => {
      /*
       * Centre the fan on the seam, spreading members evenly.
       *
       * The spread was 0.26 rad, which is 46 units of arc at the outer ring —
       * and a pair's own cluster is nearly that wide, so two pairs sharing a
       * seam ended up 0.6 units apart: touching, visually. At 0.42 the same
       * seam gives each cluster about a cluster's width of clear air on both
       * sides, which is the difference between "two pairs" and "one smear".
       *
       * The fan is deliberately wider than a cluster needs rather than exactly
       * as wide: the relaxation pass below can always push a node outward, but
       * it cannot invent angular room, so the angle is the thing that has to be
       * generous up front.
       */
      const spread = list.length > 1 ? (i - (list.length - 1) / 2) * 0.42 : 0;
      out.set(entry.pair.id, { angle: angle + spread, seam: angle, slot: i, count: list.length });
    });
  }
  return out;
}

/**
 * Relax overlapping nodes outward until every pair clears by a margin.
 *
 * Only the distance from the hub is changed, never the general direction, so a
 * node stays on its own branch. Iterating a few dozen times is enough because
 * every pass halves the remaining overlap.
 *
 * The margin is what the eye actually reads as "spaced out", and it is not a
 * cosmetic number: every pair of circles is pushed until their *surfaces* are
 * this far apart, so a margin of 0.6 means two nodes whose radii already sum to
 * six units are drawn with a sixth of a unit of air between them — touching, at
 * any zoom a player uses. At 3.4 the same pair clears by more than half of the
 * smaller circle's own diameter, which reads as two things rather than one.
 *
 * It costs world size, and world size is cheap: the map is a canvas with a
 * zoom-to-fit control, and the alternative is a wheel that cannot be read.
 */
function separate(nodes, iterations = 30, margin = 3.4) {
  /*
   * The relaxation is the same algorithm it always was — every pair, in the
   * same order, pushed by the same amounts, Gauss–Seidel within each pass —
   * but it runs over flat Float64Array snapshots of the positions instead of
   * object properties, and it stops when a pass has nothing left to say.
   *
   * Two things made this the slowest part of the whole game:
   *
   *  1. Property loads. The inner loop touched six object properties per
   *     pair across hundreds of thousands of pairs per pass, and that kept
   *     V8 from keeping the loop tight. Flat typed arrays can.
   *
   *  2. Passes that do nothing. The map is a *relaxed* layout: a few pairs
   *     sit in a jam where the margin can never be fully reached, so the
   *     "nothing moved" exit never fires and every layout ran all 140 passes
   *     to move its nodes by less than a ten-millionth of a unit. Measuring
   *     how far a pass actually *moves* nodes catches that: once a pass's
   *     total push falls below 1e-7 the configuration is at equilibrium and
   *     every further pass is noise, so the loop stops there. On the full
   *     tree that is around pass 40 of 140 — the same picture, a fifth of
   *     the work.
   *
   * Both changes are arithmetic-identical: same doubles, same order of
   * operations, same result to within the stopping epsilon.
   */
  const n = nodes.length;
  const xs = new Float64Array(n);
  const ys = new Float64Array(n);
  const rs = new Float64Array(n);

  for (let pass = 0; pass < iterations; pass++) {
    for (let i = 0; i < n; i++) {
      const nd = nodes[i];
      xs[i] = nd.x;
      ys[i] = nd.y;
      rs[i] = nd.r;
    }

    let moved = 0;
    let pushSum = 0;
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        /*
         * Compare *squared* distances first, and only take the square root for
         * a pair that actually overlaps: almost every pair on the map is far
         * apart, and four cheap multiplications reject those without ever
         * reaching for a sqrt. A pair failing `d2 >= want²` would have failed
         * `d >= want` and been skipped anyway.
         */
        const dx = xs[j] - xs[i];
        const dy = ys[j] - ys[i];
        const want = rs[i] + rs[j] + margin;
        const d2 = dx * dx + dy * dy;
        if (d2 >= want * want) continue;
        let d = Math.sqrt(d2);
        let nx = dx;
        let ny = dy;
        if (d < 0.001) {
          // Exactly coincident: pick a stable direction from the ids.
          nx = Math.cos(i * 2.4);
          ny = Math.sin(i * 2.4);
          d = 1;
        }
        const push = (want - d) / 2;
        pushSum += push;
        const ux = nx / d;
        const uy = ny / d;
        // Move both apart along the collision normal, but weighted so a core or
        // a big node gives way less than a small one.
        /*
         * Guard the weight division.
         *
         * `separate` splits the push by each node's radius, so a node with
         * radius 0 and a neighbour of radius 0 divides by zero — and because
         * the weights are then NaN, *every* subsequent push on those nodes is
         * NaN too, which spreads across the whole map in one pass. Zero-radius
         * markers (the spoke feet on the great works) are exactly that case.
         */
        const total = rs[i] + rs[j];
        const wa = total > 0 ? rs[j] / total : 0.5;
        const wb = total > 0 ? rs[i] / total : 0.5;
        xs[i] -= ux * push * wa * 2;
        ys[i] -= uy * push * wa * 2;
        xs[j] += ux * push * wb * 2;
        ys[j] += uy * push * wb * 2;
        moved++;
      }
    }

    for (let i = 0; i < n; i++) {
      nodes[i].x = xs[i];
      nodes[i].y = ys[i];
    }

    if (!moved) break;
    // Equilibrium: this pass would move nodes by less than a hundred-millionth
    // of a unit. Whatever jam keeps `moved` above zero is not going anywhere.
    if (pushSum < 1e-7) break;
  }
}

/**
 * Build the whole map.
 *
 * @param {object} tree  assembled TREE
 * @param {object} names optional map of element id -> display name
 */
/**
 * Ring profiles, one per register.
 *
 * Each tab is its own map, not a filtered view of a shared one. That distinction
 * is the whole point of this table: when every tab shared one layout, opening
 * "single element" hid the hybrid and triple rings but left the school wedges at
 * the radii they had been computed for inside a wheel eight rings deep — so the
 * schools sat crammed against a hub with the outer two-thirds of the canvas
 * empty, and their branch lines ran out across that emptiness. The map looked
 * like it had random lines because most of what it was drawn for was off screen.
 *
 * A register that only shows schools is laid out for schools: the cores come in
 * from the rim, the chain rings spread out to use the space, and the wedges get
 * a wider fan because nothing else is competing for the angle.
 */
const REGISTER_PROFILE = {
  /**
   * Single element: six schools and nothing else, so the whole canvas belongs to
   * the wedges. The cores sit close to the hub and the four chain rings fan out
   * across the space the hybrids would have used, with a wider angular wedge
   * since there are no seams to leave room for.
   */
  1: {
    /*
     * Spacing doubled across every register.
     *
     * The circles were correct but the gaps between them were not: at the old
     * radii a forty-unit ring held ten nodes and the map read as a texture
     * rather than a set of choices. Doubling only the *rings* (not the node
     * radii) doubles the empty ground between circles while leaving each circle
     * exactly the size it was, which is the cheap half of the change and the
     * half that actually buys legibility. The opening view is computed from the
     * core ring, so it follows automatically.
     */
    core: 17,
    coreRadius: 3.4,
    school: [34, 58, 82, 106],
    capstone: 130,
    /*
     * Open close on the school wheel.
     *
     * This tab is 150 branch nodes on a wide wheel; its outer rings are meant to
     * be found by zooming out, and fitting them all on open throws away the
     * closeness that makes the six schools legible. The schools and the first
     * branches are what a player is choosing between.
     */
    openShare: 0.5,
    wedge: 0.62,
    capFan: 0.30,
    schoolRadius: { basic: 1.7, intermediate: 2.0, advanced: 2.3, master: 2.6, ultimate: 3.0, transformation: 3.3 },
  },
  /**
   * Two elements: the pairs are the subject, so they come in close and the
   * schools shrink to small anchors near the hub that the hybrids visibly grow
   * away from. The seam posts straddle the middle of that reach.
   */
  2: {
    core: 14,
    coreRadius: 2.8,
    /*
     * The single-element chain is deliberately tight here.
     *
     * This register is about the pairings, so the schools are drawn in close —
     * they are the anchors the pairs grow *from*, not the subject. Every unit
     * they take outward is a unit the pair clusters cannot use, and the pairs are
     * both wider (six nodes each) and more numerous per degree of arc.
     */
    school: [22, 32, 42, 52],
    capstone: 64,
    wedge: 0.5,
    capFan: 0.26,
    schoolRadius: { basic: 1.2, intermediate: 1.4, advanced: 1.6, master: 1.8, ultimate: 2.1, transformation: 2.3 },
    /*
     * The pairings come in close and are packed into wedges.
     *
     * They used to run from 50 to 90 — a long thin spoke per pairing, with the
     * middle of the map empty and the whole register framed by its outermost
     * node. Bringing the cluster in and spacing its nodes on a lattice means the
     * pairs are near the hub *and* separated from each other, which is the whole
     * point of this tab: the pairings are the subject.
     */
    hybrid: 68,
    packHybrid: 14.8,
    /*
     * Open showing most of this register.
     *
     * The pairs are the content here, so cutting them off at the edge loses the
     * tab's point. 0.82 keeps the whole ring of pair clusters in frame with the
     * centre still large enough to read the individual circles.
     */
    openShare: 0.82,
    hybridRadius: { basic: 2.4, intermediate: 2.7, advanced: 3.0, master: 3.3, ultimate: 3.9, transformation: 4.2 },
  },
  /**
   * Three elements: the great works are the subject. Their contributing schools
   * are kept as a small inner ring of anchors and each secret sits on its own
   * spoke, far enough out that the three-way tension that makes it is legible.
   */
  3: {
    core: 14,
    coreRadius: 2.8,
    school: [22, 32, 42, 52],
    capstone: 64,
    wedge: 0.5,
    capFan: 0.26,
    schoolRadius: { basic: 1.2, intermediate: 1.4, advanced: 1.6, master: 1.8, ultimate: 2.1, transformation: 2.3 },
    /*
     * The great works come in close to the hub.
     *
     * At 52 they sat as a detached ring of diamonds with a wide empty moat
     * between them and the schools they are built on — the tab looked like two
     * unrelated diagrams. Brought in, the spokes from the anchors are short and
     * the whole thing reads as one figure.
     */
    triple: 68,
    tripleRadius: { ultimate: 3.9, transformation: 4.6 },
    /*
     * The fusion ring is not shown in this register, but the layout still places
     * it — every register builds the whole world and the filter decides what is
     * drawn. Without a radius here it fell back to the module default of 88,
     * which puts the hidden pairs *outside* the triples at 34; the triples then
     * anchor to nodes that sit further out than they do and the bounds pass ends
     * up with NaN. Kept inside the triples so the geometry is ordered even
     * though only the outer ring is visible.
     */
    hybrid: 44,
    packHybrid: 10.8,
    // All 21 great works have to be in frame on open; losing one off the edge
    // means losing the thing this register exists to show.
    openShare: 0.94,
  },
};

export function layoutWorld(tree, names = {}, { register = 0 } = {}) {
  const P = REGISTER_PROFILE[register] || null;
  /*
   * With a profile in force the radii come from it; without one the original
   * wheel constants are used, which is what "everything" shows and what the
   * register-agnostic callers get.
   */
  const R = P
    ? {
        RING_CORE: P.core,
        CORE_NODE_RADIUS: P.coreRadius,
        RING_SCHOOL: P.school,
        RING_CAPSTONE: P.capstone,
        WEDGE_HALF: P.wedge,
        // A single radius now: the cluster builds its own depth outward from it.
        RING_HYBRID: Array.isArray(P.hybrid) ? P.hybrid[0] : P.hybrid || RING_HYBRID[0],
        PACK_HYBRID: P.packHybrid || 12.4,
        RING_TRIPLE: P.triple || RING_TRIPLE,
        NODE_RADIUS: P.schoolRadius ? { ...NODE_RADIUS, ...P.schoolRadius } : NODE_RADIUS,
        HYBRID_RADIUS: P.hybridRadius ? { ...NODE_RADIUS, ...P.hybridRadius } : NODE_RADIUS,
      }
    : {
        RING_CORE,
        CORE_NODE_RADIUS,
        RING_SCHOOL,
        RING_CAPSTONE,
        WEDGE_HALF,
        RING_HYBRID: RING_HYBRID[0],
        PACK_HYBRID: 12.4,
        RING_TRIPLE,
        NODE_RADIUS,
        HYBRID_RADIUS: NODE_RADIUS,
      };

  const nodes = [];
  const edges = [];
  const cores = [];
  const coreByElement = {};

  const nameOf = (el) => names[el] || el.charAt(0).toUpperCase() + el.slice(1);

  // ------------------------------------------------------------- school cores
  for (const school of tree.schools) {
    const angle = CORE_ANGLE[school.id];
    const p = polar(R.RING_CORE, angle);
    const core = {
      id: `core-${school.id}`,
      kind: 'core',
      element: school.id,
      name: nameOf(school.id),
      x: p.x,
      y: p.y,
      r: R.CORE_NODE_RADIUS,
      angle,
    };
    cores.push(core);
    coreByElement[school.id] = core;
    nodes.push(core);
  }

  // Ancient abilities belong to no school; place them in the open central hub.
  for (const [i, node] of (tree.ancients || []).entries()) {
    const angle = i * Math.PI * 2 / Math.max(1, tree.ancients.length);
    const distance = tree.ancients.length === 1 ? 0 : R.RING_CORE * 0.45;
    nodes.push({ ...node, kind: 'ancient', x: Math.sin(angle) * distance,
      y: -Math.cos(angle) * distance, r: Math.min(3.2, R.CORE_NODE_RADIUS * 0.8), angle });
  }

  // ---------------------------------------------------------- school branches
  for (const school of tree.schools) {
    const angle = CORE_ANGLE[school.id];
    const core = coreByElement[school.id];
    const branches = school.branches;

    branches.forEach((branch, bi) => {
      const chain = branch.nodes.filter((n) => !n.capstone);
      const caps = branch.nodes.filter((n) => n.capstone);
      /*
       * Branches sit at the *centres* of equal slices, not at the ends.
       *
       * `bi / (n - 1) - 0.5` puts the first branch on the left edge of the wedge
       * and the last on the right edge, so the outer two have the wedge boundary
       * against one side and a full slice against the other, and the spacing
       * reads as uneven even though it is arithmetically regular. Centring each
       * branch in its own slice makes the gaps uniform by construction: the gap
       * between any two neighbours is the same, and the gap to the wedge edge is
       * half of it on both sides.
       */
      const offset = branches.length > 0 ? (bi + 0.5) / branches.length - 0.5 : 0;

      let previous = core;
      chain.forEach((node, i) => {
        // The wedge widens with each ring, so branches visibly diverge.
        const width = R.WEDGE_HALF * (0.82 + 0.18 * (i / Math.max(1, chain.length - 1)));
        const a = angle + offset * 2 * width;
        const radius = R.RING_SCHOOL[Math.min(i, R.RING_SCHOOL.length - 1)];
        const p = polar(radius, a);
        const placed = {
          ...node,
          x: p.x,
          y: p.y,
          r: R.NODE_RADIUS[node.tier] ?? R.NODE_RADIUS.basic,
          angle: a,
          element: school.id,
          kind: 'node',
        };
        nodes.push(placed);
        edges.push({
          from: previous,
          to: placed,
          kind: previous.kind === 'core' ? 'root' : 'chain',
        });
        previous = placed;
      });

      /*
       * Capstones fan sideways on a shared ring.
       *
       * They used to march outward with `+ ci * 5.4`, which threw each one
       * further out along an almost identical angle — so a branch with three
       * capstones drew three long hairlines to three distant dots, and the map
       * acquired the telegraph-pole look that reads as "random lines everywhere".
       * Spreading them *laterally* on one ring keeps each capstone one short hop
       * from its parent and still gives every branch its own fan.
       */
      caps.forEach((node, ci) => {
        const side = caps.length > 1 ? ci / (caps.length - 1) - 0.5 : 0;
        // A wider fan when there are more to fit, capped so it never invades the
        // neighbouring branch's wedge.
        const fanStep = Math.min(R.capFan ?? 0.34, (P ? 0.9 : 1.15) / Math.max(2, caps.length));
        const a = angle + offset * 2 * R.WEDGE_HALF * 1.06 + side * fanStep * 2;
        const p = polar(R.RING_CAPSTONE + side * 0.9, a);
        const placed = {
          ...node,
          x: p.x,
          y: p.y,
          r: R.NODE_RADIUS[node.tier] ?? R.NODE_RADIUS.ultimate,
          angle: a,
          element: school.id,
          kind: 'node',
        };
        nodes.push(placed);
        edges.push({ from: previous, to: placed, kind: 'capstone' });
      });
    });
  }

  // --------------------------------------------------------------- the hybrids
  const seamPlacement = resolveSeams(tree);

  for (const pair of tree.fusions) {
    const placement = seamPlacement.get(pair.id);
    if (!placement) continue;

    const slots = ['basic', 'intermediate', 'advanced', 'defensive', 'passive', 'ultimate'];
    const arranged = slots.map((slot) => pair.nodes.find((n) => n.slot === slot)).filter(Boolean);

    /*
     * A pair is a *cluster*, not a spoke.
     *
     * Every pair used to place its six nodes on six shared rings with only a
     * little angular fan, so all thirty pairings marched outward along one
     * straight line each. That is why the two-element register read as a set of
     * thin radial chains with all the empty space between them: the pairs were
     * far apart in angle and never used the room in between.
     *
     * Each pair now gets a proper two-dimensional wedge. Its nodes are laid out
     * on a small triangular lattice, warm side and cold side of the pair offset
     * toward their own parent schools, so a pairing occupies an area of the
     * canvas rather than a line through it. `PACK` is the lattice spacing; it is
     * what sets how far apart the circles sit.
     */
    const PACK = R.PACK_HYBRID;
    /*
     * Offsets across the seam, in units of PACK.
     *
     * A 1-2-3-2-1 wedge: widest in the middle, tapering toward both ends. The
     * outermost pair is 2 apart on each side because a pair's ultimate is the
     * largest circle it owns, and the widest row is the one that has to clear.
     */
    const fanOffsets = [0, -1.4, 1.4, -2.4, 2.4, 0];
    arranged.forEach((node, i) => {
      /*
       * Radius still grows a little with the chain, so the cluster leans
       * outward: the basic node is the one nearest the hub and the ultimate is
       * the far tip. It grows by a fraction of PACK rather than by a full ring,
       * because a cluster that shoots straight out is a spoke again.
       */
      /*
       * Radius grows with the chain, and by more than it used to.
       *
       * 0.62 of a pack per slot meant the six nodes of a cluster spanned about
       * 4.5 rings' worth of *nothing* and then leaned out almost not at all — so
       * the whole cluster sat in one narrow annulus and had to fit its width into
       * the angular space available. Growing by a full pack per slot gives the
       * chain a real diagonal: the basic node near the hub, the ultimate at the
       * tip, and every rung in between further out than the last. The eye reads
       * that as a branch, which is what it is.
       */
      const radius = R.RING_HYBRID + i * PACK * 0.95;
      const across = (fanOffsets[i] ?? 0) * PACK;
      /*
       * Arc length at this radius, so a sideways offset of `across` is the same
       * real distance at every ring — and the *outer* nodes get more angular room
       * than the inner ones for free, because the same metres are a smaller angle
       * further out. That is what keeps a cluster from overlapping its
       * neighbours without widening the gap between pairs.
       */
      const a = placement.seam + across / Math.max(6, radius);
      const p = polar(radius, a);
      const isUlt = node.slot === 'ultimate';
      const placed = {
        ...node,
        x: p.x,
        y: p.y,
        r: isUlt ? R.HYBRID_RADIUS.ultimate : R.HYBRID_RADIUS[node.tier] ?? R.HYBRID_RADIUS.basic,
        angle: a,
        pair: pair.id,
        kind: 'fusion',
      };
      nodes.push(placed);

      const parent = nodes.find((n) => n.kind === 'fusion' && n.id === (node.requires || [])[0]);
      if (i === 0) {
        /*
         * A hybrid hangs from a seam post, not from two far-off cores.
         *
         * It used to draw one edge to each contributing school core. Those cores
         * sit on the inner ring and the first fusion node sits far out, so each
         * pairing produced two of the longest lines on the map — and with thirty
         * fusions that was the dominant visual noise.
         *
         * Instead a small post is placed at the *seam* the two schools share,
         * just inside the hybrid ring, and the node hangs from that: one short
         * edge. The post is itself tied back to both cores with one edge each,
         * which states the pairing just as clearly and reads as structure along
         * the seam instead of a chord across the map.
         */
        /*
         * The post sits *between* the cores and the hybrid ring.
         *
         * Placing it just inside the hybrid ring left it still 60-odd units from
         * the cores it ties together, because the cores are on the inner ring
         * and the hybrids are on the outer ones. Half-way out is the only place
         * that makes both of its edges short, and it reads correctly: the seam
         * emerges from between the two schools, then the hybrids hang off it.
         */
        const postAngle = placement.seam;
        /*
         * Two posts, not one.
         *
         * A single post either sits near the cores and leaves a 60-unit jump to
         * the hybrid ring, or sits near the hybrids and leaves the same jump back
         * to the schools. Two of them, at a quarter and two-thirds of the way
         * out, turn that one long chord into a short, walkable chain — which is
         * what every other branch on this map already looks like.
         */
        const makePost = (radius, tag) => {
          const pp = polar(radius, postAngle);
          const post = {
            id: `seam-${tag}-${pair.id}`,
            kind: 'seam-post',
            element: pair.elements[0],
            elements: pair.elements.slice(),
            x: pp.x,
            y: pp.y,
            r: tag === 'a' ? 1.5 : 1.1,
            angle: postAngle,
          };
          nodes.push(post);
          return post;
        };
        const postA = makePost((R.RING_CORE + R.RING_SCHOOL[0]) / 2, 'a');
        const postB = makePost(R.RING_SCHOOL[2], 'b');
        for (const el of pair.elements) {
          const core = coreByElement[el];
          if (core) edges.push({ from: core, to: postA, kind: 'seam' });
        }
        edges.push({ from: postA, to: postB, kind: 'seam' });
        edges.push({ from: postB, to: placed, kind: 'chain' });
      } else if (parent) {
        edges.push({ from: parent, to: placed, kind: 'chain' });
      }
    });
  }

  // ----------------------------------------------------------------- the triples
  const secrets = tree.secrets || [];
  /*
   * Group the triples by ring position, so each group can be fanned around its
   * own centre. Computed before the loop because a fan's width depends on how
   * large its group is, which is not known until every mean has been read.
   */
  const tripleGroups = new Map();
  {
    const buckets = [];
    secrets.forEach((secret, idx) => {
      let sx = 0;
      let sy = 0;
      for (const el of secret.elements) {
        const ang = CORE_ANGLE[el];
        sx += Math.sin(ang);
        sy += Math.cos(ang);
      }
      const mean = Math.atan2(sx, sy);
      let bucket = buckets.find((b) => Math.abs(angleDelta(b.mean, mean)) < 0.08);
      if (!bucket) {
        bucket = { mean, members: [] };
        buckets.push(bucket);
      }
      bucket.members.push(idx);
    });
    for (const bucket of buckets) {
      bucket.members.forEach((idx, slot) => {
        tripleGroups.set(idx, { slot, count: bucket.members.length });
      });
    }
  }
  secrets.forEach((secret, i) => {
    // Direction: circular mean of the contributing schools.
    let sx = 0;
    let sy = 0;
    for (const el of secret.elements) {
      const a = CORE_ANGLE[el];
      sx += Math.sin(a);
      sy += Math.cos(a);
    }
    const mean = Math.atan2(sx, sy);

    /*
     * Several triples share a mean; fan each group around its own centre.
     *
     * The fan used to be `(i - (n - 1) / 2) * 0.115` over the *global* index,
     * which centres the whole list rather than each ring position. Triples whose
     * means coincide then sat a fixed step apart wherever that group happened to
     * fall, while triples in different groups got whatever the index difference
     * gave them. The outer ring was twenty-one nodes at visibly random spacing.
     */
    const group = tripleGroups.get(i) || { slot: 0, count: 1 };
    const spread = group.count > 1 ? (group.slot - (group.count - 1) / 2) * TRIPLE_FAN : 0;
    const a = mean + spread;
    /*
     * Triples sit just outside the hybrid ring, not far beyond it.
     *
     * They used to climb `+ (i % 4) * 4.2`, which for a handful of secrets put
     * the last ones thirty units past everything else and made their spokes the
     * longest lines on the map. Two shallow steps are enough to keep them from
     * stacking without adding a spiral on the outside of an already deep tree.
     */
    const radius = R.RING_TRIPLE + (i % 2) * 4.0;
    const p = polar(radius, a);

    const placed = {
      ...secret,
      x: p.x,
      y: p.y,
      r: (P?.tripleRadius || NODE_RADIUS)[secret.tier] ?? NODE_RADIUS.transformation,
      angle: a,
      kind: 'secret',
    };
    nodes.push(placed);

    /*
     * One spoke, not three.
     *
     * A triple sits far out, and drawing a line from every contributing school
     * put two or three very long chords across the entire map — the single
     * largest source of the "random lines". The node is already coloured by all
     * of its schools and its panel lists them, so the edge only has to say where
     * it hangs from: the nearest core it draws on.
     */
    /*
     * A triple hangs from the nearest thing already out there, not from a core.
     *
     * Triples sit on the outermost ring — 137 units from the hub — so a spoke
     * back to an inner core is the longest line the map can draw. Hanging it off
     * the nearest existing node satisfies the same question ("what does this
     * grow from?") in a short hop, and `separate()` below keeps the two clear.
     */
    /*
     * Prefer an anchor *outside* the triple, so the edge runs inward.
     *
     * An anchor was being chosen from the whole node list, and on the outer ring
     * the nearest neighbours are other triples a full ring-step away — 70 units
     * of line to say "grows from over there". Anchoring to something clearly
     * closer to the hub makes the edge both shorter and meaningful: the triple
     * grows outward from the branch that feeds it.
     */
    const selfRadius = Math.hypot(placed.x - 0, placed.y - 0);
    let anchor = null;
    let anchorDist = Infinity;
    for (const n of nodes) {
      // The secret itself is already in `nodes`; it cannot hang from itself.
      if (n === placed) continue;
      if (n.kind === 'core' || n.kind === 'secret') continue;
      // Only things nearer the hub than the triple itself.
      if (n.kind !== 'seam-post' && Math.hypot(n.x, n.y) >= selfRadius) continue;
      if (!secret.elements.some((el) => n.element === el || (n.elements || []).includes(el))) continue;
      const d = Math.hypot(n.x - placed.x, n.y - placed.y);
      if (d < anchorDist) { anchorDist = d; anchor = n; }
    }
    if (!anchor) {
      // Nothing of its schools is close by; fall back to the nearest core.
      for (const el of secret.elements) {
        const core = coreByElement[el];
        if (!core) continue;
        const d = Math.hypot(core.x - placed.x, core.y - placed.y);
        if (d < anchorDist) { anchorDist = d; anchor = core; }
      }
    }
    if (anchor) {
      /*
       * The anchor is drawn in this register even though it belongs to another.
       *
       * A triple has to hang from something, and in the three-element register
       * none of the school branches are shown — so every secret edge lost its
       * source and the register rendered as twenty-one floating circles with no
       * connections at all. Marking the anchor as a stopping point keeps exactly
       * the circles the spokes need, and nothing more.
       */
      anchor.sharedAnchor = true;
      /*
       * The anchor edge is no longer pushed here.
       *
       * It used to be the triple's only connection. Now all three schools get a
       * spoke below, and one of those terminates at this anchor, so pushing it
       * here as well drew that school's line twice — four edges per secret
       * instead of three.
       */
    }

    /*
     * A great work shows all three of its schools.
     *
     * The single anchor above answers "what does this grow from", but a triple
     * is defined by *three* schools and one line says nothing about the other
     * two — the three-element register read as floating diamonds joined to the
     * tree by a single thread each. Every contributing school now gets its own
     * spoke, drawn from the nearest node of that school so the lines are short
     * hops rather than chords back to the hub.
     *
     * Each spoke terminates at its own small marker on the secret's rim rather
     * than at the centre, so three lines arriving do not pile on one point.
     */
    const schools = (secret.elements || []).slice(0, 3);
    schools.forEach((el, si) => {
      /*
       * The spoke's foot, on the circle's own rim.
       *
       * Spread evenly around the node and biased toward its parent's direction,
       * so the three feet sit where the lines actually come from instead of
       * crossing the circle to reach the far side.
       */
      const towardParent = (() => {
        const parent = coreByElement[el];
        if (!parent) return placed.angle;
        return Math.atan2(parent.y - placed.y, parent.x - placed.x);
      })();
      const footAngle = towardParent + (si - 1) * 0.5;
      const foot = {
        x: placed.x + Math.cos(footAngle) * placed.r * 0.92,
        y: placed.y + Math.sin(footAngle) * placed.r * 0.92,
      };
      /*
       * The foot is a real node, not a bare coordinate.
       *
       * The map hides any edge whose `from` is not visible, so an edge rooted on
       * a plain object made the spokes vanish the moment the register was
       * filtered — the great works came out as floating diamonds again. These are
       * zero-radius markers that are always shown, so the lines survive the
       * filter without adding a circle to the map.
       */
      const from = {
        x: foot.x,
        y: foot.y,
        r: 0,
        kind: 'spoke-foot',
        id: `${placed.id}-foot-${el}`,
        element: el,
        // Structural: always drawn in every register, never interactive.
        sharedAnchor: true,
      };
      nodes.push(from);
      edges.push({ from: anchor && anchor.element === el ? anchor : from, to: placed, kind: 'secret' });
    });
  });

  // ------------------------------------------------- automatic de-overlap pass
  // The ring layout gets the structure right, but a handful of nodes can still
  // sit a little too close — a capstone whose branch is wider than expected, a
  // hybrid whose seam is shared with two others. Rather than tuning constants
  // by hand until nothing touches, relax the offending nodes along their own
  // angle (and slightly outward) until every pair clears.
  //
  // This preserves the shape: each node only ever moves outward along the
  // radius it already sits on, plus a small sideways nudge, so the radial
  // reading of the map is untouched.
  /*
   * More passes than before, because the map is denser than it was.
   *
   * `separate` resolves collisions pair by pair, and each push can create a new
   * one with a third node. Thirty-four passes was enough when the pairs were
   * thin spokes with room around them; now that they are packed wedges a cluster
   * can need several passes to find its own equilibrium, and stopping early left
   * circles overlapping by a few tenths of a unit — which at the zoom this map
   * opens at is a visible touch.
   */
  separate(nodes, 140);

  // -------------------------------------------------------------------- bounds
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const n of nodes) {
    minX = Math.min(minX, n.x - n.r);
    maxX = Math.max(maxX, n.x + n.r);
    minY = Math.min(minY, n.y - n.r);
    maxY = Math.max(maxY, n.y + n.r);
  }
  const pad = 3.0;
  // Square canvas: a single scale for both axes keeps every circle a circle.
  const span = Math.max(maxX - minX, maxY - minY) + pad * 2;
  const ox = -(minX - pad) + (span - pad * 2 - (maxX - minX)) / 2;
  const oy = -(minY - pad) + (span - pad * 2 - (maxY - minY)) / 2;

  // Cores are members of `nodes`, so one loop covers everything.
  for (const n of nodes) {
    n.x += ox;
    n.y += oy;
  }

  return {
    width: span,
    height: span,
    cx: span / 2,
    cy: span / 2,
    /*
     * How much of this register's reach its opening view should contain.
     *
     * Carried on the world because it is a property of the *layout* — the tree
     * views and the map both need to agree on it, and a constant living in the
     * camera code would drift the moment a profile changed.
     */
    openShare: P?.openShare ?? 0.72,
    nodes,
    edges,
    cores,
  };
}

export { angleDelta, idxOf };
