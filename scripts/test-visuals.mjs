import assert from 'node:assert/strict';
import * as THREE from 'three';
import { buildCharacter } from '../src/character.js';
import { COSMETICS, resolveLook } from '../src/cosmetics.js';
import { SUBSTANCES } from '../src/substance.js';

// Texture construction only needs these canvas drawing methods, not a GPU.
globalThis.document = { createElement: () => ({
  getContext: () => ({ createRadialGradient: () => ({ addColorStop() {} }),
    fillRect() {}, translate() {}, fillText() {} }),
}) };
const { boltBodyFor, createSpellSystem } = await import('../src/spells.js');
const sub = SUBSTANCES[0];
for (const title of ['Solar Lance', 'Second Sun', 'Meteor', 'Crystal Sword', 'Lotus Blossom', 'Perfect Storm', "Heaven's Gate", 'War Hammer', 'Leviathan', 'Gravity Well']) {
  const visual = boltBodyFor({ name: title, substance: sub });
  assert.ok(visual.group.children.length >= 2, title);
  visual.update(1);
  if (/Lance|Sword|Meteor|Blossom|Gate/.test(title)) assert.equal(visual.group.userData.faceVelocity, true, title);
}

const scene = new THREE.Scene();
const target = { position: new THREE.Vector3(0, 0, 8), alive: true, hp: 100 };
const spells = createSpellSystem(scene, { getTargets: () => [target] });
spells.strike({ element: 'fire', delivery: 'bolt', title: 'Second Sun', damage: 20,
  origin: new THREE.Vector3(0, 1.3, 0), direction: new THREE.Vector3(0, 0, 1),
  range: 20, analysis: { substance: sub } });
assert.equal(target.hp, 100, 'bolt does not deal damage before it arrives');
const shot = spells.projectiles[0];
assert.ok(shot, 'ability bolt has a travelling projectile model');
const initial = shot.mesh.position.z;
let disposed = 0;
shot.mesh.traverse((part) => part.geometry?.addEventListener('dispose', () => { disposed++; }));
spells.update(0.1, 0.1);
assert.ok(shot.mesh.position.z > initial, 'projectile model travels along its path');
for (let i = 0; i < 30 && spells.projectiles.includes(shot); i++) spells.update(.02, .1 + i * .02);
assert.ok(target.hp < 100, 'the projectile deals damage on contact');
assert.ok(!spells.projectiles.includes(shot), 'projectile is removed when it reaches its range');
assert.equal(shot.mesh.parent, null, 'projectile is removed from scene');
assert.ok(disposed > 0, 'expired projectile geometry is disposed');

// Exercise all hat and aura rebuilds repeatedly; every object remains parented.
const character = buildCharacter();
for (const hat of COSMETICS.hat) {
  character.applyLook({ ...resolveLook({}), ...hat });
  character.group.traverse((o) => o.children.forEach((c) => assert.equal(c.parent, o)));
}
for (const aura of COSMETICS.aura) {
  character.applyLook({ ...resolveLook({}), ...aura });
  character.group.traverse((o) => o.children.forEach((c) => assert.equal(c.parent, o)));
}
// Robe panels and bell sleeves follow every selected palette, not only the torso.
const robeCharacter = buildCharacter();
for (const robe of COSMETICS.robe) {
  const look = resolveLook({ robe: robe.id });
  robeCharacter.applyLook(look);
  assert.equal(robeCharacter.group.getObjectByName('robe-folded-body').material.color.getHex(), look.robe);
  assert.equal(robeCharacter.group.getObjectByName('robe-bell-sleeve').material.color.getHex(), look.robe);
  assert.equal(robeCharacter.group.getObjectByName('robe-left-panel').material.color.getHex(), look.robeDark);
  assert.ok(robeCharacter.group.getObjectByName('robe-right-panel'));
}
for (const id of ['conical', 'starfall', 'grand', 'stellar']) {
  robeCharacter.applyLook(resolveLook({ hat: id }));
  const point = robeCharacter.group.getObjectByName('hat-curved-point');
  assert.ok(point && point.geometry.parameters.heightSegments > 1, `${id} has a curved, segmented point`);
  assert.ok(point.getObjectByName('hat-star-embroidery'), `${id} has actual star embroidery`);
}

// Every wand item has a real silhouette in both the held preview and first person.
const { WAND_SHAPES } = await import('../src/wand-model.js');
const { createWand } = await import('../src/wand.js');
const firstPersonWand = createWand(new THREE.PerspectiveCamera());
const shapes = new Set();
for (const item of COSMETICS.wand) {
  const look = resolveLook({ wand: item.id });
  assert.ok(WAND_SHAPES.includes(look.wandShape), item.id);
  shapes.add(look.wandShape);
  robeCharacter.applyLook(look);
  firstPersonWand.applyLook(look);
  const preview = robeCharacter.group.getObjectByName('character-held-focus');
  const firstPerson = firstPersonWand.group.getObjectByName('wand-model');
  assert.equal(preview.userData.shape, look.wandShape);
  assert.equal(firstPerson.userData.shape, look.wandShape);
  assert.equal(firstPerson.getObjectByName('wand-shaft').material.color.getHex(), look.wood);
  firstPersonWand.update(.02);
}
assert.ok(COSMETICS.wand.length >= 30);
assert.ok(shapes.size >= 12, 'wand silhouettes include staffs, crooks and other shapes');
firstPersonWand.applyLook(resolveLook({ wand: 'wayfarer_staff' }));
const staffTip = firstPersonWand.group.getObjectByName('wand-model').userData.tip.y;
firstPersonWand.applyLook(resolveLook({ wand: 'twilight_switch' }));
assert.ok(staffTip > firstPersonWand.group.getObjectByName('wand-model').userData.tip.y * 2);
const oldFocus = robeCharacter.group.getObjectByName('character-held-focus');
let focusDisposed = 0;
oldFocus.getObjectByName('wand-shaft').geometry.addEventListener('dispose', () => focusDisposed++);
robeCharacter.applyLook(resolveLook({ wand: 'wayfarer_staff' }));
assert.equal(focusDisposed, 1, 're-equipping releases the old focus geometry');

// Every authored hat must fit outside the skull, including the steep crown.
// Rays originate on the upper scalp and travel outward; missing cloth means the
// head can break through the cosmetic at that point.
const fittingCharacter = buildCharacter();
fittingCharacter.group.scale.setScalar(1);
for (const item of COSMETICS.hat) {
  fittingCharacter.applyLook({ ...resolveLook({}), ...item });
  fittingCharacter.group.updateMatrixWorld(true);
  const headwear = fittingCharacter.group.getObjectByName('character-headwear');
  assert.ok(headwear.scale.x >= 1.08, `${item.name} is not shrunken into the skull`);
  for (const polar of [0, .25, .4, .55]) {
    for (let i = 0; i < 12; i++) {
      const angle = i * Math.PI / 6;
      const dir = new THREE.Vector3(Math.sin(polar) * Math.cos(angle), Math.cos(polar), Math.sin(polar) * Math.sin(angle));
      const surface = new THREE.Vector3(dir.x * .148, dir.y * .15984, dir.z * .14504).add(fittingCharacter.head.position);
      const hit = new THREE.Raycaster(surface, dir, 0, .8).intersectObject(headwear, true);
      assert.ok(hit.length, `${item.name} covers the upper scalp at ${polar}, ${i}`);
    }
  }
}
// The hood has an actual opening, not a solid cloth sphere in front of the eyes.
fittingCharacter.applyLook(resolveLook({ hat: 'hood' }));
fittingCharacter.group.updateMatrixWorld(true);
const hood = fittingCharacter.group.getObjectByName('character-headwear');
for (const x of [-.075, 0, .075]) {
  const face = fittingCharacter.head.position.clone().add(new THREE.Vector3(x, .025, .14));
  assert.equal(new THREE.Raycaster(face, new THREE.Vector3(0, 0, 1), 0, .15).intersectObject(hood, true).length, 0, 'hood leaves the eyes visible');
}

// All aura styles except "none" have a full-body glow, animated motes and
// their own colors. Re-equipping disposes their owned resources.
const auraCharacter = buildCharacter();
const auraGroup = auraCharacter.group.getObjectByName('character-aura');
for (const item of COSMETICS.aura) {
  auraCharacter.applyLook({ ...resolveLook({}), ...item });
  if (item.aura === 'none') {
    assert.equal(auraGroup.children.length, 0);
    continue;
  }
  const inner = auraGroup.getObjectByName('aura-glow-inner');
  const outer = auraGroup.getObjectByName('aura-glow-outer');
  const motes = auraGroup.getObjectByName('aura-glow-motes');
  assert.ok(inner?.isMesh && outer?.isMesh && motes?.isPoints, `${item.name} has a surrounding glow and motes`);
  assert.ok(auraGroup.children.every(part => part.geometry?.type !== 'TorusGeometry'), `${item.name} has no rigid halo rings`);
  assert.match(inner.material.vertexShader, /displaced/);
  assert.match(inner.material.fragmentShader, /wisps/);
  assert.ok(outer.scale.x > .7 && outer.scale.y > 1 && outer.scale.z > .7, `${item.name} surrounds the body on all sides`);
  assert.equal(inner.material.depthWrite, false);
  assert.equal(motes.geometry.attributes.position.count, 56);
  const before = Array.from(motes.geometry.attributes.position.array);
  auraCharacter.updateAura(3);
  assert.notDeepEqual(Array.from(motes.geometry.attributes.position.array), before, `${item.name} motes move`);
  assert.ok(inner.material.uniforms.uTime.value > 0, `${item.name} glow animates`);
  assert.equal(inner.material.uniforms.uColor.value.getHex(), item.auraColor);
  assert.equal(inner.material.uniforms.uAccent.value.getHex(), item.auraAccent);
}
const lastAura = COSMETICS.aura.at(-1);
const originalInner = auraGroup.getObjectByName('aura-glow-inner');
auraCharacter.applyLook({ ...resolveLook({}), ...lastAura, auraColor: 0x30aaff, auraAccent: 0xff66aa });
assert.equal(auraGroup.getObjectByName('aura-glow-inner'), originalInner, 'recoloring does not rebuild the aura');
assert.equal(originalInner.material.uniforms.uColor.value.getHex(), 0x30aaff);
assert.equal(originalInner.material.uniforms.uAccent.value.getHex(), 0xff66aa);
assert.equal(auraGroup.getObjectByName('aura-glow-motes').material.color.getHex(), 0xff66aa);
const secondAuraCharacter = buildCharacter();
secondAuraCharacter.applyLook({ ...resolveLook({}), ...lastAura });
assert.notEqual(secondAuraCharacter.group.getObjectByName('aura-glow-motes').material.map,
  auraGroup.getObjectByName('aura-glow-motes').material.map, 'characters own independent texture wrappers');

const oldMotes = auraGroup.getObjectByName('aura-glow-motes');
let geometryDisposed = 0, textureDisposed = 0;
oldMotes.geometry.addEventListener('dispose', () => geometryDisposed++);
oldMotes.material.map.addEventListener('dispose', () => textureDisposed++);
auraCharacter.applyLook(resolveLook({ aura: 'none' }));
assert.equal(geometryDisposed, 1);
assert.equal(textureDisposed, 1);
assert.equal(auraGroup.children.length, 0);

// The shortened coat reveals both individually jointed legs at rest and in motion.
const walker = buildCharacter();
const cloth = walker.group.getObjectByName('robe-folded-body').geometry;
cloth.computeBoundingBox();
assert.ok(cloth.boundingBox.min.y >= .55, 'robe no longer covers the calves');
assert.ok(walker.legs.left.hip !== walker.legs.right.hip && walker.legs.left.knee && walker.legs.right.knee);
for (let i = 0; i < 25; i++) walker.animateMotion(.016, { speed: 6.4, forward: 1, grounded: true });
assert.ok(Math.abs(walker.legs.left.hip.rotation.x) > .05, 'walking moves the legs');
assert.ok(walker.legs.left.hip.rotation.x * walker.legs.right.hip.rotation.x < 0, 'legs stride opposite one another');
assert.ok(walker.arms.left.group.rotation.x * walker.arms.right.group.rotation.x < 0, 'arms counter-swing');
for (let i = 0; i < 50; i++) walker.animateMotion(.016, { speed: 0, grounded: true });
assert.ok(Math.abs(walker.legs.left.hip.rotation.x) < .02, 'motion settles on stopping');
for (let i = 0; i < 20; i++) walker.animateMotion(.016, { speed: 1, grounded: false });
assert.ok(walker.legs.left.knee.rotation.x > .25, 'jump bends the knees');
walker.animateMotion(.016, { guarding: true });
assert.ok(walker.arms.left.group.rotation.x < -.8, 'guard raises an arm');
walker.triggerCast(); walker.animateMotion(.016, {});
assert.ok(walker.arms.right.group.rotation.x < -.8, 'cast gestures raise the wand arm');

console.log('Projectile and character visual structure passed.');

// Beams hold visibly and split exactly the original integer damage over ticks.
const beamTarget = { position: new THREE.Vector3(0, 0, 8), alive: true, hp: 100 };
const beamSystem = createSpellSystem(new THREE.Scene(), { getTargets: () => [beamTarget] });
beamSystem.strike({ element: 'water', delivery: 'beam', title: 'Pressurised Jet', damage: 23,
  origin: new THREE.Vector3(0, 1.2, 0), direction: new THREE.Vector3(0, 0, 1), range: 20 });
assert.equal(beamTarget.hp, 94);
const beam = beamSystem.abilities.find((a) => a.kind === 'beam');
assert.ok(beam.maxLife > 0.5);
assert.equal(beam.rings.length, 6, 'beams have animated energy rings');
const ringY = beam.rings[0].position.y;
beamSystem.update(0.4, 0.4);
assert.notEqual(beam.rings[0].position.y, ringY, 'energy rings travel along the beam');
assert.equal(beamTarget.hp, 88);
beamSystem.update(1.2, 1.6);
assert.equal(beamTarget.hp, 77, 'all four ticks total exactly 23 damage');

const { activeWalls, blockedAt, useWalls } = await import('../src/cover.js');
useWalls([]);
const constructScene = new THREE.Scene();
const constructSystem = createSpellSystem(constructScene, { getTargets: () => [] });
constructSystem.strike({ element: 'earth', delivery: 'zone', spellId: 'earth-stone-wall',
  origin: new THREE.Vector3(0, 1.2, 0), direction: new THREE.Vector3(0, 0, 1), constructDuration: 2, damage: 0 });
assert.ok(blockedAt(0, 5), 'stone wall is physically solid');
assert.equal(activeWalls().length, 1);
const blockedEnemy = { position: new THREE.Vector3(0, 0, 10), alive: true, hp: 100 };
const shooter = createSpellSystem(constructScene, { getTargets: () => [blockedEnemy] });
shooter.cast({ element: 'fire', power: 1, damage: 20, title: 'Fireball', speed: 34,
  origin: new THREE.Vector3(0, 1.5, 0), direction: new THREE.Vector3(0, 0, 1) });
shooter.update(0.3, 0.3);
assert.equal(blockedEnemy.hp, 100, 'a fast projectile cannot tunnel through a wall');
constructSystem.update(2.1, 2.1);
assert.equal(activeWalls().length, 0, 'wall collision expires with the visual');
assert.equal(blockedAt(0, 5), null);

const enemy = { position: new THREE.Vector3(0, 0, 3), alive: true, hp: 100 };
const minionSystem = createSpellSystem(new THREE.Scene(), { getTargets: () => [enemy] });
minionSystem.strike({ element: 'dark', delivery: 'zone', spellId: 'dark-raise-skeleton', damage: 9,
  origin: new THREE.Vector3(0, 1.2, 0), direction: new THREE.Vector3(0, 0, 1), constructDuration: 10 });
const skeleton = minionSystem.abilities.find((a) => a.kind === 'summoned-minion');
assert.ok(skeleton && skeleton.hp === 24, 'summon has low health');
minionSystem.update(0.6, 0.6);
assert.ok(enemy.hp < 100, 'summon attacks a nearby enemy');
skeleton.takeDamage(12);
assert.equal(skeleton.hp, 12, 'summons can be damaged');
minionSystem.update(10, 10.6);
assert.ok(!minionSystem.abilities.includes(skeleton), 'summon expires');

const { consecutiveEligible } = await import('../src/consecutive.js');
for (const delivery of ['beam', 'slash', 'cone', 'nova', 'chain', 'spear', 'zone', 'bolt']) {
  assert.equal(consecutiveEligible({ delivery, name: 'Spell' }), true, delivery);
}
assert.equal(consecutiveEligible({ id: 'earth-stone-wall', delivery: 'zone' }), false);
assert.equal(consecutiveEligible({ delivery: 'self', name: 'Heal' }), false);

const { groundHeight } = await import('../src/world.js');
assert.ok(groundHeight(0, 0) > 0);
assert.notEqual(groundHeight(4, 0), groundHeight(0, 0));
assert.ok(groundHeight(4, 0) < 1, 'arena hills remain gentle');
console.log('Beam, construct, summon, consecutive and terrain tests passed.');

// A training dummy attacks a nearby servant rather than the distant player.
const { createDummies } = await import('../src/dummies.js');
const yard = createDummies(new THREE.Scene());
const dummy = yard.list[0];
const victim = { alive: true, hp: 24, position: dummy.position.clone().add(new THREE.Vector3(1, 0, 0)),
  takeDamage(amount) { this.hp -= amount; if (this.hp <= 0) this.alive = false; } };
dummy.attackCd = 0.01;
yard.update(0.1, new THREE.Vector3(100, 0, 100), 0.1, [victim]);
assert.equal(victim.hp, 12);
assert.equal(yard.drainHits().length, 0, 'attacks on minions are not charged to the player');

const yardBeam = createSpellSystem(new THREE.Scene(), { getTargets: () => yard.list });
const aim = dummy.position.clone().sub(new THREE.Vector3(0, 0, 0)).setY(0).normalize();
yardBeam.strike({ element: 'water', delivery: 'beam', damage: 20, title: 'Jet',
  origin: new THREE.Vector3(0, 1.4, 0), direction: aim, range: 60 });
assert.equal(yard.drainHits().length, 0, 'damage to dummies is not mistaken for attacks on the player');
assert.ok(yard.drainDamage().length > 0);

// Hidden dummies used to resurrect on their next update, silently attracting
// aim assist and generating damage numbers during online play.
yard.setEnabled(false);
for (let i = 0; i < 100; i++) yard.update(.05, new THREE.Vector3(), i * .05);
assert.ok(yard.list.every((d) => !d.alive && !d.group.visible), 'disabled dummies remain inactive through respawn timers');
yard.respawnAll();
assert.ok(yard.list.every((d) => !d.alive), 'respawnAll cannot reactivate disabled practice targets');
assert.equal(yard.drainHits().length, 0, 'disabled practice targets have no queued attacks');
yard.setEnabled(true);
assert.ok(yard.list.every((d) => d.alive && d.group.visible), 'practice targets return on leaving multiplayer');

const claims = [];
const remoteMage = { id: 'other', alive: true, position: new THREE.Vector3(0, 0, 8), radius: 0.45, height: 1.7 };
const onlineBeam = createSpellSystem(new THREE.Scene(), { getTargets: () => [], getPlayers: () => [remoteMage],
  onPlayerContact: (target, hit) => claims.push({ target: target.id, damage: hit.damage }) });
onlineBeam.strike({ element: 'water', delivery: 'beam', damage: 23, ownerId: 'caster',
  origin: new THREE.Vector3(0, 1.2, 0), direction: new THREE.Vector3(0, 0, 1), range: 20 });
onlineBeam.update(0.4, 0.4);
onlineBeam.update(0.4, 0.8);
onlineBeam.update(0.4, 1.2);
assert.equal(claims.length, 4);
assert.equal(claims.reduce((sum, hit) => sum + hit.damage, 0), 23);
assert.ok(claims.every((hit) => hit.target === 'other'));

// Direct damage is one budget per target, even for odd totals and slow frames.
for (const delivery of ['beam', 'spear', 'zone']) {
  for (const damage of [1, 7, 23, 100]) {
    const victim = { position: new THREE.Vector3(0, 0, 8), alive: true, hp: 1000 };
    const system = createSpellSystem(new THREE.Scene(), { getTargets: () => [victim] });
    system.strike({ element: 'water', delivery, title: 'Test', damage,
      origin: new THREE.Vector3(0, 1.2, 0), direction: new THREE.Vector3(0, 0, 1), range: 20, radius: 4 });
    if (delivery === 'spear') for (let i = 0; i < 40; i++) system.update(.02, i * .02);
    else system.update(4, 4);
    assert.equal(1000 - victim.hp, damage, `${delivery} total for ${damage}`);
  }
}

const { consecutiveDamage } = await import('../src/consecutive.js');
for (const delivery of ['beam', 'spear', 'zone', 'bolt']) {
  const victim = { position: new THREE.Vector3(0, 0, 8), alive: true, hp: 1000 };
  const system = createSpellSystem(new THREE.Scene(), { getTargets: () => [victim] });
  const parts = consecutiveDamage(37, 7);
  for (const damage of [parts.main, ...parts.echoes]) {
    system.strike({ element: 'water', delivery, title: 'Test', damage,
      origin: new THREE.Vector3(0, 1.2, 0), direction: new THREE.Vector3(0, 0, 1), range: 20, radius: 4 });
  }
  system.update(4, 4);
  assert.equal(parts.main, 33);
  assert.deepEqual(parts.echoes, Array(7).fill(15));
  assert.equal(1000 - victim.hp, 33 + 7 * 15, `${delivery} keeps each echo's 40% budget, including nested hits`);
}

// Servants of one cast share the budget, independently for each target.
for (const id of ['dark-raise-skeleton', 'dark-skeleton-pair', 'earth-stone-golem']) {
  const target = { position: new THREE.Vector3(0, 0, 3), alive: true, hp: 1000 };
  const system = createSpellSystem(new THREE.Scene(), { getTargets: () => [target] });
  system.strike({ element: 'dark', delivery: 'zone', spellId: id, damage: 23,
    origin: new THREE.Vector3(0, 1.2, 0), direction: new THREE.Vector3(0, 0, 1), constructDuration: 16 });
  for (let t = 0; t < 16; t += 0.1) system.update(0.1, t + 0.1);
  assert.ok(1000 - target.hp <= 23, `${id} never exceeds its cast budget`);
  assert.ok(1000 - target.hp >= 20, `${id} can spend nearly its full budget`);
}

// A target receiving a zero share must not be called with a zero-damage hit.
const calls = [];
const zeroTarget = { position: new THREE.Vector3(0, 0, 8), alive: true, hp: 1000,
  damage(amount) { calls.push(amount); this.hp -= amount; } };
const zeroSystem = createSpellSystem(new THREE.Scene(), { getTargets: () => [zeroTarget] });
zeroSystem.strike({ element: 'water', delivery: 'spear', damage: 1,
  origin: new THREE.Vector3(0, 1.2, 0), direction: new THREE.Vector3(0, 0, 1), range: 20 });
for (let i = 0; i < 40; i++) zeroSystem.update(.02, i * .02);
assert.deepEqual(calls, [1]);

// Field pulses must not depend on the frame rate, and each target has its own budget.
for (const step of [0.05, 0.5, 4]) {
  const targets = [-1, 1].map((x) => ({ position: new THREE.Vector3(x, 0, 8), alive: true, hp: 1000 }));
  const system = createSpellSystem(new THREE.Scene(), { getTargets: () => targets });
  system.strike({ element: 'water', delivery: 'zone', damage: 23, radius: 4,
    origin: new THREE.Vector3(0, 1.2, 0), direction: new THREE.Vector3(0, 0, 1), range: 20 });
  for (let elapsed = 0; elapsed < 3.3; elapsed += step) system.update(step, elapsed + step);
  assert.deepEqual(targets.map((target) => 1000 - target.hp), [23, 23], `zone at ${step}s frames`);
}

const burstTarget = { position: new THREE.Vector3(0, 0, 8), alive: true, hp: 100 };
const burstSystem = createSpellSystem(new THREE.Scene(), { getTargets: () => [burstTarget] });
burstSystem.strike({ element: 'fire', delivery: 'zone', spellId: 'fire-flame-burst', title: 'Flame Burst', damage: 30,
  origin: new THREE.Vector3(0, 1.2, 0), direction: new THREE.Vector3(0, 0, 1), radius: 3, range: 20 });
assert.equal(burstTarget.hp, 70, 'eruption lands at the aimed enemy immediately');
burstSystem.update(4, 4);
assert.equal(burstTarget.hp, 70, 'eruption does not leave an undocumented damaging field');

const lastingTarget = { position: new THREE.Vector3(0, 0, 8), alive: true, hp: 100 };
const lastingSystem = createSpellSystem(new THREE.Scene(), { getTargets: () => [lastingTarget] });
lastingSystem.strike({ element: 'fire', delivery: 'zone', damage: 26, duration: 6,
  origin: new THREE.Vector3(0, 1.2, 0), direction: new THREE.Vector3(0, 0, 1), radius: 4, range: 20 });
lastingSystem.update(3.2, 3.2);
assert.ok(lastingSystem.abilities.some((a) => a.kind === 'zone'), 'authored field duration is respected');
assert.ok(lastingTarget.hp > 74, 'some of the budget is reserved for later pulses');
lastingSystem.update(3, 6.2);
assert.equal(lastingTarget.hp, 74, 'all pulses together conserve the cast damage');

const fireballTargets = [
  { position: new THREE.Vector3(0, 0, 8), alive: true, hp: 100 },
  { position: new THREE.Vector3(2, 0, 8), alive: true, hp: 100 },
  { position: new THREE.Vector3(0, 0, 15), alive: true, hp: 100 },
];
const fireballSystem = createSpellSystem(new THREE.Scene(), { getTargets: () => fireballTargets });
fireballSystem.strike({ element: 'fire', delivery: 'bolt', spellId: 'fire-fireball', title: 'Fireball', damage: 30, radius: 2.4,
  origin: new THREE.Vector3(0, 1.2, 0), direction: new THREE.Vector3(0, 0, 1), range: 20 });
for (let i = 0; i < 40; i++) fireballSystem.update(.02, i * .02);
assert.equal(fireballTargets[0].hp, 70, 'first target takes the full hit');
assert.ok(fireballTargets[1].hp < 100 && fireballTargets[1].hp > 70, 'nearby target takes splash');
assert.equal(fireballTargets[2].hp, 100, 'fireball does not pierce through the first target');

// The same spherical membership drives the nighttime sky and combat rules.
const roundSystem = createSpellSystem(new THREE.Scene(), { getTargets: () => [] });
const domain = roundSystem.raiseZone({ elements: ['fire'], position: new THREE.Vector3(0, 0, 0) });
assert.equal(roundSystem.zoneAt(new THREE.Vector3(0, 1, 0)).inside, true);
assert.equal(roundSystem.zoneAt(new THREE.Vector3(0, domain.shape.radius * 3, 0)).inside, false);
roundSystem.clearRound();
assert.equal(roundSystem.zoneAt(new THREE.Vector3(0, 1, 0)).inside, false);
assert.equal(roundSystem.zones.length, 0);

// Shaped attacks claim real remote mages, never the caster or visual-only copies.
for (const delivery of ['bolt', 'spear', 'zone', 'nova', 'cone', 'chain', 'slash', 'beam']) {
  const claims = [];
  const others = [
    { id: 'caster', isMe: true, alive: true, position: new THREE.Vector3(0, 0, 0) },
    { id: 'target', alive: true, position: new THREE.Vector3(0, 0, 8), radius: 0.45, height: 1.7 },
  ];
  const system = createSpellSystem(new THREE.Scene(), { getTargets: () => [], getPlayers: () => others,
    onPlayerContact: (target, hit) => claims.push({ target: target.id, damage: Math.round(hit.damage) }) });
  const options = { element: 'water', delivery, damage: 23, ownerId: 'caster', radius: 5, range: 20,
    origin: new THREE.Vector3(0, 1.2, 0), direction: new THREE.Vector3(0, 0, 1) };
  system.strike(options);
  for (let i = 0; i < 70; i++) system.update(.05, (i + 1) * .05);
  const total = claims.reduce((sum, hit) => sum + hit.damage, 0);
  assert.ok(total > 0 && total <= 23, `${delivery} submits bounded damage against a mage: ${total}`);
  assert.ok(claims.every((hit) => hit.target === 'target'), `${delivery} never claims the caster`);
  claims.length = 0;
  system.strike({ ...options, ownerId: null });
  for (let i = 0; i < 70; i++) system.update(.05, (i + 1) * .05);
  assert.equal(claims.length, 0, `${delivery} visual-only copy never claims damage`);
}

// A beam can damage multiple players without only crediting the nearest one.
const multiClaims = [];
const multiPlayers = [8, 12].map((z, i) => ({ id: `mage-${i}`, alive: true, position: new THREE.Vector3(0, 0, z), radius: .5, height: 1.7 }));
const multiSystem = createSpellSystem(new THREE.Scene(), { getTargets: () => [], getPlayers: () => multiPlayers,
  onPlayerContact: (target, hit) => multiClaims.push({ id: target.id, damage: hit.damage }) });
multiSystem.strike({ element: 'water', delivery: 'beam', damage: 23, ownerId: 'caster',
  origin: new THREE.Vector3(0, 1.2, 0), direction: new THREE.Vector3(0, 0, 1), range: 20 });
for (let i = 0; i < 4; i++) multiSystem.update(.4, (i + 1) * .4);
for (const player of multiPlayers) assert.equal(multiClaims.filter((hit) => hit.id === player.id).reduce((sum, hit) => sum + hit.damage, 0), 23);
