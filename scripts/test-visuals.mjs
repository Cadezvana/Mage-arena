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
for (const title of ['Solar Lance', 'Second Sun', 'Meteor', 'Crystal Sword', 'Lotus Blossom', 'Perfect Storm', "Heaven's Gate"]) {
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
assert.ok(target.hp < 100, 'visual-only projectile preserves the original hit');
const shot = spells.abilities.find((a) => a.kind === 'named-projectile');
assert.ok(shot, 'ability bolt has a named projectile model');
const initial = shot.group.position.z;
let disposed = 0;
shot.group.traverse((part) => part.geometry?.addEventListener('dispose', () => { disposed++; }));
spells.update(0.1, 0.1);
assert.ok(shot.group.position.z > initial, 'projectile model travels along the ray');
spells.update(0.5, 0.6);
assert.ok(!spells.abilities.includes(shot), 'projectile expires');
assert.equal(shot.group.parent, null, 'projectile is removed from scene');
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
console.log('Projectile and character visual structure passed.');
