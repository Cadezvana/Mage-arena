/**
 * MAGE ARENA — skill tree assembly.
 *
 * Takes the authored content in ./data and derives everything structural:
 * prerequisite chains, required mastery, required level, skill point cost and
 * a rank-by-rank upgrade table. Nothing structural is hand-typed, so the graph
 * can never contain a dangling link or a cycle.
 *
 * Tier ladder (shared by schools, hybrids and triples):
 *   basic        cost 1   mastery 0   level 1
 *   intermediate cost 2   mastery 2   level 3
 *   advanced     cost 3   mastery 4   level 6
 *   master       cost 4   mastery 6   level 10
 *   ultimate     cost 5   mastery 8   level 14
 *   transformation cost 6 mastery 9   level 18
 */
import { ELEMENTS, ELEMENT_META, indexTree, TIERS } from './engine.js';
import fire from './data/fire.js';
import water from './data/water.js';
import earth from './data/earth.js';
import air from './data/air.js';
import light from './data/light.js';
import dark from './data/dark.js';
import FUSION_DATA from './data/fusions.js';
import TRIPLE_DATA from './data/triples.js';
import ANCIENT_DATA from './data/ancients.js';

// ---------------------------------------------------------------------------
// Tier metadata
// ---------------------------------------------------------------------------

/** Position inside a branch (0..3) maps onto the four school tiers. */
const BRANCH_TIERS = ['basic', 'intermediate', 'advanced', 'master'];

/** Hybrid slot order matches the authored order inside data/fusions.js. */
const HYBRID_TIERS = ['basic', 'intermediate', 'advanced', 'master', 'ultimate', 'ultimate'];
const HYBRID_SLOTS = ['basic', 'intermediate', 'advanced', 'defensive', 'passive', 'ultimate'];

export function requiredLevelFor(tier) {
  return TIERS[tier] ? TIERS[tier].level : 1;
}
export function requiredMasteryFor(tier) {
  return TIERS[tier] ? TIERS[tier].mastery : 0;
}

// ---------------------------------------------------------------------------
// Upgrade tables
// ---------------------------------------------------------------------------

/**
 * Every ability ranks 1 → 5. Ranks are authored per ability where the content
 * says something specific, and generated where it does not, so no entry can be
 * missing its progression.
 */
function upgradeTable(node) {
  const authored = node.upgrades || {};
  const rows = [];
  for (let rank = 1; rank <= 5; rank++) {
    if (rank === 1) {
      rows.push({ rank: 1, cost: 0, effect: 'Base values as listed.' });
      continue;
    }
    const text =
      authored[rank] ||
      (() => {
        // Generic but honest: scale what the ability actually uses.
        const parts = [];
        const e = node.effect || {};
        if (e.damage > 0) parts.push(`damage +${(rank - 1) * 15}%`);
        if (e.radius > 0) parts.push(`area +${(rank - 1) * 8}%`);
        if (e.duration > 0) parts.push(`duration +${(rank - 1) * 10}%`);
        if (e.cooldown > 0) parts.push(`cooldown −${(rank - 1) * 5}%`);
        if (node.passive) parts.push('passive potency +10%');
        return parts.length ? `Improves: ${parts.join(', ')}.` : 'Improves damage and area.';
      })();
    rows.push({ rank, cost: rank, effect: text });
  }
  return rows;
}

// ---------------------------------------------------------------------------
// School assembly
// ---------------------------------------------------------------------------

function buildSchool(content) {
  const meta = ELEMENT_META[content.id];
  const branches = content.branches.map((branch) => {
    // The branch path is the first four nodes; anything after that is a
    // capstone that hangs off the branch's master rather than chaining past it.
    const chain = branch.nodes.slice(0, 4);
    const capstones = branch.nodes.slice(4);
    const nodes = chain.map((node, i) => {
      const tier = BRANCH_TIERS[Math.min(i, 3)];
      const withTier = {
        ...node,
        tier,
        schoolBranch: branch.id,
        schoolBranchName: branch.name,
        capstone: false,
      };
      if (i > 0) withTier.requires = [...(node.requires || []), chain[i - 1].id];
      return withTier;
    });
    for (const node of capstones) {
      nodes.push({
        ...node,
        tier: node.type === 'transformation' ? 'transformation' : 'ultimate',
        schoolBranch: branch.id,
        schoolBranchName: branch.name,
        capstone: true,
        requires: [...(node.requires || []), chain[chain.length - 1].id],
      });
    }
    return { ...branch, nodes };
  });

  return {
    id: content.id,
    name: meta.name,
    epithet: content.epithet || meta.epithet,
    glyph: meta.glyph,
    blurb: content.blurb || meta.blurb,
    css: meta.css,
    glow: meta.glow,
    core: meta.core,
    branches,
    // Every school already contains ultimates and transformations inside its
    // branches, so `capstones` is kept for API compatibility and stays empty.
    capstones: [],
  };
}

const SCHOOLS = [fire, water, earth, air, light, dark].map(buildSchool);

if (SCHOOLS.length !== ELEMENTS.length) {
  throw new Error(`skill tree: expected ${ELEMENTS.length} schools, got ${SCHOOLS.length}`);
}

// ---------------------------------------------------------------------------
// Hybrid assembly
// ---------------------------------------------------------------------------

const FUSIONS = FUSION_DATA.map((pair) => {
  const prefix = pair.id.replace('+', '-');
  const nodes = pair.nodes.map((node, i) => ({
    ...node,
    tier: HYBRID_TIERS[i],
    slot: HYBRID_SLOTS[i],
    pair: pair.id,
    hybrid: true,
    requiresPairStage: i === 0 ? 2 : i <= 2 ? 3 : 4,
  }));
  return {
    id: pair.id,
    name: pair.name,
    elements: pair.elements,
    blurb: pair.blurb,
    css: ELEMENT_META[pair.elements[0]].css,
    secondary: ELEMENT_META[pair.elements[1]].css,
    nodes,
    prefix,
  };
});

// ---------------------------------------------------------------------------
// Triple assembly
// ---------------------------------------------------------------------------

function normaliseRequires(list) {
  return (list || []).map((r) => r.replace(/\+(\d+)$/, '-$1').replace(/\+/g, '-'));
}

const SECRETS = TRIPLE_DATA.map((entry) => {
  const node = entry.node;
  const requiredMastery = entry.elements.length > 3 ? 8 : 7;
  return {
    ...node,
    id: entry.id,
    name: entry.name,
    elements: entry.elements,
    blurb: entry.blurb,
    hint: entry.hint,
    tier: node.type === 'transformation' ? 'transformation' : 'ultimate',
    requires: normaliseRequires(entry.requires),
    requiredMastery,
    secret: true,
    condition: (state, { masteryOf, isUnlocked }) =>
      entry.elements.every((el) => masteryOf(el) >= requiredMastery) &&
      normaliseRequires(entry.requires).every((id) => isUnlocked(id)),
  };
});

// ---------------------------------------------------------------------------
// Derived fields (level, mastery, cost, upgrades, prerequisites list)
// ---------------------------------------------------------------------------

function finish(node) {
  const tier = node.tier || 'basic';
  // Hybrids sit one point above their base tier; secrets cost the top end.
  const baseCost = TIERS[tier] ? TIERS[tier].cost : 1;
  const cost = node.secret ? 8 : node.hybrid ? baseCost + 1 : baseCost;

  return {
    ...node,
    cost,
    requiredLevel: requiredLevelFor(tier) + (node.secret ? 4 : 0),
    // Author-supplied mastery (triples) wins over the tier default.
    requiredMastery: node.requiredMastery ?? requiredMasteryFor(tier),
    upgradeLevels: upgradeTable(node),
    hybridCompatibility: node.hybrid
      ? node.pair
      : node.secret
        ? node.elements.map((e) => ELEMENT_META[e].name).join(' + ')
        : null,
  };
}

// ---------------------------------------------------------------------------
// Ancient assembly
// ---------------------------------------------------------------------------

/*
 * Ancients live beside the tree rather than inside a school.
 *
 * They are keyed to elements by the *chant*, not by the branch they hang off, so
 * putting one under a school would say it belonged to that school — which is the
 * one thing it does not do. `elements: []` is the honest value: no element owns
 * it yet, and `zoneShape` fills them in when it is cast.
 */
const ANCIENTS = (ANCIENT_DATA.nodes || []).map((node) => finish({
  ...node,
  kind: 'ancient',
  ancient: true,
  tier: 'ancient',
  elements: node.elements || [],
  requires: [],
  requiredMastery: requiredMasteryFor('ancient'),
}));

export const TREE = {
  schools: SCHOOLS.map((s) => ({
    ...s,
    branches: s.branches.map((b) => ({ ...b, nodes: b.nodes.map(finish) })),
  })),
  fusions: FUSIONS.map((p) => ({
    ...p,
    nodes: p.nodes.map((n) => ({ ...finish(n), tier: n.tier })),
  })),
  secrets: SECRETS.map((s) => finish(s)),
  ancients: ANCIENTS,
};

TREE.__index = indexTree(TREE);

// ---------------------------------------------------------------------------
// Stats
// ---------------------------------------------------------------------------

export function treeStats() {
  const index = TREE.__index;
  const perSchool = {};
  for (const el of ELEMENTS) perSchool[el] = 0;
  let school = 0;
  let hybrids = 0;
  let triples = 0;
  let schoolActives = 0;
  let schoolPassives = 0;

  for (const node of index.nodes.values()) {
    if (node.kind === 'node' || node.kind === 'capstone') {
      school++;
      if (node.element in perSchool) perSchool[node.element]++;
      if (node.type === 'passive') schoolPassives++;
      else schoolActives++;
    } else if (node.kind === 'fusion') hybrids++;
    else if (node.kind === 'secret') triples++;
  }

  const perPair = {};
  for (const p of TREE.fusions) perPair[p.id] = p.nodes.length;

  return {
    total: index.nodes.size,
    school,
    perSchool,
    schoolActives,
    schoolPassives,
    hybrids,
    triples,
    perPair,
    pairs: TREE.fusions.length,
    triples_count: TREE.secrets.length,
  };
}

// ---------------------------------------------------------------------------
// Progression map exports (used by the design document generator)
// ---------------------------------------------------------------------------

/** Full prerequisite chain for one branch, root first. */
export function branchChain(schoolId, branchId) {
  const school = TREE.schools.find((s) => s.id === schoolId);
  if (!school) return [];
  const branch = school.branches.find((b) => b.id === branchId);
  return branch ? branch.nodes.map((n) => ({ id: n.id, name: n.name, tier: n.tier })) : [];
}

/** Full prerequisite chain for one hybrid pair. */
export function pairChain(pairId) {
  const pair = TREE.fusions.find((p) => p.id === pairId);
  return pair ? pair.nodes.map((n) => ({ id: n.id, name: n.name, slot: n.slot })) : [];
}

export { ELEMENTS, ELEMENT_META, TIERS, indexTree };
export {
  createProgression,
  FUSION_STAGES,
  MAX_MASTERY,
  masteryStepCost,
  masteryTotalCost,
  // Character level: the account-wide track beside per-school mastery.
  MAX_LEVEL,
  STARTING_SKILL_POINTS,
  levelStepCost,
  levelTotalCost,
  pointsAtLevel,
  pairId,
  allPairs,
  PAIR_STAGE_REQUIREMENTS,
} from './engine.js';
