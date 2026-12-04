/**
 * MAGE ARENA — radial skill-tree geometry.
 *
 * Pure maths, no DOM. Given a school (four branches with a chain of nodes
 * each) it returns a circle for every ability, positioned so the tree grows
 * outward from a core in every direction rather than reading as a list.
 *
 * The shape:
 *   - the school core sits at the centre
 *   - the four branches leave at four spread angles
 *   - each chain steps outward along its own spoke, curving slightly so the
 *     branch never looks like a straight line
 *   - capstones split off the last chain node at an angle of their own
 *   - sibling branches get a shared, slightly asymmetric sweep so the tree is
 *     not a neat cross
 *
 * All coordinates are in "tree units". The renderer scales them.
 */

/**
 * Radius of each ring in the branch chain, in tree units. Spacing is kept
 * wider than two node diameters so nodes on the same spoke never touch.
 */
export const RING = [0, 1.15, 2.45, 3.75, 5.05];

/** Node radii per tier, in tree units. */
export const NODE_RADIUS = {
  basic: 0.42,
  intermediate: 0.46,
  advanced: 0.5,
  master: 0.54,
  ultimate: 0.6,
  transformation: 0.66,
};

export const CORE_RADIUS = 0.72;

const TAU = Math.PI * 2;

/**
 * Branch base angles, measured from straight up, clockwise. The four spokes sit
 * roughly a quarter-turn apart but are deliberately offset from a crosshair, so
 * the tree grows in every direction without looking like a plus sign.
 */
const BRANCH_ANGLES = [-2.356, -0.785, 0.785, 2.356];

/** How far a chain leans sideways as it steps outward, per branch. */
const BRANCH_DRIFT = [-0.045, 0.04, -0.04, 0.045];

/** Capstones fan off the end of their branch, into the gaps between spokes. */
const CAPSTONE_SPREAD = 0.34;

function polar(cx, cy, radius, angle) {
  // angle 0 points up, positive turns clockwise
  return {
    x: cx + radius * Math.sin(angle),
    y: cy - radius * Math.cos(angle),
  };
}

/**
 * Recentre a laid-out graph into a square canvas.
 *
 * A square matters because the renderer uses one scale for both axes: if the
 * raw bounds were wide and short, the circle geometry would be squashed and the
 * outer branches would run off the bottom of the panel. Padding the shorter
 * axis to match the longer one keeps every node on screen at any panel shape.
 */
function normalise(nodes, edges, core, pad) {
  let minX = core.x - core.r;
  let maxX = core.x + core.r;
  let minY = core.y - core.r;
  let maxY = core.y + core.r;
  for (const n of nodes) {
    minX = Math.min(minX, n.x - n.r);
    maxX = Math.max(maxX, n.x + n.r);
    minY = Math.min(minY, n.y - n.r);
    maxY = Math.max(maxY, n.y + n.r);
  }

  const spanX = maxX - minX;
  const spanY = maxY - minY;
  const side = Math.max(spanX, spanY) + pad * 2;

  // Centre the tighter axis inside the square.
  const ox = -(minX - pad) + (side - pad * 2 - spanX) / 2;
  const oy = -(minY - pad) + (side - pad * 2 - spanY) / 2;

  for (const n of nodes) {
    n.x += ox;
    n.y += oy;
  }
  core.x += ox;
  core.y += oy;

  return { width: side, height: side, cx: core.x, cy: core.y, core, nodes, edges };
}

/**
 * Lay out one school.
 *
 * @param {object} school  assembled school from the tree
 * @param {object} opts    { spread } — multiplier on every branch angle
 * @returns {{width:number,height:number,cx:number,cy:number,
 *            core:{x,y,r}, nodes:Array, edges:Array}}
 */
export function layoutSchool(school, opts = {}) {
  const spread = opts.spread ?? 1;
  const cx = 0;
  const cy = 0;

  const nodes = [];
  const edges = [];

  const core = { x: cx, y: cy, r: CORE_RADIUS };

  let branchIndex = 0;
  for (const branch of school.branches) {
    const base = (school.branches.length === 4 ? BRANCH_ANGLES[branchIndex] : -Math.PI + (branchIndex + 0.5) * 2 * Math.PI / school.branches.length) * spread;
    const drift = BRANCH_DRIFT[branchIndex % BRANCH_DRIFT.length];
    branchIndex++;

    // Chain nodes get rings 1..n; capstones are handled separately.
    const chain = branch.nodes.filter((n) => !n.capstone);
    const caps = branch.nodes.filter((n) => n.capstone);

    let previous = null;
    chain.forEach((node, i) => {
      const radius = RING[Math.min(i + 1, RING.length - 1)];
      // Curve the spoke: a gentle, steady lean rather than a hard bend.
      const angle = base + drift * i;
      const p = polar(cx, cy, radius, angle);
      const r = NODE_RADIUS[node.tier] ?? NODE_RADIUS.basic;
      const placed = {
        ...node,
        x: p.x,
        y: p.y,
        r,
        branch: branch.id,
        branchName: branch.name,
        angle,
        ring: i + 1,
        capstone: false,
      };
      nodes.push(placed);
      if (previous) {
        edges.push({ from: previous, to: placed, kind: 'chain' });
      } else {
        edges.push({ from: core, to: placed, kind: 'root', core: true });
      }
      previous = placed;
    });

    caps.forEach((node, i) => {
      const radius = 6.0 + i * 1.02;
      const angle = base + (i === 0 ? -CAPSTONE_SPREAD : CAPSTONE_SPREAD) * (1 + i * 0.35);
      const p = polar(cx, cy, radius, angle);
      const r = NODE_RADIUS[node.tier] ?? NODE_RADIUS.ultimate;
      const placed = {
        ...node,
        x: p.x,
        y: p.y,
        r,
        branch: branch.id,
        branchName: branch.name,
        angle,
        ring: 5 + i,
        capstone: true,
      };
      nodes.push(placed);
      if (previous) edges.push({ from: previous, to: placed, kind: 'capstone' });
    });
  }

  return normalise(nodes, edges, core, 0.34);
}

/**
 * Lay out a hybrid pair. Two half-clusters grow away from a shared centre so
 * the two elements visibly meet in the middle of the tree.
 */
export function layoutPair(pair) {
  const nodes = [];
  const edges = [];
  const core = { x: 0, y: 0, r: CORE_RADIUS * 0.9 };

  const order = ['basic', 'intermediate', 'advanced', 'defensive', 'passive', 'ultimate'];
  const arranged = order
    .map((slot) => pair.nodes.find((n) => n.slot === slot))
    .filter(Boolean);

  // Six slots on a spiral that turns once around the hub. Reading order runs
  // from the centre outward, and the cluster grows in every direction instead
  // of stacking into a column.
  const slots = [
    { angle: 0.0, ring: 1.45 },
    { angle: 1.05, ring: 2.3 },
    { angle: 2.1, ring: 3.15 },
    { angle: 3.15, ring: 4.0 },
    { angle: 4.2, ring: 4.85 },
    { angle: 5.25, ring: 5.7 },
  ];

  arranged.forEach((node, i) => {
    const s = slots[i] || { angle: 0, ring: 3.4 };
    const p = polar(0, 0, s.ring, s.angle);
    const r =
      node.slot === 'ultimate'
        ? NODE_RADIUS.ultimate
        : NODE_RADIUS[node.tier] ?? NODE_RADIUS.basic;
    const placed = {
      ...node,
      x: p.x,
      y: p.y,
      r,
      angle: s.angle,
      ring: i + 1,
      slot: node.slot,
    };
    nodes.push(placed);

    // Wire each node to its prerequisite where that prerequisite is on screen,
    // otherwise to the shared core — so the chain always reads as a chain.
    const reqs = (node.requires || []).filter((id) => nodes.some((n) => n.id === id));
    if (reqs.length) {
      for (const id of reqs) edges.push({ from: nodes.find((n) => n.id === id), to: placed, kind: 'chain' });
    } else {
      edges.push({ from: core, to: placed, kind: 'root', core: true });
    }
  });

  const out = normalise(nodes, edges, core, 0.34);
  out.secondary = pair.secondary;
  return out;
}

/**
 * Lay out a triple-element ability as a small triangle of three contributing
 * schools around the ability itself.
 */
export function layoutTriple(entry) {
  const elements = entry.elements || [];
  const spokes = elements.length;
  const ring = 2.1;
  const core = { x: 0, y: 0, r: 0.5 };
  const nodes = [];
  const edges = [];

  for (let i = 0; i < spokes; i++) {
    const angle = (TAU * i) / spokes;
    const p = polar(0, 0, ring, angle);
    nodes.push({
      id: `${entry.id}-${elements[i]}`,
      element: elements[i],
      x: p.x,
      y: p.y,
      r: 0.4,
      angle,
      kind: 'element',
    });
    edges.push({ from: { x: p.x, y: p.y }, to: core, kind: 'chain', element: elements[i] });
  }

  const pad = 0.6;
  const span = ring + 0.4 + pad;
  return {
    width: span * 2,
    height: span * 2,
    cx: span,
    cy: span,
    core: { x: span, y: span, r: core.r },
    nodes: nodes.map((n) => ({ ...n, x: n.x + span, y: n.y + span })),
    edges: edges.map((e) => ({
      ...e,
      from: { x: e.from.x + span, y: e.from.y + span },
      to: { x: e.to.x + span, y: e.to.y + span },
    })),
  };
}
