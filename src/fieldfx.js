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
 * The element signature of a domain.
 *
 * A domain is not one shape tinted six ways — a fire domain should *burn* and a
 * water domain should *flow*. Each entry says how that element manifests around
 * the rim: how many shapes, what they are, and how they move. The colour still
 * comes from the mixed palette, so a fire+light domain is gold, but its motion
 * is fire's.
 */
const DOMAIN_ELEMENT = {
  fire: { shape: 'tongue', count: 26, height: 1.5, speed: 2.1, rise: 0.9 },
  water: { shape: 'drop', count: 22, height: 1.0, speed: 1.3, rise: 0.55 },
  air: { shape: 'wisp', count: 30, height: 1.8, speed: 3.2, rise: 1.1 },
  earth: { shape: 'shard', count: 18, height: 1.2, speed: 0.5, rise: 0.3 },
  light: { shape: 'ray', count: 24, height: 2.2, speed: 0.8, rise: 0.7 },
  dark: { shape: 'mote', count: 28, height: 1.6, speed: -1.4, rise: 0.6 },
};

/**
 * A MANA ZONE: a domain, not a puddle.
 *
 * The first version was a disc with a rim — legible, and completely inert. A
 * domain has to feel *occupied*: things are happening at its edge whether or not
 * you are looking at them, and the boundary is a working machine rather than a
 * line drawn on the grass.
 *
 * So the rim is a ring of **casting circles** — one per grant station — each with
 * its own runes turning, each charging and discharging on its own beat. They are
 * the thing that actually pays out a spell every five seconds, so the picture and
 * the rule are the same object rather than two things that happen to be nearby.
 * Inside them: an inner orrery, a sigil at the floor, an element signature that
 * rises off the rim in that element's own motion, and a dome hard enough to read
 * as a wall from outside.
 *
 * @param {number} radius
 * @param {number} color       mixed from the zone's elements
 * @param {{ accent?: number, interval?: number, elements?: string[] }} [opts]
 */
export function buildManaZone(radius, color, { accent = 0xffffff, interval = 5, elements = [] } = {}) {
  const group = new THREE.Group();
  const r = Math.max(2, radius);
  // Every layer's base opacity, collected as it is created so the fade and the
  // payday pulse can multiply the same numbers the layers were built with.
  const parts = [];
  /*
   * Every layer obeys the same ceiling as the element forms.
   *
   * This is the difference between a domain and a flashbang. The floor, three
   * bands, three rim lines, six stations with four layers each, three orrery
   * rings, a sigil, eight petals, two shells and two element signatures all add
   * on the framebuffer, and at their authored opacities the sum went well past
   * what the screen can show — the whole domain clipped to white and the
   * casting circles disappeared into it.
   *
   * `lightBudget` divides the authored values by their total, so the *relative*
   * brightness survives (the rim still reads brighter than the floor, the
   * stations still flash) while the absolute brightness fits. The budget is
   * higher than a single element form's because a domain is a place you stand
   * inside and look at for twenty seconds, not a hit that is over in a quarter
   * of one.
   */
  const budget = (() => {
    /*
     * The authored sum, in the same order the layers are created. Kept as
     * literals rather than collected on the fly so the budget is a number this
     * file can be read for, not something that changes silently when a layer is
     * added somewhere else.
     *
     * The floor is deliberately small and the *structure* — rim, stations,
     * signature — is deliberately large, because that is what has to survive the
     * division: a dim floor makes a place, a bright floor fills the screen.
     */
    /*
     * Weighted by what actually lands on one pixel, not by the sum of everything
     * drawn.
     *
     * The first attempt added every layer's opacity together and divided, which
     * is wrong in the other direction: the six stations sit around the rim and
     * never overlap each other, and the dome covers the whole footprint at a
     * fortieth of the rim's brightness. Summing them as though they stacked put
     * the whole domain at a tenth of its authored brightness and it vanished.
     *
     * What genuinely stacks at the worst point — a station on the rim — is the
     * floor, one band, the rim, the rim's inner line, that station's four layers
     * and the dome. That is the number the budget is set against.
     */
    const worstPixel =
      0.085 +        // floor
      0.05 +         // one band under the station
      1.15 +         // the hard rim
      0.55 +         // the inner rim line
      0.85 + 0.6 + 0.9 + 0.34 + // one station, four layers
      0.62 +         // one element signature
      0.05;          // the dome
    return Math.min(1, DOMAIN_LIGHT / worstPixel);
  })();
  const add = (mat, base) => { parts.push({ mat, base }); return mat; };

  // ---------------------------------------------------------------- the floor
  const floorMat = add(glowMat(color, 0.085 * budget), 0.085 * budget);
  const floor = new THREE.Mesh(new THREE.CircleGeometry(r, 96), floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = 0.012;
  group.add(floor);

  /*
   * The floor is banded rather than flat.
   *
   * A single disc reads as a sticker. Concentric bands that brighten toward the
   * middle give it a centre of gravity, which is what makes the eye read the
   * zone as a *place* with a middle rather than an area with a boundary.
   */
  const bands = [];
  for (let i = 0; i < 3; i++) {
    const br = r * (0.82 - i * 0.22);
    const m = add(glowMat(color, 0.05 * budget), 0.05 * budget);
    const ring = new THREE.Mesh(new THREE.RingGeometry(br * 0.97, br, 96), m);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.014 + i * 0.001;
    group.add(ring);
    bands.push({ ring, m, spin: (i % 2 ? -1 : 1) * (0.05 + i * 0.04) });
  }

  // The exact boundary the rules use, drawn hard.
  const rimMat = add(glowMat(accent, 1.15 * budget), 1.15 * budget);
  const rim = new THREE.Mesh(new THREE.RingGeometry(r * 0.988, r, 160), rimMat);
  rim.rotation.x = -Math.PI / 2;
  rim.position.y = 0.022;
  group.add(rim);

  /*
   * A second rim, just inside, turning slowly.
   *
   * Two concentric lines that drift against each other is what makes a boundary
   * look alive without any animation on the line itself. One line is a border;
   * two that slide is a mechanism.
   */
  const rimInnerMat = add(glowMat(color, 0.55 * budget), 0.55 * budget);
  const rimInner = new THREE.Mesh(new THREE.RingGeometry(r * 0.94, r * 0.962, 128), rimInnerMat);
  rimInner.rotation.x = -Math.PI / 2;
  rimInner.position.y = 0.024;
  group.add(rimInner);

  const rimOuterMat = add(glowMat(accent, 0.42 * budget), 0.42 * budget);
  const rimOuter = new THREE.Mesh(new THREE.RingGeometry(r * 1.012, r * 1.035, 128), rimOuterMat);
  rimOuter.rotation.x = -Math.PI / 2;
  rimOuter.position.y = 0.018;
  group.add(rimOuter);

  // ------------------------------------------------------- the casting circles
  /*
   * One circle per station on the rim.
   *
   * These are the domain's working parts. Each is drawn as a small magic circle
   * lying on the ground, with its own rune dial turning inside it, and each
   * charges and discharges on a beat of its own — so at any moment some are
   * bright and some are dark, which is exactly what "every five seconds it grants
   * a spell" looks like when it is happening at six places at once rather than
   * once in the middle.
   */
  const stations = [];
  const stationCount = 6;
  for (let i = 0; i < stationCount; i++) {
    const a = (i / stationCount) * Math.PI * 2;
    const sx = Math.cos(a) * r * 0.86;
    const sz = Math.sin(a) * r * 0.86;
    const station = new THREE.Group();
    station.position.set(sx, 0.03, sz);

    const ringR = Math.min(2.2, r * 0.17);

    // The station's own outer circle.
    const sm = add(glowMat(accent, 0.85 * budget), 0.85 * budget);
    const outer = new THREE.Mesh(new THREE.RingGeometry(ringR * 0.9, ringR, 56), sm);
    outer.rotation.x = -Math.PI / 2;
    station.add(outer);

    // An inner circle, so it reads as a magic circle rather than a hoop.
    const im = add(glowMat(color, 0.6 * budget), 0.6 * budget);
    const inner = new THREE.Mesh(new THREE.RingGeometry(ringR * 0.42, ringR * 0.5, 40), im);
    inner.rotation.x = -Math.PI / 2;
    inner.position.y = 0.002;
    station.add(inner);

    /*
     * Rune ticks around the station, on their own rotating group.
     *
     * One mesh per tick would be six stations times twelve ticks of draw calls
     * for something a metre across; sharing one geometry and one material per
     * station keeps it to two.
     */
    const runes = new THREE.Group();
    const rm = add(glowMat(accent, 0.9 * budget), 0.9 * budget);
    const runeGeo = new THREE.PlaneGeometry(ringR * 0.075, ringR * 0.26);
    for (let j = 0; j < 12; j++) {
      const ra = (j / 12) * Math.PI * 2;
      const tick = new THREE.Mesh(runeGeo, rm);
      tick.position.set(Math.cos(ra) * ringR * 0.7, 0.003, Math.sin(ra) * ringR * 0.7);
      tick.rotation.x = -Math.PI / 2;
      tick.rotation.z = -ra;
      runes.add(tick);
    }
    station.add(runes);

    // A rising column of light at the station's centre: what it pays out, leaving.
    const colMat = add(glowMat(accent, 0.34 * budget), 0.34 * budget);
    const column = new THREE.Mesh(
      new THREE.CylinderGeometry(ringR * 0.22, ringR * 0.34, 2.6, 12, 1, true),
      colMat,
    );
    column.position.y = 1.3;
    station.add(column);

    group.add(station);
    stations.push({
      group: station, outer, inner, runes, column,
      mats: [sm, im, rm, colMat],
      base: [0.5, 0.4, 0.55, 0.16],
      // Staggered so the stations never all flash together.
      phase: (i / stationCount) * Math.PI * 2,
      spin: (i % 2 ? -1 : 1) * (0.5 + i * 0.12),
    });
  }

  // ------------------------------------------------------------- the orrery
  /*
   * The middle: rings turning inside one another at different planes.
   *
   * The station ring says "boundary"; the middle has to say "happening". Three
   * tilted rings at different heights, turning at different rates and on
   * different axes, read as machinery from any camera angle — which matters,
   * because a player will be looking at this from inside, outside and from above.
   */
  const orrery = [];
  for (let i = 0; i < 3; i++) {
    const or = r * (0.28 + i * 0.13);
    const m = add(glowMat(i % 2 ? accent : color, 0.28 - i * 0.05), 0.28 - i * 0.05);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(or, 0.022 + i * 0.006, 8, 80), m);
    ring.position.y = 0.6 + i * 0.55;
    ring.rotation.x = Math.PI / 2 - 0.18 + i * 0.22;
    group.add(ring);
    orrery.push({ ring, tilt: 0.22 + i * 0.1, rate: (i % 2 ? -1 : 1) * (0.24 + i * 0.16) });
  }

  // A sigil flat on the floor at the centre, so the middle is marked.
  const sigilMat = add(glowMat(accent, 0.78 * budget), 0.78 * budget);
  const sigil = new THREE.Mesh(new THREE.RingGeometry(r * 0.1, r * 0.13, 48), sigilMat);
  sigil.rotation.x = -Math.PI / 2;
  sigil.position.y = 0.028;
  group.add(sigil);

  // Petals around the sigil — eight short radial marks, the classic magic-circle
  // inner star. Cheap geometry, and it is what makes the floor look *drawn on*.
  const petalMat = add(glowMat(accent, 0.5 * budget), 0.5 * budget);
  const petalGeo = new THREE.PlaneGeometry(r * 0.012, r * 0.2);
  const petals = new THREE.Group();
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const petal = new THREE.Mesh(petalGeo, petalMat);
    petal.position.set(Math.cos(a) * r * 0.16, 0.026, Math.sin(a) * r * 0.16);
    petal.rotation.x = -Math.PI / 2;
    petal.rotation.z = -a;
    petals.add(petal);
  }
  group.add(petals);

  // ----------------------------------------------------------------- the dome
  /*
   * Two shells: one faint, one barely there and larger.
   *
   * A single dome reads as a bubble about to pop. Two, offset, read as a wall
   * with thickness — which is what the zone actually has, since the rules apply
   * to everything inside the radius and nothing outside it.
   */
  const domeMat = add(glowMat(color, 0.05 * budget), 0.05 * budget);
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(r, 56, 28, 0, Math.PI * 2, 0, Math.PI / 2),
    domeMat,
  );
  group.add(dome);

  const shellMat = add(glowMat(accent, 0.03 * budget), 0.03 * budget);
  const shell = new THREE.Mesh(
    new THREE.SphereGeometry(r * 1.02, 40, 20, 0, Math.PI * 2, 0, Math.PI / 2),
    shellMat,
  );
  group.add(shell);

  // ------------------------------------------------------- the element signature
  /*
   * What the named elements actually *do* at the rim.
   *
   * The mixed colour says which elements were named; this says what they are.
   * A fire domain has tongues running up off its boundary, a water domain has a
   * low churn, an earth domain has shards that barely move. Each is one shared
   * geometry and one shared material, animated by position only, so a
   * three-element domain costs six draw calls rather than a hundred.
   */
  const signatures = [];
  for (const el of (elements.length ? elements : ['arcane'])) {
    const key = DOMAIN_ELEMENT[el];
    if (!key) continue;
    const sigMat = add(glowMat(ELEMENT_TINT[el] ?? accent, 0.62 * budget), 0.62 * budget);
    const bits = [];
    const sigGroup = new THREE.Group();
    for (let i = 0; i < key.count; i++) {
      const geo = SIGNATURE_GEO(key.shape, r);
      const mesh = new THREE.Mesh(geo, sigMat);
      const a = Math.random() * Math.PI * 2;
      const rr = r * (0.9 + Math.random() * 0.1);
      bits.push({
        mesh,
        a,
        rr,
        // Each bit has its own phase and rate, so the ring churns rather than
        // pulsing in unison like a fan.
        phase: Math.random(),
        rate: 0.7 + Math.random() * 0.6,
        scale: 0.7 + Math.random() * 0.7,
      });
      sigGroup.add(mesh);
    }
    group.add(sigGroup);
    signatures.push({ bits, mat: sigMat, key });
  }

  // Motes rising through the whole volume, so the inside of the dome is not bare.
  const m = motes(40, r * 0.9, 3.6, accent, 0.085);
  group.add(m);

  const bases = new Map();
  group.traverse((obj) => {
    if (obj.material && typeof obj.material.opacity === 'number' && !bases.has(obj.material)) {
      bases.set(obj.material, obj.material.opacity);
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
     * The payday pulse, as a phase rather than a timer.
     *
     * Rising to a peak exactly on each grant and relaxing after it means the next
     * spell is something the player can see coming. Reading it off the clock
     * rather than counting down separately keeps it in step even when a frame is
     * long.
     */
    const phase = (t % interval) / interval;
    const pulse = 0.72 + 0.28 * Math.cos(phase * Math.PI * 2);

    for (const { mat, base } of parts) {
      mat.opacity = (bases.get(mat) ?? base) * envelope * pulse;
    }

    // The floor keeps its own, gentler breathing so the whole disc is not strobing.
    floor.material.opacity = (bases.get(floorMat) ?? 0.16) * envelope * (0.9 + 0.1 * pulse);

    for (const b of bands) {
      b.ring.rotation.z += dt * b.spin;
    }

    rimInner.rotation.z += dt * 0.08;
    rimOuter.rotation.z -= dt * 0.05;

    orrery.forEach((o, i) => {
      o.ring.rotation.z += dt * o.rate;
      o.ring.rotation.x = Math.PI / 2 - 0.18 + i * 0.22 + Math.sin(t * 0.4 + i) * 0.05;
    });

    sigil.rotation.z -= dt * 0.22;
    petals.rotation.y += dt * 0.12;

    /*
     * Stations: each charges toward its own payday.
     *
     * The beat is the *same* interval for all six with a stagger, because they
     * share one grant, not six. The stagger is what makes the ring look busy
     * without lying about when the spell arrives.
     */
    for (const st of stations) {
      const local = ((t / interval) + st.phase / (Math.PI * 2)) % 1;
      // Sharp attack, slow decay: the flash is the moment, the glow is the after.
      const charge = Math.max(0, 1 - Math.pow(local, 0.45));
      st.outer.material.opacity = (bases.get(st.mats[0]) ?? 0.5) * envelope * pulse * (0.5 + charge * 1.3);
      st.inner.material.opacity = (bases.get(st.mats[1]) ?? 0.4) * envelope * (0.45 + charge * 1.1);
      st.column.material.opacity = (bases.get(st.mats[3]) ?? 0.16) * envelope * (0.25 + charge * 2.2);
      st.runes.rotation.y -= dt * st.spin * (0.6 + charge);
      st.inner.rotation.z += dt * st.spin * 0.8;
      // The column shrinks to nothing and snaps back on the beat.
      const h = 0.5 + charge * 2.6;
      st.column.scale.y = h / 2.6;
      st.column.position.y = h / 2;
    }

    // The element signature: each bit rises, turns and resets on its own clock.
    for (const sig of signatures) {
      const key = sig.key;
      for (const b of sig.bits) {
        const p = (b.phase + (t / Math.max(0.2, key.height / key.speed)) * b.rate) % 1;
        const rise = key.rise > 0 ? p : 1 - p;
        b.mesh.position.y = 0.05 + rise * key.height;
        b.mesh.scale.setScalar(b.scale * (0.5 + rise * 0.8));
        // Taper out at the top rather than vanishing.
        b.mesh.rotation.y += dt * key.speed * 0.4;
        b.mesh.rotation.z += dt * key.speed * 0.2;
      }
      sig.mat.opacity = (bases.get(sig.mat) ?? 0.34) * envelope * pulse;
    }

    m.material.opacity = (bases.get(m.material) ?? 0.085) * envelope;
    stepMotes(m, dt, t);

    if (dome.material) dome.material.opacity = (bases.get(domeMat) ?? 0.055) * envelope * (0.8 + 0.2 * Math.sin(t * 0.9));
    dome.scale.setScalar(1 + Math.sin(t * 0.9) * 0.008);
    shell.scale.setScalar(1 + Math.sin(t * 0.6 + 1) * 0.012);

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

  return {
    object: group,
    update,
    dispose,
    radius: r,
    /** Exposed so a probe can confirm the domain is built, not just tinted. */
    stations: stations.length,
    signatures: signatures.length,
  };
}

/** A colour per element, for the domain's signature shapes. */
const ELEMENT_TINT = {
  fire: 0xff7a2a, water: 0x4fc8ff, air: 0xc8fbff,
  earth: 0xd8a860, light: 0xffe9a8, dark: 0x9a6cff, arcane: 0xc9b8ff,
};

/** One shared geometry per signature shape, sized to the domain. */
function SIGNATURE_GEO(shape, r) {
  switch (shape) {
    case 'tongue':
      return new THREE.ConeGeometry(r * 0.022, r * 0.18, 5);
    case 'drop':
      return new THREE.SphereGeometry(r * 0.026, 6, 5);
    case 'wisp':
      return new THREE.PlaneGeometry(r * 0.035, r * 0.2);
    case 'shard':
      return new THREE.TetrahedronGeometry(r * 0.032, 0);
    case 'ray':
      return new THREE.PlaneGeometry(r * 0.014, r * 0.3);
    default:
      return new THREE.TetrahedronGeometry(r * 0.024, 0);
  }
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
 * The light budget for a whole Mana Zone domain.
 *
 * Higher than a single element form's, and for a real reason: a field effect is
 * a hit that is gone in a second, while a domain is a place you stand inside and
 * look at for twenty. It has to stay legible for the whole time without being so
 * dim that it stops reading as power at all.
 */
const DOMAIN_LIGHT = 2.1;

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

/* ======================== RITUAL GROUND ==============================
 *
 * Casting circles that are not on your hand.
 *
 * Everything above draws a *place* a spell left behind. This is the other half:
 * the circles that mark the act of casting itself, laid flat on the ground
 * around the caster while a big spell builds and around the thing it lands on
 * when it fires.
 *
 * The brief was "put multiple magic circles when they are chanting, and when
 * they fire the spell have magic circles appear in different areas". Two
 * different jobs, so two different behaviours:
 *
 *   - **The tether.** While a master-or-higher spell winds up, circles open on
 *     the floor in a ring around the caster, each one turning, each one connected
 *     to the caster by a hairline of light. They close in as the cast completes,
 *     so the last half-second is the ring tightening around you — the geometry
 *     says "this is nearly ready" without a number to read.
 *
 *   - **The echo.** On release, circles open out in the world: one under the
 *     caster, and more around wherever the spell is about to do its work. They
 *     expand, brighten, and die, so the ground records where the spell went.
 *
 * Both are cheap by construction: one ring geometry, one rune tick geometry
 * shared across every circle in a set, and a single material per set rather than
 * per circle. Twelve circles cost twelve meshes and one material.
 */

/**
 * The radius band each tier earns.
 *
 * A basic spell gets none of this — a fireball thrown from the hip does not need
 * a floor glyph. Advanced and intermediate spells get echo circles at the moment
 * of release, which is the cheap half of the effect and reads as a spell landing
 * hard. From master up there is also the tether: circles closing in on the caster
 * for the whole wind-up, because those are the casts that take real time and put
 * you at real risk while they build. `tether > 0` *is* the definition of a major
 * cast, and it is what `isMajorCast` in casttime.js answers, so the ground and
 * the clock cannot disagree.
 *
 * `tether` is the number of circles in the closing ring, `echo` the number that
 * open on the ground at release, and `ring` the radius of the tether as a
 * multiple of the caster's own reach.
 */
export const RITUAL_BY_TIER = {
  basic: { tether: 0, echo: 0, ring: 0, columns: 0 },
  intermediate: { tether: 0, echo: 1, ring: 0, columns: 0 },
  advanced: { tether: 0, echo: 2, ring: 0, columns: 0 },
  master: { tether: 4, echo: 3, ring: 1.9, columns: 2 },
  ultimate: { tether: 6, echo: 5, ring: 3.8, columns: 3 },
  transformation: { tether: 5, echo: 3, ring: 3.0, columns: 2 },
  ancient: { tether: 6, echo: 6, ring: 4.4, columns: 4 },
};

/** The named chant tiers, resolved by rank the same way the cast ladder does. */
const RITUAL_CHANT_TIER = {
  Flicker: 'basic',
  Cantrip: 'basic',
  Rite: 'intermediate',
  'Greater Rite': 'advanced',
  'Grand Rite': 'advanced',
  Cataclysm: 'master',
  Worldbreaker: 'ultimate',
};

/**
 * Resolve a tier name to its ritual band.
 *
 * Accepts both a tree tier ("master") and a chant tier ("Cataclysm"), because
 * the two ladders disagree about names and the same spell must draw the same
 * circles however it was reached.
 *
 * @param {string} tier
 * @returns {{ tether: number, echo: number, ring: number, columns: number }}
 */
export function ritualForTier(tier) {
  const raw = String(tier || '').trim();
  if (RITUAL_BY_TIER[raw.toLowerCase()]) return RITUAL_BY_TIER[raw.toLowerCase()];
  const mapped = RITUAL_CHANT_TIER[raw];
  return (mapped && RITUAL_BY_TIER[mapped]) || RITUAL_BY_TIER.basic;
}

/**
 * Does this tier get a tether — circles closing in on the caster?
 *
 * "Major" is the rung where a cast stops being a formality: it earns the long
 * wind-up (`isMajorCast` in casttime.js) and it earns the ring on the floor.
 * Those two questions must have the *same* answer or the ground contradicts the
 * clock, so this is deliberately the same rule written against the geometry's
 * own table rather than a second opinion. Advanced still gets a couple of echo
 * circles at release — it just does not get the ring.
 */
export function hasRitual(tier) {
  return ritualForTier(tier).tether > 0;
}

/** A soft radial sprite, used for the bloom at the centre of a circle. */
function bloomTexture() {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.35, 'rgba(255,255,255,0.55)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

let sharedBloom = null;
function bloom() {
  if (!sharedBloom) sharedBloom = bloomTexture();
  return sharedBloom;
}

/**
 * The rune ring texture for ritual circles.
 *
 * Drawn rather than modelled: at the size these appear on screen, a canvas ring
 * with ticks and a broken inner arc reads as engraved stone from any angle and
 * costs one texture for the whole game.
 */
let sharedRuneRing = null;
function runeRingTexture() {
  if (sharedRuneRing) return sharedRuneRing;
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  const c = size / 2;

  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 2.5;
  // Outer rim, broken into arcs so it does not read as a plain hoop.
  for (let i = 0; i < 8; i++) {
    const a0 = (i / 8) * Math.PI * 2 + 0.06;
    const a1 = ((i + 1) / 8) * Math.PI * 2 - 0.06;
    ctx.beginPath();
    ctx.arc(c, c, size * 0.47, a0, a1);
    ctx.stroke();
  }
  // A second, finer rim.
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.arc(c, c, size * 0.435, 0, Math.PI * 2);
  ctx.stroke();

  // Rune ticks between the two rims.
  ctx.lineWidth = 2;
  for (let i = 0; i < 48; i++) {
    const a = (i / 48) * Math.PI * 2;
    const r0 = size * 0.4;
    const r1 = size * (i % 4 === 0 ? 0.425 : 0.412);
    ctx.beginPath();
    ctx.moveTo(c + Math.cos(a) * r0, c + Math.sin(a) * r0);
    ctx.lineTo(c + Math.cos(a) * r1, c + Math.sin(a) * r1);
    ctx.stroke();
  }

  // An inner band of short strokes, offset, to give the eye something to turn
  // against when the ring rotates.
  ctx.lineWidth = 1.6;
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2 + 0.04;
    ctx.beginPath();
    ctx.arc(
      c + Math.cos(a) * size * 0.3,
      c + Math.sin(a) * size * 0.3,
      size * 0.018,
      0,
      Math.PI * 2,
    );
    ctx.stroke();
  }

  // A triangle, because every ritual circle ever drawn has one in it.
  ctx.lineWidth = 2;
  ctx.beginPath();
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 - Math.PI / 2;
    const x = c + Math.cos(a) * size * 0.33;
    const y = c + Math.sin(a) * size * 0.33;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  sharedRuneRing = tex;
  return tex;
}

/**
 * The texture for a vertical light shaft.
 *
 * A plain plane with an additive material draws a *rectangle* — a solid slab of
 * colour standing in the grass, which is what the first pass looked like. A
 * shaft needs two falloffs: soft left and right so its edges disappear, and a
 * fade to nothing at the top so it reads as light rising rather than as a
 * billboard.
 *
 * White on transparent, so the material's own colour decides the hue.
 */
let sharedShaft = null;
function shaftTexture() {
  if (sharedShaft) return sharedShaft;
  const w = 64;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  const img = ctx.createImageData(w, h);
  for (let y = 0; y < h; y++) {
    /*
     * Canvas y=0 is the *top* of the texture and maps to the top edge of the
     * plane, so `down` is 0 at the crown and 1 at the base — the opposite of the
     * obvious reading. Getting this backwards stands the fade on its head and
     * the shaft turns into a bright curtain hanging over the grass, which is
     * exactly what the first attempt did.
     */
    const down = y / (h - 1);
    // Dense at the base, gone by the crown; squared so the fade is convincing.
    const heightFade = Math.pow(down, 2.4);
    // A bright core that widens slightly at the base.
    for (let x = 0; x < w; x++) {
      const u = (x / (w - 1)) * 2 - 1; // -1..1
      const core = Math.max(0, 1 - Math.abs(u) * (1.4 - down * 0.5));
      const edgeFade = Math.pow(core, 1.7);
      const a = Math.round(255 * heightFade * edgeFade);
      const i = (y * w + x) * 4;
      img.data[i] = 255;
      img.data[i + 1] = 255;
      img.data[i + 2] = 255;
      img.data[i + 3] = a;
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  sharedShaft = tex;
  return tex;
}

/**
 * One flat casting circle.
 *
 * @param {number} radius
 * @param {number} color
 * @param {{ spin?: number, runes?: boolean }} [opts]
 * @returns {THREE.Group} with `userData.spin` for the owner to turn
 */
function flatCircle(radius, color, { spin = 0.5 } = {}) {
  const group = new THREE.Group();

  const ringMat = new THREE.MeshBasicMaterial({
    map: runeRingTexture(),
    color,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
  const ring = new THREE.Mesh(new THREE.PlaneGeometry(radius * 2, radius * 2), ringMat);
  ring.rotation.x = -Math.PI / 2;
  group.add(ring);

  // A soft fill so the circle reads as a *pool* of light and not only a line.
  const fillMat = new THREE.MeshBasicMaterial({
    map: bloom(),
    color,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
  const fill = new THREE.Mesh(new THREE.PlaneGeometry(radius * 1.5, radius * 1.5), fillMat);
  fill.rotation.x = -Math.PI / 2;
  fill.position.y = -0.001;
  group.add(fill);

  group.userData = { ringMat, fillMat, spin, ring };
  return group;
}

/**
 * The tether: circles that close in on the caster while a spell builds.
 *
 * Instances are built once per cast and disposed when it ends, which is the
 * right trade for something that only exists for one to two seconds at a time.
 *
 * @param {THREE.Scene} scene
 * @param {{ color: number, accent?: number, tier: string, reach?: number }} spec
 */
export function buildRitualTether(scene, {
  color = 0xffffff,
  accent = 0xffffff,
  tier = 'master',
  reach = 1.6,
} = {}) {
  const spec = ritualForTier(tier);
  const group = new THREE.Group();
  group.position.set(0, 0.02, 0);
  scene.add(group);

  const count = spec.tether;
  const circles = [];
  /*
   * The circles themselves grow with the tier's ring.
   *
   * Widening `ring` alone would scatter the same small discs over a bigger
   * circle and leave them looking sparse; scaling each disc with the band makes
   * an ultimate read as one grand diagram rather than a wider version of the
   * master's. Normalised against the old ultimate value (2.5) so master and
   * below are untouched and above it the growth is proportional.
   */
  const discScale = 0.82 + spec.ring * 0.11;
  for (let i = 0; i < count; i++) {
    // Sizes differ so the ring does not read as a repeating pattern.
    const r = reach * (0.52 + (i % 2) * 0.16) * discScale;
    const c = flatCircle(r, i % 2 === 0 ? color : accent, {
      spin: (i % 2 === 0 ? 1 : -1) * (0.55 + i * 0.12),
    });
    group.add(c);
    circles.push(c);
  }

  /*
   * The hairlines.
   *
   * One line per circle, from the caster's feet out to that circle's centre.
   * Built as a single LineSegments with 2 vertices each — one draw call for the
   * whole set, and they are the part that makes the ring read as a *working*
   * diagram rather than decoration.
   */
  const linePos = new Float32Array(count * 6);
  const lineGeo = new THREE.BufferGeometry();
  lineGeo.setAttribute('position', new THREE.BufferAttribute(linePos, 3));
  const lineMat = new THREE.LineBasicMaterial({
    color: accent,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const lines = new THREE.LineSegments(lineGeo, lineMat);
  group.add(lines);

  // Vertical light shafts at each circle for the higher tiers.
  const shafts = [];
  for (let i = 0; i < Math.min(spec.columns, count); i++) {
    const mat = new THREE.MeshBasicMaterial({
      map: shaftTexture(),
      color: i % 2 === 0 ? color : accent,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    });
    const h = (1.4 + i * 0.35) * (0.85 + spec.ring * 0.06);
    const shaft = new THREE.Mesh(new THREE.PlaneGeometry(reach * 0.34 * discScale, h), mat);
    // Two crossed planes, so a shaft looks the same from any direction.
    const cross = new THREE.Mesh(new THREE.PlaneGeometry(reach * 0.34, h), mat);
    cross.rotation.y = Math.PI / 2;
    const shaftGroup = new THREE.Group();
    // The plane's own origin is its centre; lift it so the bright base of the
    // texture meets the ground.
    shaft.position.y = h / 2;
    cross.position.y = h / 2;
    shaftGroup.add(shaft, cross);
    group.add(shaftGroup);
    shafts.push({ group: shaftGroup, mat, h });
  }

  let t = 0;
  let life = 0; // 0..1 through the build
  let closing = 1;

  /**
   * @param {number} dt
   * @param {number} k completion of the cast, 0..1
   */
  function update(dt, k) {
    t += dt;
    const p = Math.max(0, Math.min(1, Number(k) || 0));
    closing = p;

    /*
     * The ring opens fast and closes slowly. Early in the cast the circles are
     * *outside* your reach and barely lit, so they read as being drawn; by the
     * end they have come in to arm's length, which is the visual equivalent of
     * the circle on your hand closing to an aperture.
     */
    const openRadius = reach * spec.ring;
    const shutRadius = reach * 0.95;
    const spread = openRadius + (shutRadius - openRadius) * Math.pow(p, 0.75);
    const appear = Math.min(1, p * 6); // fade in over the first sixth
    const fadeOut = 1;

    circles.forEach((c, i) => {
      const a = (i / Math.max(1, count)) * Math.PI * 2 + t * 0.12;
      const wobble = Math.sin(t * 1.6 + i * 1.9) * reach * 0.06;
      const r = spread + wobble;
      c.position.set(Math.cos(a) * r, 0, Math.sin(a) * r);
      const { ringMat, fillMat, spin, ring } = c.userData;
      // Each circle has its own pulse, so they never breathe in unison.
      const pulse = 0.75 + Math.sin(t * 3.1 + i * 1.3) * 0.25;
      const lit = appear * (0.4 + p * 0.6) * pulse * fadeOut;
      ringMat.opacity = Math.min(1, lit * 0.85);
      fillMat.opacity = Math.min(1, lit * 0.22);
      ring.rotation.z += dt * spin;
      // The whole circle is scaled by how lit it is, so the earliest moment of
      // the cast is a small dot of light rather than a full diagram at 3%.
      c.scale.setScalar(0.6 + showScale(p) * 0.4);

      // Hairline from the caster to this circle's rim.
      const base = i * 6;
      linePos[base] = 0;
      linePos[base + 1] = 0;
      linePos[base + 2] = 0;
      linePos[base + 3] = Math.cos(a) * r;
      linePos[base + 4] = 0;
      linePos[base + 5] = Math.sin(a) * r;
    });
    lineGeo.attributes.position.needsUpdate = true;
    lineMat.opacity = appear * (0.16 + p * 0.34);

    shafts.forEach((s, i) => {
      const at = circles[i % Math.max(1, circles.length)];
      s.group.position.set(at.position.x, 0, at.position.z);
      s.mat.opacity = appear * (0.1 + p * 0.22) * (0.7 + Math.sin(t * 4 + i * 2) * 0.3);
      s.group.scale.y = 0.4 + p * 0.6;
    });

    life = p;
  }

  /** The instant the cast fires: the ring flares outward and dies. */
  let flash = 0;
  let dying = false;
  function release() {
    flash = 1;
    dying = true;
  }

  function tickRelease(dt) {
    if (!dying) return;
    flash = Math.max(0, flash - dt * 3.4);
    circles.forEach((c) => {
      const { ringMat, fillMat } = c.userData;
      ringMat.opacity = Math.min(1, flash * 0.9);
      fillMat.opacity = Math.min(1, flash * 0.4);
      // A short, contained flare — it expands by half again, no further. The
      // first pass multiplied the position every frame, which sent the ring
      // flying outward and read as an explosion of geometry rather than a
      // release.
      c.scale.setScalar(1 + (1 - flash) * 0.5);
    });
    lineMat.opacity = flash * 0.5;
    shafts.forEach((s) => { s.mat.opacity = flash * 0.5; });
  }

  function dispose() {
    scene.remove(group);
    circles.forEach((c) => {
      c.userData.ringMat.dispose();
      c.userData.fillMat.dispose();
      c.userData.ring.geometry.dispose();
      c.traverse((o) => { if (o.geometry) o.geometry.dispose(); });
    });
    lineGeo.dispose();
    lineMat.dispose();
    shafts.forEach((s) => {
      s.mat.dispose();
      s.group.traverse((o) => { if (o.geometry) o.geometry.dispose(); });
    });
  }

  return {
    group,
    update,
    release,
    tickRelease,
    dispose,
    /** How much of the cast is done, for anything that wants to react to it. */
    get progress() { return life; },
    get count() { return count; },
    /** True once the release flare has finished and the set can be dropped. */
    get finished() { return dying && flash <= 0; },
  };
}

/** How visible a tether should be at a given completion; kept pure and testable. */
function showScale(p) {
  // Ramp in over the first third, then hold.
  return Math.max(0, Math.min(1, p / 0.33));
}

/**
 * The echo: circles that open on the ground when a spell fires.
 *
 * Placed by the caller, because only the game knows where the spell went. Each
 * one expands, brightens and dies on its own schedule, staggered so the set
 * reads as a ripple travelling outward rather than a single ring blinking.
 *
 * @param {THREE.Scene} scene
 * @param {{ color: number, accent?: number, tier?: string, radius?: number,
 *           life?: number, at?: Array<{x:number,y:number,z:number}> }} spec
 */
export function buildRitualEcho(scene, {
  color = 0xffffff,
  accent = 0xffffff,
  tier = 'master',
  radius = 2.2,
  life = 1.5,
  at = null,
  scales = null,
} = {}) {
  const spec = ritualForTier(tier);
  const group = new THREE.Group();
  scene.add(group);

  const count = Math.max(1, spec.echo);
  const centers = at && at.length
    ? at.slice(0, count)
    : [{ x: 0, y: 0, z: 0 }];

  const circles = [];
  for (let i = 0; i < centers.length; i++) {
    const sizeScale = (scales && scales[i]) || 1;
    const c = flatCircle(radius * sizeScale * (1 - i * 0.12), i % 2 === 0 ? color : accent, {
      spin: (i % 2 === 0 ? -2.1 : 1.7) * (1 + i * 0.1),
    });
    c.position.set(centers[i].x, (centers[i].y || 0) + 0.03, centers[i].z);
    group.add(c);
    // Stagger: the caster's own circle opens first, the rest follow outward.
    circles.push({ c, delay: i * 0.09, seed: Math.random() * 6.28 });
  }

  let t = 0;
  let done = false;

  function update(dt) {
    t += dt;
    const p = Math.min(1, t / life);
    circles.forEach(({ c, delay, seed }, i) => {
      const local = Math.max(0, Math.min(1, (t - delay) / Math.max(0.001, life - delay)));
      const { ringMat, fillMat, ring, spin } = c.userData;
      /*
       * An echo is the *reverse* of the tether: it starts small and bright at
       * the centre and opens outward, so the eye follows it away from the impact
       * rather than in toward it.
       */
      // Opens out gently rather than sweeping across the arena.
      const open = 0.5 + local * 0.55;
      c.scale.setScalar(open);
      const fade = local < 0.15 ? local / 0.15 : 1 - (local - 0.15) / 0.85;
      const bright = Math.max(0, fade) * (0.9 + Math.sin(local * 9 + seed) * 0.1);
      ringMat.opacity = Math.min(1, bright * 0.62);
      fillMat.opacity = Math.min(1, bright * 0.16);
      ring.rotation.z += dt * spin * (1 - local * 0.4);
      // A brief up-drift so it is not glued flat to the grass.
      c.position.y = (centers[i]?.y || 0) + 0.03 + local * 0.12;
    });
    if (p >= 1) done = true;
  }

  function dispose() {
    scene.remove(group);
    circles.forEach(({ c }) => {
      c.userData.ringMat.dispose();
      c.userData.fillMat.dispose();
      c.traverse((o) => { if (o.geometry) o.geometry.dispose(); });
    });
  }

  return { group, update, dispose, get finished() { return done; } };
}
