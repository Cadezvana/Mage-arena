/**
 * Structural tests for the two things this pass rebuilt:
 *
 *  1. The MANA ZONE is a *sphere* — a full shell clipped at the floor, with an
 *     armillary of meridian arcs, latitude rings, a scan band, rune circles
 *     riding the surface, surface motes and a centre beam. The render's sphere
 *     lift must equal the rules' (`ZONE_SPHERE_LIFT`), or what the eye sees and
 *     what the damage applies stop being the same object.
 *  2. The consecutive volley's *contract*: golden sigils, half-power echoes,
 *     and a stream that fires one bolt after another across the window — the
 *     arithmetic the on-screen sigils and the shot timers both read.
 *
 * Both are exercised headless: three.js geometry and math run fine without a
 * GL context.
 *
 * Run with: npm run test:sphere
 */
import assert from 'node:assert/strict';
import * as THREE from 'three';

import { buildManaZone, MANA_ZONE_SPHERE_LIFT } from '../src/fieldfx.js';
import { ZONE_SPHERE_LIFT, zoneShape } from '../src/skills/ancients.js';
import {
  consecutiveVolley,
  consecutivePlan,
  CONSECUTIVE_POWER,
  CONSECUTIVE_MAIN_DAMAGE,
  CONSECUTIVE_DAMAGE,
  consecutiveDamage,
  CONSECUTIVE_WINDOW,
  CONSECUTIVE_CADENCE,
  CONSECUTIVE_GLOW,
} from '../src/consecutive.js';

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

test('zone signatures stay at the perimeter and the center is subdued', () => {
  const radius = 33;
  const zone = buildManaZone(radius, 0xff6611, { accent: 0xffffff, elements: ['fire', 'dark'] });
  const beam = zone.object.getObjectByName('mana-zone-center-beam');
  const outline = zone.object.getObjectByName('mana-zone-edge-outline');
  const curtain = zone.object.getObjectByName('mana-zone-edge-curtain');
  const markers = zone.object.getObjectByName('mana-zone-edge-markers');
  const sparks = zone.object.getObjectByName('mana-zone-edge-motes');
  assert.ok(beam && outline && curtain && markers && sparks, 'centre and perimeter elements exist');
  assert.equal(curtain.material.side, THREE.DoubleSide, 'boundary is visible inside and outside');
  assert.ok(beam.material.opacity < outline.material.opacity * 0.1, 'centre is much dimmer than the edge');
  const contact = radius * Math.sqrt(1 - MANA_ZONE_SPHERE_LIFT ** 2);
  for (const element of ['fire', 'dark']) {
    const signature = zone.object.getObjectByName(`mana-zone-signature-${element}`);
    assert.ok(signature?.children.length > 0);
    for (const mesh of signature.children) {
      assert.ok(Math.hypot(mesh.position.x, mesh.position.z) > contact * 0.89, `${element} begins at the edge`);
    }
  }
  zone.update(0.6, 22);
  for (const element of ['fire', 'dark']) {
    for (const mesh of zone.object.getObjectByName(`mana-zone-signature-${element}`).children) {
      assert.ok(Math.hypot(mesh.position.x, mesh.position.z) > contact * 0.88, `${element} remains at the edge`);
      assert.ok(mesh.position.y >= 0, 'signature stays above level ground');
    }
  }
  assert.equal(markers.geometry.attributes.position.count, 128);
  assert.equal(sparks.geometry.attributes.position.count, 192);
  zone.dispose();
});

test('the visible boundary follows uneven terrain and the spherical rule', () => {
  const radius = 33;
  const ground = (x, z) => 1 + 0.02 * x + 0.01 * z;
  const zone = buildManaZone(radius, 0x11aaff, { groundOffsetAt: ground });
  const positions = zone.object.getObjectByName('mana-zone-edge-outline').geometry.attributes.position;
  for (let i = 0; i < positions.count; i++) {
    const x = positions.getX(i), y = positions.getY(i) - 0.12, z = positions.getZ(i);
    assert.ok(Math.abs(y - ground(x, z)) < 0.001, 'outline meets terrain');
    const distance = Math.hypot(x, y - radius * MANA_ZONE_SPHERE_LIFT, z);
    assert.ok(Math.abs(distance - radius) < 0.001, 'outline follows sphere boundary');
  }
  zone.dispose();
});

test('volume and edge motes stay within the domain and animate', () => {
  const radius = 33;
  const zone = buildManaZone(radius, 0x77bbff, { elements: ['water'] });
  const volume = zone.object.getObjectByName('mana-zone-volume-motes').geometry.attributes.position;
  for (let i = 0; i < volume.count; i++) {
    assert.ok(Math.hypot(volume.getX(i), volume.getZ(i)) <= radius, 'interior particles are not scaled twice');
  }
  const sparks = zone.object.getObjectByName('mana-zone-edge-motes').geometry.attributes.position;
  const before = sparks.getY(0);
  zone.update(0.5, 22);
  assert.notEqual(sparks.getY(0), before, 'edge particles rise');
  zone.dispose();
});

test('floating rune circles are batched, surround the terrain-aware edge, and animate', () => {
  const zone = buildManaZone(24, 0x77bbff, { groundOffsetAt: () => 2 });
  const rings = zone.object.getObjectByName('mana-zone-floating-circles');
  assert.ok(rings?.isInstancedMesh);
  assert.equal(rings.count, 24);
  const before = new THREE.Matrix4(), after = new THREE.Matrix4();
  rings.getMatrixAt(0, before);
  const position = new THREE.Vector3().setFromMatrixPosition(before);
  assert.ok(position.y > 6 && Math.hypot(position.x, position.z) > 20);
  zone.update(0.5, 20);
  rings.getMatrixAt(0, after);
  assert.notDeepEqual(before.elements, after.elements);
  zone.dispose();
});

/* ------------------------------------------------- the consecutive contract */

test('the echoes carry half power', () => {
  assert.equal(CONSECUTIVE_POWER, 0.5);
});

test('the word burns gold; the sigils wear the main circle', () => {
  // Gold is the *word's* identity — the typed word in the chant mirror and
  // the halo around the hero circle — so the palette constants stay, and the
  // sigils themselves take the main circle's base colour (see test-sigils).
  assert.equal(CONSECUTIVE_GLOW.color, 0xffd166);
  assert.equal(CONSECUTIVE_GLOW.accent, 0xfffbe8);
  // The storm is fast and short: a bolt every 0.45 s inside 3.5 s.
  assert.equal(CONSECUTIVE_CADENCE, 0.45);
  assert.equal(CONSECUTIVE_WINDOW, 3.5);
});

test('the word costs double the mana of the spell itself', () => {
  const cheap = consecutivePlan({ power: 1, manaCost: 12 });
  assert.equal(cheap.cost, 12, "the surcharge is the spell's own price again");
  assert.equal(cheap.totalCost, 24, 'double, exactly');
  const dear = consecutivePlan({ power: 3, manaCost: 40 });
  assert.equal(dear.totalCost, 80);
  // A broken figure falls back to a plain cast, never to a negative bill.
  const broken = consecutivePlan({ power: 1, manaCost: 0 });
  assert.equal(broken.totalCost, 0);
});

test('consecutive reduces only the main hit to 90% and keeps echoes at 40% of the original', () => {
  assert.equal(CONSECUTIVE_MAIN_DAMAGE, 0.9);
  assert.equal(CONSECUTIVE_DAMAGE, 0.4);
  for (const total of [0, 1, 2, 7, 23, 100, 301]) {
    const shots = consecutiveVolley({ random: () => 0 });
    const parts = consecutiveDamage(total, shots.length);
    assert.equal(parts.main, Math.round(total * 0.9));
    assert.equal(parts.echoes.length, shots.length);
    assert.ok(parts.echoes.every((hit) => hit === Math.round(total * 0.4)));
  }
  assert.deepEqual(consecutiveDamage(100, 7), { main: 90, echoes: Array(7).fill(40) });
  assert.deepEqual(consecutiveDamage(23, 0), { main: 21, echoes: [] });
  assert.deepEqual(consecutiveDamage(-10, 2), { main: 0, echoes: [0, 0] });
  assert.deepEqual(consecutiveDamage(NaN, 2), { main: 0, echoes: [0, 0] });
});

test('the stream fires one bolt after another, alternating sigils', () => {
  const shots = consecutiveVolley({ random: () => 0 });
  // 0.45, 0.90, 1.35, 1.80, 2.25, 2.70, 3.15 — seven bolts, and the eighth
  // (3.60) is past the window. Fast, and *short*.
  assert.equal(shots.length, 7, `a fast, short storm, got ${shots.length}`);
  // Sorted by delay, alternating sides, starting on the left.
  for (let i = 1; i < shots.length; i++) {
    assert.ok(shots[i].delay > shots[i - 1].delay, 'delays increase');
    assert.notEqual(shots[i].side, shots[i - 1].side, 'sides alternate');
  }
  assert.equal(shots[0].side, -1);
  assert.equal(shots[0].delay, 0.45, 'the first bolt leaves with a clean start');
});

test('the stream keeps its cadence and lands inside the window, jitter or no jitter', () => {
  for (const roll of [() => 0, () => 0.5, () => 1]) {
    const shots = consecutiveVolley({ random: roll });
    // The jitter shifts the start, never the shape: still seven bolts.
    assert.equal(shots.length, 7, 'the stream keeps its length, jitter or no jitter');
    const last = shots[shots.length - 1];
    assert.ok(last.delay <= CONSECUTIVE_WINDOW + 1e-9, 'the last bolt lands inside the window');
    for (let i = 1; i < shots.length; i++) {
      const gap = shots[i].delay - shots[i - 1].delay;
      assert.ok(
        Math.abs(gap - CONSECUTIVE_CADENCE) < 1e-6,
        `the stream keeps its cadence (gap ${gap})`,
      );
    }
  }
});

for (const r of results) {
  const mark = r.ok ? '\u001b[32m ok \u001b[0m' : '\u001b[31mFAIL\u001b[0m';
  console.log(`  ${mark}  ${r.name}`);
  if (!r.ok) console.error(r.err);
}
console.log(`\n\u001b[1m${results.length - failed} passed\u001b[0m${failed ? `, \u001b[31m${failed} failed\u001b[0m` : ''}`);
process.exit(failed ? 1 : 0);