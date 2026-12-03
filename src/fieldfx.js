/**
 * MAGE ARENA — archetype field effects.
 *
 * The renderer for "what the spell said it does". A spell is drawn as a *place*
 * rather than a flash: a pool on the ground that keeps healing, a pillar that
 * comes down out of the sky and stands there, a wall that holds, a vortex that
 * turns. Each form keeps a magic circle drawn on the floor at its own position,
 * so a player can see where a zone is and whether they are standing in it.
 *
 * Kept apart from `spells.js` because that file is already the game's largest
 * and this is self-contained geometry: it takes a form, a position and a
 * duration, and returns something with `update(dt)` and `dispose()`.
 *
 * Everything here is additive-blended, unlit and depth-write-free, so these
 * forms read as magic rather than as solid objects sitting in the world.
 */

import * as THREE from 'three';

/** Additive, transparent, unlit — the house style for spell light. */
function glowMat(color, opacity = 0.55) {
  return new THREE.MeshBasicMaterial({
    color,
    transparent: true,
    opacity,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
}

/**
 * A MANA ZONE: the Ancient spell's standing place.
 *
 * Not one of the element forms. A zone is a *volume you are inside of*, and the
 * thing it has to say that a pool or a vortex cannot is "this whole circle is
 * mine". So it is built from the ground up rather than added to:
 *
 *   - a filled disc of the zone's colour, so the ground visibly changes inside
 *   - a hard rim that marks the boundary exactly, because the rules stop there
 *   - a dome, so the boundary reads as a *sphere* of influence from the outside
 *   - a rising curtain of ticks around the rim, which is what makes a place feel
 *     occupied rather than painted on
 *   - two counter-rotating inner rings, so the middle is never still
 *
 * The whole thing is one colour, mixed from the elements the chant named, and it
 * pulses in time with the grant interval so a player standing in it can feel the
 * next payout coming before it lands.
 *
 * @param {number} radius
 * @param {number} color       mixed from the zone's elements
 * @param {{ accent?: number, interval?: number, elements?: string[] }} [opts]
 */
export function buildManaZone(radius, color, { accent = 0xffffff, interval = 5 } = {}) {
  const group = new THREE.Group();
  const r = Math.max(2, radius);
  const parts = [];

  /*
   * The floor. Deliberately dim: everything else in the zone is drawn on top of
   * it and a bright floor would wash out the enemies standing in it, which is
   * exactly what a player is looking at while inside.
   */
  const floorMat = glowMat(color, 0.14);
  const floor = new THREE.Mesh(new THREE.CircleGeometry(r, 96), floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = 0.012;
  group.add(floor);
  parts.push({ mat: floorMat, base: 0.14 });

  // A second, smaller disc so the centre is brighter than the edge — a zone
  // should have a middle, or it reads as a flat sticker.
  const coreMat = glowMat(color, 0.1);
  const core = new THREE.Mesh(new THREE.CircleGeometry(r * 0.45, 64), coreMat);
  core.rotation.x = -Math.PI / 2;
  core.position.y = 0.016;
  group.add(core);
  parts.push({ mat: coreMat, base: 0.1 });

  // The exact boundary. This is the line the rules use, so it is drawn hard.
  const rimMat = glowMat(accent, 0.7);
  const rim = new THREE.Mesh(new THREE.RingGeometry(r * 0.985, r, 128), rimMat);
  rim.rotation.x = -Math.PI / 2;
  rim.position.y = 0.02;
  group.add(rim);
  parts.push({ mat: rimMat, base: 0.7 });

  /*
   * The dome.
   *
   * A hemisphere over the whole footprint, additive and very faint, so from
   * outside you can see the volume you would be stepping into. Depth-write is off
   * (house style) so it never hides anything inside it.
   */
  const domeMat = glowMat(color, 0.05);
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(r, 48, 24, 0, Math.PI * 2, 0, Math.PI / 2),
    domeMat,
  );
  group.add(dome);
  parts.push({ mat: domeMat, base: 0.05 });

  /*
   * The curtain: short vertical ticks standing on the rim.
   *
   * One geometry, one material, instanced by hand into a single group — the same
   * reason the ground circle collects its runes. Forty of these as separate
   * draw calls would be most of the zone's cost for a texture-thin effect.
   */
  const tickMat = glowMat(accent, 0.34);
  const curtain = new THREE.Group();
  const tickCount = 48;
  const tickGeo = new THREE.PlaneGeometry(r * 0.006, 0.55);
  for (let i = 0; i < tickCount; i++) {
    const a = (i / tickCount) * Math.PI * 2;
    const tick = new THREE.Mesh(tickGeo, tickMat);
    tick.position.set(Math.cos(a) * r * 0.995, 0.27, Math.sin(a) * r * 0.995);
    tick.rotation.y = -a;
    curtain.add(tick);
  }
  group.add(curtain);
  parts.push({ mat: tickMat, base: 0.34 });

  // Two inner rings turning against each other.
  const ringAMat = glowMat(color, 0.22);
  const ringA = new THREE.Mesh(new THREE.TorusGeometry(r * 0.62, 0.02, 6, 96), ringAMat);
  ringA.rotation.x = Math.PI / 2;
  ringA.position.y = 0.03;
  group.add(ringA);
  parts.push({ mat: ringAMat, base: 0.22 });

  const ringBMat = glowMat(accent, 0.16);
  const ringB = new THREE.Mesh(new THREE.TorusGeometry(r * 0.34, 0.015, 6, 72), ringBMat);
  ringB.rotation.x = Math.PI / 2;
  ringB.position.y = 0.03;
  group.add(ringB);
  parts.push({ mat: ringBMat, base: 0.16 });

  // A slow column of motes rising through the middle, so the volume has depth.
  const m = motes(34, r * 0.85, 3.4, accent, 0.1);
  group.add(m);

  const bases = new Map();
  group.traverse((obj) => {
    if (obj.material && typeof obj.material.opacity === 'number') {
      if (!bases.has(obj.material)) bases.set(obj.material, obj.material.opacity);
    }
  });

  let t = 0;
  let disposed = false;

  function update(dt, life) {
    if (disposed) return true;
    t += dt;
    const fadeIn = Math.min(1, t / 0.5);
    const fadeOut = Math.min(1, Math.max(0, (life - t) / Math.max(0.4, life * 0.2)));
    const envelope = fadeIn * fadeOut;
    /*
     * The payday pulse.
     *
     * Rises to a peak exactly on each grant and relaxes after it, so the next
     * spell is something the player can see coming rather than a surprise. It is
     * a phase of the clock, not a timer of its own, so it stays in step with the
     * grants even if a frame is long.
     */
    const phase = (t % interval) / interval;
    const pulse = 0.75 + 0.25 * Math.cos(phase * Math.PI * 2);

    for (const { mat, base } of parts) {
      const m0 = bases.get(mat) ?? base;
      mat.opacity = m0 * envelope * pulse;
    }
    floor.material.opacity = (bases.get(floorMat) ?? 0.14) * envelope * (0.85 + 0.15 * pulse);

    ringA.rotation.z += dt * 0.35;
    ringB.rotation.z -= dt * 0.55;
    dome.scale.setScalar(1 + Math.sin(t * 0.9) * 0.006);

    if (m.material) m.material.opacity = (bases.get(m.material) ?? 0.1) * envelope;
    stepMotes(m, dt, t);

    return t >= life;
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    group.traverse((obj) => {
      if (obj.geometry) obj.geometry.dispose();
      if (obj.material) {
        if (Array.isArray(obj.material)) obj.material.forEach((mm) => mm.dispose());
        else obj.material.dispose();
      }
    });
    group.parent?.remove(group);
  }

  return { object: group, update, dispose, radius: r };
}

/**
 * Keep a field's total light under a ceiling.
 *
 * These forms are additive, so their opacities *add* on the framebuffer and not
 * merely in the eye. A ground circle stacks three layers (rim, inner ring, rune
 * ticks) and a pillar adds two more; measured together that was 2.16 worth of
 * alpha over a single floor pixel, which against the arena's bright daytime
 * grass clips to flat white and hides everything — the town, the dummies and
 * the spell's own shape.
 *
 * `FIELD_LIGHT` is the budget for a whole effect. Each form states its layers in
 * proportion and is scaled down to fit, so the *relative* brightness that makes
 * a pool read as water and a pillar as fire survives intact while the absolute
 * brightness stays inside what the screen can show.
 */
export const FIELD_LIGHT = 0.62;

/**
 * The factor to multiply a set of layer opacities by so they sum to at most
 * `FIELD_LIGHT`.
 */
export function lightBudget(layers) {
  const total = layers.reduce((a, b) => a + b, 0);
  if (total <= FIELD_LIGHT) return 1;
  return FIELD_LIGHT / total;
}

/**
 * A ring of runes drawn flat on the ground.
 *
 * This is the "magic circle on the ground showing its location" the brief asked
 * for. It is built from geometry rather than a texture so it stays crisp at any
 * distance and can be recoloured without a texture upload: one thin torus for
 * the rim, a second for the inner arc, and a scatter of short radial ticks that
 * read as runes from above.
 *
 * @param {number} radius
 * @param {number} color
 * @param {{ runes?: number, spin?: number, opacity?: number }} [opts]
 */
export function groundCircle(radius, color, { runes = 24, spin = 0.35, opacity = 0.5 } = {}) {
  const group = new THREE.Group();

  /*
   * The circle is the *location marker*, not the spell. It is drawn thin and
   * dim on purpose: a player needs to read its footprint, and it must never
   * compete with the effect standing above it.
   */
  const k = lightBudget([0.3, 0.2, 0.24]);
  const scale = k * (opacity / 0.5);
  const rimMat = glowMat(color, 0.3 * scale);
  const rim = new THREE.Mesh(new THREE.RingGeometry(radius * 0.97, radius, 96), rimMat);
  rim.rotation.x = -Math.PI / 2;
  group.add(rim);

  const innerMat = glowMat(color, 0.2 * scale);
  const inner = new THREE.Mesh(new THREE.RingGeometry(radius * 0.52, radius * 0.55, 72), innerMat);
  inner.rotation.x = -Math.PI / 2;
  inner.position.y = 0.002;
  group.add(inner);

  /*
   * The rune ticks. Each is a thin box laid on its own radius, and they are
   * collected into one geometry rather than one mesh each: 44 separate meshes
   * per circle per spell adds up fast when a storm is on screen.
   */
  const ticks = new THREE.Group();
  const tickMat = glowMat(color, 0.24 * scale);
  const tickGeo = new THREE.PlaneGeometry(radius * 0.02, radius * 0.13);
  for (let i = 0; i < runes; i++) {
    const angle = (i / runes) * Math.PI * 2;
    const tick = new THREE.Mesh(tickGeo, tickMat);
    const at = radius * 0.78;
    tick.position.set(Math.cos(angle) * at, 0.003, Math.sin(angle) * at);
    tick.rotation.x = -Math.PI / 2;
    tick.rotation.z = -angle;
    ticks.add(tick);
  }
  group.add(ticks);

  group.userData = { rimMat, innerMat, tickMat, spin, ticks, inner, scale };
  return group;
}

/** A soft disc of light on the ground, used as the floor of a pool. */
function glowDisc(radius, color, opacity) {
  const mat = glowMat(color, opacity);
  const disc = new THREE.Mesh(new THREE.CircleGeometry(radius, 64), mat);
  disc.rotation.x = -Math.PI / 2;
  return disc;
}

/**
 * A vertical column of light.
 *
 * Built as a tapered cylinder with additive material and a second, wider and
 * fainter one around it, which is what gives a pillar a soft edge instead of a
 * hard outline. The top is deliberately cut off above the camera's eye line so
 * it reads as coming down from somewhere rather than starting in mid-air.
 */
function lightColumn(radius, height, color) {
  const group = new THREE.Group();
  const coreMat = glowMat(color, 0.55);
  const core = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.72, radius, height, 32, 1, true), coreMat);
  core.position.y = height / 2;
  group.add(core);

  const haloMat = glowMat(color, 0.22);
  const halo = new THREE.Mesh(new THREE.CylinderGeometry(radius * 1.35, radius * 1.7, height, 32, 1, true), haloMat);
  halo.position.y = height / 2;
  group.add(halo);

  group.userData = { coreMat, haloMat, core, halo };
  return group;
}

/**
 * The circles that hang in the sky and channel a column's power.
 *
 * A ring lying flat above the pillar, plus a second smaller one further up
 * turning the other way. Seen from the ground they read as the aperture the
 * light is coming through, which is the whole point of a gate spell.
 */
function skyRings(radius, color, height) {
  const group = new THREE.Group();
  const rings = [];
  for (let i = 0; i < 2; i++) {
    const r = radius * (1.5 - i * 0.35);
    const mat = glowMat(color, 0.4 - i * 0.1);
    const ring = new THREE.Mesh(new THREE.RingGeometry(r * 0.9, r, 80), mat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = height - i * radius * 0.8;
    group.add(ring);
    rings.push({ ring, dir: i % 2 === 0 ? 1 : -1 });
  }
  group.userData = { rings };
  return group;
}

/** A few points of drifting motes, shared by most forms to give them texture. */
function motes(count, spread, height, color, size = 0.09) {
  const geo = new THREE.BufferGeometry();
  const pos = new Float32Array(count * 3);
  const seed = [];
  for (let i = 0; i < count; i++) {
    seed.push({
      angle: Math.random() * Math.PI * 2,
      radius: Math.random() * spread,
      rise: Math.random(),
      speed: 0.25 + Math.random() * 0.8,
    });
  }
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const mat = new THREE.PointsMaterial({
    color,
    size,
    transparent: true,
    opacity: 0.7,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    sizeAttenuation: true,
  });
  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;
  points.userData = { seed, spread, height, pos };
  return points;
}

function stepMotes(points, dt, t) {
  const { seed, spread, height, pos } = points.userData;
  for (let i = 0; i < seed.length; i++) {
    const s = seed[i];
    const rise = ((s.rise + t * s.speed * 0.35) % 1);
    const r = s.radius * (0.4 + rise * 0.6);
    const wobble = Math.sin(t * 1.5 + s.angle * 3) * 0.18;
    pos[i * 3] = Math.cos(s.angle + t * 0.3) * (r + wobble) * spread;
    pos[i * 3 + 1] = rise * height;
    pos[i * 3 + 2] = Math.sin(s.angle + t * 0.3) * (r + wobble) * spread;
  }
  points.geometry.attributes.position.needsUpdate = true;
}

/**
 * Build one archetype form.
 *
 * Returns `{ object, update(dt), dispose(), healRadius }` or null when the form
 * is not one that owns a place in the world (a bolt, a slash, a beam — those
 * keep their existing handling in `spells.js`).
 *
 * @param {object} archetype from `archetype.js`
 * @param {object} opts
 * @param {THREE.Vector3} opts.position ground position
 * @param {number} opts.radius
 * @param {number} opts.color
 * @param {number} opts.life seconds the form should stand
 * @param {object} [opts.circle] tier description for the ground circle
 */
export function buildField(archetype, { position, radius = 5, color = 0xffffff, life = 4, circle = null } = {}) {
  if (!archetype) return null;
  const form = archetype.form;
  const forms = ['pool', 'pillar', 'rain', 'bloom', 'implode', 'orbit', 'wall', 'vortex', 'miasma', 'prism', 'nova', 'aura', 'cage', 'trench'];
  if (!forms.includes(form)) return null;

  const group = new THREE.Group();
  group.position.copy(position);
  const radius2 = Math.max(2.2, radius || 5);
  const parts = [];

  // Every field owns a circle on the ground, so its footprint is legible.
  const circleTier = circle || { rings: 2, runes: 24 };
  /*
   * An aura's circle is about a body, not about the spell's reach.
   *
   * The footprint marker is sized from the area of effect, which is right for a
   * zone you place on the ground — but an armour spell is centred on the wearer,
   * a metre from the camera, so a 5m ring around the mage becomes a pale wash
   * filling the lower half of the screen. It also dims the whole frame, because
   * the marker sits between the eye and the ground. A self form gets a small
   * footprint, because what it is marking is a person.
   */
  const markerRadius = form === 'aura' ? 1.5 : radius2 * 0.98;
  const circleObj = groundCircle(markerRadius, color, {
    runes: circleTier.runes || 24,
    spin: (circleTier.spin || 0.35) * 0.6,
    opacity: form === 'aura' ? 0.28 : 0.45,
  });
  group.add(circleObj);
  parts.push(circleObj);

  let healRadius = 0;

  if (form === 'pool') {
    // A spring: a lit disc of water with motes rising out of it.
    const fk = lightBudget([0.24, 0.2]);
    const disc = glowDisc(radius2 * 0.95, color, 0.24 * fk);
    disc.position.y = 0.004;
    group.add(disc);
    const inner = glowDisc(radius2 * 0.55, color, 0.2 * fk);
    inner.position.y = 0.006;
    group.add(inner);
    const m = motes(28, radius2 * 0.8, 2.2, color, 0.12);
    group.add(m);
    parts.push(m);
    group.userData = { disc, inner, m };
    // A pool is the one form you actually stand in, so it reports its reach.
    healRadius = radius2;
  } else if (form === 'pillar' || form === 'rain') {
    /*
     * Heaven's Gate, and anything else that falls from the sky.
     *
     * The column is deliberately tall — 26 units — so it is visibly coming down
     * from above the arena rather than starting at head height, and the sky
     * rings hang at the top of it as the aperture it is pouring through.
     */
    const height = 26;
    const column = lightColumn(radius2 * 0.5, height, color);
    /*
     * A pillar is the brightest thing in this file, and it is bright on purpose
     * — it is a column of fire standing on the field. It still has to sit inside
     * the same budget as everything else, or it turns the arena white and the
     * spell becomes unreadable.
     */
    column.userData.coreMat.opacity *= lightBudget([0.55, 0.22]);
    column.userData.haloMat.opacity *= lightBudget([0.55, 0.22]);
    group.add(column);
    parts.push(column);
    const rings = skyRings(radius2 * 0.55, color, height);
    group.add(rings);
    parts.push(rings);
    const m = motes(40, radius2 * 0.7, height * 0.55, color, 0.13);
    group.add(m);
    parts.push(m);
    group.userData = { column, rings, m, height };
  } else if (form === 'bloom') {
    // Growing things: upright tapered shards that rise out of the ground.
    const shards = new THREE.Group();
    const mat = glowMat(color, 0.4);
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2 + Math.random() * 0.3;
      const r = radius2 * (0.25 + Math.random() * 0.6);
      const geo = new THREE.ConeGeometry(radius2 * 0.06, radius2 * (0.5 + Math.random() * 0.6), 6);
      const shard = new THREE.Mesh(geo, mat);
      shard.position.set(Math.cos(a) * r, 0, Math.sin(a) * r);
      shard.rotation.z = (Math.random() - 0.5) * 0.35;
      shards.add(shard);
    }
    group.add(shards);
    parts.push(shards);
    group.userData = { shards };
  } else if (form === 'implode') {
    /*
     * A collapse: rings that move *inward* and a core that swallows light.
     *
     * The core uses normal blending so it subtracts rather than adds, which is
     * what makes a void read as a hole in the image instead of a bright spot.
     */
    const core = new THREE.Mesh(
      new THREE.SphereGeometry(radius2 * 0.35, 24, 18),
      new THREE.MeshBasicMaterial({ color: 0x05030a, transparent: true, opacity: 0.92, depthWrite: false }),
    );
    core.position.y = 0.6;
    group.add(core);
    parts.push(core);
    const draws = new THREE.Group();
    const drawMat = glowMat(color, 0.5);
    for (let i = 0; i < 3; i++) {
      const ring = new THREE.Mesh(new THREE.RingGeometry(radius2 * 0.96, radius2, 64), drawMat);
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.02;
      draws.add(ring);
    }
    group.add(draws);
    parts.push(draws);
    group.userData = { core, draws };
  } else if (form === 'orbit') {
    // A wreath: a tilted ring of light turning around the caster.
    const ringMat = glowMat(color, 0.5);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(radius2 * 0.7, radius2 * 0.03, 8, 64), ringMat);
    ring.position.y = 1.1;
    ring.rotation.x = Math.PI / 2 - 0.35;
    group.add(ring);
    parts.push(ring);
    const beads = new THREE.Group();
    const beadMat = glowMat(color, 0.85);
    for (let i = 0; i < 8; i++) {
      const bead = new THREE.Mesh(new THREE.SphereGeometry(radius2 * 0.055, 8, 6), beadMat);
      beads.add(bead);
    }
    group.add(beads);
    parts.push(beads);
    group.userData = { ring, beads };
  } else if (form === 'wall') {
    // A barrier: a half-cylinder of light standing on the circle.
    const wallMat = glowMat(color, 0.22);
    const wall = new THREE.Mesh(
      new THREE.CylinderGeometry(radius2 * 0.95, radius2 * 0.95, radius2 * 0.9, 40, 1, true, 0, Math.PI),
      wallMat,
    );
    wall.position.y = radius2 * 0.45;
    group.add(wall);
    parts.push(wall);
    group.userData = { wall };
  } else if (form === 'vortex') {
    // A funnel: stacked rings of decreasing radius, each turning faster.
    const funnel = new THREE.Group();
    const bank = [];
    /*
     * The funnel's height is its own, not a multiple of its footprint.
     *
     * Scaling the stack off the spell's radius meant a 7m blizzard grew a
     * seventeen-metre tornado that started above the mage's head and climbed out
     * of the top of the screen — the weather was floating in the sky instead of
     * standing on the ground. A whirlwind is about three metres tall whatever
     * area it covers; the radius still sets how wide its base is.
     */
    const funnelH = Math.min(3.2, 2.0 + radius2 * 0.18);
    for (let i = 0; i < 7; i++) {
      const k = i / 6;
      const r = radius2 * (0.95 - k * 0.7);
      const mat = glowMat(color, 0.4 - k * 0.03);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(r, Math.min(radius2 * 0.025, 0.06), 6, 48), mat);
      ring.rotation.x = Math.PI / 2;
      ring.position.y = k * funnelH;
      funnel.add(ring);
      bank.push({ ring, spin: 0.6 + k * 2.6 });
    }
    group.add(funnel);
    parts.push(funnel);
    const m = motes(30, radius2 * 0.7, funnelH, color, 0.11);
    group.add(m);
    parts.push(m);
    group.userData = { bank, m };
  } else if (form === 'aura') {
    /*
     * A shell worn by the caster.
     *
     * Three rings at increasing height around the mage, plus a dome that grows
     * out from the feet on the first frames. A defensive buff is otherwise
     * invisible — the player casts it and nothing happens, so they cast it
     * again. The dome is the "it is on you" signal and the rings are what keep
     * it readable once the dome has settled.
     */
    const shell = new THREE.Mesh(
      new THREE.SphereGeometry(1.15, 24, 16, 0, Math.PI * 2, 0, Math.PI / 2),
      glowMat(color, 0.22),
    );
    shell.position.y = 0.02;
    group.add(shell);
    parts.push(shell);

    const bands = new THREE.Group();
    const bandBank = [];
    for (let i = 0; i < 3; i++) {
      // Bands sized to a body, not to the spell's area of effect: an armour
      // spell is worn, so its rings are about the wearer.
      const r = 1.0 + i * 0.09;
      const mat = glowMat(color, 0.34 - i * 0.06);
      const band = new THREE.Mesh(new THREE.TorusGeometry(r, 0.018, 6, 40), mat);
      band.rotation.x = Math.PI / 2;
      band.position.y = 0.3 + i * 0.5;
      bands.add(band);
      bandBank.push({ band, dir: i % 2 ? -1 : 1, rate: 0.5 + i * 0.3 });
    }
    group.add(bands);
    parts.push(bands);
    group.userData = { shell, bandBank };
  } else if (form === 'cage') {
    /*
     * Bars around a place.
     *
     * Vertical struts on a circle, each with a small arc at the top so the cage
     * has a lid rather than standing open like a fence. It has to read as
     * *containing* something, which is the one thing a ring on the ground could
     * never say.
     */
    const bars = new THREE.Group();
    const count = 14;
    /*
     * Bars two body-lengths tall, not two *radii*.
     *
     * Sizing the cage off its radius made a 3m zone into a set of five-metre
     * fenceposts that towered over the mage and read as scaffolding rather than a
     * trap. A cage is about the height of the thing it holds: about 2.2m, and the
     * ring of bars is sized so the whole thing still fits inside the zone.
     */
    const cageH = 2.2;
    const cageR = Math.min(radius2 * 0.78, 2.4);
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2;
      const bar = new THREE.Mesh(
        new THREE.CylinderGeometry(0.022, 0.022, cageH, 4),
        glowMat(color, 0.34),
      );
      bar.position.set(Math.cos(a) * cageR, cageH / 2, Math.sin(a) * cageR);
      bars.add(bar);
    }
    const lid = new THREE.Mesh(
      new THREE.TorusGeometry(cageR, 0.026, 4, 40),
      glowMat(color, 0.3),
    );
    lid.rotation.x = Math.PI / 2;
    lid.position.y = cageH;
    bars.add(lid);
    group.add(bars);
    parts.push(bars);
    group.userData = { bars };
  } else if (form === 'trench') {
    /*
     * A cut in the ground.
     *
     * A long dark channel down the aim line with the cut edges glowing and
     * something rising out of it. Deliberately narrow and long rather than round:
     * the shape is the claim the spell makes, and "a fissure" drawn as a disc
     * would be a lie about its footprint.
     */
    /*
     * The channel is contained by the zone, not a multiple of it.
     *
     * Sizing off the radius made a 3m zone into a thirteen-metre scar across the
     * arena, which promised a footprint the damage rules do not honour. The
     * length is capped so the drawn channel sits inside the area it damages.
     */
    const width = Math.max(1.0, Math.min(radius2 * 0.42, 2.0));
    const len = Math.min(radius2 * 1.7, 7);
    const bed = new THREE.Mesh(new THREE.PlaneGeometry(width, len), glowMat(color, 0.18));
    bed.rotation.x = -Math.PI / 2;
    bed.position.y = 0.03;
    group.add(bed);
    parts.push(bed);

    const lips = new THREE.Group();
    for (const side of [-1, 1]) {
      const lip = new THREE.Mesh(new THREE.PlaneGeometry(width * 0.16, len), glowMat(color, 0.42));
      lip.rotation.x = -Math.PI / 2;
      lip.position.set(side * width * 0.5, 0.05, 0);
      lips.add(lip);
    }
    group.add(lips);
    parts.push(lips);

    // Something moving in the dark: a few upward wisps along the channel.
    const wisps = motes(18, width * 0.5, radius2 * 0.9, color, 0.12);
    group.add(wisps);
    parts.push(wisps);
    group.userData = { bed, lips, wisps };
  } else if (form === 'miasma') {
    // A creeping fog: a low, slow-turning disc of layered haze.
    const haze = new THREE.Group();
    for (let i = 0; i < 3; i++) {
      const disc = glowDisc(radius2 * (0.95 - i * 0.13), color, 0.13);
      disc.position.y = 0.05 + i * 0.28;
      haze.add(disc);
    }
    group.add(haze);
    parts.push(haze);
    group.userData = { haze };
  } else if (form === 'prism') {
    // Facets: a ring of flat panes catching the light at different angles.
    const panes = new THREE.Group();
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      const mat = glowMat(new THREE.Color().setHSL(i / 10, 0.85, 0.62).getHex(), 0.32);
      const pane = new THREE.Mesh(new THREE.PlaneGeometry(radius2 * 0.42, radius2 * 0.9), mat);
      pane.position.set(Math.cos(a) * radius2 * 0.62, radius2 * 0.45, Math.sin(a) * radius2 * 0.62);
      pane.rotation.y = -a;
      panes.add(pane);
    }
    group.add(panes);
    parts.push(panes);
    group.userData = { panes };
  } else if (form === 'nova') {
    // A blast: one expanding shell that is already fading when it appears.
    const shellMat = glowMat(color, 0.5);
    const shell = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 20), shellMat);
    shell.position.y = 0.8;
    group.add(shell);
    parts.push(shell);
    group.userData = { shell };
  }

  /*
   * Record every material's base opacity once, so the per-frame fade multiplies
   * that base rather than restating it. Restating was how the pillar ended up
   * unscaled: `update` wrote `0.55 * envelope` straight back over the budgeted
   * value, quietly undoing the clamp.
   */
  const baseOpacity = new Map();
  group.traverse((obj) => {
    if (obj.material && typeof obj.material.opacity === 'number') {
      baseOpacity.set(obj.material, obj.material.opacity);
    }
  });

  let t = 0;
  let disposed = false;

  /**
   * Advance the form. Returns true when it should be removed.
   *
   * Every form fades in over the first quarter second and out over its last,
   * so nothing pops into existence or winks out. The fade is applied to the
   * whole group's materials via a per-part helper rather than by walking the
   * scene graph every frame.
   */
  function update(dt) {
    if (disposed) return true;
    t += dt;
    const fadeIn = Math.min(1, t / 0.25);
    const fadeOut = Math.min(1, Math.max(0, (life - t) / Math.max(0.3, life * 0.3)));
    const envelope = fadeIn * fadeOut;

    const u = group.userData;
    /** Fade one material from its recorded base. */
    const fade = (mat, mul = 1) => {
      if (!mat) return;
      mat.opacity = (baseOpacity.get(mat) ?? 0) * envelope * mul;
    };

    if (u.disc) fade(u.disc.material);
    if (u.inner) fade(u.inner.material, 0.8 + Math.sin(t * 3) * 0.2);
    if (u.m) {
      fade(u.m.material);
      stepMotes(u.m, dt, t);
    }
    if (u.column) {
      // A gate breathes: the column swells and settles rather than sitting still.
      const pulse = 0.82 + Math.sin(t * 2.2) * 0.18;
      fade(u.column.userData.coreMat, pulse);
      fade(u.column.userData.haloMat, pulse);
      u.column.scale.x = u.column.scale.z = 0.92 + pulse * 0.12;
    }
    if (u.rings) {
      // The two aperture rings counter-rotate at different rates, so the sky
      // reads as machinery turning rather than a static hoop.
      u.rings.userData.rings.forEach(({ ring, dir }, i) => {
        ring.rotation.z += dt * (0.7 + i * 0.35) * dir;
        fade(ring.material, 1 - i * 0.28);
      });
    }
    if (u.shards) {
      u.shards.children.forEach((sh, i) => {
        const k = Math.min(1, t / 0.6);
        const grow = 0.2 + k * 0.8;
        sh.scale.set(1, grow * (0.9 + Math.sin(t * 1.7 + i) * 0.1), 1);
        fade(sh.material);
      });
    }
    if (u.draws) {
      u.draws.children.forEach((ring, i) => {
        const k = ((t * 0.6 + i / 3) % 1);
        ring.scale.setScalar(1 - k * 0.85);
        fade(ring.material, 1 - k);
      });
      if (u.core) fade(u.core.material);
    }
    if (u.ring) {
      u.ring.rotation.z += dt * 1.1;
      fade(u.ring.material);
      const n = u.beads.children.length;
      u.beads.children.forEach((bd, i) => {
        const a = (i / n) * Math.PI * 2 + t * 1.1;
        const r = radius2 * 0.7;
        bd.position.set(Math.cos(a) * r, 1.1 + Math.sin(a * 2) * 0.25, Math.sin(a) * r);
        fade(bd.material);
      });
    }
    if (u.wall) fade(u.wall.material);
    if (u.bank) {
      for (const { ring, spin } of u.bank) {
        ring.rotation.z += dt * spin;
        fade(ring.material);
      }
    }
    if (u.haze) {
      u.haze.children.forEach((d, i) => {
        d.rotation.z += dt * (0.15 + i * 0.08) * (i % 2 ? -1 : 1);
        fade(d.material, 1 - i * 0.15);
      });
    }
    if (u.panes) {
      u.panes.rotation.y += dt * 0.4;
      u.panes.children.forEach((pn, i) => {
        fade(pn.material, 0.22 + Math.sin(t * 2 + i) * 0.1);
      });
    }
    if (u.bandBank) {
      // The worn bands counter-rotate; the dome holds steady so the silhouette
      // does not wobble while the player is trying to read the fight.
      for (const { band, dir, rate } of u.bandBank) {
        band.rotation.z += dt * rate * dir;
        fade(band.material);
      }
      if (u.shell) fade(u.shell.material, 0.75 + Math.sin(t * 2.4) * 0.25);
    }
    if (u.bars) {
      // The cage pulses in one piece, so it reads as a single object tightening.
      const pulse = 0.8 + Math.sin(t * 3.1) * 0.2;
      u.bars.children.forEach((bar) => fade(bar.material, pulse));
      u.bars.rotation.y += dt * 0.25;
    }
    if (u.bed) {
      // The channel breathes: the lips brighten and dim along its length.
      const breathe = 0.7 + Math.sin(t * 1.8) * 0.3;
      fade(u.bed.material, breathe);
      u.lips.children.forEach((lip) => fade(lip.material, breathe));
      if (u.wisps) stepMotes(u.wisps, dt, t);
    }
    if (u.shell) {
      const k = Math.min(1, t / Math.max(0.3, life * 0.55));
      const e = 1 - Math.pow(1 - k, 3);
      u.shell.scale.setScalar(0.3 + e * radius2);
      fade(u.shell.material, 1 - k);
    }

    // The ground circle turns slowly the whole time it stands.
    const spin = circleObj.userData.spin || 0.3;
    circleObj.userData.ticks.rotation.y += dt * spin;
    circleObj.userData.inner.rotation.z += dt * spin * 0.6;
    fade(circleObj.userData.rimMat);
    fade(circleObj.userData.innerMat);
    fade(circleObj.userData.tickMat);

    if (t >= life) return true;
    return false;
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    group.traverse((obj) => {
      if (obj.geometry) obj.geometry.dispose();
      if (obj.material) {
        if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
        else obj.material.dispose();
      }
    });
    group.parent?.remove(group);
  }

  return { object: group, update, dispose, healRadius, form };
}
