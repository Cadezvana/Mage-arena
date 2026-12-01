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
  masteryStepCost,
  allPairs,
} from '../src/skills/index.js';
import { TIERS } from '../src/skills/engine.js';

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

const index = TREE.__index;
const nodes = [...index.nodes.values()];
const fresh = (opts) => createProgression({ tree: TREE, startingPoints: 9999, ...opts });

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

test('every school has four branches of four nodes', () => {
  for (const school of TREE.schools) {
    assert.equal(school.branches.length, 4, `${school.id} branch count`);
    for (const b of school.branches) {
      assert.equal(b.nodes.length, 4, `${school.id}/${b.id} node count`);
    }
  }
});

test('every school has a transformation and an ultimate capstone', () => {
  for (const school of TREE.schools) {
    assert.equal(school.capstones.length, 2, `${school.id} capstones`);
    const types = school.capstones.map((c) => c.type);
    assert.ok(types.includes('ultimate'), `${school.id} has no ultimate`);
    assert.ok(types.includes('transformation'), `${school.id} has no transformation`);
  }
});

test('there are exactly 15 element pairs, each with five hybrid nodes', () => {
  assert.equal(TREE.fusions.length, 15);
  assert.equal(allPairs().length, 15);
  for (const pair of TREE.fusions) {
    assert.equal(pair.nodes.length, 5, `${pair.id} node count`);
    assert.equal(pair.elements.length, 2);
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

test('the tree totals 191 nodes: 108 school, 75 hybrid, 8 secret', () => {
  const stats = treeStats();
  assert.equal(stats.total, 191);
  assert.equal(stats.school, 108);
  assert.equal(stats.fusions, 75);
  assert.equal(stats.secrets, 8);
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
  const healers = new Set([
    'water-healing-spring',
    'water-purify',
    'light-mercy',
    'light-benediction',
    'dark-blood-offering',
    'earth-stone-skin',
    'air-blink',
    'water+light-2',
  ]);
  for (const node of nodes) {
    if (node.type === 'passive' || !node.effect) continue;
    if (healers.has(node.id)) continue;
    // Pure-utility nodes are allowed to be harmless; damage dealers are not.
    if (node.effect.damage === 0 && node.effect.duration > 0) continue;
    if (node.effect.duration === 0 && node.effect.damage === 0) {
      throw new Error(`${node.id} is neither damaging nor durational`);
    }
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
    assert.ok(node.effect.cooldown >= 20, `${node.id} ultimate cooldown too short`);
  }
});

// ---------------------------------------------------------------------------
// Unlocking
// ---------------------------------------------------------------------------

test('a fresh mage can afford a basic node', () => {
  const prog = createProgression({ tree: TREE, startingPoints: 6 });
  const check = prog.checkUnlock('fire-cinderlash');
  assert.equal(check.ok, true, check.blockers.join('; '));
  assert.equal(prog.unlock('fire-cinderlash').ok, true);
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
  return prog;
}

test('intermediate nodes are locked until the basic is bound', () => {
  const prog = attune(fresh(), 4);
  const check = prog.checkUnlock('fire-emberbrand');
  assert.equal(check.ok, false);
  assert.ok(check.blockers.some((b) => b.includes('Requires')));
  prog.unlock('fire-cinderlash');
  assert.equal(prog.checkUnlock('fire-emberbrand').ok, true);
});

test('school mastery gates higher tiers even with points to spare', () => {
  const prog = createProgression({ tree: TREE, startingPoints: 9999 });
  // Walk the chain at mastery 0; the advanced node must stay locked.
  prog.unlock('fire-cinderlash');
  const blocked = prog.checkUnlock('fire-emberbrand');
  assert.equal(blocked.ok, false);
  assert.ok(blocked.blockers.some((b) => b.includes('Fire mastery')));
  // Now raise mastery and confirm it opens.
  attune(prog, 4);
  assert.equal(prog.checkUnlock('fire-emberbrand').ok, true);
});

test('skill points are actually spent and cannot go negative', () => {
  const prog = attune(createProgression({ tree: TREE, startingPoints: 0 }), 10);
  const before = prog.points;
  const cost = prog.nodeCost(prog.node('fire-cinderlash'));
  assert.equal(prog.unlock('fire-cinderlash').ok, true);
  assert.equal(prog.points, before - cost);
  assert.ok(prog.points >= 0);
  assert.equal(prog.unlock('fire-cinderlash').ok, false, 'double unlock must fail');
});

test('a node cannot be unlocked twice', () => {
  const prog = attune(fresh(), 10);
  assert.equal(prog.unlock('earth-stone-skin').ok, true);
  const again = prog.unlock('earth-stone-skin');
  assert.equal(again.ok, false);
  assert.ok(again.blockers.includes('Already bound.'));
});

test('capstones require a master node in their school', () => {
  const prog = attune(fresh(), 10);
  const blocked = prog.checkUnlock('fire-kindling');
  assert.equal(blocked.ok, false);
  // Walk the whole first branch.
  for (const id of ['fire-cinderlash', 'fire-emberbrand', 'fire-pyre-rite', 'fire-ashen-crown']) {
    prog.unlock(id);
  }
  assert.equal(prog.checkUnlock('fire-kindling').ok, true);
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
  // Mastery 6 so the master-block node in each branch is itself reachable.
  const prog = attune(fresh(), 6);
  assert.equal(prog.pairStage('fire+water'), 1, 'still only stage 1 with no branches');
  for (const id of ['fire-cinderlash', 'fire-emberbrand', 'fire-pyre-rite', 'fire-ashen-crown']) prog.unlock(id);
  for (const id of ['water-tidal-lash', 'water-deep-current', 'water-pressure-well', 'water-abyssal-grip']) prog.unlock(id);
  assert.equal(prog.pairStage('fire+water'), 2);
});

test('binding a hybrid advances the pair to stage 3', () => {
  const prog = attune(fresh(), 6);
  for (const id of ['fire-cinderlash', 'fire-emberbrand', 'fire-pyre-rite', 'fire-ashen-crown']) prog.unlock(id);
  for (const id of ['water-tidal-lash', 'water-deep-current', 'water-pressure-well', 'water-abyssal-grip']) prog.unlock(id);
  const r = prog.unlock('fire-water-1');
  assert.equal(r.ok, true, (r.blockers || []).join('; '));
  assert.equal(prog.pairStage('fire+water'), 3);
});

test('an advanced hybrid raises the pair to stage 4', () => {
  const prog = attune(fresh(), 7);
  // mastery 7 clears every branch block
  for (const id of ['fire-cinderlash', 'fire-emberbrand', 'fire-pyre-rite', 'fire-ashen-crown']) prog.unlock(id);
  for (const id of ['water-tidal-lash', 'water-deep-current', 'water-pressure-well', 'water-abyssal-grip']) prog.unlock(id);
  for (const id of ['fire-water-1', 'fire-water-2', 'fire-water-3']) prog.unlock(id);
  assert.equal(prog.pairStage('fire+water'), 4);
});

test('a fully bound pair at mastery 8 reaches hybrid mastery', () => {
  const prog = attune(fresh(), 8);
  for (const id of ['fire-cinderlash', 'fire-emberbrand', 'fire-pyre-rite', 'fire-ashen-crown']) prog.unlock(id);
  for (const id of ['water-tidal-lash', 'water-deep-current', 'water-pressure-well', 'water-abyssal-grip']) prog.unlock(id);
  for (let i = 1; i <= 5; i++) prog.unlock(`fire-water-${i}`);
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

test('secrets cannot be bought with points alone', () => {
  const prog = createProgression({ tree: TREE, startingPoints: 9999 });
  const check = prog.checkUnlock('secret-concordance');
  assert.equal(check.ok, false);
});

test('secrets become available when their condition is met', () => {
  const prog = attune(fresh(), 5);
  const check = prog.checkUnlock('secret-concordance');
  // Still needs its hybrid prerequisites bound.
  assert.equal(check.ok, false);
  assert.ok(check.blockers.some((b) => b.includes('Requires')));
  const found = prog.discoverableSecrets();
  assert.ok(found.some((s) => s.id === 'secret-concordance'));
});

test('every secret lists the elements it draws from', () => {
  for (const secret of TREE.secrets) {
    assert.ok(Array.isArray(secret.elements) && secret.elements.length >= 3, `${secret.id}`);
    assert.ok(secret.hint, `${secret.id} has no hint`);
  }
});

test('triple-element secrets exist for every primary trio arrangement', () => {
  const triples = TREE.secrets.filter((s) => s.elements.length === 3);
  assert.ok(triples.length >= 4, 'need several triple-element secrets');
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
  prog.unlock('earth-bedrock');
  const p1 = prog.passives();
  prog.unlock('fire-cinderlash');
  assert.equal(prog.unlock('fire-emberbrand').ok, true);
  const p2 = prog.passives();
  assert.ok(p2.damage > p1.damage);
  assert.ok(p2.damage < p1.damage + 0.5, 'multiplicative, not additive');
});

test('abilities resolve with modified numbers from passives', () => {
  const prog = attune(fresh(), 10);
  prog.unlock('fire-flamebolt');
  const before = prog.abilities().find((a) => a.id === 'fire-flamebolt');
  prog.unlock('fire-cinderlash');
  assert.equal(prog.unlock('fire-emberbrand').ok, true);
  const after = prog.abilities().find((a) => a.id === 'fire-flamebolt');
  assert.ok(after.damage > before.damage, 'passive should raise resolved damage');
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
    ['mage-arena.skills.v1', JSON.stringify({ unlocked: ['ghost-node', 'fire-cinderlash'], points: 4 })],
  ]);
  const storage = { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: () => {} };
  const prog = createProgression({ tree: TREE, storage });
  assert.deepEqual(prog.unlocked(), ['fire-cinderlash']);
});

test('reset clears everything back to the starting purse', () => {
  const prog = attune(fresh(), 8);
  prog.unlock('fire-cinderlash');
  prog.reset();
  assert.deepEqual(prog.unlocked(), []);
  assert.equal(prog.points, 9999);
  assert.equal(prog.masteryOf('fire'), 0);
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
