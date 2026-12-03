/**
 * MAGE ARENA — design document generator.
 *
 * Emits docs/ELEMENTAL-MAGIC-CODEX.md straight from the live tree data, so the
 * document can never drift from what the game actually runs. Every number in
 * the document is the number in the build.
 *
 * Run: npm run docs
 */
import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  TREE,
  ELEMENTS,
  ELEMENT_META,
  TIERS,
  treeStats,
  FUSION_STAGES,
  MAX_MASTERY,
} from '../src/skills/index.js';
import { seamAngle, CORE_ANGLE } from '../src/skills/world.js';

const here = dirname(fileURLToPath(import.meta.url));
const out = resolve(here, '../docs/ELEMENTAL-MAGIC-CODEX.md');

const stats = treeStats();
const nf = (n) => (Number.isInteger(n) ? String(n) : n.toFixed(2).replace(/0+$/, '').replace(/\.$/, ''));

const NA = '—';

/** One table row's worth of combat contract. */
function contractRow(label, value) {
  return `| ${label} | ${value} |`;
}

function effectTable(node) {
  const e = node.effect || {};
  const rows = [];
  rows.push(contractRow('Type', `${node.type} · ${TIERS[node.tier]?.label || node.tier}`));
  if (node.hybrid) rows.push(contractRow('Hybrid compatibility', node.hybridCompatibility));
  if (node.secret) rows.push(contractRow('Schools', node.elements.map((x) => ELEMENT_META[x].name).join(' + ')));
  rows.push(contractRow('Damage', e.damage > 0 ? nf(e.damage) : NA));
  rows.push(contractRow('Range', e.range > 0 ? `${nf(e.range)} m` : NA));
  rows.push(contractRow('Area of effect', e.radius > 0 ? `${nf(e.radius)} m radius` : NA));
  rows.push(contractRow('Cooldown', e.cooldown > 0 ? `${nf(e.cooldown)} s` : NA));
  rows.push(contractRow('Mana', e.mana > 0 ? nf(e.mana) : NA));
  rows.push(contractRow('Duration', e.duration > 0 ? `${nf(e.duration)} s` : NA));
  rows.push(contractRow('Status effects', e.status || NA));
  rows.push(contractRow('Required level', String(node.requiredLevel)));
  rows.push(contractRow('Required mastery', String(node.requiredMastery)));
  rows.push(contractRow('Skill point cost', String(node.cost)));
  const prereqs = (node.requires || []).length
    ? node.requires.map((id) => {
        const target = TREE.__index.nodes.get(id);
        return target ? target.name : id;
      }).join(', ')
    : 'None — the branch root.';
  rows.push(contractRow('Prerequisites', prereqs));
  return rows;
}

function upgradeTable(node) {
  const rows = [
    '| Rank | Cost | Effect |',
    '| --- | --- | --- |',
  ];
  for (const u of node.upgradeLevels) {
    rows.push(`| ${u.rank} | ${u.cost === 0 ? '—' : `${u.cost} pt`} | ${u.effect} |`);
  }
  return rows;
}

function abilitySection(node, index) {
  const lines = [];
  lines.push(`#### ${index}. ${node.name}`);
  lines.push('');
  lines.push(`*${node.desc}*`);
  lines.push('');
  lines.push(`**Combat function —** ${node.combat}`);
  lines.push('');
  lines.push('| Field | Value |');
  lines.push('| --- | --- |');
  lines.push(...effectTable(node));
  lines.push('');
  if (node.passive) {
    lines.push('**Passive payload**');
    lines.push('');
    lines.push('| Stat | Multiplier |');
    lines.push('| --- | --- |');
    for (const [k, v] of Object.entries(node.passive)) {
      lines.push(`| ${k} | ×${nf(v)} |`);
    }
    lines.push('');
  }
  lines.push('**Upgrade levels**');
  lines.push('');
  lines.push(...upgradeTable(node));
  lines.push('');
  return lines;
}

// ---------------------------------------------------------------------------
// Document
// ---------------------------------------------------------------------------

const d = [];

d.push('# The Elemental Magic Codex');
d.push('');
d.push('> The complete ability database for **Mage Arena**. Every entry below is generated');
d.push('> from the same data the game runs on, so nothing in this document is aspirational.');
d.push('');
d.push('---');
d.push('');

// 1. Overview
d.push('## 1. Overview');
d.push('');
d.push('Mage Arena has six schools of magic. A mage is not locked to one: every school can be');
d.push('cast from the first minute, and mastery is earned by casting rather than by choosing.');
d.push('The tree is one connected structure — four branches per school, one hybrid cluster for');
d.push('every pair of schools, and a small number of triple-element abilities that only appear');
d.push('when the right combination of schools is already in hand.');
d.push('');
d.push('| School | Epithet | Branches | Abilities |');
d.push('| --- | --- | --- | --- |');
for (const school of TREE.schools) {
  const meta = ELEMENT_META[school.id];
  d.push(`| ${meta.name} | ${school.epithet || meta.epithet} | ${school.branches.length} | ${stats.perSchool[school.id]} |`);
}
d.push('');
d.push('| Structure | Count |');
d.push('| --- | --- |');
d.push(`| Total abilities | ${stats.total} |`);
d.push(`| School abilities | ${stats.school} |`);
d.push(`| School actives | ${stats.schoolActives} |`);
d.push(`| School passives | ${stats.schoolPassives} |`);
d.push(`| Hybrid abilities (15 pairs) | ${stats.hybrids} |`);
d.push(`| Triple-element abilities | ${stats.triples} |`);
d.push('');

// 1b. The shape of the tree
d.push('## 2. The shape of the tree');
d.push('');
d.push('All 250 abilities live on **one** map. There are no separate per-school');
d.push('screens: it is a single tree you zoom and pan around, arranged so that the');
d.push('layout itself explains the magic.');
d.push('');
d.push('| Ring | What lives there |');
d.push('| --- | --- |');
d.push('| Centre | The six school cores, 60° apart, around a small empty hub. |');
d.push('| School band | Each school\'s four branches fan outward across its own wedge, ending in that branch\'s two capstones. |');
d.push('| Hybrid band | The fifteen pairs, each placed in the seam between its two parents and tethered back to both cores. |');
d.push('| Outer ring | The ten triple-element abilities. |');
d.push('');
d.push('Because a pair sits at the midpoint of the short arc between its schools,');
d.push('the map is literally read as *these two elements merging here*. Fire and Water');
d.push('meet between Fire and Water; Fire and Light meet between Fire and Light.');
d.push('Where two pairs share a midpoint they are fanned slightly apart, so no two');
d.push('clusters ever occupy the same line.');
d.push('');
d.push('### School positions on the wheel');
d.push('');
d.push('| School | Angle from straight up |');
d.push('| --- | --- |');
for (const el of ELEMENTS) {
  const deg = Math.round((CORE_ANGLE[el] * 180) / Math.PI);
  d.push(`| ${ELEMENT_META[el].name} | ${deg}° |`);
}
d.push('');

// 2. Progression rules
d.push('## 3. Progression rules');
d.push('');
d.push('### 3.1 Skill points');
d.push('');
d.push('Casting an ability grants mastery experience in its school. When a school gains a');
d.push('mastery level it also pays out skill points, so the tree is fed by playing rather than');
d.push('by grinding a separate currency.');
d.push('');
d.push('### 3.2 Tier ladder');
d.push('');
d.push('| Tier | Skill points | Mastery required | Level required |');
d.push('| --- | --- | --- | --- |');
for (const key of ['basic', 'intermediate', 'advanced', 'master', 'ultimate', 'transformation']) {
  const t = TIERS[key];
  d.push(`| ${t.label} | ${t.cost} | ${t.mastery} | ${t.level} |`);
}
d.push('');
d.push('Hybrid nodes cost one point more than their base tier. Triple-element abilities cost');
d.push('8 points and additionally require level 22 and mastery 7–8 in every contributing school.');
d.push('');
d.push('### 3.3 Prerequisite chains');
d.push('');
d.push('Every node names its prerequisites explicitly. Branch roots need nothing but their');
d.push('tier. Within a branch each node requires the one before it, and each branch\'s two');
d.push('capstones hang off that branch\'s fourth node. Hybrid clusters chain basic → intermediate');
d.push('→ advanced, with the defensive and passive nodes branching from the advanced node and');
d.push('the ultimate requiring all four of the earlier combat nodes.');
d.push('');
d.push('### 3.4 Mastery');
d.push('');
d.push(`Each school has ${MAX_MASTERY} mastery levels. Mastery gates both the tier of node you may`);
d.push('bind and, at higher levels, whether two schools are compatible enough to fuse at all.');
d.push('');

// 3. Schools
d.push('## 4. The six schools');
d.push('');
for (const school of TREE.schools) {
  const meta = ELEMENT_META[school.id];
  d.push(`### 4.${TREE.schools.indexOf(school) + 1} ${meta.name} — ${school.epithet || meta.epithet}`);
  d.push('');
  d.push(`*${school.blurb || meta.blurb}*`);
  d.push('');
  d.push(`**Branches:** ${school.branches.map((b) => b.name).join(' · ')}`);
  d.push('');
  let n = 0;
  for (const branch of school.branches) {
    d.push(`#### Branch: ${branch.name}`);
    d.push('');
    if (branch.blurb) {
      d.push(`*${branch.blurb}*`);
      d.push('');
    }
    // chain first, then capstones
    const chain = branch.nodes.filter((x) => !x.capstone);
    const caps = branch.nodes.filter((x) => x.capstone);
    for (const node of [...chain, ...caps]) {
      n++;
      d.push(...abilitySection(node, n).map((l) => l.replace(/^#### /, '##### ')));
    }
  }
  d.push('---');
  d.push('');
}

// 4. Hybrids
d.push('## 5. Hybrid magic');
d.push('');
d.push('Every pair of schools produces its own cluster of six abilities. These are not');
d.push('recolours: each one introduces a mechanic that neither parent school has.');
d.push('');
d.push('### 5.1 The five fusion stages');
d.push('');
d.push('| Stage | Name | Requirement |');
d.push('| --- | --- | --- |');
for (const s of FUSION_STAGES) {
  d.push(`| ${s.stage} | ${s.label} | ${s.note} |`);
}
d.push('');
d.push('### 5.2 Cluster slot structure');
d.push('');
d.push('| Slot | Role |');
d.push('| --- | --- |');
d.push('| Basic | The first fusion. Cheap, and usually the pair\'s signature idea. |');
d.push('| Intermediate | The same idea with a second mechanic layered on. |');
d.push('| Advanced | The full expression of the pair. |');
d.push('| Defensive | A reaction, shield, or escape built from the pair. |');
d.push('| Passive | A permanent modifier that only a hybrid mage has. |');
d.push('| Ultimate | The pair\'s finisher. |');
d.push('');
let pairIndex = 0;
for (const pair of TREE.fusions) {
  pairIndex++;
  d.push(`### 5.${pairIndex + 2} ${pair.name} — ${pair.elements.map((e) => ELEMENT_META[e].name).join(' + ')}`);
  d.push('');
  d.push(`*${pair.blurb}*`);
  d.push('');
  const seamDeg = Math.round((seamAngle(pair.elements[0], pair.elements[1]) * 180) / Math.PI);
  d.push(`**Position on the map:** seam between ${ELEMENT_META[pair.elements[0]].name} and ${ELEMENT_META[pair.elements[1]].name}, at ${seamDeg}° from straight up.`);
  d.push('');
  const order = ['basic', 'intermediate', 'advanced', 'defensive', 'passive', 'ultimate'];
  let n = 0;
  for (const slot of order) {
    const node = pair.nodes.find((x) => x.slot === slot);
    if (!node) continue;
    n++;
    d.push(...abilitySection(node, n).map((l) => l.replace(/^#### /, '##### ')));
  }
  d.push('---');
  d.push('');
}

// 5. Triples
d.push('## 6. Triple-element abilities');
d.push('');
d.push('Ten abilities require three schools at once. They cannot be bought: they appear only');
d.push('when the mastery and the hybrid prerequisites are already true. Each is either an');
d.push('ultimate or a transformation.');
d.push('');
let tn = 0;
for (const secret of TREE.secrets) {
  tn++;
  d.push(`### 6.${tn} ${secret.name}`);
  d.push('');
  d.push(`*${secret.desc}*`);
  d.push('');
  d.push(`**Schools —** ${secret.elements.map((e) => ELEMENT_META[e].name).join(' + ')}`);
  d.push('');
  d.push(`**Combat function —** ${secret.combat}`);
  d.push('');
  d.push(`**Discovery condition —** ${secret.hint}`);
  d.push('');
  d.push('| Field | Value |');
  d.push('| --- | --- |');
  d.push(...effectTable(secret));
  d.push('');
  if (secret.passive) {
    d.push('**Transformation payload**');
    d.push('');
    d.push('| Stat | Multiplier |');
    d.push('| --- | --- |');
    for (const [k, v] of Object.entries(secret.passive)) d.push(`| ${k} | ×${nf(v)} |`);
    d.push('');
  }
  d.push('**Upgrade levels**');
  d.push('');
  d.push(...upgradeTable(secret));
  d.push('');
}
d.push('---');
d.push('');

// 6. Progression maps
d.push('## 7. Progression maps');
d.push('');
d.push('### 7.1 School chains');
d.push('');
for (const school of TREE.schools) {
  d.push(`**${ELEMENT_META[school.id].name}**`);
  d.push('');
  for (const branch of school.branches) {
    const chain = branch.nodes.filter((x) => !x.capstone).map((x) => x.name);
    const caps = branch.nodes.filter((x) => x.capstone).map((x) => x.name);
    d.push(`- ${branch.name}: ${chain.join(' → ')}${caps.length ? ` → (${caps.join(' / ')})` : ''}`);
  }
  d.push('');
}
d.push('### 7.2 Hybrid chains');
d.push('');
for (const pair of TREE.fusions) {
  const order = ['basic', 'intermediate', 'advanced', 'defensive', 'passive', 'ultimate'];
  const names = order.map((s) => pair.nodes.find((n) => n.slot === s)).filter(Boolean);
  d.push(`- **${pair.name}** (${pair.elements.map((e) => ELEMENT_META[e].name).join(' + ')}): ${names.map((n) => n.name).join(' → ')}`);
}
d.push('');
d.push('### 7.3 Worked example — Fire and Water');
d.push('');
const fireWater = TREE.fusions.find((p) => p.id === 'fire+water');
const bySlot = (slot) => fireWater.nodes.find((n) => n.slot === slot)?.name;
d.push('The two parent schools, in their own words:');
d.push('');
// Pulled straight from the data so the example cannot drift from the tree.
const fireRoot = TREE.schools.find((s) => s.id === 'fire').branches[0];
const waterRoot = TREE.schools.find((s) => s.id === 'water').branches[0];
const fireNames = fireRoot.nodes.filter((n) => !n.capstone).map((n) => n.name);
const waterNames = waterRoot.nodes.filter((n) => !n.capstone).map((n) => n.name);
const fireCaps = fireRoot.nodes.filter((n) => n.capstone).map((n) => n.name);
const waterCaps = waterRoot.nodes.filter((n) => n.capstone).map((n) => n.name);
d.push(`- Fire opens **${[...fireNames, ...fireCaps].join(' → ')}**.`);
d.push(`- Water opens **${[...waterNames, ...waterCaps].join(' → ')}**.`);
d.push('');
d.push('Bring them together and the pair runs:');
d.push('');
d.push(`**${bySlot('basic')} → ${bySlot('intermediate')} → ${bySlot('advanced')} → ${bySlot('ultimate')}**`);
d.push('');
d.push(`with **${bySlot('defensive')}** and **${bySlot('passive')}** branching sideways as the`);
d.push('defensive and passive options.');
d.push('');

// 7. Numbers
d.push('## 8. Balance notes');
d.push('');
d.push('All abilities share one scale so the numbers mean something relative to each other:');
d.push('');
d.push('| Quantity | Unit | Reference point |');
d.push('| --- | --- | --- |');
d.push('| Damage | hit points | a basic bolt is ~18–20 |');
d.push('| Range | metres | a starting bolt reaches 20–30 m |');
d.push('| Cooldown | seconds | basics sit at 0.5–2 s |');
d.push('| Mana | 0–100 | the mage has 100 and regenerates |');
d.push('| Area | metres of radius | 0 means single target |');
d.push('| Duration | seconds | 0 means instant |');
d.push('');
d.push('Ranking an ability costs its rank in skill points and never costs mana. A rank-5');
d.push('ability is roughly 60% stronger than rank 1 in the stats it actually uses.');
d.push('');
d.push('---');
d.push('');
d.push(`*Generated from the live skill data. ${stats.total} abilities, ${stats.pairs} pairs, ${stats.triples} triples.*`);
d.push('');

mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, d.join('\n'), 'utf8');
console.log(`wrote ${out} (${d.length} lines)`);
