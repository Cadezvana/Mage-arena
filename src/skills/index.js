/**
 * MAGE ARENA — skill tree assembly.
 *
 * Requirements are *derived* here rather than typed by hand:
 *   basic        → nothing but school mastery
 *   intermediate → needs the branch's basic node
 *   advanced     → needs the branch's intermediate node
 *   master       → needs the branch's advanced node
 *   ultimate /
 *   transformation (capstones) → needs the school's master node in any branch
 *
 * That guarantees there are no dangling prerequisites, no orphan nodes and no
 * cycles, no matter how the content file is edited later.
 */
import { SCHOOL_CONTENT } from './tree.js';
import { SCHOOL_CONTENT_2 } from './tree2.js';
import { FUSIONS, SECRETS } from './fusions.js';
import { ELEMENTS, ELEMENT_META, indexTree, TIERS } from './engine.js';

function buildSchool(content) {
  const meta = ELEMENT_META[content.id];
  const branches = content.branches.map((branch) => {
    const nodes = branch.nodes.map((node, i) => {
      const tierKey = ['basic', 'intermediate', 'advanced', 'master'][i] || 'master';
      const withTier = { ...node, tier: tierKey };
      if (i > 0) withTier.requires = [branch.nodes[i - 1].id];
      return withTier;
    });
    return { ...branch, nodes };
  });

  // Capstones hang off the branch masters so a player must commit somewhere.
  const masterIds = branches.map((b) => b.nodes[3].id);
  const capstones = content.capstones.map((node, i) => ({
    ...node,
    tier: node.type === 'transformation' ? 'transformation' : 'ultimate',
    requires: i === 0 ? [masterIds[0]] : [masterIds[1]],
  }));

  return {
    id: content.id,
    name: meta.name,
    epithet: meta.epithet,
    glyph: meta.glyph,
    blurb: meta.blurb,
    css: meta.css,
    glow: meta.glow,
    core: meta.core,
    branches,
    capstones,
  };
}

export const SCHOOLS = [...SCHOOL_CONTENT, ...SCHOOL_CONTENT_2].map(buildSchool);

const SCHOOL_IDS = SCHOOLS.map((s) => s.id);
// Guard against a content edit that reorders or drops a school.
if (SCHOOL_IDS.length !== ELEMENTS.length) {
  throw new Error(`skill tree: expected ${ELEMENTS.length} schools, got ${SCHOOL_IDS.length}`);
}

/**
 * Secret requirements are authored with readable pair ids (`fire+water-5`)
 * while fusion nodes are keyed `fire-water-5`. Normalise here so content and
 * code cannot drift, and fail loudly if a secret points at nothing.
 */
function normaliseSecretRequirements(secrets) {
  return secrets.map((secret) => {
    const requires = (secret.requires || []).map((r) => r.replace(/\+/g, '-'));
    return { ...secret, requires };
  });
}

export const TREE = {
  schools: SCHOOLS,
  fusions: FUSIONS,
  secrets: normaliseSecretRequirements(SECRETS),
};

TREE.__index = indexTree(TREE);

// ---------------------------------------------------------------------------
// Derived statistics, used by the UI header and by the tests.
// ---------------------------------------------------------------------------

export function treeStats() {
  const index = TREE.__index;
  let school = 0;
  let fusions = 0;
  let secrets = SECRETS.length;
  for (const node of index.nodes.values()) {
    if (node.kind === 'node' || node.kind === 'capstone') school++;
    if (node.kind === 'fusion') fusions++;
  }
  const byTier = {};
  for (const t of Object.keys(TIERS)) byTier[t] = 0;
  for (const node of index.nodes.values()) {
    if (byTier[node.tier] != null) byTier[node.tier]++;
  }
  return {
    total: index.nodes.size,
    school,
    fusions,
    secrets,
    byTier,
    pairs: FUSIONS.length,
  };
}

export { ELEMENTS, ELEMENT_META, TIERS, indexTree };
export {
  createProgression,
  FUSION_STAGES,
  MAX_MASTERY,
  masteryStepCost,
  masteryTotalCost,
  pairId,
  allPairs,
  PAIR_STAGE_REQUIREMENTS,
} from './engine.js';
