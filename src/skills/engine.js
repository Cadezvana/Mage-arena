/**
 * MAGE ARENA — elemental skill tree engine.
 *
 * Pure progression logic: no DOM, no three.js. Everything here can be unit
 * tested, and the same code backs the in-game tree, the HUD readouts and the
 * chant resolver.
 *
 * Vocabulary
 *  - element   one of the six schools (fire, water, earth, air, light, dark)
 *  - branch    a themed avenue inside a school (4 per school)
 *  - node      one unlockable ability, passive, ultimate or transformation
 *  - pair      two schools combined — 15 unordered pairs across the six
 *  - fusion    a node owned by a pair rather than a school
 *  - mastery   0..10 progress inside a school, earned by casting
 */

export const ELEMENTS = ['fire', 'water', 'earth', 'air', 'light', 'dark'];

export const ELEMENT_META = {
  fire: {
    name: 'Fire',
    epithet: 'Destruction',
    glyph: '△',
    blurb: 'Combustion, detonation, and the refusal to stop burning.',
    css: '#ff7a3c',
    glow: 'rgba(255,106,42,0.55)',
    core: 'damage',
  },
  water: {
    name: 'Water',
    epithet: 'Control',
    glyph: '▽',
    blurb: 'Pressure, ice, and the quiet authority of a rising tide.',
    css: '#3ec6ff',
    glow: 'rgba(53,184,255,0.55)',
    core: 'control',
  },
  earth: {
    name: 'Earth',
    epithet: 'Endurance',
    glyph: '⬡',
    blurb: 'Stone, mineral, and the ground that refuses to be moved.',
    css: '#c08d54',
    glow: 'rgba(192,141,84,0.55)',
    core: 'defence',
  },
  air: {
    name: 'Air',
    epithet: 'Momentum',
    glyph: '◇',
    blurb: 'Wind, arc, and the speed to arrive before the thought.',
    css: '#aef4ff',
    glow: 'rgba(174,244,255,0.55)',
    core: 'mobility',
  },
  light: {
    name: 'Light',
    epithet: 'Consecration',
    glyph: '✶',
    blurb: 'Purification, wards, and the healing that costs you nothing.',
    css: '#ffe9a8',
    glow: 'rgba(255,233,168,0.55)',
    core: 'support',
  },
  dark: {
    name: 'Dark',
    epithet: 'Corruption',
    glyph: '◑',
    blurb: 'Hexes, shadows, and the life you take from someone else.',
    css: '#b48cff',
    glow: 'rgba(180,140,255,0.55)',
    core: 'attrition',
  },
};

// ---------------------------------------------------------------------------
// Tiers
// ---------------------------------------------------------------------------

export const TIERS = {
  basic: { key: 'basic', label: 'Basic', nodeCost: 1, cost: 1, mastery: 0, level: 1, order: 0 },
  intermediate: { key: 'intermediate', label: 'Intermediate', nodeCost: 2, cost: 2, mastery: 2, level: 3, order: 1 },
  advanced: { key: 'advanced', label: 'Advanced', nodeCost: 3, cost: 3, mastery: 4, level: 6, order: 2 },
  master: { key: 'master', label: 'Master', nodeCost: 4, cost: 4, mastery: 6, level: 10, order: 3 },
  ultimate: { key: 'ultimate', label: 'Ultimate', nodeCost: 5, cost: 5, mastery: 8, level: 14, order: 4 },
  transformation: { key: 'transformation', label: 'Transformation', nodeCost: 6, cost: 6, mastery: 9, level: 18, order: 5 },
  /*
   * Ancient sits above everything else on the ladder, and it is deliberately
   * *not* a bigger ultimate.
   *
   * An ultimate is the top of one school's ladder; a transformation is a form
   * you wear. An Ancient spell is one nobody teaches and nobody masters — it is
   * recovered, and it answers to a chant no school asks for. It costs more than
   * any transformation and wants mastery of the whole circle rather than one
   * school, because what it does is combine elements that do not normally meet.
   */
  ancient: { key: 'ancient', label: 'Ancient', nodeCost: 8, cost: 8, mastery: 10, level: 24, order: 6 },
};

export const NODE_TYPES = {
  active: { label: 'Active', symbol: '◆' },
  passive: { label: 'Passive', symbol: '●' },
  ultimate: { label: 'Ultimate', symbol: '★' },
  transformation: { label: 'Transformation', symbol: '✹' },
};

// ---------------------------------------------------------------------------
// Mastery curve
// ---------------------------------------------------------------------------

export const MAX_MASTERY = 10;

/** XP needed to step from `level` to `level + 1`. */
export function masteryStepCost(level) {
  return Math.round(120 * Math.pow(level + 1, 1.55));
}

/** Total XP needed to reach `level` from zero. */
export function masteryTotalCost(level) {
  let total = 0;
  for (let i = 0; i < level; i++) total += masteryStepCost(i);
  return total;
}

// ---------------------------------------------------------------------------
// Character level
// ---------------------------------------------------------------------------
//
// Mastery is per-school and earned by casting that school. Character level is
// separate and account-wide: the six schools share it, so the tree has one
// wallet the player reads at the top of the screen.

export const MAX_LEVEL = 30;

/** Skill points handed out for reaching the character level 1. */
export const STARTING_SKILL_POINTS = 5;

/** XP needed to step from `level` to `level + 1`. */
export function levelStepCost(level) {
  return Math.round(90 * Math.pow(level, 1.42));
}

/** Total XP needed to reach `level` from zero. */
export function levelTotalCost(level) {
  let total = 0;
  for (let i = 1; i < level; i++) total += levelStepCost(i);
  return total;
}

/**
 * Skill points granted *by* reaching `level`.
 *
 * Level 1 pays the opening purse of 5. After that the pace tightens as you
 * climb — early levels come fast and buy real decisions, later ones are worth
 * more because the abilities they unlock cost more.
 */
export function pointsAtLevel(level) {
  if (level <= 1) return STARTING_SKILL_POINTS;
  if (level >= 20) return 5;
  if (level >= 15) return 4;
  if (level >= 10) return 3;
  if (level >= 5) return 2;
  return 1;
}

/** Skill points granted for reaching `level` in a school. */
function pointsForLevel(level) {
  // 1 point at levels 1–3, 2 at 4–6, 3 at 7–9, 4 at 10.
  return level >= 10 ? 4 : level >= 7 ? 3 : level >= 4 ? 2 : 1;
}

// ---------------------------------------------------------------------------
// Fusion staging
// ---------------------------------------------------------------------------

export const FUSION_STAGES = [
  { stage: 0, key: 'unbound', label: 'Unbound', note: 'Neither school is attuned.' },
  { stage: 1, key: 'mastery', label: 'Basic Mastery', note: 'Both schools attuned to mastery 3 — the pair becomes visible.' },
  { stage: 2, key: 'discovery', label: 'Compatibility', note: 'Mastery 5 and four nodes in each school — the first hybrid opens (2 points).' },
  { stage: 3, key: 'basic', label: 'Basic Fusion', note: 'One hybrid bound — the rest of the cluster opens.' },
  { stage: 4, key: 'advanced', label: 'Advanced Fusion', note: 'An advanced hybrid bound — master and ultimate open.' },
  { stage: 5, key: 'hybrid', label: 'Hybrid Mastery', note: 'Every hybrid in the pair bound at mastery 8.' },
];

export const PAIR_STAGE_REQUIREMENTS = {
  discovery: { mastery: 5, nodesPerSchool: 4 },
  fusion: { mastery: 3 },
  advanced: { mastery: 6 },
  hybrid: { mastery: 8 },
};

// ---------------------------------------------------------------------------
// Flat index
// ---------------------------------------------------------------------------

/**
 * Build a flat, id-keyed index over a tree definition.
 * The result is immutable and shared by every subsystem.
 */
export function indexTree(tree) {
  const nodes = new Map();
  const byElement = new Map();
  const pairs = new Map();

  for (const school of tree.schools) {
    byElement.set(school.id, school);
    for (const branch of school.branches) {
      for (const node of branch.nodes) {
        nodes.set(node.id, { ...node, element: school.id, branch: branch.id, kind: 'node' });
      }
    }
    for (const node of school.capstones) {
      nodes.set(node.id, { ...node, element: school.id, branch: 'capstone', kind: 'capstone' });
    }
  }

  for (const pair of tree.fusions) {
    pairs.set(pair.id, pair);
    for (const node of pair.nodes) {
      nodes.set(node.id, {
        ...node,
        element: null,
        pair: pair.id,
        kind: 'fusion',
        tiers: pair.elements,
      });
    }
  }

  for (const secret of tree.secrets) {
    nodes.set(secret.id, { ...secret, element: secret.element || null, kind: 'secret' });
  }

  /*
   * Ancients are indexed last and marked by their own kind.
   *
   * They are not school abilities, not fusions and not great works, so folding
   * them into any of those three counts would be a lie in the codex and in the
   * tree's own arithmetic. Their `element` stays null: an Ancient's element is
   * decided by the chant that casts it, and there is no chant yet at index time.
   */
  for (const ancient of tree.ancients || []) {
    nodes.set(ancient.id, { ...ancient, element: null, kind: 'ancient', ancient: true });
  }

  return { nodes, byElement, pairs, tree };
}

/** All nodes belonging to one school, in tier then branch order. */
export function schoolNodes(index, elementId) {
  const out = [];
  for (const node of index.nodes.values()) {
    if (node.element === elementId) out.push(node);
  }
  return out.sort(
    (a, b) =>
      TIERS[a.tier].order - TIERS[b.tier].order ||
      a.branch.localeCompare(b.branch) ||
      a.name.localeCompare(b.name),
  );
}

/** The 15 unordered pairs across six schools. */
export function allPairs() {
  const out = [];
  for (let i = 0; i < ELEMENTS.length; i++) {
    for (let j = i + 1; j < ELEMENTS.length; j++) {
      out.push({ id: pairId(ELEMENTS[i], ELEMENTS[j]), elements: [ELEMENTS[i], ELEMENTS[j]] });
    }
  }
  return out;
}

export function pairId(a, b) {
  return [a, b].sort().join('+');
}

// ---------------------------------------------------------------------------
// Progression
// ---------------------------------------------------------------------------

const SAVE_KEY = 'mage-arena.skills.v1';

function blankProgression() {
  const mastery = {};
  for (const el of ELEMENTS) mastery[el] = { xp: 0, level: 0 };
  return {
    version: 2,
    // Level 1 opens the tree with ten points — enough for two real branches.
    level: 1,
    xp: 0,
    points: STARTING_SKILL_POINTS,
    spent: 0,
    unlocked: [],
    ranks: {},
    mastery,
    casts: 0,
    secretsFound: [],
    seen: [],
  };
}

/**
 * Ceilings on the stacked passive totals.
 *
 * Tuned as a balance ceiling rather than a nerf: a player who earns points
 * normally peaks well below these, so the cap is invisible in ordinary play and
 * only bites on an exhaustive unlock. See `passives()` for why it exists.
 */
export const DAMAGE_CAP = 3.5;
export const HEAL_CAP = 2.5;
export const STATUS_CAP = 2;
export const CRIT_CAP = 0.35;
export const LIFESTEAL_CAP = 0.25;
export const MANA_FLOOR = 0.45;
export const COOLDOWN_FLOOR = 0.5;

export function createProgression({
  tree,
  storage = null,
  startingPoints = STARTING_SKILL_POINTS,
} = {}) {
  const index = tree.__index || indexTree(tree);
  const state = blankProgression();
  // Level listeners live outside `state` because `state` is what gets saved;
  // a function parked on it would be dropped by the round-trip through JSON.
  let onLevel = null;
  function onLevelUp(fn) {
    onLevel = typeof fn === 'function' ? fn : null;
  }
  state.points = startingPoints;

  // ------------------------------------------------------------------ load
  /** The set of unlocked node ids, kept in step with `state.unlocked`. */
  const unlocked = new Set();

  /**
   * Read the save into `state`.
   *
   * A function rather than a block because switching accounts has to re-read:
   * progression is built before any profile exists, so without a reload a player
   * who types their name after load would see — and overwrite — the previous
   * profile's tree.
   *
   * @returns {boolean} whether a save was found
   */
  function load() {
    if (!storage) return false;
    let found = false;
    try {
      const raw = storage.getItem(SAVE_KEY);
      if (raw) {
        found = true;
        const saved = JSON.parse(raw);
        const known = new Set(index.nodes.keys());
        if (Array.isArray(saved.unlocked)) {
          state.unlocked = saved.unlocked.filter((id) => known.has(id));
        }
        if (saved.ranks && typeof saved.ranks === 'object') state.ranks = saved.ranks;
        if (Number.isFinite(saved.points)) state.points = Math.max(0, saved.points);
        if (Number.isFinite(saved.level)) state.level = Math.max(1, Math.min(MAX_LEVEL, Math.round(saved.level)));
        if (Number.isFinite(saved.xp)) state.xp = Math.max(0, saved.xp);
        // A save from before character leveling existed has no level. Its purse
        // was a flat 6, so rebuilding it from "everything ever spent" would pay
        // out level points that were already spent. Keep the purse as saved and
        // start the player at level 1 instead of retro-awarding anything.
        if (!Number.isFinite(saved.level)) state.level = 1;
        if (Number.isFinite(saved.spent)) state.spent = saved.spent;
        if (Number.isFinite(saved.casts)) state.casts = saved.casts;
        if (Array.isArray(saved.secretsFound)) state.secretsFound = saved.secretsFound;
        if (Array.isArray(saved.seen)) state.seen = saved.seen;
        for (const el of ELEMENTS) {
          const m = saved.mastery && saved.mastery[el];
          if (m && Number.isFinite(m.xp)) {
            state.mastery[el] = { xp: m.xp, level: clampLevel(m.level || 0) };
          }
        }
      }
    } catch {
      /* corrupt save: fall back to a fresh progression */
    }
    unlocked.clear();
    for (const id of state.unlocked || []) unlocked.add(id);
    return found;
  }

  load();

  function persist() {
    if (!storage) return;
    state.unlocked = [...unlocked];
    try {
      storage.setItem(SAVE_KEY, JSON.stringify(state));
    } catch {
      /* ignore quota / private mode */
    }
  }

  // ---------------------------------------------------------------- queries
  function masteryOf(el) {
    return state.mastery[el] ? state.mastery[el].level : 0;
  }

  function node(id) {
    return index.nodes.get(id) || null;
  }

  function isUnlocked(id) {
    return unlocked.has(id);
  }

  function rankOf(id) {
    return state.ranks[id] || (unlocked.has(id) ? 1 : 0);
  }

  function unlockedIn(elementId) {
    let n = 0;
    for (const id of unlocked) {
      const nd = index.nodes.get(id);
      if (!nd) continue;
      if (nd.element === elementId) n++;
      else if (nd.kind === 'fusion' && nd.tiers && nd.tiers.includes(elementId)) n++;
    }
    return n;
  }

  /** Every reason a node cannot be taken right now. Empty means available. */
  function checkUnlock(id) {
    const nd = node(id);
    if (!nd) return { ok: false, reason: 'unknown', blockers: ['Unknown node.'] };

    const blockers = [];
    const cost = nodeCost(nd);

    if (unlocked.has(id)) blockers.push('Already bound.');

    // Prerequisites ------------------------------------------------------
    for (const req of nd.requires || []) {
      if (!unlocked.has(req)) {
        const r = index.nodes.get(req);
        blockers.push(`Requires ${r ? r.name : req}.`);
      }
    }

    // Character level ----------------------------------------------------
    // The whole tree shares one character level, so a tier is a promise about
    // when it opens rather than a second currency to grind.
    const levelNeeded = nd.requiredLevel ?? 1;
    if (state.level < levelNeeded) {
      blockers.push(`Requires level ${levelNeeded} (you are ${state.level}).`);
    }

    // School mastery -----------------------------------------------------
    const masteryNeeded = nd.mastery ?? TIERS[nd.tier].mastery;
    const schools = nd.kind === 'fusion' ? nd.tiers : nd.element ? [nd.element] : [];
    for (const el of schools) {
      const have = masteryOf(el);
      if (have < masteryNeeded) {
        blockers.push(`${ELEMENT_META[el].name} mastery ${masteryNeeded} (have ${have}).`);
      }
    }

    // Pair stage gating ---------------------------------------------------
    if (nd.kind === 'fusion' && nd.requiresPairStage) {
      const pair = index.pairs.get(nd.pair);
      const stage = pairStage(pair.id);
      const needed = nd.requiresPairStage;
      if (stage < needed) {
        blockers.push(`Fusion stage ${FUSION_STAGES[needed].label} (at ${FUSION_STAGES[stage].label}).`);
      }
    }

    // Secrets --------------------------------------------------------------
    if (nd.kind === 'secret' && nd.condition && !nd.condition(state, { masteryOf, isUnlocked })) {
      blockers.push(nd.hint || 'Conditions not met.');
    }

    if (state.points < cost) blockers.push(`Needs ${cost} skill points (have ${state.points}).`);

    return { ok: blockers.length === 0, cost, blockers };
  }

  function nodeCost(nd) {
    if (nd.kind === 'fusion') {
      // Hybrids sit between the two parent tiers.
      return (TIERS[nd.tier].nodeCost || 1) + 1;
    }
    return nd.cost ?? TIERS[nd.tier].nodeCost;
  }

  // ------------------------------------------------------------------ write
  function unlock(id) {
    const check = checkUnlock(id);
    if (!check.ok) return { ok: false, ...check };

    state.points -= check.cost;
    state.spent += check.cost;
    unlocked.add(id);
    state.ranks[id] = 1;
    if (node(id).kind === 'secret') state.secretsFound.push(id);
    persist();
    return { ok: true, node: node(id), cost: check.cost };
  }

  /**
   * Grant every node, ignoring prerequisites, mastery and cost.
   *
   * The owner account gets the whole tree. This is deliberately a separate path
   * from `unlock`: routing it through the normal check would mean either giving
   * the owner enough points to buy the game or quietly relaxing the rules for
   * everyone, and both are worse than one clearly-named escape hatch.
   *
   * @returns {number} how many nodes were newly unlocked
   */
  function grantAll() {
    let added = 0;
    for (const nd of index.nodes.values()) {
      if (unlocked.has(nd.id)) continue;
      unlocked.add(nd.id);
      state.ranks[nd.id] = 1;
      if (nd.kind === 'secret') state.secretsFound.push(nd.id);
      added++;
    }
    if (added) persist();
    return added;
  }

  function reset() {
    const fresh = blankProgression();
    fresh.points = startingPoints;
    Object.assign(state, fresh);
    unlocked.clear();
    persist();
    return { ok: true };
  }

  // ------------------------------------------------------------------ level
  /**
   * Award character XP. Returns how many levels were crossed and how many skill
   * points that paid, so the caller can celebrate without re-deriving anything.
   */
  function grantCharacterXp(amount) {
    if (!(amount > 0)) return { levels: 0, points: 0, level: state.level };
    const beforeXp = state.xp;
    state.xp += amount;
    let levels = 0;
    let points = 0;
    let fromLevel = state.level;
    while (state.level < MAX_LEVEL && state.xp >= levelTotalCost(state.level + 1)) {
      state.level += 1;
      levels += 1;
      const p = pointsAtLevel(state.level);
      points += p;
      state.points += p;
    }
    // At the level cap, casting continues to earn points. This keeps the whole
    // tree obtainable without removing level, mastery or prerequisite gates.
    const capXp = levelTotalCost(MAX_LEVEL);
    const interval = levelStepCost(MAX_LEVEL);
    const earnedBefore = Math.floor(Math.max(0, beforeXp - capXp) / interval);
    const earnedAfter = Math.floor(Math.max(0, state.xp - capXp) / interval);
    const bonusPoints = Math.max(0, earnedAfter - earnedBefore) * pointsAtLevel(MAX_LEVEL);
    state.points += bonusPoints;
    points += bonusPoints;
    if (levels || bonusPoints || state.level >= MAX_LEVEL) {
      persist();
      /*
       * Levels are the source of the cosmetic currency, so the payout belongs
       * here rather than in the cast handler. Bound to the level itself, no
       * caller can cross a level threshold and quietly skip the reward — which
       * any other route to XP (a future quest, a debug grant) otherwise would.
       */
      if (levels && onLevel) {
        try {
          onLevel({ levels, points, level: state.level, fromLevel });
        } catch {
          /* A listener must never be able to break the level-up itself. */
        }
      }
    }
    return { levels, points, level: state.level };
  }

  /** Progress toward the next character level. */
  function levelProgress() {
    if (state.level >= MAX_LEVEL) {
      return { level: state.level, into: 0, need: 0, ratio: 1, max: true };
    }
    const base = levelTotalCost(state.level);
    const next = levelTotalCost(state.level + 1);
    const into = state.xp - base;
    const need = next - base;
    return {
      level: state.level,
      into: Math.max(0, into),
      need,
      ratio: need > 0 ? Math.max(0, Math.min(1, into / need)) : 0,
      max: false,
    };
  }

  // ---------------------------------------------------------------- mastery
  /** Award XP to a school; returns the levels gained this call. */
  function grantXp(el, amount) {
    if (!(el in state.mastery) || amount <= 0) return { levels: 0, points: 0 };
    const m = state.mastery[el];
    m.xp += amount;
    let gainedLevels = 0;
    let gainedPoints = 0;
    while (m.level < MAX_MASTERY && m.xp >= masteryTotalCost(m.level + 1)) {
      m.level += 1;
      gainedLevels += 1;
      const p = pointsForLevel(m.level);
      gainedPoints += p;
      state.points += p;
    }
    if (gainedLevels) persist();
    return { levels: gainedLevels, points: gainedPoints, level: m.level };
  }

  function masteryProgress(el) {
    const m = state.mastery[el];
    if (!m) return { level: 0, into: 0, need: masteryStepCost(0), ratio: 0 };
    if (m.level >= MAX_MASTERY) return { level: MAX_MASTERY, into: 0, need: 0, ratio: 1 };
    const base = masteryTotalCost(m.level);
    const need = masteryStepCost(m.level);
    const into = m.xp - base;
    return { level: m.level, into, need, ratio: Math.max(0, Math.min(1, into / need)) };
  }

  // ----------------------------------------------------------------- fusion
  function pairStage(pairIdVal) {
    const pair = index.pairs.get(pairIdVal);
    if (!pair) return 0;
    const [a, b] = pair.elements;
    const ma = masteryOf(a);
    const mb = masteryOf(b);

    if (ma < 3 || mb < 3) return 0;

    const req = PAIR_STAGE_REQUIREMENTS;
    const fusionNodes = pair.nodes;
    const bound = fusionNodes.filter((n) => unlocked.has(n.id));
    const advancedBound = bound.some((n) => n.tier === 'advanced' || n.tier === 'master');

    if (bound.length === fusionNodes.length && fusionNodes.length > 0 && ma >= req.hybrid.mastery && mb >= req.hybrid.mastery) {
      return 5;
    }
    if (advancedBound) return 4;
    if (bound.length > 0) return 3;
    if (ma >= req.discovery.mastery && mb >= req.discovery.mastery) {
      const need = req.discovery.nodesPerSchool;
      if (unlockedIn(a) >= need && unlockedIn(b) >= need) return 2;
    }
    return 1;
  }

  /** Every pair with its current stage, most advanced first. */
  function pairProgress() {
    return allPairs()
      .map((p) => ({ ...p, stage: pairStage(p.id), meta: index.pairs.get(p.id) }))
      .sort((x, y) => y.stage - x.stage || x.id.localeCompare(y.id));
  }

  // --------------------------------------------------------------- passives
  /** Aggregate every passive bonus the player currently owns. */
  function passives() {
    const acc = {
      damage: 1,
      manaCost: 1,
      cooldown: 1,
      range: 1,
      aoe: 1,
      duration: 1,
      crit: 0,
      lifesteal: 0,
      healPower: 1,
      moveSpeed: 1,
      manaRegen: 1,
      burn: 0,
      statusPower: 1,
    };
    for (const id of unlocked) {
      const nd = index.nodes.get(id);
      if (!nd || !nd.passive) continue;
      for (const [k, v] of Object.entries(nd.passive)) {
        if (k in acc) {
          // Multiplicative for ratios, additive for flat odds.
          if (k === 'crit' || k === 'lifesteal' || k === 'burn') acc[k] += v;
          else acc[k] *= v;
        }
      }
    }
    /*
     * Ratios are capped.
     *
     * Every passive is a multiplier, so a build with many of them compounds
     * rather than adds. That is fine while points are scarce — a real player
     * reaches level 30 with a handful of choices and lands somewhere between 1.5x
     * and 3x — but `grantAll` (the owner grant) unlocks all 58 passive nodes at
     * once, and 42 damage multipliers compounding beat the numbers: a 1008x
     * global multiplier, in which a 34-damage Fireball hit for 34,281.
     *
     * The cap is a balance ceiling on the *stack*, not on any one node, so it
     * holds however the points were obtained. It is set high enough that an
     * earned build never notices it and low enough that no combination can make
     * a basic spell one-shot a mage.
     */
    acc.damage = Math.min(DAMAGE_CAP, acc.damage);
    acc.healPower = Math.min(HEAL_CAP, acc.healPower);
    acc.statusPower = Math.min(STATUS_CAP, acc.statusPower);
    // These three divide, so the floor is the danger, not the ceiling.
    acc.manaCost = Math.max(MANA_FLOOR, acc.manaCost);
    acc.cooldown = Math.max(COOLDOWN_FLOOR, acc.cooldown);
    /*
     * Crit and lifesteal are additive probabilities and were the other half of
     * the runaway: 0.67 crit plus 0.80 lifesteal meant most hits doubled and most
     * of that came back as health. A hard ceiling keeps them worth taking without
     * making every cast a heal.
     */
    acc.crit = Math.min(CRIT_CAP, acc.crit);
    acc.lifesteal = Math.min(LIFESTEAL_CAP, acc.lifesteal);

    // School mastery is itself a soft passive: +1.5% damage per level.
    let masteryDamage = 0;
    for (const el of ELEMENTS) masteryDamage += masteryOf(el) * 0.015;
    acc.damage = Math.min(DAMAGE_CAP, acc.damage * (1 + masteryDamage));
    return acc;
  }

  /** Active abilities the player can currently invoke, with resolved numbers. */
  function abilities() {
    const p = passives();
    const out = [];
    for (const id of unlocked) {
      const nd = index.nodes.get(id);
      if (!nd || !nd.effect) continue;
      if (nd.type !== 'active' && nd.type !== 'ultimate' && nd.type !== 'transformation') continue;
      out.push({
        id,
        name: nd.name,
        element: nd.element || (nd.tiers ? nd.tiers[0] : 'arcane'),
        tier: nd.tier,
        ...nd.effect,
        damage: nd.effect.damage != null ? Math.round(nd.effect.damage * p.damage) : null,
        mana: nd.effect.mana != null ? Math.round(nd.effect.mana * p.manaCost) : null,
        cooldown: nd.effect.cooldown != null ? +(nd.effect.cooldown * p.cooldown).toFixed(2) : null,
        range: nd.effect.range != null ? Math.round(nd.effect.range * p.range) : null,
        radius: nd.effect.radius != null ? +(nd.effect.radius * p.aoe).toFixed(1) : null,
      });
    }
    return out;
  }

  /** Secrets whose conditions have quietly come true. */
  function discoverableSecrets() {
    const out = [];
    for (const secret of index.tree.secrets) {
      if (unlocked.has(secret.id)) continue;
      if (!secret.condition) continue;
      if (secret.condition(state, { masteryOf, isUnlocked })) out.push(secret);
    }
    return out;
  }

  // ------------------------------------------------------------------ builds
  /** Classify the current spread into a named build archetype. */
  function buildIdentity() {
    const levels = ELEMENTS.map((el) => ({ el, level: masteryOf(el), xp: state.mastery[el].xp }));
    // A school counts as "touched" once any xp is in it, so the label updates
    // on the first cast rather than several casts later.
    const touched = levels.filter((l) => l.level > 0 || l.xp > 0);
    const active = touched.slice().sort((a, b) => b.level - a.level || b.xp - a.xp);
    const light = masteryOf('light');
    const dark = masteryOf('dark');
    const fusionBound = [...unlocked].filter((id) => index.nodes.get(id)?.kind === 'fusion').length;

    if (!active.length) return { key: 'unattuned', label: 'Unattuned', note: 'Cast anything to begin.' };
    const strong = active.filter((l) => l.level >= 3);
    if (fusionBound >= 12 && strong.length >= 3) {
      return { key: 'omnimage', label: 'Omnimage', note: 'Every road at once.' };
    }
    if (fusionBound >= 6 && strong.length >= 2) {
      return { key: 'hybrid', label: 'Hybrid Weaver', note: 'Strength lies between schools.' };
    }
    if (light >= 6 && dark >= 6) {
      return { key: 'twilight', label: 'Twilight Adept', note: 'Light and Dark held together.' };
    }
    if (strong.length >= 4) return { key: 'multi', label: 'Multi-Elementalist', note: 'Four or more schools answer.' };
    if (strong.length === 3) return { key: 'triple', label: 'Triple-Threat', note: 'Three schools answer at once.' };
    if (strong.length === 2) return { key: 'dual', label: 'Dual Adept', note: 'A pair, polished.' };
    if (strong.length === 1) return { key: 'pure', label: 'Devoted', note: `${ELEMENT_META[strong[0].el].name} above all.` };
    if (active.length === 1) {
      return { key: 'attuned', label: `${ELEMENT_META[active[0].el].name} Attuned`, note: 'One school answering so far.' };
    }
    if (active.length > 1) {
      return { key: 'dabbler', label: 'Dabbler', note: `${active.length} schools touched, none mastered.` };
    }
    return { key: 'seeker', label: 'Seeker', note: 'Still choosing a path.' };
  }

  return {
    // state
    get points() {
      return state.points;
    },
    get spent() {
      return state.spent;
    },
    get casts() {
      return state.casts;
    },
    unlocked: () => [...unlocked],
    setCasts(n) {
      state.casts = n;
    },

    // owner account only
    grantAll,
    /** Re-read the save after the active account changed. */
    reload: load,

    // queries
    node,
    index,
    isUnlocked,
    rankOf,
    masteryOf,
    masteryProgress,
    unlockedIn,
    checkUnlock,
    nodeCost,
    passives,
    abilities,
    pairStage,
    pairProgress,
    discoverableSecrets,
    buildIdentity,
    secretsFound: () => [...state.secretsFound],

    // writes
    unlock,
    reset,
    grantXp,

    /** Record a cast; awards mastery XP for the chanted element. */
    recordCast(elementId, power = 1) {
      state.casts += 1;
      const xp = Math.round(14 + power * 11);
      const res = grantXp(elementId, xp);
      // Casting feeds the character as well as the school. Mastery is the deep
      // per-school track; character level is the account-wide wallet.
      res.character = grantCharacterXp(xp);
      persist();
      return res;
    },

    // ---------------------------------------------------------- character level
    /** Current character level, 1-based. */
    get level() {
      return state.level;
    },
    /** Raw character XP. */
    get xp() {
      return state.xp;
    },
    levelProgress,
    grantCharacterXp,
    onLevelUp,

    /** Save without changing anything (after external tweaks). */
    save: persist,
  };
}

function clampLevel(n) {
  return Math.max(0, Math.min(MAX_MASTERY, Math.round(n)));
}
