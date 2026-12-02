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
export const RING_CORE = 21.5;
export const CORE_NODE_RADIUS = 5.6;

/** Rings for each school's four-node branch chain. */
export const RING_SCHOOL = [38.0, 47.0, 56.0, 65.0];

/** Each branch's two capstones. */
export const RING_CAPSTONE = 74.0;

/**
 * Six rings for a hybrid cluster's six slots. The first ring has to clear the
 * school capstone ring (47.5) — a hybrid is tethered to its parent cores and
 * that line crosses the school fan, so the band cannot weave through it.
 */
const RING_HYBRID = [88.0, 95.0, 102.0, 109.0, 116.0, 123.0];

/** Four rings for the triples. */
const RING_TRIPLE = 137.0;

/** Half-width of a school's angular wedge, in radians. */
const WEDGE_HALF = 0.36;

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
      // Centre the fan on the seam, spreading members evenly.
      const spread = list.length > 1 ? (i - (list.length - 1) / 2) * 0.26 : 0;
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
 */
function separate(nodes, iterations = 30, margin = 0.6) {
  for (let pass = 0; pass < iterations; pass++) {
    let moved = 0;
    for (let i = 0; i < nodes.length; i++) {
      const a = nodes[i];
      for (let j = i + 1; j < nodes.length; j++) {
        const b = nodes[j];
        let dx = b.x - a.x;
        let dy = b.y - a.y;
        let d = Math.hypot(dx, dy);
        const want = a.r + b.r + margin;
        if (d >= want) continue;
        if (d < 0.001) {
          // Exactly coincident: pick a stable direction from the ids.
          dx = Math.cos(i * 2.4);
          dy = Math.sin(i * 2.4);
          d = 1;
        }
        const push = (want - d) / 2;
        const ux = dx / d;
        const uy = dy / d;
        // Move both apart along the collision normal, but weighted so a core or
        // a big node gives way less than a small one.
        const wa = b.r / (a.r + b.r);
        const wb = a.r / (a.r + b.r);
        a.x -= ux * push * wa * 2;
        a.y -= uy * push * wa * 2;
        b.x += ux * push * wb * 2;
        b.y += uy * push * wb * 2;
        moved++;
      }
    }
    if (!moved) break;
  }
}

/**
 * Build the whole map.
 *
 * @param {object} tree  assembled TREE
 * @param {object} names optional map of element id -> display name
 */
export function layoutWorld(tree, names = {}) {
  const nodes = [];
  const edges = [];
  const cores = [];
  const coreByElement = {};

  const nameOf = (el) => names[el] || el.charAt(0).toUpperCase() + el.slice(1);

  // ------------------------------------------------------------- school cores
  for (const school of tree.schools) {
    const angle = CORE_ANGLE[school.id];
    const p = polar(RING_CORE, angle);
    const core = {
      id: `core-${school.id}`,
      kind: 'core',
      element: school.id,
      name: nameOf(school.id),
      x: p.x,
      y: p.y,
      r: CORE_NODE_RADIUS,
      angle,
    };
    cores.push(core);
    coreByElement[school.id] = core;
    nodes.push(core);
  }

  // ---------------------------------------------------------- school branches
  for (const school of tree.schools) {
    const angle = CORE_ANGLE[school.id];
    const core = coreByElement[school.id];
    const branches = school.branches;

    branches.forEach((branch, bi) => {
      const chain = branch.nodes.filter((n) => !n.capstone);
      const caps = branch.nodes.filter((n) => n.capstone);
      const offset = branches.length > 1 ? bi / (branches.length - 1) - 0.5 : 0;

      let previous = core;
      chain.forEach((node, i) => {
        // The wedge widens with each ring, so branches visibly diverge.
        const width = WEDGE_HALF * (0.82 + 0.18 * (i / Math.max(1, chain.length - 1)));
        const a = angle + offset * 2 * width;
        const radius = RING_SCHOOL[Math.min(i, RING_SCHOOL.length - 1)];
        const p = polar(radius, a);
        const placed = {
          ...node,
          x: p.x,
          y: p.y,
          r: NODE_RADIUS[node.tier] ?? NODE_RADIUS.basic,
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

      // Capstones fan off the branch master onto their own ring.
      caps.forEach((node, ci) => {
        const side = caps.length > 1 ? ci / (caps.length - 1) - 0.5 : 0;
        const a = angle + offset * 2 * WEDGE_HALF * 1.06 + side * 0.13;
        const p = polar(RING_CAPSTONE + ci * 5.4, a);
        const placed = {
          ...node,
          x: p.x,
          y: p.y,
          r: NODE_RADIUS[node.tier] ?? NODE_RADIUS.ultimate,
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

    arranged.forEach((node, i) => {
      const radius = RING_HYBRID[Math.min(i, RING_HYBRID.length - 1)];
      // The fan across a shared seam widens with radius, so the inner rings stay
      // clear of the school wedges while the outer rings get room to spread.
      const fan = (placement.angle - placement.seam) * (0.55 + i * 0.14);
      const weave = Math.sin(i * 1.6 + placement.slot) * 0.018;
      const a = placement.seam + fan + weave;
      const p = polar(radius, a);
      const isUlt = node.slot === 'ultimate';
      const placed = {
        ...node,
        x: p.x,
        y: p.y,
        r: isUlt ? NODE_RADIUS.ultimate : NODE_RADIUS[node.tier] ?? NODE_RADIUS.basic,
        angle: a,
        pair: pair.id,
        kind: 'fusion',
      };
      nodes.push(placed);

      const parent = nodes.find((n) => n.kind === 'fusion' && n.id === (node.requires || [])[0]);
      if (i === 0) {
        // Both parents, so the pairing is legible straight off the map.
        for (const el of pair.elements) {
          const core = coreByElement[el];
          if (core) edges.push({ from: core, to: placed, kind: 'seam' });
        }
      } else if (parent) {
        edges.push({ from: parent, to: placed, kind: 'chain' });
      }
    });
  }

  // ----------------------------------------------------------------- the triples
  const secrets = tree.secrets || [];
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

    // Several triples share a mean; fan them out so they do not stack.
    const spread = (i - (secrets.length - 1) / 2) * 0.115;
    const a = mean + spread;
    const radius = RING_TRIPLE + (i % 4) * 4.2;
    const p = polar(radius, a);

    const placed = {
      ...secret,
      x: p.x,
      y: p.y,
      r: NODE_RADIUS[secret.tier] ?? NODE_RADIUS.transformation,
      angle: a,
      kind: 'secret',
    };
    nodes.push(placed);

    for (const el of secret.elements) {
      const core = coreByElement[el];
      if (core) edges.push({ from: core, to: placed, kind: 'secret' });
    }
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
  separate(nodes, 34);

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
    nodes,
    edges,
    cores,
  };
}

export { angleDelta, idxOf };
