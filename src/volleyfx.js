/**
 * MAGE ARENA — the consecutive volley's circles.
 *
 * The word "consecutive" in a chant is a promise: two more magic circles open
 * beside the first one, and each of them throws. This module owns the *look* of
 * those two circles and nothing else — the schedule, the damage and the mana all
 * live in `consecutive.js` and `main.js`.
 *
 * The circles appear the instant the word is spoken, not when the spell fires:
 * they snap open beside the caster's ritual anchor — the "first circle" at their
 * feet — and stay there for the whole wind-up, each one tied to the centre dot
 * by a beam of aim with a tip resting on it. When the spell fires, the beams
 * fold away, the circles anchor to the world where they stand, and the volley's
 * shots leave from the circle positions handed back by `lock()`.
 *
 * Lifecycle:
 *   `open(spec)`       the word was spoken — two circles appear beside the caster
 *   `stepTracking()`   every wind-up frame — the circles follow the caster and
 *                      keep their beams aimed at the centre dot
 *   `lock(spec)`       the spell fired — beams fold, circles anchor, and the
 *                      world anchors for the shot origins are returned. With no
 *                      tracking volley (a basic spell has no wind-up) the circles
 *                      open and anchor in the same frame.
 *   `abortTracking()`  the cast broke or the caster fell — the circles go dark
 *   `update(dt)`       every frame — locked volleys live out their life and fade
 *   `disposeAll()`     leaving the session — everything goes at once
 */

import * as THREE from 'three';
import { groundHeight } from './world.js';

/** How far beside the centre dot each circle stands, in metres. */
export const VOLLEY_OFFSET = 3.1;
/** The radius of one volley circle. */
export const VOLLEY_RADIUS = 1.25;

const UP = new THREE.Vector3(0, 1, 0);
const _dir = new THREE.Vector3();

/** Shared geometry for the aim beam and its tip — one allocation for the page. */
const BEAM_GEO = new THREE.CylinderGeometry(0.03, 0.03, 1, 6, 1, true);
const TIP_GEO = new THREE.ConeGeometry(0.1, 0.28, 8);

/** Additive, transparent, unlit — the house style for spell light. */
function glowMat(color, opacity) {
  return new THREE.MeshBasicMaterial({
    color,
    transparent: true,
    opacity,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
}

/** A small cloud of motes rising inside one circle. */
function makeMotes(count, radius, height, color) {
  const geo = new THREE.BufferGeometry();
  const pos = new Float32Array(count * 3);
  const seed = [];
  for (let i = 0; i < count; i++) {
    seed.push({
      angle: Math.random() * Math.PI * 2,
      radius: Math.random() * radius,
      rise: Math.random(),
      speed: 0.4 + Math.random() * 0.9,
    });
  }
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const mat = new THREE.PointsMaterial({
    color,
    size: 0.075,
    transparent: true,
    opacity: 0.7,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    sizeAttenuation: true,
  });
  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;
  points.userData = { seed, radius, height, pos };
  return points;
}

function stepMotes(points, dt, t) {
  const { seed, radius, height, pos } = points.userData;
  for (let i = 0; i < seed.length; i++) {
    const s = seed[i];
    const rise = (s.rise + t * s.speed * 0.4) % 1;
    const r = s.radius * (0.5 + rise * 0.5);
    pos[i * 3] = Math.cos(s.angle + t * 0.5) * r;
    pos[i * 3 + 1] = 0.05 + rise * height;
    pos[i * 3 + 2] = Math.sin(s.angle + t * 0.5) * r;
  }
  points.geometry.attributes.position.needsUpdate = true;
}

/**
 * One circle: a rim, an inner ring, a centre dot, twelve rune ticks, two
 * orbit rings, a short column of light and a cloud of motes. Returns the pieces
 * `createVolleyFx` needs to place, aim, fade and dispose it.
 */
function buildCircle(color, accent) {
  const group = new THREE.Group();
  const R = VOLLEY_RADIUS;
  const parts = [];
  const add = (mat, base) => { parts.push({ mat, base }); return mat; };

  // The hard boundary line.
  const rimMat = add(glowMat(accent, 0.85), 0.85);
  const rim = new THREE.Mesh(new THREE.RingGeometry(R * 0.93, R, 64), rimMat);
  rim.rotation.x = -Math.PI / 2;
  rim.position.y = 0.02;
  group.add(rim);

  // An inner ring, so it reads as a magic circle rather than a hoop.
  const innerMat = add(glowMat(color, 0.55), 0.55);
  const inner = new THREE.Mesh(new THREE.RingGeometry(R * 0.55, R * 0.61, 48), innerMat);
  inner.rotation.x = -Math.PI / 2;
  inner.position.y = 0.024;
  group.add(inner);

  // The centre dot — the same motif the ritual anchor keeps at its core, and
  // what the aim beams rest their tips on.
  const dotMat = add(glowMat(0xffffff, 0.9), 0.9);
  const dot = new THREE.Mesh(new THREE.CircleGeometry(R * 0.12, 20), dotMat);
  dot.rotation.x = -Math.PI / 2;
  dot.position.y = 0.03;
  group.add(dot);

  // Twelve rune ticks on their own turning group.
  const runes = new THREE.Group();
  const runeMat = add(glowMat(accent, 0.62), 0.62);
  const runeGeo = new THREE.PlaneGeometry(R * 0.055, R * 0.2);
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const tick = new THREE.Mesh(runeGeo, runeMat);
    tick.position.set(Math.cos(a) * R * 0.77, 0.026, Math.sin(a) * R * 0.77);
    tick.rotation.x = -Math.PI / 2;
    tick.rotation.z = -a;
    runes.add(tick);
  }
  group.add(runes);

  // Two tilted orbit rings — the circle is a machine, not a decal.
  const orbits = [];
  for (let i = 0; i < 2; i++) {
    const m = add(glowMat(i ? color : accent, 0.4), 0.4);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(R * (0.72 + i * 0.14), 0.016, 6, 56), m);
    ring.position.y = 0.34 + i * 0.24;
    ring.rotation.x = Math.PI / 2 - 0.3 + i * 0.5;
    group.add(ring);
    orbits.push({ ring, rate: (i ? -1 : 1) * (0.9 + i * 0.6) });
  }

  // A short column of light at the centre: what the circle is about to throw.
  const colMat = add(glowMat(color, 0.2), 0.2);
  const column = new THREE.Mesh(
    new THREE.CylinderGeometry(R * 0.16, R * 0.3, 1.7, 10, 1, true),
    colMat,
  );
  column.position.y = 0.85;
  group.add(column);

  const motes = makeMotes(14, R * 0.85, 2.1, accent);
  group.add(motes);

  let t = 0;
  let fade = 1;

  function update(dt) {
    t += dt;
    const env = Math.min(1, t / 0.22) * fade;
    for (const { mat, base } of parts) mat.opacity = base * env;
    runes.rotation.y -= dt * 0.9;
    inner.rotation.z += dt * 0.5;
    dot.scale.setScalar(1 + Math.sin(t * 5.5) * 0.18);
    for (const o of orbits) o.ring.rotation.z += dt * o.rate;
    colMat.opacity = 0.2 * env * (0.6 + 0.4 * Math.sin(t * 3.1));
    motes.material.opacity = 0.7 * env;
    stepMotes(motes, dt, t);
  }

  function dispose() {
    group.traverse((obj) => {
      if (obj.geometry) obj.geometry.dispose();
      if (obj.material) obj.material.dispose();
    });
    group.parent?.remove(group);
    motes.geometry.dispose();
  }

  return { group, update, dispose, setFade: (v) => { fade = v; }, get t() { return t; } };
}

/**
 * The volley-circle owner. One instance per session, created next to the
 * ritual layer in `main.js`.
 *
 * @param {THREE.Scene} scene
 */
export function createVolleyFx(scene) {
  /** The volley opening beside a cast in progress, or null. */
  let tracking = null;
  /** Volleys that fired and are living out their life on the ground. */
  const locked = [];

  function makeEntry(color, accent, side) {
    const built = buildCircle(color, accent);
    scene.add(built.group);
    // The aim beam and its tip live in the world, not under the circle: they
    // stretch between two moving points and fold away at release.
    const beamMat = glowMat(accent, 0);
    const beam = new THREE.Mesh(BEAM_GEO, beamMat);
    beam.frustumCulled = false;
    const tipMat = glowMat(0xffffff, 0);
    const tip = new THREE.Mesh(TIP_GEO, tipMat);
    tip.frustumCulled = false;
    scene.add(beam);
    scene.add(tip);
    return { side, ...built, beam, tip, beamMat, tipMat };
  }

  function placeAt(entry, x, z) {
    entry.group.position.set(x, groundHeight(x, z), z);
  }

  /** Stretch one circle's beam to the centre dot and rest the tip on it. */
  function aimEntry(entry, dotX, dotY, dotZ, t) {
    const g = entry.group.position;
    const ax = g.x;
    const ay = g.y + 0.1;
    const az = g.z;
    const dx = dotX - ax;
    const dy = dotY + 0.1 - ay;
    const dz = dotZ - az;
    const len = Math.max(0.001, Math.hypot(dx, dy, dz));
    entry.beam.position.set((ax + dotX) / 2, (ay + dotY + 0.1) / 2, (az + dotZ) / 2);
    entry.beam.scale.set(1, len, 1);
    entry.beam.quaternion.setFromUnitVectors(UP, _dir.set(dx / len, dy / len, dz / len));
    entry.tip.position.set(dotX - (dx / len) * 0.42, dotY + 0.1 - (dy / len) * 0.42, dotZ - (dz / len) * 0.42);
    entry.tip.quaternion.copy(entry.beam.quaternion);
    const pulse = 0.32 + 0.16 * Math.sin(t * 7 + entry.side * 2.1);
    entry.beamMat.opacity = pulse;
    entry.tipMat.opacity = Math.min(1, pulse + 0.3);
  }

  function foldBeam(entry) {
    if (!entry.beam) return;
    scene.remove(entry.beam);
    scene.remove(entry.tip);
    entry.beamMat.dispose();
    entry.tipMat.dispose();
    entry.beam = null;
    entry.tip = null;
    entry.beamMat = null;
    entry.tipMat = null;
  }

  /**
   * The word was spoken: two circles snap open beside the caster, beams already
   * aimed at the centre dot. Any volley still tracking is replaced — a second
   * word cannot stack a third and fourth circle on a cast that never fired.
   */
  function open({ color = 0xd8c8ff, accent = 0xffffff, position = null, yaw = 0 } = {}) {
    if (!position) return;
    abortTracking();
    tracking = { circles: [], t: 0 };
    const rx = Math.cos(yaw);
    const rz = -Math.sin(yaw);
    for (const side of [-1, 1]) {
      const entry = makeEntry(color, accent, side);
      placeAt(entry, position.x + rx * side * VOLLEY_OFFSET, position.z + rz * side * VOLLEY_OFFSET);
      tracking.circles.push(entry);
    }
  }

  /**
   * One wind-up frame: the circles stay beside the caster — the centre dot moves
   * with them — and their beams keep resting on it.
   */
  function stepTracking(dt, position, yaw) {
    if (!tracking || !position) return;
    tracking.t += dt;
    const rx = Math.cos(yaw);
    const rz = -Math.sin(yaw);
    const dotY = groundHeight(position.x, position.z);
    // Snappy, not teleported: the circles keep up with a walking mage and still
    // read as being *drawn* beside him rather than glued to him.
    const f = 1 - Math.exp(-16 * dt);
    for (const entry of tracking.circles) {
      const tx = position.x + rx * entry.side * VOLLEY_OFFSET;
      const tz = position.z + rz * entry.side * VOLLEY_OFFSET;
      entry.group.position.x += (tx - entry.group.position.x) * f;
      entry.group.position.z += (tz - entry.group.position.z) * f;
      entry.group.position.y += (groundHeight(entry.group.position.x, entry.group.position.z) - entry.group.position.y) * f;
      entry.update(dt);
      if (entry.beam) aimEntry(entry, position.x, dotY, position.z, tracking.t);
    }
  }

  /**
   * The spell fired. Beams fold, the circles anchor to the world where they
   * stand, and the shot origins are handed back.
   *
   * @returns {Array<{side:number,x:number,y:number,z:number}>} one per circle
   */
  function lock({ color = 0xd8c8ff, accent = 0xffffff, position = null, yaw = 0, life = 6.4 } = {}) {
    let circles;
    if (tracking) {
      circles = tracking.circles;
      tracking = null;
    } else {
      // No wind-up to track through (a basic spell): open and anchor at once.
      if (!position) return [];
      open({ color, accent, position, yaw });
      circles = tracking.circles;
      tracking = null;
    }
    for (const entry of circles) {
      entry.setFade(1);
      foldBeam(entry);
    }
    locked.push({ circles, t: 0, life: Math.max(0.5, life) });
    return circles.map((e) => ({
      side: e.side,
      x: e.group.position.x,
      y: e.group.position.y,
      z: e.group.position.z,
    }));
  }

  /** The cast broke or the caster fell: the promise is withdrawn. */
  function abortTracking() {
    if (!tracking) return;
    for (const entry of tracking.circles) {
      foldBeam(entry);
      entry.dispose();
    }
    tracking = null;
  }

  /** Advance every locked volley; the expired ones fold away. */
  function update(dt) {
    for (let i = locked.length - 1; i >= 0; i--) {
      const v = locked[i];
      v.t += dt;
      const remain = v.life - v.t;
      for (const entry of v.circles) {
        entry.update(dt);
        entry.setFade(remain < 0.7 ? Math.max(0, remain / 0.7) : 1);
      }
      if (remain <= 0) {
        for (const entry of v.circles) entry.dispose();
        locked.splice(i, 1);
      }
    }
  }

  /** Everything, everywhere, gone — leaving the session. */
  function disposeAll() {
    abortTracking();
    for (const v of locked) {
      for (const entry of v.circles) entry.dispose();
    }
    locked.length = 0;
  }

  return { open, stepTracking, lock, abortTracking, update, disposeAll };
}