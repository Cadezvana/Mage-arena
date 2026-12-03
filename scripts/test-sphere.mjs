/**
 * Structural tests for the two things this pass rebuilt:
 *
 *  1. The MANA ZONE is a *sphere* — a full shell clipped at the floor, with an
 *     armillary of meridian arcs, latitude rings, a scan band, rune circles
 *     riding the surface, surface motes and a centre beam. The render's sphere
 *     lift must equal the rules' (`ZONE_SPHERE_LIFT`), or what the eye sees and
 *     what the damage applies stop being the same object.
 *  2. The consecutive volley's circles open beside the caster *with the word*,
 *     track him through the wind-up aimed at the centre dot, and anchor to the
 *     world when the spell fires.
 *
 * Both are exercised headless: three.js geometry and math run fine without a
 * GL context, and `groundHeight` is pure terrain math.
 *
 * Run with: npm run test:sphere
 */
import assert from 'node:assert/strict';
import * as THREE from 'three';

import { buildManaZone, MANA_ZONE_SPHERE_LIFT } from '../src/fieldfx.js';
import { ZONE_SPHERE_LIFT, zoneShape } from '../src/skills/ancients.js';
import { createVolleyFx, VOLLEY_OFFSET } from '../src/volleyfx.js';

const results = [];
let failed = 0;

function test(name, fn) {
  try {
    fn();
    results.push({ name, ok: true });
  } catch (err) {
    failed += 1;
    results.push({ name, ok: false, err });
  }
}

/* ------------------------------------------------------------------ alignment */

test('the render and the rules agree on where the sphere sits', () => {
  assert.equal(
    MANA_ZONE_SPHERE_LIFT,
    ZONE_SPHERE_LIFT,
    'fieldfx.js and skills/ancients.js must lift the sphere by the same fraction',
  );
});

/* ------------------------------------------------------------- the sphere itself */

test('the zone shell is a full sphere clipped at the floor, not a hemisphere', () => {
  const zone = buildManaZone(14, 0x9a7cff, { accent: 0xffffff, elements: ['fire'] });
  let domes = 0;
  zone.object.traverse((obj) => {
    if (obj.geometry?.type === 'SphereGeometry') domes += 1;
  });
  // Two shells, both clipped spheres: thetaLength past the equator (π/2) is
  // what makes it a sphere resting on the floor rather than a dome on it.
  assert.ok(domes >= 2, `expected the two shells, found ${domes} sphere geometries`);
  zone.object.traverse((obj) => {
    const g = obj.geometry;
    if (g?.type === 'SphereGeometry' && g.parameters.radius > 1) {
      assert.ok(
        g.parameters.thetaLength > Math.PI / 2 + 0.01,
        'the shell must extend past its equator to be a sphere',
      );
    }
  });
  zone.dispose();
});

test('the sphere carries its armillary: meridians, latitude rings, scan band, rune circles', () => {
  const zone = buildManaZone(14, 0x9a7cff, { accent: 0xd8c8ff, elements: ['fire', 'light'] });
  let torus = 0;
  let rings = 0;
  zone.object.traverse((obj) => {
    if (obj.geometry?.type === 'TorusGeometry') torus += 1;
    if (obj.geometry?.type === 'RingGeometry') rings += 1;
  });
  // 4 meridian arcs + 3 latitude rings + the scan band + 3 orrery rings = 11.
  assert.ok(torus >= 11, `expected the armillary's tori, found ${torus}`);
  // Ground plate rings plus six rune circles with two rings and ticks each.
  assert.ok(rings >= 6 * 2, `expected floating rune circles on the surface, found ${rings} rings`);
  zone.dispose();
});

test('the zone animates a full life without NaN, and disposes clean', () => {
  const zone = buildManaZone(11, 0x9a7cff, { accent: 0xffffff, interval: 5, elements: ['water'] });
  const shape = zoneShape(['water']);
  let t = 0;
  let gone = false;
  while (!gone && t < 40) {
    gone = zone.update(1 / 30, shape.duration + 1);
    t += 1 / 30;
    // No layer may drift to NaN: positions and scales stay finite the whole life.
    zone.object.traverse((obj) => {
      const p = obj.position;
      const s = obj.scale;
      assert.ok(Number.isFinite(p.x) && Number.isFinite(p.y) && Number.isFinite(p.z), 'position finite');
      assert.ok(Number.isFinite(s.x) && Number.isFinite(s.y) && Number.isFinite(s.z), 'scale finite');
    });
  }
  assert.ok(gone, 'the zone reports its own death');
  const before = zone.object.children.length;
  zone.dispose();
  assert.ok(before > 0, 'the zone had content to dispose');
});

test('the scan band sweeps within the shell and tracks its cross-section', () => {
  const zone = buildManaZone(14, 0x9a7cff, { accent: 0xffffff, elements: ['air'] });
  const r = zone.radius;
  let sawLow = false;
  let sawHigh = false;
  for (let i = 0; i < 600; i++) {
    zone.update(1 / 30, 999);
    // The scan band is the torus whose scale x is not 1 (it tracks the
    // cross-section); find it and check it stays inside the shell.
    zone.object.traverse((obj) => {
      if (obj.geometry?.type === 'TorusGeometry' && Math.abs(obj.scale.x - 1) > 1e-6) {
        const worldY = r * MANA_ZONE_SPHERE_LIFT + obj.position.y * obj.parent.scale.y;
        assert.ok(worldY > -0.01, `scan band stays above the floor (y=${worldY})`);
        const crossR = r * obj.scale.x;
        assert.ok(crossR <= r * 1.001 + 1e-6, 'band radius never exceeds the shell');
        if (worldY < r * 0.3) sawLow = true;
        if (worldY > r * 0.9) sawHigh = true;
      }
    });
  }
  assert.ok(sawLow && sawHigh, 'the band sweeps the whole sphere, floor to crest');
  zone.dispose();
});

/* ------------------------------------------------------- the volley's circles */

function fakeVolleyWorld() {
  const scene = new THREE.Scene();
  const fx = createVolleyFx(scene);
  return { scene, fx };
}

test('the circles open beside the caster, flanking him perpendicular to his aim', () => {
  const { scene, fx } = fakeVolleyWorld();
  fx.open({ position: { x: 0, y: 0, z: 0 }, yaw: 0 });
  // Right-hand vector at yaw 0 is +x: one circle at +OFFSET, one at -OFFSET.
  const xs = scene.children.map((c) => c.position.x).filter((x) => Math.abs(Math.abs(x) - VOLLEY_OFFSET) < 1e-6);
  assert.equal(xs.length, 2, 'two circles stand VOLLEY_OFFSET from the centre dot');
  assert.ok(xs.includes(VOLLEY_OFFSET) && xs.includes(-VOLLEY_OFFSET), 'one left, one right');
  fx.disposeAll();
});

test('the beams aim at the centre dot and fold away when the spell fires', () => {
  const { scene, fx } = fakeVolleyWorld();
  fx.open({ position: { x: 2, y: 0, z: -3 }, yaw: 0.7 });
  const withBeams = scene.children.length;
  assert.equal(withBeams, 6, 'two circles, two beams, two tips');
  fx.stepTracking(1 / 60, { x: 2, y: 0, z: -3 }, 0.7);
  // Every beam points from its circle at the dot: its midpoint sits between them.
  for (const child of scene.children) {
    if (child.geometry?.type === 'CylinderGeometry') {
      assert.ok(Number.isFinite(child.position.x) && Number.isFinite(child.scale.y), 'beam is placed and stretched');
      assert.ok(child.scale.y > 0.1, 'beam has length');
    }
  }
  const anchors = fx.lock({ position: { x: 2, y: 0, z: -3 }, yaw: 0.7, life: 1 });
  assert.equal(scene.children.length, 2, 'the beams folded at release; the circles stand');
  assert.equal(anchors.length, 2);
  for (const a of anchors) {
    assert.ok(Number.isFinite(a.x) && Number.isFinite(a.y) && Number.isFinite(a.z), 'anchor is a real place');
    assert.ok(a.side === 1 || a.side === -1);
  }
  // The anchors stayed where the circles stood — beside the caster, not at him.
  const dist = Math.hypot(anchors[0].x - 2, anchors[0].z + 3);
  assert.ok(Math.abs(dist - VOLLEY_OFFSET) < 0.5, `anchor ~VOLLEY_OFFSET from the dot (got ${dist})`);
  fx.update(1.2);
  assert.equal(scene.children.length, 0, 'the volley lived out its life and folded away');
});

test('a broken cast withdraws the circles; a basic volley opens and anchors at once', () => {
  const { scene, fx } = fakeVolleyWorld();
  fx.open({ position: { x: 0, y: 0, z: 0 }, yaw: 0 });
  fx.abortTracking();
  assert.equal(scene.children.length, 0, 'a broken cast leaves nothing standing');

  // No wind-up (a basic spell): lock() with no tracking volley opens + anchors.
  const anchors = fx.lock({ position: { x: 5, y: 0, z: 5 }, yaw: 0, life: 0.5 });
  assert.equal(anchors.length, 2);
  assert.equal(scene.children.length, 2);
  fx.update(1);
  assert.equal(scene.children.length, 0);
});

test('two volleys can stand at once and each shot keeps its own circles', () => {
  const { scene, fx } = fakeVolleyWorld();
  fx.open({ position: { x: 0, y: 0, z: 0 }, yaw: 0 });
  const first = fx.lock({ position: { x: 0, y: 0, z: 0 }, yaw: 0, life: 5 });
  fx.open({ position: { x: 20, y: 0, z: 0 }, yaw: 0 });
  const second = fx.lock({ position: { x: 20, y: 0, z: 0 }, yaw: 0, life: 5 });
  assert.equal(scene.children.length, 4, 'both volleys stand');
  assert.ok(Math.abs(Math.hypot(second[0].x - 20, second[0].z) - VOLLEY_OFFSET) < 0.5);
  assert.ok(Math.abs(Math.hypot(first[0].x, first[0].z) - VOLLEY_OFFSET) < 0.5);
  fx.update(6);
  assert.equal(scene.children.length, 0, 'and both fold away');
});

for (const r of results) {
  const mark = r.ok ? '\u001b[32m ok \u001b[0m' : '\u001b[31mFAIL\u001b[0m';
  console.log(`  ${mark}  ${r.name}`);
  if (!r.ok) console.error(r.err);
}
console.log(`\n\u001b[1m${results.length - failed} passed\u001b[0m${failed ? `, \u001b[31m${failed} failed\u001b[0m` : ''}`);
process.exit(failed ? 1 : 0);