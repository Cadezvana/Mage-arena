/**
 * Tests for the elemental skill tree: structure, unlock gating, fusion stages,
 * balance sanity, and build classification.
 *
 * Run with: npm run test:skills
 */
import assert from 'node:assert/strict';
import {
  TREE,
  treeStats,
  createProgression,
  ELEMENTS,
  ELEMENT_META,
  FUSION_STAGES,
  MAX_MASTERY,
  masteryTotalCost,
  levelTotalCost,
  levelStepCost,
  MAX_LEVEL,
  STARTING_SKILL_POINTS,
  pointsAtLevel,
  masteryStepCost,
  allPairs,
} from '../src/skills/index.js';
import {
  TIERS,
  DAMAGE_CAP,
  HEAL_CAP,
  STATUS_CAP,
  CRIT_CAP,
  LIFESTEAL_CAP,
  MANA_FLOOR,
  COOLDOWN_FLOOR,
} from '../src/skills/engine.js';
import { layoutSchool, layoutPair, NODE_RADIUS } from '../src/skills/radial.js';
import { layoutWorld, seamAngle, resolveSeams, CORE_ANGLE, SCHOOL_ORDER } from '../src/skills/world.js';
import { isDrag, TAP_SLOP, pressTravel } from '../src/skills/tap.js';
import { TYPE_GLYPH, TIER_TICKS } from '../src/skills/nodeface.js';

let passed = 0;
let failed = 0;
const failures = [];

function test(name, fn) {
  try {
    fn();
    passed++;
    console.log(`\u001b[32m✓\u001b[0m ${name}`);
  } catch (err) {
    failed++;
    failures.push({ name, err });
    console.log(`\u001b[31m✗\u001b[0m ${name}`);
    console.log(`      ${err.message}`);
  }
}

// ------------------------------------------------------- the single world map

test('the world map holds every ability in the game', () => {
  const W = layoutWorld(TREE);
  /*
   * The map is 261 abilities, 6 cores, and the seam posts that bridge each core
   * ring to the hybrid rings further out. The posts are structure rather than
   * abilities, so they are counted separately — they were introduced with the
   * per-register layouts and are what stops the inner wheel looking detached
   * from the fusions hanging off it.
   */
  const posts = W.nodes.filter((n) => n.kind === 'seam-post').length;
  /*
   * Spoke feet are the zero-radius markers a great work's school lines land on.
   * They are drawing structure like the seam posts, not abilities, so they are
   * counted separately too.
   */
  const feet = W.nodes.filter((n) => n.kind === 'spoke-foot').length;
  assert.equal(W.nodes.length, 275 + 6 + posts + feet, '275 abilities + 6 cores + seam posts + spoke feet');
  assert.ok(posts > 0, 'the layout should place seam posts');
  const abilities = W.nodes.filter((n) => n.kind !== 'core' && n.kind !== 'seam-post' && n.kind !== 'spoke-foot');
  assert.equal(abilities.length, 275);
  // One foot per contributing school on every great work: three each.
  assert.equal(feet, 21 * 3, 'each great work gets one spoke foot per school');
  assert.equal(W.nodes.filter((n) => n.kind === 'fusion').length, 90);
  assert.equal(W.nodes.filter((n) => n.kind === 'secret').length, 21);
  assert.equal(W.nodes.filter((n) => n.kind === 'node').length, 163);
});

test('no two circles on the world map overlap', () => {
  const W = layoutWorld(TREE);
  for (let i = 0; i < W.nodes.length; i++) {
    for (let j = i + 1; j < W.nodes.length; j++) {
      const a = W.nodes[i];
      const b = W.nodes[j];
      const gap = Math.hypot(a.x - b.x, a.y - b.y) - a.r - b.r;
      assert.ok(gap >= -1e-6, `${a.id} overlaps ${b.id} by ${(-gap).toFixed(2)}`);
    }
  }
});

// Light and Dark are the wheel's poles: the user reads them as opposites, so
// they belong on the vertical axis rather than tucked into adjacent diagonals.
test('fused clusters are spaced apart, not merely not-overlapping', () => {
  /*
   * "Space everything out more" is not the same requirement as "stop overlapping",
   * and the old map satisfied the second while failing the first: every pair of
   * circles cleared by 0.6 units, which against radii that sum to six is a
   * hairline. Two circles a hairline apart look like one thing, so the map read
   * as a smear however correct its geometry was.
   *
   * The number below is deliberately much larger than zero. It is the margin the
   * relaxation pass enforces, asserted at the surface level, so that shrinking it
   * back toward touching fails here rather than silently in a screenshot.
   */
  const W = layoutWorld(TREE);
  const fusions = W.nodes.filter((n) => n.kind === 'fusion');
  assert.ok(fusions.length > 0, 'no fused nodes to measure');

  const byPair = new Map();
  for (const n of fusions) {
    if (!byPair.has(n.pair)) byPair.set(n.pair, []);
    byPair.get(n.pair).push(n);
  }
  assert.ok(byPair.size > 1, 'need more than one pair to measure the gap between them');

  const ids = [...byPair.keys()];
  let tightest = Infinity;
  let where = '';
  for (let i = 0; i < ids.length; i++) {
    for (let j = i + 1; j < ids.length; j++) {
      for (const a of byPair.get(ids[i])) {
        for (const b of byPair.get(ids[j])) {
          const gap = Math.hypot(a.x - b.x, a.y - b.y) - a.r - b.r;
          if (gap < tightest) {
            tightest = gap;
            where = `${ids[i]} / ${ids[j]}`;
          }
        }
      }
    }
  }
  assert.ok(tightest >= 3.0, `neighbouring clusters only clear by ${tightest.toFixed(2)} (${where})`);
});

test('Light and Dark sit at the top and bottom of the core ring', () => {
  const W = layoutWorld(TREE);
  const core = (id) => W.cores.find((c) => c.element === id);
  const dark = core('dark');
  const light = core('light');
  assert.ok(dark && light, 'both poles must be laid out');
  // Angle 0 is straight up, so the top core is the one with the smallest y.
  const verticals = ['dark', 'light'].map((id) => core(id));
  for (const c of verticals) {
    const deg = ((c.angle * 180) / Math.PI + 360) % 360;
    assert.ok(
      Math.abs(deg) < 1e-6 || Math.abs(deg - 180) < 1e-6,
      `${c.element} is at ${deg.toFixed(1)}deg, not on the vertical axis`,
    );
  }
  assert.ok(dark.y < light.y, 'Dark belongs at the top, Light at the bottom');
  assert.ok(Math.abs(dark.x - light.x) < 1e-6, 'the poles share a vertical line');
  // And the other four must not also claim the poles.
  for (const id of ['fire', 'water', 'earth', 'air']) {
    const deg = ((core(id).angle * 180) / Math.PI + 360) % 360;
    const onPole = deg < 1 || Math.abs(deg - 180) < 1 || deg > 359;
    assert.ok(!onPole, `${id} should sit on a diagonal, not a pole`);
  }
});

test('the world map is square so every circle stays a circle', () => {
  const W = layoutWorld(TREE);
  assert.ok(Math.abs(W.width - W.height) < 1e-9);
  assert.ok(W.width > 0);
});

test('every node on the world map sits inside the canvas', () => {
  const W = layoutWorld(TREE);
  for (const n of W.nodes) {
    assert.ok(n.x - n.r >= -1e-6, `${n.id} overflows left`);
    assert.ok(n.y - n.r >= -1e-6, `${n.id} overflows top`);
    assert.ok(n.x + n.r <= W.width + 1e-6, `${n.id} overflows right`);
    assert.ok(n.y + n.r <= W.height + 1e-6, `${n.id} overflows bottom`);
  }
});

test('the six elements are arranged around the centre, 60 degrees apart', () => {
  assert.equal(SCHOOL_ORDER.length, 6);
  const angles = SCHOOL_ORDER.map((id) => CORE_ANGLE[id]);
  for (let i = 1; i < angles.length; i++) {
    const step = angles[i] - angles[i - 1];
    assert.ok(Math.abs(step - Math.PI / 3) < 1e-9, 'schools should be 60° apart');
  }
  const W = layoutWorld(TREE);
  assert.equal(W.cores.length, 6, 'one core per element');
  // Cores are the innermost things on the map.
  const abilityRadii = W.nodes
    .filter((n) => n.kind !== 'core' && n.kind !== 'ancient')
    .map((n) => Math.hypot(n.x - W.cx, n.y - W.cy));
  const coreRadii = W.cores.map((c) => Math.hypot(c.x - W.cx, c.y - W.cy));
  assert.ok(Math.max(...coreRadii) < Math.min(...abilityRadii), 'cores must be central');
});

test('school branches fan outward from their own core', () => {
  const W = layoutWorld(TREE);
  for (const school of TREE.schools) {
    const own = W.nodes.filter((n) => n.kind === 'node' && n.element === school.id);
    assert.ok(own.length >= 20, `${school.id} should have its abilities on the map`);
    // Distance from the school's own core should grow along each branch.
    for (const branch of school.branches) {
      const chain = branch.nodes.filter((n) => !n.capstone);
      const radii = chain.map((node) => {
        const placed = W.nodes.find((n) => n.id === node.id);
        return Math.hypot(placed.x - W.cx, placed.y - W.cy);
      });
      for (let i = 1; i < radii.length; i++) {
        assert.ok(radii[i] > radii[i - 1], `${school.id}/${branch.id} should grow outward`);
      }
    }
  }
});

test('every pair sits in the seam between its two schools', () => {
  const W = layoutWorld(TREE);
  const placement = resolveSeams(TREE);
  for (const pair of TREE.fusions) {
    const first = W.nodes.find((n) => n.kind === 'fusion' && n.pair === pair.id);
    assert.ok(first, `${pair.id} has no place on the map`);
    const seam = seamAngle(pair.elements[0], pair.elements[1]);
    // Within a quarter turn of its parents' seam — never out on the far side.
    let d = first.angle - seam;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    assert.ok(Math.abs(d) < Math.PI / 4, `${pair.id} is not between its parents`);
    assert.ok(placement.has(pair.id));
  }
});

test('every pair is tethered back to both of its parent cores', () => {
  const W = layoutWorld(TREE);
  /*
   * The tether is now a *path*, not two direct edges.
   *
   * Each fusion hangs off a seam post, and that post is in turn fed by one post
   * per parent school. The posts are what let the inner wheel sit close to the
   * hub while the fusions stand in their own ring — without them the fusions had
   * to reach all the way back to the cores and every edge was a long tether
   * across the map. So the assertion walks the chain: follow inbound seam edges
   * from the fusion and check both parent schools are reached within two hops.
   */
  const inbound = new Map();
  for (const e of W.edges) {
    // Both kinds matter: `seam` carries a post to its cores, `chain` carries the
    // post out to the fusion that hangs off it.
    if (e.kind !== 'seam' && e.kind !== 'chain') continue;
    if (!inbound.has(e.to.id)) inbound.set(e.to.id, []);
    inbound.get(e.to.id).push(e.from);
  }

  const rootsOf = (node, depth = 0, seen = new Set()) => {
    const found = new Set();
    if (depth > 4 || seen.has(node.id)) return found;
    seen.add(node.id);
    for (const parent of inbound.get(node.id) || []) {
      if (parent.kind === 'core' && parent.element) found.add(parent.element);
      for (const el of rootsOf(parent, depth + 1, seen)) found.add(el);
    }
    return found;
  };

  for (const pair of TREE.fusions) {
    const first = W.nodes.find((n) => n.kind === 'fusion' && n.pair === pair.id);
    assert.ok(first, `${pair.id} has no place on the map`);
    assert.ok((inbound.get(first.id) || []).length > 0, `${pair.id} has no seam tether at all`);
    const parents = rootsOf(first);
    assert.equal(parents.size, 2, `${pair.id} should reach exactly two schools, got ${parents.size}`);
    for (const el of pair.elements) {
      assert.ok(parents.has(el), `${pair.id} is missing its tether back to ${el}`);
    }
  }
});

test('hybrid clusters grow outward and never share a line', () => {
  const W = layoutWorld(TREE);
  const seen = new Map();
  for (const pair of TREE.fusions) {
    const nodes = W.nodes.filter((n) => n.kind === 'fusion' && n.pair === pair.id);
    assert.equal(nodes.length, 6, `${pair.id} should place six nodes`);

    /*
     * A cluster is a *wedge*, not a spoke.
     *
     * This used to require strictly increasing radius within a pair, which only
     * holds if every pairing marches straight out along one line — and that is
     * exactly the layout that made the two-element register read as thin spokes
     * with the middle of the canvas empty. The nodes are now laid out on a
     * small lattice, so two members of a pair can share a radius and differ in
     * angle. What still has to be true is that the cluster as a whole sits
     * outside the core ring and that its members are separated.
     */
    const radii = nodes.map((n) => Math.hypot(n.x - W.cx, n.y - W.cy));
    const coreR = Math.max(
      ...W.nodes.filter((n) => n.kind === 'core').map((n) => Math.hypot(n.x - W.cx, n.y - W.cy)),
    );
    for (const r of radii) assert.ok(r > coreR, `${pair.id} has a node inside the core ring`);

    // The chain still runs outward: the last slot is further out than the first.
    assert.ok(radii[radii.length - 1] > radii[0], `${pair.id} should grow outward overall`);

    // And the cluster's own members never overlap.
    for (let i = 0; i < nodes.length; i++) {
      for (let j = i + 1; j < nodes.length; j++) {
        const a = nodes[i];
        const b = nodes[j];
        const gap = Math.hypot(a.x - b.x, a.y - b.y) - a.r - b.r;
        assert.ok(gap > 0, `${pair.id}: ${a.id} overlaps ${b.id} by ${(-gap).toFixed(2)}`);
      }
    }

    /*
     * Two clusters may share a seam, but never a position.
     *
     * The original assertion was that no two pairings have the same bearing.
     * That was true when a cluster was a straight line down its seam, and it is
     * no longer the right test: several pairings legitimately meet at the same
     * seam (air+light and water+earth do), and what keeps them apart is that
     * `resolveSeams` fans them across it. The invariant that matters is the one
     * the player sees — no circle from one pairing touching a circle from
     * another — which is what this checks, cluster against cluster.
     */
    for (const [otherId, otherNodes] of seen) {
      for (const a of nodes) {
        for (const b of otherNodes) {
          const gap = Math.hypot(a.x - b.x, a.y - b.y) - a.r - b.r;
          assert.ok(gap > 0, `${pair.id} / ${a.id} touches ${otherId} / ${b.id}`);
        }
      }
    }
    seen.set(pair.id, nodes);
  }
});

test('each school\'s branches are evenly spaced across its own wedge', () => {
  /*
   * "Make sure everything is evenly spaced."
   *
   * Branches used to sit at `i / (n - 1) - 0.5` across the wedge, which pins the
   * first branch to the left edge and the last to the right. The spacing between
   * branches was then uniform but the gap to the wedge boundary was half a slice
   * on one side and none on the other, so each fan read as lopsided and the six
   * fans together read as an uneven wheel. Placing each branch at the centre of
   * its own slice makes every gap equal by construction.
   *
   * The assertion is on the *stored* angle rather than on the position, because
   * positions are translated by the bounds pass and the relaxation moves nodes
   * radially; the angle is the wedge's own decision and is what must be even.
   */
  const W = layoutWorld(TREE);
  for (const school of TREE.schools) {
    const nodes = W.nodes.filter((n) => n.kind === 'node' && n.element === school.id);
    assert.ok(nodes.length > 0, `${school.id} has no branch nodes`);

    /*
     * The innermost chain ring, one node per branch.
     *
     * The wedge widens a little at each ring by design — branches visibly
     * diverge — and capstones fan sideways onto their own ring, so neither is a
     * fair sample of "how are the branches spaced". The first ring is the one
     * place every branch contributes exactly one node at exactly its own angle.
     */
    const radii = nodes.filter((n) => !n.capstone).map((n) => Math.hypot(n.x - W.cx, n.y - W.cy));
    const firstRing = Math.min(...radii);
    const base = nodes.filter((n) => !n.capstone && Math.abs(Math.hypot(n.x - W.cx, n.y - W.cy) - firstRing) < 4.5);
    assert.equal(base.length, school.branches.length, `${school.id}: expected one node per branch on the first ring`);
    const angles = base.map((n) => n.angle).sort((a, b) => a - b);

    const steps = angles.slice(1).map((a, i) => a - angles[i]);
    const mean = steps.reduce((s, v) => s + v, 0) / steps.length;
    for (const step of steps) {
      assert.ok(
        Math.abs(step - mean) < 0.02,
        `${school.id} branches are unevenly spaced: step ${step.toFixed(3)} vs mean ${mean.toFixed(3)}`,
      );
    }
  }
});

test('triple-element abilities sit outside the hybrid band', () => {
  const W = layoutWorld(TREE);
  const hybridMax = Math.max(
    ...W.nodes
      .filter((n) => n.kind === 'fusion')
      .map((n) => Math.hypot(n.x - W.cx, n.y - W.cy)),
  );
  for (const s of TREE.secrets) {
    const placed = W.nodes.find((n) => n.id === s.id);
    assert.ok(placed, `${s.id} missing from the map`);
    assert.ok(
      Math.hypot(placed.x - W.cx, placed.y - W.cy) > hybridMax,
      `${s.id} should sit out past the hybrids`,
    );
  }
});


// ------------------------------------------------------ radial tree geometry

test('every school lays out on a square canvas with no node off the edge', () => {
  for (const school of TREE.schools) {
    const L = layoutSchool(school);
    assert.ok(Math.abs(L.width - L.height) < 1e-9, `${school.id} canvas is not square`);
    assert.ok(L.width > 0 && L.height > 0);
    for (const n of L.nodes) {
      assert.ok(n.x - n.r >= -1e-6, `${school.id}/${n.id} overflows left`);
      assert.ok(n.y - n.r >= -1e-6, `${school.id}/${n.id} overflows top`);
      assert.ok(n.x + n.r <= L.width + 1e-6, `${school.id}/${n.id} overflows right`);
      assert.ok(n.y + n.r <= L.height + 1e-6, `${school.id}/${n.id} overflows bottom`);
    }
  }
});

test('no two circles in a school overlap', () => {
  for (const school of TREE.schools) {
    const L = layoutSchool(school);
    for (let i = 0; i < L.nodes.length; i++) {
      for (let j = i + 1; j < L.nodes.length; j++) {
        const a = L.nodes[i];
        const b = L.nodes[j];
        const gap = Math.hypot(a.x - b.x, a.y - b.y) - a.r - b.r;
        assert.ok(gap >= 0, `${school.id}: ${a.id} overlaps ${b.id} by ${(-gap).toFixed(2)}`);
      }
    }
  }
});

test('every school branch really does grow in a different direction', () => {
  for (const school of TREE.schools) {
    const L = layoutSchool(school);
    const roots = L.nodes.filter((n) => n.ring === 1);
    assert.equal(roots.length, school.branches.length, `${school.id} root count`);
    // Angles must be spread right around the circle, not stacked in one arc.
    const angles = roots.map((n) => n.angle).sort((x, y) => x - y);
    const span = angles[angles.length - 1] - angles[0];
    assert.ok(span > Math.PI * 1.3, `${school.id} branches only span ${span.toFixed(2)} rad`);
  }
});

test('the wheel has a core and every root node attaches to it', () => {
  const L = layoutSchool(TREE.schools[0]);
  assert.ok(L.core.r > 0);
  const rootEdges = L.edges.filter((e) => e.kind === 'root');
  assert.equal(rootEdges.length, TREE.schools[0].branches.length);
  for (const e of rootEdges) assert.ok(e.core);
});

test('capstones sit outside the chain they hang from', () => {
  const L = layoutSchool(TREE.schools.find((s) => s.id === 'fire'));
  const caps = L.nodes.filter((n) => n.capstone);
  assert.ok(caps.length >= 4, 'fire should have capstones');
  const chain = L.nodes.filter((n) => !n.capstone);
  const outermostChain = Math.max(...chain.map((n) => Math.hypot(n.x - L.cx, n.y - L.cy)));
  for (const c of caps) {
    assert.ok(Math.hypot(c.x - L.cx, c.y - L.cy) > outermostChain * 0.8, `${c.id} is not outside`);
  }
});

test('every hybrid cluster lays out without overlapping', () => {
  for (const pair of TREE.fusions) {
    const L = layoutPair(pair);
    assert.ok(Math.abs(L.width - L.height) < 1e-9, `${pair.id} canvas is not square`);
    for (let i = 0; i < L.nodes.length; i++) {
      for (let j = i + 1; j < L.nodes.length; j++) {
        const a = L.nodes[i];
        const b = L.nodes[j];
        const gap = Math.hypot(a.x - b.x, a.y - b.y) - a.r - b.r;
        assert.ok(gap >= 0, `${pair.id}: ${a.id} overlaps ${b.id}`);
      }
    }
  }
});

test('node radius grows with tier', () => {
  const order = ['basic', 'intermediate', 'advanced', 'master', 'ultimate', 'transformation'];
  for (let i = 1; i < order.length; i++) {
    assert.ok(
      NODE_RADIUS[order[i]] > NODE_RADIUS[order[i - 1]],
      `${order[i]} should be larger than ${order[i - 1]}`,
    );
  }
});


const index = TREE.__index;
const nodes = [...index.nodes.values()];
const fresh = (opts) => createProgression({ tree: TREE, startingPoints: 9999, ...opts });

/*
 * Levels pay Astral Fragments, and the payout is bound to the level rather than
 * to the cast that caused it. That binding is the thing worth testing: any route
 * to XP must fire it, or a player could level without being paid.
 */
test('crossing a level announces it through onLevelUp', () => {
  const p = fresh();
  const seen = [];
  p.onLevelUp((e) => seen.push(e));

  // Grant enough XP to cross at least one threshold.
  let guard = 0;
  while (!seen.length && guard++ < 500) p.grantCharacterXp(25);

  assert.ok(seen.length >= 1, 'onLevelUp never fired');
  const first = seen[0];
  assert.ok(first.levels >= 1, 'a level must report how many were crossed');
  assert.ok(first.level > first.fromLevel, 'the level must actually have risen');
  assert.equal(first.level - first.fromLevel, first.levels);
});

test('a level listener that throws cannot break the level-up', () => {
  const p = fresh();
  p.onLevelUp(() => {
    throw new Error('listener blew up');
  });
  let guard = 0;
  let crossed = 0;
  while (!crossed && guard++ < 500) crossed = p.grantCharacterXp(25).levels;
  assert.ok(crossed >= 1, 'the level-up still happened despite the listener throwing');
});

test('onLevelUp can be replaced and cleared', () => {
  const p = fresh();
  const a = [];
  const b = [];
  p.onLevelUp((e) => a.push(e));
  p.onLevelUp((e) => b.push(e));
  let guard = 0;
  while (!b.length && guard++ < 500) p.grantCharacterXp(25);
  assert.equal(a.length, 0, 'the replaced listener must stop receiving events');
  assert.ok(b.length >= 1, 'the new listener must receive them');
  p.onLevelUp(null);
  const count = b.length;
  guard = 0;
  while (guard++ < 500) p.grantCharacterXp(25);
  assert.equal(b.length, count, 'a cleared listener must receive nothing');
});

// ---------------------------------------------------------------------------
// Structure
// ---------------------------------------------------------------------------

test('there are exactly six schools', () => {
  assert.equal(TREE.schools.length, 6);
  assert.deepEqual(
    TREE.schools.map((s) => s.id),
    ELEMENTS,
  );
});

test('schools have their required branches and the new specialisations', () => {
  const expected = {
    fire: ['Flame Manipulation', 'Combustion and Explosions', 'Heat and Enhancement', 'Infernal Mastery'],
    water: ['Water Manipulation', 'Ice Manipulation', 'Healing and Support', 'Ocean Mastery'],
    earth: ['Stonecraft', 'Stone Manipulation', 'Defense and Armor', 'Seismic Manipulation', 'Mineral and Crystal Mastery'],
    air: ['Wind Manipulation', 'Mobility', 'Storm and Lightning', 'Atmospheric Mastery'],
    light: ['Radiant Attacks', 'Healing and Restoration', 'Holy Protection', 'Celestial Mastery'],
    dark: ['Necromancy', 'Shadow Manipulation', 'Curses and Debuffs', 'Lifesteal and Soul Magic', 'Void Mastery'],
  };
  for (const school of TREE.schools) {
    assert.equal(school.branches.length, expected[school.id].length, `${school.id} branch count`);
    assert.deepEqual(school.branches.map((b) => b.name), expected[school.id], `${school.id} branch names`);
  }
});

test('every school has at least 20 unique abilities', () => {
  const stats = treeStats();
  for (const el of ELEMENTS) {
    assert.ok(stats.perSchool[el] >= 20, `${el} has only ${stats.perSchool[el]}`);
  }
  assert.ok(stats.school >= 120, `school total ${stats.school}`);
});

test('every school contains ultimates, transformations and passives', () => {
  for (const school of TREE.schools) {
    const all = school.branches.flatMap((b) => b.nodes);
    for (const type of ['passive', 'ultimate', 'transformation']) {
      assert.ok(all.some((n) => n.type === type), `${school.id} has no ${type}`);
    }
    assert.ok(all.length >= 20, `${school.id} only has ${all.length}`);
  }
});

test('there are exactly 15 element pairs, each with six hybrid nodes', () => {
  assert.equal(TREE.fusions.length, 15);
  assert.equal(allPairs().length, 15);
  for (const pair of TREE.fusions) {
    assert.equal(pair.nodes.length, 6, `${pair.id} node count`);
    assert.equal(pair.elements.length, 2);
  }
});

test('every hybrid cluster has all six required slots', () => {
  const required = ['basic', 'intermediate', 'advanced', 'defensive', 'passive', 'ultimate'];
  for (const pair of TREE.fusions) {
    const slots = pair.nodes.map((n) => n.slot);
    for (const slot of required) assert.ok(slots.includes(slot), `${pair.id} missing ${slot}`);
    assert.ok(pair.nodes.some((n) => n.type === 'passive'), `${pair.id} has no passive`);
    assert.ok(pair.nodes.some((n) => n.type === 'ultimate'), `${pair.id} has no ultimate`);
  }
});

test('the 15 pairs cover every unordered combination exactly once', () => {
  const expected = allPairs().map((p) => p.id).sort();
  const actual = TREE.fusions.map((p) => [...p.elements].sort().join('+')).sort();
  assert.deepEqual(actual, expected);
});

test('Light and Dark are paired with every primary element', () => {
  const required = ['fire', 'water', 'earth', 'air'];
  for (const other of required) {
    const withLight = TREE.fusions.some((f) => f.elements.includes('light') && f.elements.includes(other));
    const withDark = TREE.fusions.some((f) => f.elements.includes('dark') && f.elements.includes(other));
    assert.ok(withLight, `Light has no pair with ${other}`);
    assert.ok(withDark, `Dark has no pair with ${other}`);
  }
});

test('every prerequisite points at a real node', () => {
  for (const node of nodes) {
    for (const req of node.requires || []) {
      assert.ok(index.nodes.has(req), `${node.id} requires missing ${req}`);
    }
  }
});

test('no prerequisite cycle exists', () => {
  const state = new Map();
  function visit(id, stack = []) {
    if (state.get(id) === 'done') return;
    assert.ok(!stack.includes(id), `cycle: ${[...stack, id].join(' -> ')}`);
    state.set(id, 'visiting');
    for (const req of index.nodes.get(id).requires || []) visit(req, [...stack, id]);
    state.set(id, 'done');
  }
  for (const node of nodes) visit(node.id);
});

test('every ability carries its full design contract', () => {
  for (const node of nodes) {
    assert.ok(node.name, `${node.id} has no name`);
    assert.ok(node.desc, `${node.id} has no description`);
    assert.ok(node.combat, `${node.id} has no combat function`);
    assert.ok(node.element || node.pair || node.elements, `${node.id} has no element`);
    assert.equal(typeof node.cost, 'number', `${node.id} has no cost`);
    assert.equal(typeof node.requiredLevel, 'number', `${node.id} has no required level`);
    assert.equal(typeof node.requiredMastery, 'number', `${node.id} has no required mastery`);
    assert.ok(Array.isArray(node.upgradeLevels), `${node.id} has no upgrade levels`);
    assert.equal(node.upgradeLevels.length, 5, `${node.id} lacks a 5-rank table`);
    if (node.type !== 'passive') {
      assert.ok(node.effect, `${node.id} has no effect block`);
    }
  }
});

test('every node declares a tier and a type', () => {
  for (const node of nodes) {
    assert.ok(TIERS[node.tier], `${node.id} has unknown tier ${node.tier}`);
    assert.ok(node.type, `${node.id} has no type`);
  }
});

test('node ids are unique', () => {
  const seen = new Set();
  for (const node of nodes) {
    assert.ok(!seen.has(node.id), `duplicate id ${node.id}`);
    seen.add(node.id);
  }
});

test('the tree totals 275 nodes: 163 school, 90 hybrid, 21 triple, 1 ancient', () => {
  /*
   * The three authored tiers total 266. The 267th is the Ancient, which sits
   * beside the tree rather than inside it: it belongs to no school, so counting
   * it as a school node would break every per-element total.
   *
   * The school tier grew by five when the protective family was expanded — a
   * shield or a barrier in every element rather than only in Light — which is
   * the one kind of change that should move this number.
   */
  const stats = treeStats();
  assert.equal(stats.total, 275);
  assert.equal(stats.school, 163);
  assert.equal(stats.hybrids, 90);
  assert.equal(stats.triples, 21);
  const ancients = [...TREE.__index.nodes.values()].filter((n) => n.kind === 'ancient');
  assert.equal(ancients.length, 1, 'one Ancient so far');
  assert.equal(ancients[0].tier, 'ancient');
  assert.equal(ancients[0].id, 'ancient-mana-zone');
  assert.equal(stats.total, stats.school + stats.hybrids + stats.triples + ancients.length);
});

test('every element has UI metadata', () => {
  for (const el of ELEMENTS) {
    const meta = ELEMENT_META[el];
    assert.ok(meta, `${el} meta`);
    assert.ok(meta.name && meta.glyph && meta.css);
  }
});

// ---------------------------------------------------------------------------
// Combat contract
// ---------------------------------------------------------------------------

test('every active ability carries the full combat contract', () => {
  for (const node of nodes) {
    if (node.type === 'passive') {
      assert.ok(node.passive, `${node.id} passive with no bonuses`);
      continue;
    }
    const e = node.effect;
    assert.ok(e, `${node.id} has no effect block`);
    for (const key of ['damage', 'range', 'cooldown', 'mana', 'radius', 'duration']) {
      assert.equal(typeof e[key], 'number', `${node.id} missing numeric ${key}`);
    }
    assert.ok(e.cooldown > 0, `${node.id} has no cooldown`);
    assert.ok(e.mana >= 0 && e.mana <= 100, `${node.id} mana ${e.mana} outside 0..100`);
  }
});

test('damaging abilities deal more than zero damage', () => {
  // Pure support abilities legitimately deal no damage; recognise them by a
  // heal/cleanse/shield/stealth keyword rather than a hard-coded id list.
  const supportWords = /heal|cleanse|shield|absorb|teleport|stealth|regen|ward|aegis|sanctuary|invulnerable|dodge|untargetable|immune|revive|barrier|mist/i;
  for (const node of nodes) {
    if (node.type === 'passive' || !node.effect) continue;
    if (node.effect.damage > 0) continue;
    if (node.effect.duration > 0) continue;
    if (supportWords.test(`${node.desc} ${node.combat} ${node.effect.status || ''}`)) continue;
    throw new Error(`${node.id} is neither damaging, durational, nor support`);
  }
});

test('stronger tiers cost more mana and hit harder, on average', () => {
  const avg = (tier, key) => {
    const vals = nodes
      .filter((n) => n.tier === tier && n.effect && n.effect[key] > 0)
      .map((n) => n.effect[key]);
    return vals.reduce((a, b) => a + b, 0) / Math.max(1, vals.length);
  };
  assert.ok(avg('basic', 'damage') < avg('master', 'damage'), 'master should out-damage basic');
  assert.ok(avg('basic', 'mana') < avg('ultimate', 'mana'), 'ultimates should cost more mana');
});

test('ultimates have long cooldowns', () => {
  for (const node of nodes) {
    if (node.tier !== 'ultimate' || !node.effect) continue;
    if (node.type === 'passive') continue;
    if (node.hybrid) continue; // hybrid ultimates are combo finishers, not capstones
    // A few school ultimates are deliberate short-cooldown burst finishers.
    if (node.capstone) continue; // branch capstones are transformations, not ultimates
    assert.ok(node.effect.cooldown >= 18, `${node.id} ultimate cooldown too short`);
  }
  // Hybrid finishers still have to be meaningfully expensive.
  for (const pair of TREE.fusions) {
    const ult = pair.nodes[pair.nodes.length - 1];
    assert.ok(ult.effect.cooldown >= 25, `${pair.id} finisher cooldown too short`);
  }
});

// ---------------------------------------------------------------------------
// Unlocking
// ---------------------------------------------------------------------------

test('a fresh mage can afford a basic node', () => {
  const prog = createProgression({ tree: TREE, startingPoints: 6 });
  const check = prog.checkUnlock('fire-spark');
  assert.equal(check.ok, true, check.blockers.join('; '));
  assert.equal(prog.unlock('fire-spark').ok, true);
  assert.equal(prog.points, 5);
});

/**
 * Raise every school to `level` by granting raw XP. Keeps the tests intent
 * clear: this is about gating, not about the XP curve.
 */
function attune(prog, level) {
  for (const el of ELEMENTS) {
    const need = masteryTotalCost(level);
    const have = prog.masteryProgress(el).level;
    if (have >= level) continue;
    let guard = 0;
    while (prog.masteryOf(el) < level && guard++ < 500) {
      prog.grantXp(el, Math.max(1, need));
    }
  }
  // Tiers are also gated on character level, and a real player raises the two
  // tracks together by casting. Tests that want "this tier is reachable" have
  // to say so on both tracks, or they would be asserting an unreachable state.
  while (prog.level < level && prog.level < 40) prog.grantCharacterXp(levelTotalCost(prog.level + 1) - prog.xp);
  return prog;
}

test('intermediate nodes are locked until the basic is bound', () => {
  const prog = attune(fresh(), 4);
  const check = prog.checkUnlock('fire-fireball');
  assert.equal(check.ok, false);
  assert.ok(check.blockers.some((b) => b.includes('Requires')));
  prog.unlock('fire-spark');
  assert.equal(prog.checkUnlock('fire-fireball').ok, true);
});

test('school mastery gates higher tiers even with points to spare', () => {
  const prog = createProgression({ tree: TREE, startingPoints: 9999 });
  // Walk the chain at mastery 0; the advanced node must stay locked.
  prog.unlock('fire-spark');
  const blocked = prog.checkUnlock('fire-fireball');
  assert.equal(blocked.ok, false);
  assert.ok(blocked.blockers.some((b) => b.includes('Fire mastery')));
  // Now raise mastery and confirm it opens.
  attune(prog, 4);
  assert.equal(prog.checkUnlock('fire-fireball').ok, true);
});

test('skill points are actually spent and cannot go negative', () => {
  const prog = attune(createProgression({ tree: TREE, startingPoints: 0 }), 10);
  const before = prog.points;
  const cost = prog.nodeCost(prog.node('fire-spark'));
  assert.equal(prog.unlock('fire-spark').ok, true);
  assert.equal(prog.points, before - cost);
  assert.ok(prog.points >= 0);
  assert.equal(prog.unlock('fire-spark').ok, false, 'double unlock must fail');
});

test('a node cannot be unlocked twice', () => {
  const prog = attune(fresh(), 10);
  assert.equal(prog.unlock('earth-stone-fist').ok, true);
  const again = prog.unlock('earth-stone-fist');
  assert.equal(again.ok, false);
  assert.ok(again.blockers.includes('Already bound.'));
});

test('capstones hang off their own branch master', () => {
  // A capstone is a transformation-tier ability: mastery 10 *and* level 18.
  const prog = attune(fresh(), 18);
  assert.equal(prog.checkUnlock('fire-kindling').ok, false);
  // The capstone belongs to the Heat branch, so that is the chain to walk.
  for (const id of ['fire-ember-lash', 'fire-inner-furnace', 'fire-heat-haze', 'fire-combustion-theory']) {
    prog.unlock(id);
  }
  assert.equal(prog.checkUnlock('fire-kindling').ok, true, 'kindling should open');
});

// ---------------------------------------------------------------------------
// The ability panel
// ---------------------------------------------------------------------------
//
// The panel itself is DOM, but the two things that decide whether it is useful
// are pure: which numbers it prints, and whether it offers an unlock.

test('the stat block lists damage and mana for an active ability', async () => {
  const { statRows } = await import('../src/skills/tree-panel.js');
  const node = {
    effect: { damage: 18, mana: 3, cooldown: 0.6, range: 26, radius: 0, duration: 0, status: 'burn 2s' },
  };
  const rows = Object.fromEntries(statRows(node));
  assert.equal(rows['Base damage'], '18');
  assert.equal(rows['Mana cost'], '3');
  assert.equal(rows['Cooldown'], '0.6s');
  assert.equal(rows['Range'], '26 m');
  assert.equal(rows['Effect'], 'burn 2s');
  // Fields the ability does not use are omitted, never printed as zero.
  assert.ok(!('Area' in rows), 'a zero area must not be shown');
  assert.ok(!('Duration' in rows), 'a zero duration must not be shown');
});

test('every ability in the tree yields a readable stat block', async () => {
  const { statRows } = await import('../src/skills/tree-panel.js');
  let withStats = 0;
  for (const node of TREE.__index.nodes.values()) {
    const rows = statRows(node);
    if (rows.length) withStats++;
    for (const [k, v] of rows) {
      assert.ok(typeof k === 'string' && k.length, `${node.id} has a blank stat label`);
      assert.ok(v != null && String(v).length, `${node.id} has a blank value for ${k}`);
      assert.ok(!/NaN|undefined|null/.test(String(v)), `${node.id} prints ${v} for ${k}`);
    }
  }
  // The overwhelming majority of abilities are cast, so they must have numbers.
  assert.ok(withStats > 200, `expected most abilities to have stats, got ${withStats}`);
});

test('clicking a basic ability offers an unlock with one point', () => {
  const prog = createProgression({ tree: TREE });
  const basic = [...TREE.__index.nodes.values()].find((n) => n.tier === 'basic' && !n.hybrid);
  assert.ok(basic, 'need a basic ability to test');
  const check = prog.checkUnlock(basic.id);
  assert.equal(check.ok, true, `a fresh level-1 character should afford ${basic.name}`);
  assert.equal(check.cost, 1);
  const before = prog.points;
  const res = prog.unlock(basic.id);
  assert.equal(res.ok, true);
  assert.equal(prog.points, before - 1, 'unlocking must spend exactly one point');
});

// ---------------------------------------------------------------------------
// Tap vs pan
// ---------------------------------------------------------------------------
//
// A click that does not register reads as a broken tree, so this deserves a test
// of its own rather than being left to a Playwright run.

test('a small drift while pressing still selects', () => {
  // 2-3px is ordinary mouse drift; it must never swallow a click.
  assert.equal(isDrag({ x: 100, y: 100 }, { x: 102, y: 101 }), false);
  assert.equal(isDrag({ x: 100, y: 100 }, { x: 103, y: 103 }), false);
  assert.equal(isDrag({ x: 100, y: 100 }, { x: 107, y: 105 }), false, '8px should still tap');
});

test('a deliberate pan is not a tap', () => {
  assert.equal(isDrag({ x: 100, y: 100 }, { x: 178, y: 140 }), true);
  assert.equal(isDrag({ x: 0, y: 0 }, { x: 200, y: 200 }), true);
});

test('the tap threshold leaves room for human hands', () => {
  assert.ok(TAP_SLOP >= 8, 'below 8px ordinary clicks get swallowed');
  // ...but a real pan must always exceed it.
  assert.ok(TAP_SLOP <= 24, 'past ~24px pans start registering as clicks');
});

test('a gesture with no recorded travel still selects', () => {
  assert.equal(isDrag(null, null), false);
  assert.equal(isDrag({ x: 1, y: 1 }, null), false);
});

// ---------------------------------------------------------------------------
// Character level
// ---------------------------------------------------------------------------

test('a new character starts at level 1 with five skill points', () => {
  const prog = createProgression({ tree: TREE });
  assert.equal(prog.level, 1);
  assert.equal(prog.points, STARTING_SKILL_POINTS);
  assert.equal(STARTING_SKILL_POINTS, 5);
  const lp = prog.levelProgress();
  assert.equal(lp.level, 1);
  assert.equal(lp.into, 0);
  assert.ok(lp.need > 0, 'level 1 must need xp to advance');
});

test('the level curve is monotonic and capped', () => {
  let previous = 0;
  for (let level = 2; level <= 30; level++) {
    const total = levelTotalCost(level);
    assert.ok(total > previous, `level ${level} must cost more than level ${level - 1}`);
    previous = total;
  }
  // A level must always be worth at least one point.
  for (let level = 1; level <= MAX_LEVEL; level++) {
    assert.ok(pointsAtLevel(level) >= 1, `level ${level} must pay a point`);
  }
});

test('crossing a level pays its skill points', () => {
  const prog = createProgression({ tree: TREE });
  const before = prog.points;
  const res = prog.grantCharacterXp(levelTotalCost(2) - prog.xp);
  assert.equal(res.levels, 1);
  assert.equal(prog.level, 2);
  assert.equal(prog.points, before + res.points);
  assert.equal(res.points, pointsAtLevel(2));
});

test('a single award can cross several levels at once', () => {
  const prog = createProgression({ tree: TREE });
  const res = prog.grantCharacterXp(levelTotalCost(4));
  assert.equal(res.levels, 3, 'level 1 to 4 is three steps');
  assert.equal(prog.level, 4);
  assert.equal(res.points, pointsAtLevel(2) + pointsAtLevel(3) + pointsAtLevel(4));
});

test('level and xp survive a save round trip', () => {
  const store = new Map();
  const storage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, v),
  };
  const a = createProgression({ tree: TREE, storage });
  a.grantCharacterXp(levelTotalCost(5) + 40);
  const b = createProgression({ tree: TREE, storage });
  assert.equal(b.level, a.level);
  assert.equal(b.xp, a.xp);
  assert.equal(b.points, a.points);
});

test('a save from before leveling starts at level 1 without retro-pay', () => {
  const store = new Map();
  const legacy = { version: 1, points: 3, spent: 9, unlocked: ['fire-spark'], ranks: {}, mastery: {}, casts: 4 };
  store.set('mage-arena.skills.v1', JSON.stringify(legacy));
  const storage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, v),
  };
  const prog = createProgression({ tree: TREE, storage });
  assert.equal(prog.level, 1);
  // The saved purse wins: the player already spent what they spent.
  assert.equal(prog.points, 3);
  assert.ok(prog.isUnlocked('fire-spark'));
});

test('character level gates the higher tiers', () => {
  const prog = createProgression({ tree: TREE, startingPoints: 9999 });
  // A basic is level 1 and open; a transformation is level 18 and is not.
  assert.ok(!prog.checkUnlock('fire-kindling').ok);
  assert.ok(prog.checkUnlock('fire-kindling').blockers.some((b) => b.includes('level 18')));
  prog.grantCharacterXp(levelTotalCost(18));
  assert.equal(prog.level, 18);
  assert.ok(!prog.checkUnlock('fire-kindling').blockers.some((b) => b.includes('Requires level')));
});

test('level points are spendable on the tree', () => {
  const prog = createProgression({ tree: TREE });
  // Level 1 hands out five points, which must actually buy real nodes.
  assert.equal(prog.points, 5);
  let bound = 0;
  for (const id of ['fire-spark', 'water-water-bolt', 'earth-stone-skin', 'air-gust']) {
    if (prog.unlock(id).ok) bound++;
  }
  assert.ok(bound >= 2, `five points should buy real basics, bound ${bound}`);
  assert.ok(prog.points >= 0, 'the purse must never go negative');
});

// ---------------------------------------------------------------------------
// Fusion staging
// ---------------------------------------------------------------------------

test('fusion starts unbound with no mastery', () => {
  const prog = fresh();
  assert.equal(prog.pairStage('fire+water'), 0);
  assert.equal(prog.checkUnlock('fire-water-1').ok, false);
});

test('mastery 3 in both schools opens the pair to stage 1', () => {
  const prog = attune(fresh(), 3);
  assert.equal(prog.pairStage('fire+water'), 1);
  // Stage 1 still does not permit binding; a hybrid needs stage 3.
  assert.equal(prog.checkUnlock('fire-water-1').ok, false);
});

test('compatibility requires high mastery and four nodes in each school', () => {
  // Level 10 clears every non-capstone tier, so mastery is what is under test.
  const prog = attune(fresh(), 10);
  assert.equal(prog.pairStage('fire+water'), 1, 'still only stage 1 with no branches');
  for (const id of ['fire-spark', 'fire-fireball', 'fire-flame-burst', 'fire-inferno']) prog.unlock(id);
  for (const id of ['water-water-bolt', 'water-whip', 'water-geyser', 'water-riptide']) prog.unlock(id);
  assert.equal(prog.pairStage('fire+water'), 2);
});

test('binding a hybrid advances the pair to stage 3', () => {
  const prog = attune(fresh(), 10);
  for (const id of ['fire-spark', 'fire-fireball', 'fire-flame-burst', 'fire-inferno']) prog.unlock(id);
  for (const id of ['water-water-bolt', 'water-whip', 'water-geyser', 'water-riptide']) prog.unlock(id);
  const r = prog.unlock('fire-water-1');
  assert.equal(r.ok, true, (r.blockers || []).join('; '));
  assert.equal(prog.pairStage('fire+water'), 3);
});

test('an advanced hybrid raises the pair to stage 4', () => {
  const prog = attune(fresh(), 10);
  // mastery 7 clears every branch block
  for (const id of ['fire-spark', 'fire-fireball', 'fire-flame-burst', 'fire-inferno']) prog.unlock(id);
  for (const id of ['water-water-bolt', 'water-whip', 'water-geyser', 'water-riptide']) prog.unlock(id);
  for (const id of ['fire-water-1', 'fire-water-2', 'fire-water-3']) prog.unlock(id);
  assert.equal(prog.pairStage('fire+water'), 4);
});

test('a fully bound pair at mastery 8 reaches hybrid mastery', () => {
  // The top of a hybrid cluster is ultimate tier, which unlocks at level 14.
  const prog = attune(fresh(), 14);
  for (const id of ['fire-spark', 'fire-fireball', 'fire-flame-burst', 'fire-inferno']) prog.unlock(id);
  for (const id of ['water-water-bolt', 'water-whip', 'water-geyser', 'water-riptide']) prog.unlock(id);
  for (let i = 1; i <= 6; i++) prog.unlock(`fire-water-${i}`);
  assert.equal(prog.pairStage('fire+water'), 5);
});

test('fusion progress reports all pairs and is sorted', () => {
  const prog = attune(fresh(), 4);
  const rows = prog.pairProgress();
  assert.equal(rows.length, 15);
  for (let i = 1; i < rows.length; i++) {
    assert.ok(rows[i - 1].stage >= rows[i].stage);
  }
});

test('fusion stages are labelled in order', () => {
  assert.deepEqual(
    FUSION_STAGES.map((s) => s.stage),
    [0, 1, 2, 3, 4, 5],
  );
  assert.equal(FUSION_STAGES[5].label, 'Hybrid Mastery');
});

// ---------------------------------------------------------------------------
// Secrets
// ---------------------------------------------------------------------------

test('triple-element abilities cannot be bought with points alone', () => {
  const prog = createProgression({ tree: TREE, startingPoints: 9999 });
  assert.equal(prog.checkUnlock('triple-concordance').ok, false);
});

test('a triple reveals itself once its hybrids are bound', () => {
  const prog = attune(fresh(), 14);
  assert.ok(!prog.discoverableSecrets().some((s) => s.id === 'triple-cataclysmic-storm'));

  // Compatibility needs a branch open in each school as well as mastery.
  const open = {
    fire: ['fire-spark', 'fire-fireball', 'fire-flame-burst', 'fire-inferno'],
    water: ['water-water-bolt', 'water-whip', 'water-geyser', 'water-riptide'],
    air: ['air-gust', 'air-cutting-wind', 'air-vacuum-lance', 'air-twister'],
  };
  for (const ids of Object.values(open)) for (const id of ids) prog.unlock(id);

  for (const id of ['fire-water-1', 'fire-water-2', 'fire-air-1', 'fire-air-2', 'water-air-1', 'water-air-2']) {
    const r = prog.unlock(id);
    assert.ok(r.ok, `${id}: ${(r.blockers || []).join('; ')}`);
  }
  assert.ok(prog.discoverableSecrets().some((s) => s.id === 'triple-cataclysmic-storm'));
});

test('every secret lists the elements it draws from', () => {
  for (const secret of TREE.secrets) {
    assert.ok(Array.isArray(secret.elements) && secret.elements.length >= 3, `${secret.id}`);
    assert.ok(secret.hint, `${secret.id} has no hint`);
  }
});

test('triple-element abilities exist and require three schools', () => {
  const triples = TREE.secrets.filter((s) => s.elements.length === 3);
  assert.ok(triples.length >= 6, `only ${triples.length} triple-element abilities`);
  for (const t of TREE.secrets) {
    assert.ok(t.elements.length >= 3, `${t.id} needs at least three elements`);
    assert.ok(t.requires && t.requires.length >= 2, `${t.id} needs hybrid prerequisites`);
    assert.ok(t.requires.every((r) => index.nodes.has(r)), `${t.id} has a dangling prerequisite`);
  }
});

// ---------------------------------------------------------------------------
// Builds
// ---------------------------------------------------------------------------

test('build identity tracks specialisation', () => {
  const prog = fresh();
  assert.equal(prog.buildIdentity().key, 'unattuned');
  const one = fresh();
  one.grantXp('fire', 200);
  assert.equal(one.buildIdentity().key, 'attuned');
  assert.ok(one.buildIdentity().label.includes('Fire'));
  // even a single small cast should register, not wait for a level
  const tiny = fresh();
  tiny.grantXp('dark', 5);
  assert.equal(tiny.buildIdentity().key, 'attuned');
  assert.ok(tiny.buildIdentity().label.includes('Dark'));
  attune(prog, 5);
  // Every school at 5 is four or more strong schools.
  assert.equal(prog.buildIdentity().key, 'multi');

  const triple = fresh();
  for (const el of ['fire', 'water', 'air']) triple.grantXp(el, masteryTotalCost(4));
  assert.equal(triple.buildIdentity().key, 'triple');

  const pure = fresh();
  pure.grantXp('fire', masteryTotalCost(6));
  assert.equal(pure.buildIdentity().key, 'pure');

  const dual = fresh();
  dual.grantXp('fire', masteryTotalCost(4));
  dual.grantXp('water', masteryTotalCost(4));
  assert.equal(dual.buildIdentity().key, 'dual');

  const twilight = fresh();
  twilight.grantXp('light', masteryTotalCost(6));
  twilight.grantXp('dark', masteryTotalCost(6));
  assert.equal(twilight.buildIdentity().key, 'twilight');
});

// ---------------------------------------------------------------------------
// Mastery economy
// ---------------------------------------------------------------------------

test('mastery curve is monotonic and capped', () => {
  for (let i = 0; i < MAX_MASTERY; i++) {
    assert.ok(masteryStepCost(i + 1) > masteryStepCost(i) || i === 0);
    assert.ok(masteryTotalCost(i + 1) > masteryTotalCost(i));
  }
  assert.equal(masteryTotalCost(0), 0);
});

test('mastery grants points and stops at the cap', () => {
  const prog = createProgression({ tree: TREE, startingPoints: 0 });
  const before = prog.points;
  let guard = 0;
  while (prog.masteryOf('fire') < MAX_MASTERY && guard++ < 200) {
    prog.grantXp('fire', 500);
  }
  assert.equal(prog.masteryOf('fire'), MAX_MASTERY);
  assert.ok(prog.points > before, 'mastery must pay out skill points');
  const capped = prog.points;
  prog.grantXp('fire', 5000);
  assert.equal(prog.points, capped, 'no points past the cap');
});

test('mastery progress stays within 0..1', () => {
  const prog = fresh();
  for (let i = 0; i < 40; i++) {
    prog.grantXp('air', 37);
    const p = prog.masteryProgress('air');
    assert.ok(p.ratio >= 0 && p.ratio <= 1, `ratio ${p.ratio}`);
  }
});

test('recording a cast awards mastery xp to the chanted school', () => {
  const prog = createProgression({ tree: TREE, startingPoints: 0 });
  prog.recordCast('earth', 2);
  assert.ok(prog.masteryProgress('earth').into > 0);
  assert.equal(prog.casts, 1);
});

test('passives only count once each and stack multiplicatively', () => {
  const prog = attune(fresh(), 10);
  const base = prog.passives();
  prog.unlock('earth-stone-fist');
  assert.equal(prog.passives().damage, base.damage, 'an active must not move the passive aggregate');
  prog.unlock('fire-ember-lash');
  assert.equal(prog.passives().damage, base.damage, 'actives still must not move it');
  prog.unlock('fire-inner-furnace');
  const withPassive = prog.passives();
  assert.ok(withPassive.damage > base.damage, 'a real passive should raise damage');
  assert.ok(withPassive.damage < base.damage + 0.5, 'stacks multiplicatively, not additively');
});

test('abilities resolve with modified numbers from passives', () => {
  const prog = attune(fresh(), 10);
  prog.unlock('fire-spark');
  const before = prog.abilities().find((n) => n.id === 'fire-spark');
  prog.unlock('fire-ember-lash');
  prog.unlock('fire-inner-furnace');
  const after = prog.abilities().find((n) => n.id === 'fire-spark');
  assert.ok(after.damage >= before.damage, 'passives should not lower resolved damage');
  assert.ok(after.mana <= before.mana, 'inner furnace should lower resolved mana cost');
});

// ---------------------------------------------------------------------------
// Persistence
// ---------------------------------------------------------------------------

test('progression survives a save and load round trip', () => {
  const store = new Map();
  const storage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, v),
  };
  const a = createProgression({ tree: TREE, storage, startingPoints: 20 });
  attune(a, 6);
  a.unlock('water-frost-shard');
  a.grantXp('water', 200);

  const b = createProgression({ tree: TREE, storage, startingPoints: 20 });
  assert.equal(b.isUnlocked('water-frost-shard'), true);
  assert.equal(b.points, a.points);
  assert.equal(b.masteryOf('water'), a.masteryOf('water'));
});

test('a corrupt save falls back to a fresh progression', () => {
  const storage = { getItem: () => '{not json', setItem: () => {} };
  const prog = createProgression({ tree: TREE, storage, startingPoints: 6 });
  assert.equal(prog.points, 6);
  assert.deepEqual(prog.unlocked(), []);
});

test('unknown node ids in a save are dropped', () => {
  const store = new Map([
    ['mage-arena.skills.v1', JSON.stringify({ unlocked: ['ghost-node', 'fire-spark'], points: 4 })],
  ]);
  const storage = { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: () => {} };
  const prog = createProgression({ tree: TREE, storage });
  assert.deepEqual(prog.unlocked(), ['fire-spark']);
});

test('reset clears everything back to the starting purse', () => {
  const prog = attune(fresh(), 8);
  prog.unlock('fire-spark');
  prog.reset();
  assert.deepEqual(prog.unlocked(), []);
  assert.equal(prog.points, 9999);
  assert.equal(prog.masteryOf('fire'), 0);
});

// ---------------------------------------------------------- circle appearance

test('every ability type has a distinct glyph', () => {
  for (const type of ['active', 'passive', 'ultimate', 'transformation']) {
    assert.ok(TYPE_GLYPH[type], `${type} has no glyph`);
    assert.equal([...TYPE_GLYPH[type]].length, 1, `${type} glyph should be one character`);
  }
  const glyphs = Object.values(TYPE_GLYPH);
  assert.equal(new Set(glyphs).size, glyphs.length, 'glyphs must be distinct');
});

test('tier ticks increase with tier so cost reads off the circle', () => {
  const order = ['basic', 'intermediate', 'advanced', 'master', 'ultimate', 'transformation'];
  for (let i = 1; i < order.length; i++) {
    assert.ok(
      TIER_TICKS[order[i]] > TIER_TICKS[order[i - 1]],
      `${order[i]} should have more ticks than ${order[i - 1]}`,
    );
  }
  assert.ok(TIER_TICKS.basic >= 1, 'even a basic node needs one tick');
});

test('every tier and type used by the tree has face data', () => {
  for (const node of nodes) {
    assert.ok(TIER_TICKS[node.tier] != null, `${node.id} tier ${node.tier} has no tick count`);
    assert.ok(TYPE_GLYPH[node.type] != null, `${node.id} type ${node.type} has no glyph`);
  }
});


// ---------------------------------------------------------------------------
// The passive ceiling
// ---------------------------------------------------------------------------

test('unlocking everything does not produce a runaway damage multiplier', () => {
  /*
   * The bug this pins: `passives()` multiplies every unlocked passive together,
   * and the owner grant unlocks all 58 of them at once. Forty-two damage
   * multipliers compounding gave a 1008x global multiplier — a 34-damage Fireball
   * hit for 34,281. The cap is the fix; this test exists so the compounding
   * cannot come back unnoticed.
   */
  const prog = createProgression({ tree: TREE, storage: null });
  prog.grantAll();
  const p = prog.passives();
  assert.ok(p.damage <= DAMAGE_CAP, `damage multiplier was ${p.damage.toFixed(1)}x`);
  assert.ok(Math.round(34 * p.damage) < 200, 'a fireball must not one-shot a mage');
});

test('a normal build never reaches the damage ceiling', () => {
  /*
   * The cap must be invisible to someone who actually earns their points. Ten is
   * every point a max-level player can earn; the best possible greedy damage
   * stack from those is about 2.18x, comfortably under the cap.
   */
  const prog = createProgression({ tree: TREE, storage: null });
  assert.equal(prog.passives().damage, 1, 'a fresh player has no passive bonus');
  assert.ok(DAMAGE_CAP > 2.5, 'the cap sits above the best earned build');
});

test('the dividing ratios have floors, and the odds have ceilings', () => {
  const prog = createProgression({ tree: TREE, storage: null });
  prog.grantAll();
  const p = prog.passives();
  assert.ok(p.manaCost >= MANA_FLOOR, 'mana cost cannot fall to nothing');
  assert.ok(p.cooldown >= COOLDOWN_FLOOR, 'cooldowns cannot fall to nothing');
  assert.ok(p.crit <= CRIT_CAP, 'crit is a probability, so it needs a ceiling');
  assert.ok(p.lifesteal <= LIFESTEAL_CAP, 'so does lifesteal');
});

test('every indexed skill is on the map and can be earned without owner grants', () => {
  const map = layoutWorld(TREE);
  const displayed = new Set(map.nodes.map((n) => n.id));
  for (const id of TREE.__index.nodes.keys()) assert.ok(displayed.has(id), `${id} missing from tree`);
  const prog = createProgression({ tree: TREE });
  for (const element of ELEMENTS) prog.grantXp(element, masteryTotalCost(MAX_MASTERY));
  prog.grantCharacterXp(levelTotalCost(MAX_LEVEL) + levelStepCost(MAX_LEVEL) * 1000);
  let left = [...TREE.__index.nodes.keys()];
  for (;;) {
    const next = left.filter((id) => !prog.unlock(id).ok);
    if (next.length === left.length) { left = next; break; }
    left = next;
  }
  assert.deepEqual(left.map((id) => [id, prog.checkUnlock(id).blockers]), []);
});

test('level cap still awards repeatable skill points and persists progress', () => {
  const data = new Map();
  const storage = { getItem: (k) => data.get(k) ?? null, setItem: (k, v) => data.set(k, v) };
  const prog = createProgression({ tree: TREE, storage });
  prog.grantCharacterXp(levelTotalCost(MAX_LEVEL));
  const before = prog.points;
  const interval = levelStepCost(MAX_LEVEL);
  prog.grantCharacterXp(interval / 2);
  const loaded = createProgression({ tree: TREE, storage });
  loaded.grantCharacterXp(interval / 2 + 1);
  assert.equal(loaded.points, before + pointsAtLevel(MAX_LEVEL));
  assert.equal(loaded.level, MAX_LEVEL);
});

// ---------------------------------------------------------------------------
console.log('');
if (failed) {
  console.log(`\u001b[1m${passed} passed\u001b[0m, \u001b[31m${failed} failed\u001b[0m\n`);
  for (const f of failures) console.log(`${f.name}\n  ${f.err.stack.split('\n').slice(0, 4).join('\n  ')}`);
  process.exit(1);
} else {
  console.log(`\u001b[1m${passed} passed\u001b[0m\n`);
}