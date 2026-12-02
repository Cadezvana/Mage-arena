/**
 * MAGE ARENA — spell projectiles, impacts, and lingering area effects.
 *
 * Four basic spells: Fire, Water, Air, Earth. Each has its own silhouette,
 * flight behaviour, trail, and impact so they read differently at a glance.
 */
import * as THREE from 'three';
import { ELEMENT_INFO } from './magic.js';
import { blockedAtHeight } from './cover.js';

// ---------------------------------------------------------------------------
// Shared resources
// ---------------------------------------------------------------------------

const glowTex = (() => {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.3, 'rgba(255,255,255,0.6)');
  g.addColorStop(0.7, 'rgba(255,255,255,0.1)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
})();

const runeSpriteTex = (() => {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  ctx.translate(size / 2, size / 2);
  ctx.fillStyle = '#ffffff';
  ctx.font = `${size * 0.6}px "Segoe UI Symbol", serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const runes = 'ᚠᚢᚦᚨᚱᚲᚷᚹᚺᚾᛁᛃᛈᛉᛊᛏᛒᛖᛗᛚ';
  ctx.fillText(runes[Math.floor(Math.random() * runes.length)], 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
})();

function additiveMat(opts) {
  return new THREE.MeshBasicMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    ...opts,
  });
}

function standardMat(opts) {
  return new THREE.MeshStandardMaterial({ roughness: 0.6, metalness: 0.05, ...opts });
}

// ---------------------------------------------------------------------------
// Caster-visible bolt visuals
// ---------------------------------------------------------------------------

function buildFireBolt() {
  const group = new THREE.Group();
  const core = new THREE.Mesh(
    new THREE.IcosahedronGeometry(0.24, 1),
    additiveMat({ color: 0xffd27a, opacity: 0.95 }),
  );
  group.add(core);
  const shell = new THREE.Mesh(
    new THREE.IcosahedronGeometry(0.36, 1),
    additiveMat({ color: 0xff5a1e, opacity: 0.55 }),
  );
  group.add(shell);
  const glow = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: glowTex,
      color: 0xff7a30,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      opacity: 0.9,
    }),
  );
  glow.scale.setScalar(1.5);
  group.add(glow);
  const flames = [];
  for (let i = 0; i < 6; i++) {
    const f = new THREE.Mesh(
      new THREE.ConeGeometry(0.13, 0.45, 5),
      additiveMat({ color: i % 2 ? 0xffc35a : 0xff6a20, opacity: 0.6 }),
    );
    group.add(f);
    flames.push({ mesh: f, phase: Math.random() * 6.28, speed: 4 + Math.random() * 3 });
  }
  return {
    group,
    update(t, dir) {
      core.rotation.x += 0.05;
      core.rotation.y += 0.07;
      shell.rotation.y -= 0.09;
      shell.scale.setScalar(1 + Math.sin(t * 14) * 0.08);
      flames.forEach((f, i) => {
        const a = (i / flames.length) * Math.PI * 2;
        f.mesh.position.set(
          Math.cos(a) * 0.22,
          Math.sin(a) * 0.22,
          -0.3 - Math.abs(Math.sin(t * f.speed + f.phase)) * 0.5,
        );
        f.mesh.scale.setScalar(0.7 + Math.sin(t * f.speed + f.phase) * 0.4);
      });
    },
    color: 0xff7a30,
  };
}

function buildWaterBolt() {
  const group = new THREE.Group();
  const core = new THREE.Mesh(
    new THREE.IcosahedronGeometry(0.2, 2),
    additiveMat({ color: 0xbdf1ff, opacity: 0.9 }),
  );
  group.add(core);
  const globe = new THREE.Mesh(
    new THREE.IcosahedronGeometry(0.32, 1),
    new THREE.MeshStandardMaterial({
      color: 0x2b9fe0,
      transparent: true,
      opacity: 0.55,
      roughness: 0.15,
      metalness: 0.3,
    }),
  );
  group.add(globe);
  const glow = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: glowTex,
      color: 0x53c8ff,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      opacity: 0.85,
    }),
  );
  glow.scale.setScalar(1.3);
  group.add(glow);
  const droplets = [];
  for (let i = 0; i < 9; i++) {
    const d = new THREE.Mesh(
      new THREE.SphereGeometry(0.045 + Math.random() * 0.04, 6, 5),
      additiveMat({ color: 0xa8e8ff, opacity: 0.8 }),
    );
    group.add(d);
    droplets.push({ mesh: d, a: Math.random() * 6.28, r: 0.3 + Math.random() * 0.25, s: 1 + Math.random() * 2 });
  }
  return {
    group,
    update(t) {
      core.rotation.y += 0.04;
      globe.rotation.x += 0.02;
      globe.rotation.z += 0.015;
      droplets.forEach((d) => {
        const a = d.a + t * d.s;
        d.mesh.position.set(Math.cos(a) * d.r, Math.sin(a * 1.7) * d.r * 0.7, -Math.abs(Math.sin(a)) * 0.5);
      });
    },
    color: 0x53c8ff,
  };
}

function buildAirBolt() {
  const group = new THREE.Group();
  const core = new THREE.Mesh(
    new THREE.IcosahedronGeometry(0.15, 1),
    additiveMat({ color: 0xffffff, opacity: 0.95 }),
  );
  group.add(core);
  const glow = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: glowTex,
      color: 0xb8f6ff,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      opacity: 0.9,
    }),
  );
  glow.scale.setScalar(1.25);
  group.add(glow);
  const rings = [];
  for (let i = 0; i < 4; i++) {
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(0.3 + i * 0.05, 0.018, 6, 28),
      additiveMat({ color: i % 2 ? 0xe9fdff : 0x9fe8ff, opacity: 0.6 }),
    );
    group.add(ring);
    rings.push({ mesh: ring, phase: i * 0.7, speed: 5 + i * 2 });
  }
  const sparks = [];
  for (let i = 0; i < 5; i++) {
    const s = new THREE.Mesh(
      new THREE.BoxGeometry(0.02, 0.02, 0.3),
      additiveMat({ color: 0xffffff, opacity: 0.9 }),
    );
    group.add(s);
    sparks.push({ mesh: s, a: Math.random() * 6.28, r: 0.2 + Math.random() * 0.25, s: 3 + Math.random() * 3 });
  }
  return {
    group,
    update(t) {
      core.rotation.x += 0.13;
      core.rotation.z += 0.09;
      rings.forEach((r) => {
        r.mesh.rotation.x = t * r.speed + r.phase;
        r.mesh.rotation.y = t * r.speed * 0.7;
        r.mesh.position.z = Math.sin(t * r.speed + r.phase) * 0.2;
        r.mesh.scale.setScalar(1 + Math.sin(t * 6 + r.phase) * 0.12);
      });
      sparks.forEach((s) => {
        const a = s.a + t * s.s;
        s.mesh.position.set(Math.cos(a) * s.r, Math.sin(a) * s.r, -0.15 - Math.abs(Math.sin(a * 2)) * 0.5);
        s.mesh.rotation.z = a;
      });
    },
    color: 0xb8f6ff,
  };
}

function buildEarthBolt() {
  const group = new THREE.Group();
  const core = new THREE.Mesh(
    new THREE.DodecahedronGeometry(0.3, 0),
    standardMat({ color: 0x9b6b3f, roughness: 0.95, flatShading: true }),
  );
  core.scale.set(1, 1.15, 1);
  group.add(core);
  const crystalMat = standardMat({
    color: 0xe4d798,
    roughness: 0.2,
    metalness: 0.4,
    emissive: 0x6a5a20,
    emissiveIntensity: 0.6,
    flatShading: true,
  });
  const crystals = [];
  for (let i = 0; i < 4; i++) {
    const cr = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.26 + Math.random() * 0.1, 5), crystalMat);
    cr.position.set(
      (Math.random() - 0.5) * 0.35,
      (Math.random() - 0.5) * 0.35,
      (Math.random() - 0.5) * 0.3,
    );
    cr.rotation.set(Math.random() * 3, Math.random() * 3, Math.random() * 3);
    group.add(cr);
    crystals.push(cr);
  }
  const dust = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: glowTex,
      color: 0xc49a62,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      opacity: 0.55,
    }),
  );
  dust.scale.setScalar(1.4);
  group.add(dust);
  const shards = [];
  for (let i = 0; i < 5; i++) {
    const s = new THREE.Mesh(
      new THREE.TetrahedronGeometry(0.07, 0),
      standardMat({ color: 0x8c7a5c, roughness: 1, flatShading: true }),
    );
    group.add(s);
    shards.push({ mesh: s, a: Math.random() * 6.28, r: 0.32 + Math.random() * 0.2, s: 2 + Math.random() * 2 });
  }
  return {
    group,
    update(t) {
      core.rotation.x += 0.06;
      core.rotation.y += 0.04;
      crystals.forEach((c, i) => {
        c.rotation.x += 0.02 + i * 0.004;
        c.rotation.y += 0.03;
      });
      shards.forEach((s) => {
        const a = s.a + t * s.s;
        s.mesh.position.set(Math.cos(a) * s.r, Math.sin(a) * s.r, -Math.abs(Math.sin(a)) * 0.4);
        s.mesh.rotation.x += 0.1;
        s.mesh.rotation.y += 0.13;
      });
    },
    color: 0xc49a62,
  };
}


/** Light: a radiant core with a slowly turning halo ring. */
function buildLightBolt() {
  const group = new THREE.Group();
  const core = new THREE.Mesh(
    new THREE.SphereGeometry(0.2, 14, 12),
    additiveMat({ color: 0xffffff, opacity: 0.95 }),
  );
  group.add(core);
  const glow = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: glowTex,
      color: 0xffe9a8,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      opacity: 0.95,
    }),
  );
  glow.scale.setScalar(1.5);
  group.add(glow);

  // Two thin rings, offset, like a halo seen edge-on.
  const ringMat = additiveMat({ color: 0xfff3c4, opacity: 0.85 });
  const rings = [0, 1].map((i) => {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.34 + i * 0.09, 0.012, 6, 32), ringMat.clone());
    ring.rotation.x = Math.PI / 2 + i * 0.4;
    group.add(ring);
    return ring;
  });

  // Sparks trailing behind.
  const sparks = [];
  for (let i = 0; i < 7; i++) {
    const s = new THREE.Mesh(
      new THREE.SphereGeometry(0.025 + Math.random() * 0.02, 5, 4),
      additiveMat({ color: 0xfff8dc, opacity: 0.9 }),
    );
    group.add(s);
    sparks.push({ mesh: s, a: Math.random() * 6.28, r: 0.34 + Math.random() * 0.18, s: 1.5 + Math.random() * 2 });
  }

  return {
    group,
    update(t) {
      core.rotation.y += 0.05;
      rings[0].rotation.z += 0.05;
      rings[1].rotation.z -= 0.035;
      sparks.forEach((sp) => {
        const a = sp.a + t * sp.s;
        sp.mesh.position.set(Math.cos(a) * sp.r, Math.sin(a * 1.4) * sp.r * 0.8, -Math.abs(Math.sin(a)) * 0.35);
      });
    },
    color: 0xffe9a8,
  };
}

/** Dark: a ragged void shard eating the light around it. */
function buildDarkBolt() {
  const group = new THREE.Group();
  const core = new THREE.Mesh(
    new THREE.IcosahedronGeometry(0.24, 0),
    new THREE.MeshBasicMaterial({ color: 0x140c22 }),
  );
  group.add(core);
  const shell = new THREE.Mesh(
    new THREE.IcosahedronGeometry(0.34, 0),
    additiveMat({ color: 0x8a5cff, opacity: 0.4 }),
  );
  group.add(shell);
  const glow = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: glowTex,
      color: 0x9a6cff,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      opacity: 0.7,
    }),
  );
  glow.scale.setScalar(1.25);
  group.add(glow);

  // Shards orbiting inward, reading as something being consumed.
  const shards = [];
  for (let i = 0; i < 8; i++) {
    const sh = new THREE.Mesh(
      new THREE.TetrahedronGeometry(0.055 + Math.random() * 0.03, 0),
      additiveMat({ color: 0xc9a8ff, opacity: 0.8 }),
    );
    group.add(sh);
    shards.push({
      mesh: sh,
      a: Math.random() * 6.28,
      r: 0.42 + Math.random() * 0.22,
      s: 1.2 + Math.random() * 1.8,
      tilt: Math.random() * 3,
    });
  }

  return {
    group,
    update(t) {
      core.rotation.x += 0.07;
      core.rotation.y -= 0.05;
      shell.rotation.y -= 0.03;
      shards.forEach((sh) => {
        const a = sh.a - t * sh.s;
        // Pull inward over time, then the shot moves on and they respawn.
        const r = sh.r * (0.6 + 0.4 * Math.abs(Math.cos(t * 0.7 + sh.tilt)));
        sh.mesh.position.set(Math.cos(a) * r, Math.sin(a * 1.3) * r * 0.8, -Math.abs(Math.sin(a)) * 0.4);
        sh.mesh.rotation.x += 0.09;
        sh.mesh.rotation.z += 0.07;
      });
    },
    color: 0x9a6cff,
  };
}

const BUILDERS = {
  fire: buildFireBolt,
  water: buildWaterBolt,

  air: buildAirBolt,
  earth: buildEarthBolt,
  light: buildLightBolt,
  dark: buildDarkBolt,
};

/**
 * Wind Cutter: a crescent of compressed air, thrown flat and spinning.
 *
 * The element's default air visual is an orb wreathed in rings, which is right
 * for a blast of wind and wrong for a blade. The spell's name is a promise about
 * its shape, so this one keeps that promise: a thin curved plane with a sharpened
 * leading edge, and a trail of cut air behind it.
 */
function buildWindBlade() {
  const group = new THREE.Group();

  // The blade itself: a partial torus, squashed into a crescent.
  const blade = new THREE.Mesh(
    new THREE.TorusGeometry(0.62, 0.035, 6, 34, Math.PI * 0.92),
    additiveMat({ color: 0xeafcff, opacity: 0.92 }),
  );
  blade.rotation.z = Math.PI * 0.54;
  blade.scale.set(1, 0.72, 1);
  group.add(blade);

  // An inner echo, slightly behind and bluer, so the blade has some thickness.
  const echo = new THREE.Mesh(
    new THREE.TorusGeometry(0.62, 0.075, 6, 30, Math.PI * 0.88),
    additiveMat({ color: 0x8fe4ff, opacity: 0.4 }),
  );
  echo.rotation.z = Math.PI * 0.54;
  echo.scale.set(1, 0.72, 1);
  echo.position.z = -0.03;
  group.add(echo);

  const glow = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: glowTex, color: 0xb8f6ff, transparent: true,
      depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.55,
    }),
  );
  glow.scale.setScalar(1.9);
  group.add(glow);

  // Two thin streaks of cut air trailing the blade.
  const streaks = [];
  for (let i = 0; i < 2; i++) {
    const streak = new THREE.Mesh(
      new THREE.BoxGeometry(0.014, 0.014, 0.85),
      additiveMat({ color: 0xdffaff, opacity: 0.5 }),
    );
    streak.position.set((i - 0.5) * 0.42, 0, -0.5);
    group.add(streak);
    streaks.push(streak);
  }

  return {
    group,
    update(t) {
      // Spin about the flight axis, so it reads as a thrown cutting disc.
      blade.rotation.y = t * 11;
      echo.rotation.y = t * 11;
      const pulse = 1 + Math.sin(t * 22) * 0.05;
      blade.scale.set(pulse, 0.72 * pulse, 1);
      streaks.forEach((st, i) => {
        st.position.z = -0.5 - ((t * 7 + i * 0.4) % 1) * 0.7;
        st.material.opacity = 0.5 * (1 - ((t * 7 + i * 0.4) % 1));
      });
    },
    color: 0xb8f6ff,
    // A blade is wider than a bolt is round, so it is easier to clip with.
    hitRadius: 0.52,
  };
}

/**
 * Rock Throw: an irregular stone with weight to it.
 *
 * The element default is already a rock, but it is a smooth dodecahedron. This
 * shatters the silhouette so it reads as a thrown boulder rather than a ball of
 * earth.
 */
function buildBoulder() {
  const group = new THREE.Group();
  const geo = new THREE.DodecahedronGeometry(0.44, 0);
  // Push every vertex out unevenly: one boulder, not a die.
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const k = 0.85 + Math.random() * 0.34;
    pos.setXYZ(i, pos.getX(i) * k, pos.getY(i) * k * 1.1, pos.getZ(i) * k);
  }
  geo.computeVertexNormals();

  const rock = new THREE.Mesh(
    geo,
    standardMat({ color: 0x8a6a45, roughness: 1, flatShading: true }),
  );
  group.add(rock);

  const glow = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: glowTex, color: 0xc79a63, transparent: true,
      depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.4,
    }),
  );
  glow.scale.setScalar(1.5);
  group.add(glow);

  // Grit falling off it as it flies.
  const grit = [];
  for (let i = 0; i < 4; i++) {
    const bit = new THREE.Mesh(
      new THREE.TetrahedronGeometry(0.05 + Math.random() * 0.05),
      standardMat({ color: 0x6e5236, roughness: 1, flatShading: true }),
    );
    group.add(bit);
    grit.push({ mesh: bit, a: Math.random() * 6.28, r: 0.5 + Math.random() * 0.3, s: 2 + Math.random() * 2 });
  }

  return {
    group,
    update(t) {
      rock.rotation.x += 0.09;
      rock.rotation.z += 0.06;
      grit.forEach((g) => {
        const a = g.a + t * g.s;
        g.mesh.position.set(Math.cos(a) * g.r, Math.sin(a) * g.r * 0.7, -0.4);
        g.mesh.rotation.x = a;
      });
    },
    color: 0xc79a63,
    hitRadius: 0.46,
  };
}

/** Per-spell visuals, where a spell's name promises a shape its element does not. */
const SPELL_BUILDERS = {
  windcutter: buildWindBlade,
  rockthrow: buildBoulder,
};

// ---------------------------------------------------------------------------
// Spell system
// ---------------------------------------------------------------------------

export function createSpellSystem(scene, { getTargets } = {}) {
  const projectiles = [];
  const effects = [];
  const tempVec = new THREE.Vector3();
  const tempVec2 = new THREE.Vector3();
  const tempObj = new THREE.Object3D();

  // Flash light used by impacts.
  const impactLight = new THREE.PointLight(0xffffff, 0, 26, 1.6);
  scene.add(impactLight);
  let lightT = 0;
  const lightColor = new THREE.Color();

  /**
   * Launch a spell.
   * @param {object} opts
   * @param {string} opts.element fire|water|air|earth
   * @param {number} opts.power
   * @param {number} opts.damage
   * @param {THREE.Vector3} opts.origin
   * @param {THREE.Vector3} opts.direction normalized
   * @param {number} opts.speed
   * @param {string} opts.title
   * @returns {object} the projectile
   */
  function cast({ element, power, damage, origin, direction, speed, title, analysis, spellId }) {
    const info = ELEMENT_INFO[element] || ELEMENT_INFO.arcane;
    /*
     * A spell may override its element's visual when its name promises a shape
     * the element does not have: Wind Cutter is a cutting arc, not an orb, and
     * Rock Throw is a boulder rather than a die.
     */
    const builder = (spellId && SPELL_BUILDERS[spellId]) || BUILDERS[element] || buildFireBolt;
    const visual = builder();
    visual.group.position.copy(origin);
    scene.add(visual.group);

    const radius = 0.3 + Math.min(0.55, power * 0.05);
    const projectile = {
      element,
      info,
      power,
      damage,
      title: title || info.name,
      analysis,
      mesh: visual.group,
      visual,
      velocity: direction.clone().multiplyScalar(speed || 34),
      // A blade is wider than a bolt is round; the builder decides its own girth.
      radius: visual.hitRadius || radius,
      spellId: spellId || null,
      life: 0,
      maxLife: 4.2,
      alive: true,
      trail: [],
      trailAccum: 0,
      radiusDamage: 2.2 + power * 0.85,
      wobble: Math.random() * Math.PI * 2,
    };
    projectiles.push(projectile);

    // Small muzzle flash.
    spawnFlash(origin, info.color, 0.9 * Math.min(2, power * 0.4));
    impactLight.color.copy(new THREE.Color(info.accent));
    impactLight.position.copy(origin);
    impactLight.intensity = 9 * Math.min(1.6, 0.5 + power * 0.25);
    lightColor.copy(new THREE.Color(info.accent));
    lightT = 0.28;

    return projectile;
  }

  function spawnFlash(position, color, strength = 1) {
    const sprite = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: glowTex,
        color,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        opacity: 1,
      }),
    );
    sprite.position.copy(position);
    sprite.scale.setScalar(0.45 * strength);
    scene.add(sprite);
    effects.push({
      kind: 'flash',
      object: sprite,
      t: 0,
      life: 0.3,
      update(dt) {
        this.t += dt;
        const k = this.t / this.life;
        sprite.material.opacity = (1 - k) * (1 - k) * 0.55;
        sprite.scale.setScalar((0.45 + k * 1.1) * strength);
        return k >= 1;
      },
      dispose() {
        scene.remove(sprite);
        sprite.material.dispose();
      },
    });
  }

  function spawnRing(position, color, maxRadius, life = 0.5, { flat = false, thickness = 0.06 } = {}) {
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(1, thickness, 8, 48),
      additiveMat({ color, opacity: 0.55 }),
    );
    ring.position.copy(position);
    if (flat) ring.rotation.x = -Math.PI / 2;
    scene.add(ring);
    effects.push({
      kind: 'ring',
      object: ring,
      t: 0,
      life,
      update(dt) {
        this.t += dt;
        const k = Math.min(1, this.t / this.life);
        const e = 1 - Math.pow(1 - k, 3);
        ring.scale.setScalar(0.25 + e * maxRadius);
        ring.material.opacity = (1 - k) * (1 - k) * 0.6;
        return k >= 1;
      },
      dispose() {
        scene.remove(ring);
        ring.geometry.dispose();
        ring.material.dispose();
      },
    });
  }

  function spawnDebris(position, color, count, { speed = 8, gravity = 16, size = 0.09, life = 1.1, elem = 'earth' } = {}) {
    for (let i = 0; i < count; i++) {
      const geo =
        elem === 'earth'
          ? new THREE.TetrahedronGeometry(size * (0.6 + Math.random() * 0.8), 0)
          : new THREE.SphereGeometry(size * (0.6 + Math.random() * 0.7), 5, 4);
      const mesh = new THREE.Mesh(
        geo,
        elem === 'earth'
          ? standardMat({ color: 0xb08a5c, roughness: 1, flatShading: true })
          : additiveMat({ color, opacity: 0.9 }),
      );
      mesh.position.copy(position);
      scene.add(mesh);
      const dir = new THREE.Vector3(
        Math.random() - 0.5,
        Math.random() * 0.8 + 0.15,
        Math.random() - 0.5,
      ).normalize();
      const vel = dir.multiplyScalar(speed * (0.4 + Math.random() * 0.8));
      effects.push({
        kind: 'debris',
        object: mesh,
        t: 0,
        life: life * (0.6 + Math.random() * 0.6),
        vel,
        spin: new THREE.Vector3(
          (Math.random() - 0.5) * 12,
          (Math.random() - 0.5) * 12,
          (Math.random() - 0.5) * 12,
        ),
        update(dt) {
          this.t += dt;
          this.vel.y -= gravity * dt;
          mesh.position.addScaledVector(this.vel, dt);
          mesh.rotation.x += this.spin.x * dt;
          mesh.rotation.y += this.spin.y * dt;
          mesh.rotation.z += this.spin.z * dt;
          if (mesh.position.y < 0.08) {
            mesh.position.y = 0.08;
            this.vel.y *= -0.32;
            this.vel.x *= 0.6;
            this.vel.z *= 0.6;
          }
          if (this.t > this.life * 0.7 && mesh.material.transparent) {
            mesh.material.opacity = Math.max(0, 1 - (this.t - this.life * 0.7) / (this.life * 0.3));
          }
          return this.t >= this.life;
        },
        dispose() {
          scene.remove(mesh);
          geo.dispose();
          mesh.material.dispose();
        },
      });
    }
  }

  // --- Element-specific impact behaviours --------------------------------

  function impactFire(p, pos) {
    const scale = 0.8 + Math.min(2.2, p.power * 0.3);
    spawnRing(pos, 0xff7a20, 2.2 * scale, 0.45, { flat: true, thickness: 0.07 });
    spawnRing(pos.clone().setY(pos.y + 0.03), 0xff3d00, 2.6 * scale, 0.6, { flat: true, thickness: 0.045 });
    spawnDebris(pos, 0xff8a3c, 16, { speed: 7 * scale, gravity: 10, size: 0.08, elem: 'fire' });
    spawnFlash(pos, 0xff8a3a, 1.5 * scale);

    // Rising flame pillar
    const pillar = new THREE.Group();
    const count = 7;
    for (let i = 0; i < count; i++) {
      const c = new THREE.Mesh(
        new THREE.ConeGeometry(0.3 + Math.random() * 0.2, 1.2 + Math.random(), 6),
        additiveMat({ color: i % 2 ? 0xff9a3a : 0xff4a10, opacity: 0.42 }),
      );
      c.position.set((Math.random() - 0.5) * 1.2, 0, (Math.random() - 0.5) * 1.2);
      pillar.add(c);
    }
    pillar.position.copy(pos);
    scene.add(pillar);
    effects.push({
      kind: 'firePillar',
      object: pillar,
      t: 0,
      life: 0.75,
      update(dt) {
        this.t += dt;
        const k = this.t / this.life;
        pillar.children.forEach((c, i) => {
          c.position.y = k * (1.4 + i * 0.25) * (0.6 + p.power * 0.12);
          c.scale.setScalar(1 - k * 0.75);
          c.material.opacity = (1 - k) * 0.6;
        });
        return k >= 1;
      },
      dispose() {
        scene.remove(pillar);
        pillar.children.forEach((c) => {
          c.geometry.dispose();
          c.material.dispose();
        });
      },
    });
  }

  function impactWater(p, pos) {
    const scale = 0.8 + Math.min(2.2, p.power * 0.3);
    spawnRing(pos, 0x3fb8e8, 2.0 * scale, 0.5, { flat: true, thickness: 0.06 });
    spawnDebris(pos, 0x5fcdf0, 22, { speed: 8 * scale, gravity: 18, size: 0.06, elem: 'fire' });
    spawnFlash(pos, 0x6fd8ff, 1.3 * scale);

    // Splash crown of water droplets
    const splash = new THREE.Group();
    const n = 14;
    const drops = [];
    for (let i = 0; i < n; i++) {
      const d = new THREE.Mesh(
        new THREE.SphereGeometry(0.08 + Math.random() * 0.05, 5, 4),
        new THREE.MeshStandardMaterial({
          color: 0x62c8f0,
          roughness: 0.1,
          metalness: 0.15,
          transparent: true,
          opacity: 0.85,
        }),
      );
      const a = (i / n) * Math.PI * 2;
      d.position.set(Math.cos(a) * 0.3, 0.1, Math.sin(a) * 0.3);
      splash.add(d);
      drops.push({ mesh: d, a, speed: 2.6 + Math.random() * 2 });
    }
    splash.position.copy(pos);
    scene.add(splash);
    effects.push({
      kind: 'splash',
      object: splash,
      t: 0,
      life: 0.85,
      update(dt) {
        this.t += dt;
        const k = this.t / this.life;
        drops.forEach((d) => {
          const r = 0.3 + k * 2.2 * scale;
          const h = Math.sin(k * Math.PI) * (1.6 + d.speed * 0.4);
          d.mesh.position.set(Math.cos(d.a) * r, h, Math.sin(d.a) * r);
          d.mesh.scale.setScalar(1 - k * 0.5);
        });
        return k >= 1;
      },
      dispose() {
        scene.remove(splash);
        splash.children.forEach((c) => {
          c.geometry.dispose();
          c.material.dispose();
        });
      },
    });

    // Ground frost patch
    spawnFrostPatch(pos, 2.2 * scale, p.power);
  }

  function spawnFrostPatch(pos, radius, power) {
    const patch = new THREE.Mesh(
      new THREE.CircleGeometry(1, 24),
      new THREE.MeshStandardMaterial({
        color: 0xd8f6ff,
        transparent: true,
        opacity: 0.55,
        roughness: 0.4,
        emissive: 0x3a90b0,
        emissiveIntensity: 0.15,
        depthWrite: false,
      }),
    );
    patch.rotation.x = -Math.PI / 2;
    patch.position.copy(pos);
    patch.position.y = 0.06;
    scene.add(patch);
    const anchors = [];
    effects.push({
      kind: 'frost',
      object: patch,
      t: 0,
      life: 3.2,
      update(dt) {
        this.t += dt;
        const k = this.t / this.life;
        const s = radius * Math.min(1, this.t * 5);
        patch.scale.setScalar(s);
        patch.material.opacity = (1 - k * k) * 0.5;
        return k >= 1;
      },
      dispose() {
        scene.remove(patch);
        patch.geometry.dispose();
        patch.material.dispose();
      },
    });
  }

  function impactAir(p, pos) {
    const scale = 0.8 + Math.min(2.2, p.power * 0.3);
    spawnRing(pos, 0x7fdcf5, 2.6 * scale, 0.38, { flat: false, thickness: 0.05 });
    spawnRing(pos, 0x4fc8e8, 1.8 * scale, 0.55, { flat: true, thickness: 0.04 });
    spawnFlash(pos, 0xbdf4ff, 1.2 * scale);
    spawnDebris(pos, 0xc0f4ff, 10, { speed: 10 * scale, gravity: 4, size: 0.05, elem: 'fire' });

    // Expanding shockwave disc
    const disc = new THREE.Mesh(
      new THREE.CircleGeometry(1, 32),
      additiveMat({ color: 0x8fe8ff, opacity: 0.28 }),
    );
    disc.rotation.x = -Math.PI / 2;
    disc.position.copy(pos);
    disc.position.y = Math.max(0.1, pos.y);
    scene.add(disc);
    effects.push({
      kind: 'shockwave',
      object: disc,
      t: 0,
      life: 0.6,
      update(dt) {
        this.t += dt;
        const k = this.t / this.life;
        disc.scale.setScalar(0.4 + k * 3.2 * scale);
        disc.material.opacity = (1 - k) * 0.22;
        return k >= 1;
      },
      dispose() {
        scene.remove(disc);
        disc.geometry.dispose();
        disc.material.dispose();
      },
    });

    // Small vortex burst
    const vortex = new THREE.Group();
    const rings = [];
    for (let i = 0; i < 4; i++) {
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(0.4 + i * 0.12, 0.03, 6, 32),
        additiveMat({ color: 0x9fe0f5, opacity: 0.4 }),
      );
      ring.rotation.x = Math.PI / 2;
      vortex.add(ring);
      rings.push(ring);
    }
    vortex.position.copy(pos);
    scene.add(vortex);
    effects.push({
      kind: 'vortex',
      object: vortex,
      t: 0,
      life: 0.8,
      update(dt) {
        this.t += dt;
        const k = this.t / this.life;
        rings.forEach((r, i) => {
          r.rotation.z += dt * (4 + i * 2);
          r.position.y = i * 0.35 + k * 1.2;
          r.scale.setScalar(1 + Math.sin(k * Math.PI) * 1.6 * scale);
          r.material.opacity = (1 - k) * 0.35;
        });
        return k >= 1;
      },
      dispose() {
        scene.remove(vortex);
        vortex.children.forEach((c) => {
          c.geometry.dispose();
          c.material.dispose();
        });
      },
    });
  }

  function impactEarth(p, pos) {
    const scale = 0.8 + Math.min(2.2, p.power * 0.3);
    spawnRing(pos, 0xc9a06a, 2.4 * scale, 0.5, { flat: true, thickness: 0.09 });
    spawnDebris(pos, 0xb08a5c, 24, { speed: 8 * scale, gravity: 22, size: 0.11, elem: 'earth' });
    spawnFlash(pos, 0xd0b070, 1.1 * scale);

    // Rising stone spikes
    const spikeGroup = new THREE.Group();
    const spikeCount = 6 + Math.floor(p.power);
    const spikeMat = standardMat({ color: 0xa8855a, roughness: 1, flatShading: true });
    const spikes = [];
    for (let i = 0; i < spikeCount; i++) {
      const h = 0.8 + Math.random() * 1.8 * Math.min(2, 0.6 + p.power * 0.2);
      const spike = new THREE.Mesh(new THREE.ConeGeometry(0.26 + Math.random() * 0.16, h, 5), spikeMat);
      const a = (i / spikeCount) * Math.PI * 2 + Math.random() * 0.5;
      const r = Math.random() * 1.7 * scale;
      spike.position.set(Math.cos(a) * r, -h * 0.6, Math.sin(a) * r);
      spike.rotation.set((Math.random() - 0.5) * 0.3, Math.random() * 3, (Math.random() - 0.5) * 0.3);
      spike.castShadow = true;
      spikeGroup.add(spike);
      spikes.push({ mesh: spike, targetY: h * 0.42 - 0.1, delay: Math.random() * 0.12 });
    }
    spikeGroup.position.copy(pos);
    spikeGroup.position.y = 0.02;
    scene.add(spikeGroup);
    effects.push({
      kind: 'spikes',
      object: spikeGroup,
      t: 0,
      life: 2.4,
      update(dt) {
        this.t += dt;
        spikes.forEach((s) => {
          const k = Math.max(0, Math.min(1, (this.t - s.delay) / 0.18));
          const out = this.t > this.life - 0.6 ? Math.max(0, 1 - (this.t - (this.life - 0.6)) / 0.6) : 1;
          s.mesh.position.y = -0.6 + k * s.targetY + 0.6 * out * 0;
          s.mesh.scale.y = Math.max(0.001, k * out);
        });
        if (this.t > this.life - 0.6) {
          spikeGroup.position.y = 0.02 - (this.t - (this.life - 0.6)) * 0.4;
        }
        return this.t >= this.life;
      },
      dispose() {
        scene.remove(spikeGroup);
        spikeGroup.children.forEach((c) => c.geometry.dispose());
        spikeMat.dispose();
      },
    });
  }


  /** Light: an expanding halo and a shower of sparks, no fire. */
  function impactRadiant(p, pos) {
    const scale = 0.8 + Math.min(2.2, p.power * 0.3);
    spawnRing(pos, 0xfff3c4, 2.2 * scale, 0.45, { flat: true, thickness: 0.05 });
    spawnRing(pos, 0xffe9a8, 1.5 * scale, 0.65, { flat: false, thickness: 0.03 });
    spawnFlash(pos, 0xfffbe8, 1.6 * scale);

    const sparks = [];
    const sparkGroup = new THREE.Group();
    for (let i = 0; i < 18; i++) {
      const m = new THREE.Mesh(
        new THREE.SphereGeometry(0.035 + Math.random() * 0.03, 5, 4),
        additiveMat({ color: 0xfff8dc, opacity: 0.95 }),
      );
      sparkGroup.add(m);
      const a = Math.random() * Math.PI * 2;
      const e = Math.random() * 0.9;
      sparks.push({
        mesh: m,
        v: new THREE.Vector3(Math.cos(a) * Math.cos(e), Math.sin(e) + 0.5, Math.sin(a) * Math.cos(e)).multiplyScalar(4 + Math.random() * 5),
      });
    }
    sparkGroup.position.copy(pos);
    scene.add(sparkGroup);
    effects.push({
      kind: 'light',
      object: sparkGroup,
      t: 0,
      life: 0.9,
      update(dt) {
        this.t += dt;
        for (const sp of sparks) {
          sp.mesh.position.addScaledVector(sp.v, dt);
          sp.v.y -= 9 * dt;
          const k = Math.max(0, 1 - this.t / this.life);
          sp.mesh.scale.setScalar(k);
        }
        return this.t >= this.life;
      },
      dispose() {
        scene.remove(sparkGroup);
        sparkGroup.children.forEach((c) => {
          c.geometry.dispose();
          c.material.dispose();
        });
      },
    });
  }

  /** Dark: the light pulls inward and collapses. */
  function impactDark(p, pos) {
    const scale = 0.8 + Math.min(2.2, p.power * 0.3);
    spawnRing(pos, 0x8a5cff, 2.0 * scale, 0.55, { flat: true, thickness: 0.06 });
    spawnFlash(pos, 0x6a3cff, 1.0 * scale);

    // A dark sphere that shrinks to nothing.
    const collapse = new THREE.Mesh(
      new THREE.IcosahedronGeometry(1, 1),
      new THREE.MeshBasicMaterial({ color: 0x0c0616, transparent: true, opacity: 0.95 }),
    );
    collapse.position.copy(pos);
    scene.add(collapse);
    const rim = new THREE.Mesh(
      new THREE.TorusGeometry(1, 0.02, 4, 40),
      additiveMat({ color: 0xc9a8ff, opacity: 0.9 }),
    );
    rim.position.copy(pos);
    rim.rotation.x = Math.PI / 2;
    scene.add(rim);

    const wisps = [];
    for (let i = 0; i < 12; i++) {
      const w = new THREE.Mesh(
        new THREE.TetrahedronGeometry(0.05 + Math.random() * 0.04, 0),
        additiveMat({ color: 0x9a6cff, opacity: 0.85 }),
      );
      scene.add(w);
      wisps.push({ mesh: w, a: Math.random() * 6.28, r: 1.2 + Math.random() * 1.6, y: (Math.random() - 0.3) * 1.6 });
    }

    effects.push({
      kind: 'dark',
      object: collapse,
      t: 0,
      life: 0.8,
      update(dt) {
        this.t += dt;
        const k = Math.max(0.001, 1 - this.t / this.life);
        collapse.scale.setScalar(k * 1.5 * scale);
        rim.scale.setScalar(1 + (this.t / this.life) * 2.2 * scale);
        rim.material.opacity = 0.9 * k;
        for (const w of wisps) {
          const rr = w.r * k;
          const a = w.a + this.t * 2.2;
          w.mesh.position.set(pos.x + Math.cos(a) * rr, pos.y + w.y * k, pos.z + Math.sin(a) * rr);
          w.mesh.scale.setScalar(k);
          w.mesh.rotation.x += 0.2;
        }
        return this.t >= this.life;
      },
      dispose() {
        scene.remove(collapse);
        scene.remove(rim);
        collapse.geometry.dispose();
        collapse.material.dispose();
        rim.geometry.dispose();
        rim.material.dispose();
        wisps.forEach((w) => {
          scene.remove(w.mesh);
          w.mesh.geometry.dispose();
          w.mesh.material.dispose();
        });
      },
    });
  }

  const IMPACTS = {
    fire: impactFire,
    water: impactWater,
    air: impactAir,
    earth: impactEarth,
    light: impactRadiant,
    dark: impactDark,
  };

  function detonate(p, point) {
    p.alive = false;
    const pos = point.clone();
    pos.y = Math.max(0.15, pos.y);
    (IMPACTS[p.element] || impactFire)(p, pos);

    impactLight.color.copy(new THREE.Color(p.info.accent));
    impactLight.position.copy(pos);
    impactLight.intensity = 8 * Math.min(1.8, 0.5 + p.power * 0.22);
    lightColor.copy(new THREE.Color(p.info.accent));
    lightT = 0.4;

    // Screen shake is handled by callers via the returned event.
    const radius = p.radiusDamage;
    let totalDamage = 0;
    const hits = [];
    const targets = getTargets ? getTargets() : [];
    for (const target of targets) {
      if (!target.alive) continue;
      tempVec.copy(target.position);
      tempVec.y += target.hitHeight || 1;
      const dist = tempVec.distanceTo(pos);
      if (dist <= radius) {
        const falloff = 1 - Math.min(1, dist / radius) * 0.55;
        const dmg = p.damage * falloff;
        totalDamage += dmg;
        target.damage(dmg, { element: p.element, direction: p.velocity.clone().normalize() });
        hits.push({ target, damage: dmg });
      }
    }

    // Layered ground scorch for fire/earth.
    return { point: pos, damage: totalDamage, hits, element: p.element, power: p.power, title: p.title };
  }

  function spawnTrail(p, dt) {
    const color = p.info.color;
    const accent = p.info.accent;
    const geo = new THREE.SphereGeometry(p.radius * (0.22 + Math.random() * 0.18), 5, 4);
    const mat = additiveMat({ color: Math.random() > 0.4 ? color : accent, opacity: 0.75 });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.copy(p.mesh.position);
    scene.add(mesh);
    const drift = new THREE.Vector3(
      (Math.random() - 0.5) * 1.4,
      (Math.random() - 0.5) * 1.4 + (p.element === 'fire' ? 0.6 : 0),
      (Math.random() - 0.5) * 1.4,
    );
    effects.push({
      kind: 'trail',
      object: mesh,
      t: 0,
      life: p.element === 'air' ? 0.28 : 0.5,
      update(dt2) {
        this.t += dt2;
        const k = this.t / this.life;
        mesh.position.addScaledVector(drift, dt2);
        mesh.scale.setScalar(1 + k * 0.9);
        mat.opacity = (1 - k) * 0.7;
        return k >= 1;
      },
      dispose() {
        scene.remove(mesh);
        geo.dispose();
        mat.dispose();
      },
    });
  }

  function checkCollisions(p) {
    const pos = p.mesh.position;

    // Ground
    if (pos.y <= p.radius * 0.5 + 0.05) {
      return { hit: true, point: pos.clone(), ground: true };
    }

    /*
     * Cover stops a bolt outright. Checked before targets so a wall between you
     * and a dummy genuinely protects it.
     */
    const wall = blockedAtHeight(pos.x, pos.y, pos.z);
    if (wall) return { hit: true, point: pos.clone(), cover: wall };

    // Targets
    const targets = getTargets ? getTargets() : [];
    for (const target of targets) {
      if (!target.alive) continue;
      tempVec.copy(target.position);
      tempVec.y += target.hitHeight || 1;
      if (tempVec.distanceTo(pos) < p.radius + (target.radius || 0.9)) {
        return { hit: true, point: pos.clone(), target };
      }
    }

    return null;
  }

  function update(dt, elapsed) {
    // Shaped abilities (slashes, fields, beams) resolve on their own clock.
    updateAbilities(dt);

    // Projectiles
    for (let i = projectiles.length - 1; i >= 0; i--) {
      const p = projectiles[i];
      if (!p.alive) {
        projectiles.splice(i, 1);
        continue;
      }
      p.life += dt;

      // Element-specific flight character.
      if (p.element === 'air') {
        // Weave slightly for a "living wind" feel.
        p.wobble += dt * 9;
        tempVec2.set(
          Math.cos(p.wobble) * 1.4,
          Math.sin(p.wobble * 0.8) * 0.7,
          0,
        );
        p.velocity.addScaledVector(tempVec2, dt * 0.9);
        // keep roughly constant speed
        const s = p.velocity.length();
        p.velocity.multiplyScalar((34 + p.power * 2) / s);
      } else if (p.element === 'earth') {
        p.velocity.y -= 7.5 * dt; // heavy arc
      }

      p.mesh.position.addScaledVector(p.velocity, dt);
      p.mesh.updateMatrixWorld();

      // Orient the bolt along its path.
      if (p.velocity.lengthSq() > 0.001) {
        tempVec.copy(p.mesh.position).add(p.velocity);
        p.mesh.lookAt(tempVec);
      }

      p.visual.update(p.life, p.velocity.clone().normalize());

      // Trail
      p.trailAccum += dt;
      const interval = p.element === 'air' ? 0.008 : 0.018;
      while (p.trailAccum > interval) {
        p.trailAccum -= interval;
        spawnTrail(p, dt);
      }

      const hit = checkCollisions(p);
      if (hit) {
        const result = detonate(p, hit.point);
        result.hitTarget = hit.target || null;
        result.screenShake = Math.min(1.2, 0.12 + p.power * 0.075);
        pendingEvents.push(result);
        p.pendingDispose = true;
      } else if (p.life > p.maxLife) {
        const result = detonate(p, p.mesh.position);
        result.hitTarget = null;
        result.screenShake = Math.min(1, 0.1 + p.power * 0.05);
        pendingEvents.push(result);
        p.pendingDispose = true;
      }

      if (p.pendingDispose) {
        scene.remove(p.mesh);
        p.mesh.traverse((o) => {
          if (o.isMesh || o.isSprite) {
            if (o.geometry) o.geometry.dispose();
            if (o.material && o.material.dispose) o.material.dispose();
          }
        });
        projectiles.splice(i, 1);
      }
    }

    // Ambient effects
    for (let i = effects.length - 1; i >= 0; i--) {
      const e = effects[i];
      if (e.update(dt)) {
        e.dispose();
        effects.splice(i, 1);
      }
    }

    // Impact light decay
    if (lightT > 0) {
      lightT -= dt;
      impactLight.intensity = Math.max(0, impactLight.intensity - dt * 55);
      impactLight.color.copy(lightColor);
    } else {
      impactLight.intensity = 0;
    }
  }

  const pendingEvents = [];

  /** Drain events generated during update() (impacts, etc). */
  function drainEvents() {
    if (!pendingEvents.length) return [];
    const out = pendingEvents.slice();
    pendingEvents.length = 0;
    return out;
  }

  /**
   * Side effects applied to a target by a shaped ability.
   *
   * These are deliberately lightweight — a visual and a number. The point of a
   * slash versus a ball is how it reaches the target and what it looks like on
   * arrival, not a second combat system bolted on.
   */
  const abilities = [];

  /**
   * Fire a shaped ability: a slash, a cone, a nova, a beam, a field.
   *
   * Unlike `cast`, which always spawns a travelling projectile, this resolves
   * the *shape* the ability's own description promised. `Wind Cutter` leaves a
   * thin crescent that cuts; `Fireball` remains a ball. Damage is delivered here
   * rather than by a projectile collision, so a cone hits everything inside it
   * in the same instant.
   *
   * @returns {number} how many targets were struck
   */
  function strike({
    element,
    delivery,
    damage,
    origin,
    direction,
    radius = 0,
    range = 24,
    title,
    analysis,
    cone = Math.PI / 5,
    speed = 34,
  }) {
    const info = ELEMENT_INFO[element] || ELEMENT_INFO.arcane;
    const targets = getTargets ? getTargets() : [];
    let hits = 0;

    const aim = direction.clone().normalize();
    const origin2 = origin.clone();
    origin2.y = Math.max(origin2.y, 1.1);

    /** Damage one target, with a floating number at its chest. */
    const smite = (target, amount, point) => {
      if (!target || !target.alive) return;
      const dealt = Math.round(amount);
      if (dealt <= 0) return;
      target.hp = Math.max(0, target.hp - dealt);
      // The dummy records its own hits so the training readout and the HUD's
      // damage numbers both read the same event.
      (target.hits || (target.hits = [])).push({ amount: dealt, element, point: point.clone() });
      if (target.hp <= 0) {
        target.alive = false;
        if (target.onDeath) target.onDeath();
      }
      hits++;
    };

    const flatPoint = (target) => target.position.clone().setY(target.position.y + 1.2);

    switch (delivery) {
      // ------------------------------------------------------------- slash
      case 'slash': {
        /*
         * A crescent of cutting air thrown flat and wide. It travels with its
         * own lifetime rather than a projectile object, because a slash is a
         * short-lived plane rather than a sphere.
         */
        const group = new THREE.Group();
        const crescent = new THREE.Mesh(
          new THREE.TorusGeometry(1.5, 0.055, 8, 40, Math.PI * 1.15),
          additiveMat({ color: info.accent, opacity: 0.95 }),
        );
        crescent.rotation.y = Math.PI / 2;
        group.add(crescent);
        const glow = new THREE.Sprite(
          new THREE.SpriteMaterial({
            map: glowTex, color: info.color, transparent: true,
            depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.8,
          }),
        );
        glow.scale.setScalar(3.4);
        group.add(glow);
        group.position.copy(origin2);
        group.lookAt(origin2.clone().add(aim));
        scene.add(group);

        abilities.push({
          kind: 'slash', group, crescent, glow, element, damage,
          direction: aim.clone(), travelled: 0, life: 0, range, speed: speed * 1.6,
          hit: new Set(),
        });
        break;
      }

      // -------------------------------------------------------------- beam
      case 'beam': {
        const length = Math.min(range, 60);
        const geo = new THREE.CylinderGeometry(0.16, 0.05, length, 7, 1, true);
        geo.translate(0, length / 2, 0);
        const mesh = new THREE.Mesh(geo, additiveMat({ color: info.accent, opacity: 0.9 }));
        mesh.position.copy(origin2);
        mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), aim);
        scene.add(mesh);
        abilities.push({ kind: 'beam', group: mesh, life: 0, maxLife: 0.32, element });
        spawnFlash(origin2, info.color, 1.4);

        for (const target of targets) {
          const to = flatPoint(target).sub(origin2);
          const along = to.dot(aim);
          if (along < 0 || along > length) continue;
          const perp = to.clone().addScaledVector(aim, -along).length();
          if (perp < 1.5 + (target.radius || 0.9)) smite(target, damage, flatPoint(target));
        }
        break;
      }

      // -------------------------------------------------------------- cone
      case 'cone': {
        const len = Math.min(range || 12, 26);
        // A visible fan on the ground so the reach is honest.
        const fan = new THREE.Mesh(
          new THREE.CircleGeometry(len, 24, -cone, cone * 2),
          additiveMat({ color: info.color, opacity: 0.3 }),
        );
        fan.rotation.x = -Math.PI / 2;
        fan.position.copy(origin2).setY(groundHeightAt(origin2.x, origin2.z) + 0.08);
        fan.rotation.z = -Math.atan2(aim.x, aim.z);
        scene.add(fan);
        abilities.push({ kind: 'fan', group: fan, fan, life: 0, maxLife: 0.5, element });

        for (const target of targets) {
          const to = flatPoint(target).sub(origin2);
          const dist = to.length();
          if (dist > len) continue;
          const angle = to.normalize().angleTo(aim);
          if (angle <= cone) {
            // Damage falls off with distance, as a cone should.
            const fall = 1 - 0.45 * (dist / len);
            smite(target, damage * fall, flatPoint(target));
          }
        }
        break;
      }

      // -------------------------------------------------------------- nova
      case 'nova': {
        const reach = radius > 0 ? radius : 9;
        spawnRing(origin2.clone().setY(groundHeightAt(origin2.x, origin2.z) + 0.2), info.color, reach, 0.7, { flat: true, thickness: 0.14 });
        spawnRing(origin2, info.accent, reach * 0.8, 0.5);
        spawnFlash(origin2, info.color, 2);
        impactLight.color.copy(new THREE.Color(info.accent));
        impactLight.position.copy(origin2);
        impactLight.intensity = 16;
        lightColor.copy(new THREE.Color(info.accent));
        lightT = 0.4;

        for (const target of targets) {
          const dist = flatPoint(target).distanceTo(origin2);
          if (dist <= reach + (target.radius || 0.9)) {
            const fall = 1 - 0.5 * (dist / (reach + 1));
            smite(target, damage * fall, flatPoint(target));
          }
        }
        break;
      }

      // -------------------------------------------------------------- zone
      case 'zone': {
        const reach = radius > 0 ? radius : 3.5;
        // The field lands where the caster is aiming, out to a sensible range.
        const centre = origin2.clone().addScaledVector(aim, Math.min(range * 0.6, 16));
        centre.y = groundHeightAt(centre.x, centre.z);
        spawnRing(centre.clone().setY(centre.y + 0.12), info.color, reach, 1.1, { flat: true, thickness: 0.1 });
        abilities.push({
          kind: 'zone', group: null, centre, reach, life: 0,
          maxLife: 3.2, element, info, tick: 0,
        });

        for (const target of targets) {
          if (flatPoint(target).setY(0).distanceTo(centre.clone().setY(0)) <= reach + 0.9) {
            smite(target, damage, flatPoint(target));
          }
        }
        break;
      }

      // ------------------------------------------------------------ spear
      case 'spear': {
        // A volley of shards, each its own small projectile: a spear is a
        // narrow fast thing, so three in a tight fan read better than one ball.
        for (let i = -1; i <= 1; i++) {
          const spread = aim.clone();
          spread.applyAxisAngle(new THREE.Vector3(0, 1, 0), i * 0.045);
          cast({
            element, power: 1.2, damage: Math.round(damage / 2.4),
            origin: origin2.clone(), direction: spread, speed: speed * 1.25,
            title, analysis,
          });
        }
        break;
      }

      // ------------------------------------------------------------ chain
      case 'chain': {
        /*
         * Hits the nearest target, then leaps to the next nearest within reach.
         * Drawn as a line between each link so the cascade is visible.
         */
        const reach = radius > 0 ? radius : Math.max(3.5, range * 0.3);
        let from = origin2;
        const used = new Set();
        for (let link = 0; link < 4; link++) {
          let best = null;
          let bestDist = Infinity;
          for (const target of targets) {
            if (!target.alive || used.has(target)) continue;
            const d = flatPoint(target).distanceTo(from);
            if (d < bestDist && d <= reach * 1.8) {
              bestDist = d;
              best = target;
            }
          }
          if (!best) break;
          used.add(best);
          const point = flatPoint(best);
          const geo = new THREE.CylinderGeometry(0.06, 0.06, from.distanceTo(point), 5, 1, true);
          geo.translate(0, from.distanceTo(point) / 2, 0);
          const arcLine = new THREE.Mesh(geo, additiveMat({ color: info.accent, opacity: 0.9 }));
          arcLine.position.copy(from);
          arcLine.quaternion.setFromUnitVectors(
            new THREE.Vector3(0, 1, 0),
            point.clone().sub(from).normalize(),
          );
          scene.add(arcLine);
          abilities.push({ kind: 'line', group: arcLine, life: 0, maxLife: 0.28, element });
          smite(best, damage * Math.pow(0.8, link), point);
          from = point;
        }
        break;
      }

      // ------------------------------------------------------------- self
      case 'self':
      default: {
        // A self ability still needs to be visibly a cast.
        spawnFlash(origin2, info.color, 1.2);
        spawnRing(origin2, info.accent, 2.2, 0.6);
        break;
      }
    }

    return hits;
  }

  /** Step the shaped abilities, retiring each as its life runs out. */
  function updateAbilities(dt) {
    for (let i = abilities.length - 1; i >= 0; i--) {
      const a = abilities[i];
      a.life += dt;
      let dead = false;

      if (a.kind === 'slash') {
        a.travelled += a.speed * dt;
        a.group.position.addScaledVector(a.direction, a.speed * dt);
        a.group.lookAt(a.group.position.clone().add(a.direction));
        a.crescent.rotation.z += dt * 9;
        a.glow.material.opacity = Math.max(0, 0.85 * (1 - a.life / 0.7));

        // Sweep hit test: everything within a band around the plane's path.
        const targets = getTargets ? getTargets() : [];
        for (const target of targets) {
          if (!target.alive || a.hit.has(target)) continue;
          const to = target.position.clone().setY(target.position.y + 1.2).sub(a.group.position);
          const along = to.dot(a.direction);
          const perp = to.clone().addScaledVector(a.direction, -along).length();
          if (Math.abs(along) < 1.7 && perp < 2.4 + (target.radius || 0.9)) {
            a.hit.add(target);
            target.hp = Math.max(0, target.hp - Math.round(a.damage));
            (target.hits || (target.hits = [])).push({
              amount: Math.round(a.damage), element: a.element,
              point: target.position.clone().setY(target.position.y + 1.2),
            });
            if (target.hp <= 0) {
              target.alive = false;
              if (target.onDeath) target.onDeath();
            }
            spawnFlash(target.position.clone().setY(target.position.y + 1.2), a.element === 'air' ? 0xb8f6ff : 0xffffff, 1.1);
          }
        }
        if (a.travelled > a.range || a.life > 0.85) dead = true;
      } else if (a.kind === 'zone') {
        // A field ticks; each tick smites what is standing in it.
        a.tick += dt;
        if (a.tick >= 0.5) {
          a.tick = 0;
          const targets = getTargets ? getTargets() : [];
          for (const target of targets) {
            if (!target.alive) continue;
            const p = target.position.clone().setY(0);
            if (p.distanceTo(a.centre.clone().setY(0)) <= a.reach + 0.9) {
              const dealt = Math.round(a.damage * 0.22);
              target.hp = Math.max(0, target.hp - dealt);
              (target.hits || (target.hits = [])).push({
                amount: dealt, element: a.element,
                point: target.position.clone().setY(target.position.y + 1.2),
              });
              if (target.hp <= 0) {
                target.alive = false;
                if (target.onDeath) target.onDeath();
              }
            }
          }
          spawnRing(a.centre.clone().setY(a.centre.y + 0.1), a.info.color, a.reach * 0.9, 0.5, { flat: true });
        }
        if (a.life > a.maxLife) dead = true;
      } else if (a.kind === 'line' || a.kind === 'beam' || a.kind === 'fan') {
        if (a.group && a.kind !== 'fan') {
          a.group.material.opacity = Math.max(0, 0.9 * (1 - a.life / a.maxLife));
        }
        if (a.fan) a.fan.material.opacity = Math.max(0, 0.3 * (1 - a.life / a.maxLife));
        if (a.life > a.maxLife) dead = true;
      }

      if (dead) {
        if (a.group) scene.remove(a.group);
        abilities.splice(i, 1);
      }
    }
  }

  return {
    cast,
    strike,
    update,
    drainEvents,
    projectiles,
    effects,
    spawnFlash,
    spawnRing,
  };
}

/** Ground height, mirrored from world.js without importing the whole sky. */
function groundHeightAt(x, z) {
  const d = Math.hypot(x, z);
  if (d < 24) return 0;
  return Math.min(2.4, (d - 24) * 0.06);
}
