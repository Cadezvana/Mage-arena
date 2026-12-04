import { damageShare } from './damage-budget.js';
/**
 * MAGE ARENA — spell projectiles, impacts, and lingering area effects.
 *
 * Four basic spells: Fire, Water, Air, Earth. Each has its own silhouette,
 * flight behaviour, trail, and impact so they read differently at a glance.
 */
import * as THREE from 'three';
import { buildField, buildManaZone } from './fieldfx.js';
import { ELEMENT_INFO } from './magic.js';
import { blockedAtHeight, activeWalls } from './cover.js';
import { CONSTRUCTS } from './constructs.js';
import { groundHeight } from './world.js';
import { SUBSTANCES, substanceOf, impactPaletteFor } from './substance.js';
import { projectileShapeFor } from './projectile-shapes.js';
import { zoneShape, zoneEffectAt, dueGrants, zoneColor } from './skills/ancients.js';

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
/**
 * A horizontal crescent of cutting air.
 *
 * This is the shape the whole slash family is built from, and getting it *flat*
 * is the entire point. The first version was a torus spun about its flight axis,
 * which reads as a thrown disc — a ribbon of light with a round hole in the
 * middle, seen edge-on most of the time. A cut is not a disc: it is a thin
 * horizontal plane, wide across and shallow top-to-bottom, like the arc of a
 * scythe seen from the side.
 *
 * So: the crescent lies in the group's local XZ plane (horizontal), its opening
 * faces the direction of travel, and its two points sweep back and outward. The
 * group is oriented once at spawn so local +Z is the flight direction and local
 * +X is the cut's width — which means the blade never spins in flight (a spinning
 * blade would turn edge-on and vanish) and its width always matches the hitbox.
 *
 * @param {number} tint base colour of the blade
 * @param {number} accent brighter colour of the leading edge
 * @param {number} width half-span of the crescent, in world units
 */
export function buildCrescent(tint = 0xeafcff, accent = 0x8fe4ff, width = 1.15) {
  const group = new THREE.Group();
  const ARC = Math.PI * 0.78;

  /*
   * The body of the cut: a filled crescent, built from a ring of vertices whose
   * *inner* radius pulls away from the outer edge toward each tip.
   *
   * A torus of tube radius 0.045 was the previous blade and it was wrong in play:
   * from behind the caster it is a wire hoop, and against grass it read as two
   * thin white outlines with a hole in the middle. A slash in flight is a wall
   * of disturbed air with a bright edge, so the shape is filled and tapers to a
   * point at both ends.
   *
   * The crescent is generated in the XZ plane directly rather than being a torus
   * rotated into place, so nothing can tip it out of horizontal later.
   */
  const SEGMENTS = 56;
  const outer = width;
  const positions = [];
  const uvs = [];
  const indices = [];

  /** Radius of the inner edge at `t` (0..1 along the arc): thin at both ends. */
  const innerAt = (t) => {
    // sin(t*PI) is 0 at both tips, 1 mid-arc, so the blade is widest at the
    // middle and vanishes to a point where the arc ends.
    const body = Math.sin(t * Math.PI);
    return outer * (1 - 0.52 * body);
  };

  for (let i = 0; i <= SEGMENTS; i++) {
    const t = i / SEGMENTS;
    // Sweep from one end of the arc to the other, centred on +Z.
    const a = -ARC / 2 + ARC * t;
    const sx = Math.sin(a);
    const sz = Math.cos(a);
    const rIn = innerAt(t);
    // Inner then outer vertex, so ribbon triangles are simple.
    positions.push(sx * rIn, 0, sz * rIn);
    positions.push(sx * outer, 0, sz * outer);
    // u runs tip to tip; v is the thin inner edge to the broad outer edge.
    uvs.push(t, 0, t, 1);
    if (i < SEGMENTS) {
      const k = i * 2;
      indices.push(k, k + 1, k + 2, k + 1, k + 3, k + 2);
    }
  }

  const bodyGeo = new THREE.BufferGeometry();
  bodyGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  bodyGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  bodyGeo.setIndex(indices);
  bodyGeo.computeVertexNormals();

  /*
   * Additive blending means opacity *stacks* where the ribbon overlaps itself,
   * which is why the body is deliberately faint: the bright edge does the
   * reading, and this only fills the wall behind it with a breath of light.
   */
  const bodyMat = additiveMat({
    color: tint,
    opacity: 0.3,
    vertexColors: true,
  });
  /*
   * Fade the body out at both tips and keep it strongest at the outer edge by
   * baking a gradient into vertex colours. Without this the ribbon's ends cut
   * off as hard vertical lines.
   */
  const colors = [];
  for (let i = 0; i <= SEGMENTS; i++) {
    const t = i / SEGMENTS;
    const tip = Math.sin(t * Math.PI);       // 0 at tips, 1 mid
    const strength = 0.22 + tip * 0.78;
    // inner vertex is dimmer, outer vertex carries the blade's colour.
    colors.push(0.45 * strength, 0.55 * strength, 0.65 * strength);
    colors.push(strength, strength, strength);
  }
  bodyGeo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));

  const body = new THREE.Mesh(bodyGeo, bodyMat);
  group.add(body);

  /*
   * The bright leading edge: a thin band riding just outside the body's outer
   * arc, so the silhouette has one hard, unmistakable line. It is a separate
   * ribbon rather than a torus because it has to taper with the body.
   */
  const edgePositions = [];
  const edgeUvs = [];
  const edgeIdx = [];
  const edgeInner = outer * 0.985;
  const edgeOuter = outer * 1.045;
  for (let i = 0; i <= SEGMENTS; i++) {
    const t = i / SEGMENTS;
    const a = -ARC / 2 + ARC * t;
    /*
     * The band shrinks to zero *thickness* at the tips without ever letting its
     * outer radius fall below its inner one.
     *
     * The first version modulated the two radii independently, so near the ends
     * the outer edge ended up inside the inner one and the ribbon folded over
     * itself — visible as a bright hook curling back at each tip. Width now
     * tapers to nothing while the inner radius stays fixed.
     */
    const shoulder = Math.pow(Math.sin(Math.PI * t), 0.5);
    const rIn = edgeInner;
    const rOut = edgeInner + (edgeOuter - edgeInner) * shoulder;
    const sx = Math.sin(a);
    const sz = Math.cos(a);
    edgePositions.push(sx * rIn, 0, sz * rIn);
    edgePositions.push(sx * rOut, 0, sz * rOut);
    edgeUvs.push(t, 0, t, 1);
    if (i < SEGMENTS) {
      const k = i * 2;
      edgeIdx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2);
    }
  }
  const edgeGeo = new THREE.BufferGeometry();
  edgeGeo.setAttribute('position', new THREE.Float32BufferAttribute(edgePositions, 3));
  edgeGeo.setAttribute('uv', new THREE.Float32BufferAttribute(edgeUvs, 2));
  edgeGeo.setIndex(edgeIdx);
  edgeGeo.computeVertexNormals();

  const edgeMat = additiveMat({ color: 0xffffff, opacity: 0.62 });
  const edge = new THREE.Mesh(edgeGeo, edgeMat);
  edge.position.y = 0.004;
  group.add(edge);

  /*
   * The blade's own thickness: a shallow vertical band standing on the cutting
   * edge.
   *
   * A perfectly flat plane is correct but nearly invisible from the caster's
   * eye — a horizontal cut is seen *edge-on* at eye level and collapses to a
   * hairline, which is how Wind Cutter looked in play even once the shape was
   * right. Real blades have thickness, so the outer edge is extruded a little
   * above and below the plane and fades to nothing top and bottom. It stays
   * unmistakably horizontal — the band is 0.68 units tall against a 3.5 metre
   * span, a ratio of about 1:5, so it reads as a broad shearing cut rather than
   * as a vertical wall — but it now has a body you can see from any angle,
   * including the caster's own eye, which is level with the cut.
   */
  const BAND = 0.34;
  const bandPositions = [];
  const bandColors = [];
  const bandIdx = [];
  for (let i = 0; i <= SEGMENTS; i++) {
    const t = i / SEGMENTS;
    const a = -ARC / 2 + ARC * t;
    const shoulder = Math.pow(Math.sin(Math.PI * t), 0.5);
    const r = outer * 0.995 * (0.93 + 0.07 * shoulder);
    const sx = Math.sin(a);
    const sz = Math.cos(a);
    // top, middle, bottom — the middle row carries full brightness.
    bandPositions.push(sx * r, BAND * shoulder, sz * r);
    bandPositions.push(sx * r, 0, sz * r);
    bandPositions.push(sx * r, -BAND * shoulder, sz * r);
    bandColors.push(0.25 * shoulder, 0.35 * shoulder, 0.45 * shoulder);
    bandColors.push(shoulder, shoulder, shoulder);
    bandColors.push(0.25 * shoulder, 0.35 * shoulder, 0.45 * shoulder);
    if (i < SEGMENTS) {
      const k = i * 3;
      // upper quad
      bandIdx.push(k, k + 1, k + 3, k + 1, k + 4, k + 3);
      // lower quad
      bandIdx.push(k + 1, k + 2, k + 4, k + 2, k + 5, k + 4);
    }
  }
  const bandGeo = new THREE.BufferGeometry();
  bandGeo.setAttribute('position', new THREE.Float32BufferAttribute(bandPositions, 3));
  bandGeo.setAttribute('color', new THREE.Float32BufferAttribute(bandColors, 3));
  bandGeo.setIndex(bandIdx);
  bandGeo.computeVertexNormals();
  const bandMat = additiveMat({ color: tint, opacity: 0.34, vertexColors: true });
  const band = new THREE.Mesh(bandGeo, bandMat);
  group.add(band);

  /*
   * A faint wake behind the cut, so the blade is not a decal pasted on the air.
   * Kept well below the body in brightness — it is atmosphere, not a second
   * blade, and at 0.16 it was invisible anyway; 0.1 is a deliberate puff.
   */
  const wake = new THREE.Mesh(
    new THREE.RingGeometry(outer * 0.3, outer * 0.96, 26, 1, Math.PI / 2 - ARC / 2, ARC),
    additiveMat({ color: accent, opacity: 0.1 }),
  );
  wake.rotation.x = -Math.PI / 2;
  wake.position.set(0, -0.02, -0.05);
  group.add(wake);

  const glow = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: glowTex, color: accent, transparent: true,
      depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.2,
    }),
  );
  glow.scale.setScalar(width * 1.9);
  glow.position.y = -0.04;
  group.add(glow);

  return {
    group,
    update(t) {
      /*
       * The blade does not spin. It *breathes* along its own plane and shimmers
       * in brightness, which is what a travelling cut actually looks like. The
       * old spin about the flight axis turned the crescent edge-on twice a
       * revolution, so it flashed in and out of visibility.
       */
      const pulse = 1 + Math.sin(t * 16) * 0.03;
      // Stretch across the span and pinch along it, never out of the plane.
      body.scale.set(pulse, 1, 1 + Math.sin(t * 9) * 0.05);
      edge.scale.set(pulse, 1, 1 + Math.sin(t * 9) * 0.05);
      band.scale.set(pulse, 1, 1 + Math.sin(t * 9) * 0.05);
      wake.scale.setScalar(1 + Math.sin(t * 7) * 0.05);
      bodyMat.opacity = 0.26 + Math.sin(t * 14) * 0.05;
      bandMat.opacity = 0.3 + Math.sin(t * 14) * 0.06;
      glow.material.opacity = 0.17 + Math.sin(t * 12) * 0.05;
    },
    color: tint,
    /*
     * How wide the cut is, in world units, as a *half span*.
     *
     * This is the number the collision code uses: a slash hits anything within
     * `width` of its centre line along the plane, plus its own body radius. It
     * is exported so the crescent's size and the hitbox can never disagree —
     * they are the same number.
     */
    halfWidth: width,
    hitRadius: 0.5,
  };
}

/**
 * Wind Cutter's blade: the basic spell the slash family is modelled on.
 *
 * Width 1.75 rather than the crescent's 1.15 default. The default was sized to
 * look like a blade at rest; in flight, against a dummy nearly two metres wide,
 * a 2.3-metre span read as a thin streak you had to aim exactly. At 3.5 metres
 * across it reads as a cut you swept with — which is what the spell's name
 * promises, and what its plane hit-test now covers.
 */
function buildWindBlade() {
  return buildCrescent(0xeafcff, 0x8fe4ff, 1.75);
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
// Name-driven silhouettes
// ---------------------------------------------------------------------------

/*
 * Sixteen ways for a bolt to look like the spell that fired it.
 *
 * The substance table says what a spell is *made of*; this says what shape the
 * name promises. "Maelstrom" should not fly as the same orb "Fireball" does —
 * it should fly as the thing its own name draws: a collapsing column of rings.
 * Every builder here returns `{ group, animate }`, drawn from the substance's
 * palette so one silhouette serves all twelve substances, and `animate(t)`
 * owns the motion the generic tumble would otherwise apply.
 *
 * Shapes that have a *front* — a portal, a ward, a lance, a pair of wings, an
 * eye — set `faceVelocity` on their group, and the cast path yaws them to the
 * direction of flight, so a ward travels shield-first.
 */

/** A collapsing column of counter-rotating rings: cyclones, maelstroms, storms. */
function buildShapeVortex(sub) {
  const group = new THREE.Group();
  const rings = [];
  for (let i = 0; i < 4; i++) {
    const r = 0.16 + i * 0.13;
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(r, 0.028 + i * 0.008, 6, 26),
      additiveMat({ color: i % 2 ? sub.accent : sub.glow, opacity: 0.85 - i * 0.13 }),
    );
    ring.rotation.x = Math.PI / 2;
    ring.position.y = (i - 1.5) * 0.15;
    group.add(ring);
    rings.push({ mesh: ring, speed: (i % 2 ? -1 : 1) * (2.2 + i * 0.9) });
  }
  const core = new THREE.Mesh(new THREE.SphereGeometry(0.13, 8, 8), additiveMat({ color: sub.core, opacity: 0.95 }));
  group.add(core);
  return {
    group,
    animate(t) {
      for (const r of rings) {
        r.mesh.rotation.z = t * r.speed;
        r.mesh.position.y += Math.sin(t * 5 + r.speed) * 0.0006;
      }
      core.scale.setScalar(1 + Math.sin(t * 11) * 0.14);
    },
  };
}

/** A ring with a held breath of light inside it: gates, portals, rifts, maws. */
function buildShapePortal(sub) {
  const group = new THREE.Group();
  group.userData.faceVelocity = true;
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(0.42, 0.05, 8, 34),
    standardMat({
      color: sub.core, emissive: sub.emissive, emissiveIntensity: 1.1,
      roughness: sub.roughness, metalness: sub.metalness,
    }),
  );
  group.add(ring);
  const disc = new THREE.Mesh(new THREE.CircleGeometry(0.38, 26), additiveMat({ color: sub.glow, opacity: 0.5 }));
  group.add(disc);
  const inner = new THREE.Mesh(new THREE.CircleGeometry(0.19, 20), additiveMat({ color: sub.accent, opacity: 0.8 }));
  inner.position.z = 0.012;
  group.add(inner);
  const sparks = [];
  for (let i = 0; i < 5; i++) {
    const s = new THREE.Mesh(new THREE.OctahedronGeometry(0.035, 0), additiveMat({ color: sub.accent, opacity: 0.9 }));
    group.add(s);
    sparks.push({ mesh: s, a: (i / 5) * Math.PI * 2, speed: 1.6 + i * 0.35 });
  }
  return {
    group,
    animate(t) {
      ring.rotation.z = t * 0.9;
      disc.material.opacity = 0.42 + Math.sin(t * 7) * 0.12;
      inner.scale.setScalar(1 + Math.sin(t * 9 + 1) * 0.16);
      for (const s of sparks) {
        const a = s.a + t * s.speed;
        s.mesh.position.set(Math.cos(a) * 0.46, Math.sin(a) * 0.46, Math.sin(a * 2) * 0.07);
      }
    },
  };
}

/** A radiant star: cores of suns, novae and judgements. */
function buildShapeStar(sub) {
  const group = new THREE.Group();
  const core = new THREE.Mesh(new THREE.IcosahedronGeometry(0.17, 1), additiveMat({ color: 0xffffff, opacity: 0.95 }));
  group.add(core);
  const up = new THREE.Vector3(0, 1, 0);
  const spike = (angle, len, rad, color, plane) => {
    const m = new THREE.Mesh(new THREE.ConeGeometry(rad, len, 4), additiveMat({ color, opacity: 0.9 }));
    const dir = plane === 'xy'
      ? new THREE.Vector3(Math.cos(angle), Math.sin(angle), 0)
      : new THREE.Vector3(Math.cos(angle), 0, Math.sin(angle));
    m.position.copy(dir).multiplyScalar(len * 0.5 + 0.06);
    m.quaternion.setFromUnitVectors(up, dir);
    group.add(m);
  };
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const long = i % 2 === 0;
    spike(a, long ? 0.62 : 0.4, long ? 0.045 : 0.035, long ? sub.accent : sub.glow, 'xy');
  }
  for (let i = 0; i < 4; i++) spike((i / 4) * Math.PI * 2 + 0.4, 0.3, 0.028, sub.glow, 'xz');
  return {
    group,
    animate(t) {
      group.rotation.z = t * 0.9;
      core.scale.setScalar(1 + Math.sin(t * 13) * 0.15);
    },
  };
}

/** A cluster of forward-thrust jagged spikes: fangs, thorns, quakes. */
function buildShapeSpikes(sub) {
  const group = new THREE.Group();
  const mat = standardMat({
    color: sub.core, emissive: sub.emissive, emissiveIntensity: 0.5,
    roughness: sub.roughness, metalness: sub.metalness, flatShading: true,
  });
  const up = new THREE.Vector3(0, 1, 0);
  const specs = [
    [0, 0, 0, 0.52, 0.1],
    [0.15, 0.1, -0.1, 0.36, 0.075],
    [-0.14, 0.12, -0.06, 0.32, 0.07],
    [0.1, -0.15, -0.12, 0.3, 0.065],
    [-0.12, -0.1, -0.02, 0.26, 0.055],
  ];
  for (const [x, y, z, len, rad] of specs) {
    const spike = new THREE.Mesh(new THREE.ConeGeometry(rad, len, 5), mat);
    spike.position.set(x, y, z);
    spike.quaternion.setFromUnitVectors(up, new THREE.Vector3(x * 0.9, y * 0.9, 1).normalize());
    group.add(spike);
  }
  const core = new THREE.Mesh(new THREE.IcosahedronGeometry(0.1, 0), additiveMat({ color: sub.glow, opacity: 0.8 }));
  group.add(core);
  return {
    group,
    animate(t) {
      core.scale.setScalar(1 + Math.sin(t * 10) * 0.16);
      group.rotation.z = Math.sin(t * 3.1) * 0.12;
    },
  };
}

/** A crest of undulating beads: tides, waves, surges, floods. */
function buildShapeWave(sub) {
  const group = new THREE.Group();
  const beads = [];
  const N = 7;
  for (let i = 0; i < N; i++) {
    const bead = new THREE.Mesh(
      new THREE.SphereGeometry(0.095 - i * 0.008, 7, 6),
      additiveMat({ color: i % 2 ? sub.glow : sub.accent, opacity: 0.85 }),
    );
    bead.scale.set(1.5, 0.55, 1);
    group.add(bead);
    beads.push(bead);
  }
  return {
    group,
    animate(t) {
      for (let i = 0; i < N; i++) {
        const x = (i - (N - 1) / 2) * 0.145;
        beads[i].position.set(x, Math.sin(t * 8 + i * 0.9) * 0.09, Math.cos(t * 6 + i * 0.7) * 0.05);
        beads[i].rotation.z = Math.cos(t * 8 + i * 0.9) * 0.45;
      }
    },
  };
}

/** Three orbs on a rippling spine with rods between: whips, chains, cascades. */
function buildShapeChainshot(sub) {
  const group = new THREE.Group();
  const orbs = [];
  const rods = [];
  for (let i = 0; i < 3; i++) {
    const orb = new THREE.Mesh(new THREE.SphereGeometry(0.115 - i * 0.015, 8, 7), additiveMat({ color: i === 1 ? sub.accent : sub.glow, opacity: 0.95 }));
    group.add(orb);
    orbs.push(orb);
  }
  for (let i = 0; i < 2; i++) {
    const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.3, 5), additiveMat({ color: sub.core, opacity: 0.8 }));
    group.add(rod);
    rods.push(rod);
  }
  const up = new THREE.Vector3(0, 1, 0);
  return {
    group,
    animate(t) {
      const pts = orbs.map((_, i) => new THREE.Vector3(
        Math.sin(t * 10 - i * 1.1) * 0.07,
        Math.cos(t * 9 - i * 1.4) * 0.06,
        (i - 1) * 0.3,
      ));
      for (let i = 0; i < 3; i++) orbs[i].position.copy(pts[i]);
      for (let i = 0; i < 2; i++) {
        const a = pts[i];
        const b = pts[i + 1];
        const mid = a.clone().add(b).multiplyScalar(0.5);
        rods[i].position.copy(mid);
        rods[i].scale.y = a.distanceTo(b) / 0.3;
        rods[i].quaternion.setFromUnitVectors(up, b.clone().sub(a).normalize());
      }
    },
  };
}

/** A scatter of orbiting motes: sparks, swarms, hail, spores. */
function buildShapeSwarm(sub) {
  const group = new THREE.Group();
  const core = new THREE.Mesh(new THREE.SphereGeometry(0.07, 7, 6), additiveMat({ color: sub.accent, opacity: 0.9 }));
  group.add(core);
  const motes = [];
  for (let i = 0; i < 6; i++) {
    const m = new THREE.Mesh(new THREE.SphereGeometry(0.042, 6, 5), additiveMat({ color: i % 2 ? sub.glow : sub.accent, opacity: 0.85 }));
    group.add(m);
    motes.push({ mesh: m, ph: i * 1.05, sp: 2.6 + (i % 3) * 0.8, r: 0.22 + (i % 3) * 0.07 });
  }
  return {
    group,
    animate(t) {
      core.scale.setScalar(1 + Math.sin(t * 12) * 0.18);
      for (const m of motes) {
        const a = t * m.sp + m.ph;
        m.mesh.position.set(Math.sin(a) * m.r, Math.sin(a * 1.31 + m.ph) * m.r * 0.8, Math.cos(a * 0.87) * m.r);
      }
    },
  };
}

/** Layered arc plates travelling shield-first: wards, veils, aegis, cages. */
function buildShapeWardplate(sub) {
  const group = new THREE.Group();
  group.userData.faceVelocity = true;
  const plates = [];
  const specs = [
    [0.3, 0.4, -0.7, 1.4, 0.1],
    [0.42, 0.5, 1.6, 2.2, -0.06],
    [0.54, 0.6, 3.6, 1.6, 0.05],
  ];
  for (const [ri, ro, start, len, z] of specs) {
    const plate = new THREE.Mesh(
      new THREE.RingGeometry(ri, ro, 20, 1, start, len),
      additiveMat({ color: sub.glow, opacity: 0.5 }),
    );
    plate.position.z = z;
    group.add(plate);
    plates.push({ mesh: plate, dir: z > 0 ? 1 : -1, base: z });
  }
  const boss = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 7), additiveMat({ color: sub.accent, opacity: 0.95 }));
  group.add(boss);
  return {
    group,
    animate(t) {
      for (const p of plates) {
        p.mesh.rotation.z = Math.sin(t * 2.4) * 0.16 * p.dir;
        p.mesh.material.opacity = 0.42 + Math.sin(t * 6 + p.base * 9) * 0.12;
      }
      boss.scale.setScalar(1 + Math.sin(t * 8) * 0.1);
    },
  };
}

/** Nested sonar shells: pulses, hearts, claps, drains. */
function buildShapePulse(sub) {
  const group = new THREE.Group();
  const core = new THREE.Mesh(new THREE.SphereGeometry(0.14, 9, 8), additiveMat({ color: sub.accent, opacity: 0.95 }));
  group.add(core);
  const shells = [];
  for (let i = 0; i < 2; i++) {
    const shell = new THREE.Mesh(
      new THREE.SphereGeometry(0.3 + i * 0.14, 12, 9),
      additiveMat({ color: i ? sub.glow : sub.rim || sub.accent, opacity: 0.4, wireframe: true }),
    );
    group.add(shell);
    shells.push({ mesh: shell, phase: i * 0.5 });
  }
  return {
    group,
    animate(t) {
      core.scale.setScalar(1 + Math.sin(t * 10) * 0.12);
      for (const s of shells) {
        const k = ((t * 1.4 + s.phase) % 1);
        s.mesh.scale.setScalar(0.8 + k * 0.9);
        s.mesh.material.opacity = 0.45 * (1 - k);
      }
    },
  };
}

/** Two feathered fans that beat: wings, plumes, seraphs, phoenixes. */
function buildShapeWings(sub) {
  const group = new THREE.Group();
  group.userData.faceVelocity = true;
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 7), additiveMat({ color: sub.core, opacity: 0.95 }));
  body.scale.set(0.8, 0.8, 1.5);
  group.add(body);
  const fans = [];
  const up = new THREE.Vector3(0, 1, 0);
  for (const side of [-1, 1]) {
    const fan = new THREE.Group();
    for (let i = 0; i < 4; i++) {
      const feather = new THREE.Mesh(new THREE.ConeGeometry(0.035, 0.5 - i * 0.06, 4), additiveMat({ color: i % 2 ? sub.accent : sub.glow, opacity: 0.85 }));
      const dir = new THREE.Vector3(side * (0.75 + i * 0.12), 0.42 - i * 0.16, -0.3 - i * 0.1).normalize();
      feather.position.copy(dir).multiplyScalar(0.24);
      feather.quaternion.setFromUnitVectors(up, dir);
      fan.add(feather);
    }
    group.add(fan);
    fans.push({ fan, side });
  }
  return {
    group,
    animate(t) {
      const beat = Math.sin(t * 9) * 0.5;
      for (const f of fans) f.fan.rotation.z = beat * f.side * 0.5;
      body.position.z = Math.sin(t * 9) * 0.03;
    },
  };
}

/** Pale angular shards: bones, skulls, ossuaries, wither and rot. */
function buildShapeBones(sub) {
  const group = new THREE.Group();
  const mat = standardMat({
    color: sub.accent, emissive: sub.emissive, emissiveIntensity: 0.35,
    roughness: 0.75, metalness: 0.05, flatShading: true,
  });
  const specs = [
    [0, 0, 0, 0.15], [0.16, 0.1, -0.08, 0.11], [-0.15, 0.08, -0.04, 0.1],
    [0.08, -0.15, -0.1, 0.09], [-0.1, -0.12, 0.06, 0.08],
  ];
  for (const [x, y, z, s] of specs) {
    const bit = new THREE.Mesh(new THREE.TetrahedronGeometry(s, 0), mat);
    bit.position.set(x, y, z);
    bit.rotation.set(x * 7, y * 9, z * 11);
    group.add(bit);
  }
  const socket = new THREE.Mesh(new THREE.SphereGeometry(0.05, 6, 5), additiveMat({ color: sub.glow, opacity: 0.9 }));
  socket.position.z = 0.14;
  group.add(socket);
  return {
    group,
    animate(t) {
      group.rotation.x = Math.sin(t * 4) * 0.14;
      group.rotation.z = Math.cos(t * 3.4) * 0.12;
      socket.scale.setScalar(1 + Math.sin(t * 12) * 0.2);
    },
  };
}

/** Faceted prisms in a cluster: crystal, prism, geode, glass, obsidian. */
function buildShapeCrystals(sub) {
  const group = new THREE.Group();
  const mat = standardMat({
    color: sub.core, emissive: sub.emissive, emissiveIntensity: 0.8,
    roughness: 0.12, metalness: 0.6, flatShading: true,
  });
  const up = new THREE.Vector3(0, 1, 0);
  const specs = [
    [0, 0, 0, 0.55, 0.11, 0, 0, 0],
    [0.16, 0.06, -0.06, 0.34, 0.07, 0.5, 0.3, -0.4],
    [-0.14, 0.1, -0.02, 0.3, 0.06, -0.4, -0.5, 0.3],
    [0.04, -0.16, -0.1, 0.26, 0.055, 0.7, 0.2, 0.6],
  ];
  for (const [x, y, z, len, rad, rx, ry, rz] of specs) {
    const prism = new THREE.Mesh(new THREE.CylinderGeometry(rad * 0.25, rad, len, 6), mat);
    prism.position.set(x, y, z);
    prism.quaternion.setFromUnitVectors(up, new THREE.Vector3(rx, ry + 1, rz + 0.8).normalize());
    group.add(prism);
  }
  const heart = new THREE.Mesh(new THREE.IcosahedronGeometry(0.08, 0), additiveMat({ color: sub.accent, opacity: 0.9 }));
  group.add(heart);
  return {
    group,
    animate(t) {
      group.rotation.y = t * 1.1;
      heart.scale.setScalar(1 + Math.sin(t * 9) * 0.18);
    },
  };
}

/** A watching orb with an iris that follows: eyes, gazes, vigils. */
function buildShapeEye(sub) {
  const group = new THREE.Group();
  group.userData.faceVelocity = true;
  const sclera = new THREE.Mesh(
    new THREE.SphereGeometry(0.22, 12, 10),
    standardMat({ color: sub.core, emissive: sub.emissive, emissiveIntensity: 0.3, roughness: 0.3, metalness: 0.1 }),
  );
  group.add(sclera);
  const iris = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.035, 6, 20), additiveMat({ color: sub.glow, opacity: 0.95 }));
  iris.position.z = 0.17;
  group.add(iris);
  const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.05, 7, 6), additiveMat({ color: 0x000000, opacity: 0.9 }));
  pupil.position.z = 0.21;
  group.add(pupil);
  const glint = new THREE.Mesh(new THREE.SphereGeometry(0.018, 5, 4), additiveMat({ color: sub.accent, opacity: 1 }));
  glint.position.set(0.03, 0.03, 0.24);
  group.add(glint);
  return {
    group,
    animate(t) {
      const lx = Math.sin(t * 1.7) * 0.05;
      const ly = Math.sin(t * 2.3 + 1) * 0.035;
      pupil.position.x = lx;
      pupil.position.y = ly;
      glint.position.x = 0.03 + lx;
      glint.position.y = 0.03 + ly;
      iris.rotation.z = t * 0.6;
    },
  };
}

/** Two cones meeting at the waist: hourglasses, aeons, time magic. */
function buildShapeHourglass(sub) {
  const group = new THREE.Group();
  const mat = additiveMat({ color: sub.glow, opacity: 0.6 });
  const top = new THREE.Mesh(new THREE.ConeGeometry(0.17, 0.26, 8), mat);
  top.position.y = 0.15;
  group.add(top);
  const bottom = new THREE.Mesh(new THREE.ConeGeometry(0.17, 0.26, 8), mat.clone());
  bottom.position.y = -0.15;
  bottom.rotation.x = Math.PI;
  group.add(bottom);
  const grain = new THREE.Mesh(new THREE.SphereGeometry(0.045, 6, 5), additiveMat({ color: sub.accent, opacity: 0.95 }));
  group.add(grain);
  return {
    group,
    animate(t) {
      group.rotation.y = t * 1.5;
      grain.position.y = 0.1 - ((t * 0.7) % 1) * 0.2;
      grain.scale.setScalar(0.8 + Math.sin(t * 14) * 0.25);
    },
  };
}

/** A long thrusting spike with a hot tip and two fins: lances, spears, arrows. */
function buildShapeLance(sub) {
  const group = new THREE.Group();
  group.userData.faceVelocity = true;
  const shaft = new THREE.Mesh(new THREE.ConeGeometry(0.07, 1.05, 6), additiveMat({ color: sub.glow, opacity: 0.9 }));
  shaft.rotation.x = Math.PI / 2;
  shaft.position.z = 0.12;
  group.add(shaft);
  const heart = new THREE.Mesh(new THREE.ConeGeometry(0.028, 0.9, 5), additiveMat({ color: 0xffffff, opacity: 0.95 }));
  heart.rotation.x = Math.PI / 2;
  heart.position.z = 0.16;
  group.add(heart);
  for (const side of [-1, 1]) {
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.015, 0.14), additiveMat({ color: sub.accent, opacity: 0.85 }));
    fin.position.set(side * 0.09, 0, -0.36);
    fin.rotation.z = side * 0.5;
    group.add(fin);
  }
  const tip = new THREE.Sprite(new THREE.SpriteMaterial({
    map: glowTex, color: sub.accent, transparent: true,
    depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.9,
  }));
  tip.scale.setScalar(0.5);
  tip.position.z = 0.66;
  group.add(tip);
  return {
    group,
    animate(t) {
      tip.scale.setScalar(0.44 + Math.sin(t * 15) * 0.08);
      shaft.rotation.z = t * 2.2;
    },
  };
}

/**
 * When the name outvotes the substance, at the moment of impact.
 *
 * The substance table already gives every burst a motion — ice shatters, lava
 * spits, void inhales. But a "Supernova" made of fire should not end in the
 * same lick of flame a "Fire Spark" does: the *name* promises a shape the
 * burst should have, whatever it is made of. First match wins, and a name
 * that matches nothing keeps its substance's own motif.
 */
const MOTIF_RULES = [
  [/nova|supernova|explosion|detonate|blast|burst|boom|bang|clap|pulse/, 'shockwave'],
  /*
   * `tid`, not `tide`: "Tidal" does not contain the word "tide", and the
   * substring test would have missed every Tidal-named spell in the tree.
   */
  [/tid|wave|surge|torrent|deluge|flood|riptide|tsunami/, 'crescentwave'],
  [/storm|cyclone|twister|maelstrom|vortex|whirl|tempest|gale|blizzard|hail/, 'vortexburst'],
  [/spike|quake|tremor|seismic|thorn|fang|fault|fissure|slam|stomp|sinkhole/, 'groundspikes'],
  [/gate|portal|rift|pillar|column|beacon|monolith|cairn|grave|tomb|ossuary|judgement|judgment|wrath|retribution/, 'pillar'],
];

/** A luminous sun with a separate rotating corona and a solid warm core. */
function buildShapeSun(sub) {
  const group = new THREE.Group();
  const core = new THREE.Mesh(new THREE.SphereGeometry(0.29, 16, 12),
    standardMat({ color: sub.core, emissive: sub.emissive, emissiveIntensity: 1.5, roughness: 0.35 }));
  group.add(core);
  const corona = new THREE.Group();
  group.add(corona);
  for (let i = 0; i < 12; i++) {
    const a = i * Math.PI / 6;
    const ray = new THREE.Mesh(new THREE.ConeGeometry(0.065, i % 2 ? 0.24 : 0.38, 5),
      additiveMat({ color: i % 2 ? sub.glow : sub.accent, opacity: 0.72 }));
    ray.position.set(Math.cos(a) * 0.4, Math.sin(a) * 0.4, 0);
    ray.rotation.z = a - Math.PI / 2;
    corona.add(ray);
  }
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.39, 0.015, 6, 36), additiveMat({ color: sub.accent, opacity: 0.65 }));
  ring.rotation.x = 0.7;
  group.add(ring);
  return { group, animate(t) { corona.rotation.z = t * 0.7; ring.rotation.y = t * 0.8; core.scale.setScalar(1 + 0.05 * Math.sin(t * 8)); } };
}

/** A heavy falling stone with a bright, tapered wake. Local +Z is forward. */
function buildShapeMeteor(sub) {
  const group = new THREE.Group();
  group.userData.faceVelocity = true;
  const stone = new THREE.Mesh(new THREE.IcosahedronGeometry(0.3, 1),
    standardMat({ color: sub.core, emissive: sub.emissive, emissiveIntensity: 1, roughness: sub.roughness, flatShading: true }));
  group.add(stone);
  for (let i = 0; i < 3; i++) {
    const tail = new THREE.Mesh(new THREE.ConeGeometry(0.19 - i * 0.045, 0.75 + i * 0.14, 7),
      additiveMat({ color: i ? sub.glow : sub.accent, opacity: 0.3 + i * 0.12 }));
    tail.rotation.x = Math.PI / 2;
    tail.position.z = -0.48 - i * 0.12;
    group.add(tail);
  }
  return { group, animate(t) { stone.rotation.set(t * 1.3, t * 2, t * 0.7); } };
}

/** A blade distinct from the narrow lance, with a guard and a bright central ridge. */
function buildShapeSword(sub) {
  const group = new THREE.Group();
  group.userData.faceVelocity = true;
  const blade = new THREE.Mesh(new THREE.ConeGeometry(0.15, 0.95, 4),
    standardMat({ color: sub.core, emissive: sub.emissive, emissiveIntensity: 1, metalness: 0.55, roughness: 0.3, flatShading: true }));
  blade.rotation.x = Math.PI / 2;
  blade.position.z = 0.16;
  group.add(blade);
  const guard = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.045, 0.06), additiveMat({ color: sub.accent, opacity: 0.9 }));
  guard.position.z = -0.3;
  group.add(guard);
  const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.04, 0.28, 6), standardMat({ color: sub.core, metalness: 0.5 }));
  grip.rotation.x = Math.PI / 2;
  grip.position.z = -0.46;
  group.add(grip);
  return { group, animate(t) { guard.material.opacity = 0.65 + 0.25 * Math.abs(Math.sin(t * 6)); } };
}

/** Petals orbit a small heart rather than using another spherical projectile. */
function buildShapeBlossom(sub) {
  const group = new THREE.Group();
  group.userData.faceVelocity = true;
  const petals = new THREE.Group();
  group.add(petals);
  for (let i = 0; i < 6; i++) {
    const a = i * Math.PI / 3;
    const petal = new THREE.Mesh(new THREE.SphereGeometry(0.13, 8, 6), additiveMat({ color: i % 2 ? sub.glow : sub.accent, opacity: 0.65 }));
    petal.scale.set(0.5, 1.65, 0.3);
    petal.position.set(Math.sin(a) * 0.22, Math.cos(a) * 0.22, 0);
    petal.rotation.z = -a;
    petals.add(petal);
  }
  group.add(new THREE.Mesh(new THREE.SphereGeometry(0.1, 8, 6), additiveMat({ color: sub.core, opacity: 0.95 })));
  return { group, animate(t) { petals.rotation.z = t * 1.2; } };
}

/** A rune-headed war hammer, held along its flight axis. */
function buildShapeHammer(sub) {
  const group = new THREE.Group();
  group.userData.faceVelocity = true;
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.28, 0.28),
    standardMat({ color: sub.core, emissive: sub.emissive, emissiveIntensity: 0.85, metalness: 0.5, roughness: 0.35 }));
  head.position.z = 0.25;
  group.add(head);
  const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.055, 0.8, 8),
    standardMat({ color: sub.glow, emissive: sub.emissive, emissiveIntensity: 0.5 }));
  handle.rotation.x = Math.PI / 2;
  handle.position.z = -0.15;
  group.add(handle);
  const rune = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.018, 6, 20), additiveMat({ color: sub.accent, opacity: 0.85 }));
  rune.position.set(0, 0, 0.4);
  group.add(rune);
  return { group, animate(t) { rune.rotation.z = t * 2; } };
}

/** A segmented, weaving serpent of elemental light. */
function buildShapeSerpent(sub) {
  const group = new THREE.Group();
  group.userData.faceVelocity = true;
  const segments = [];
  for (let i = 0; i < 7; i++) {
    const segment = new THREE.Mesh(new THREE.SphereGeometry(0.19 - i * 0.019, 8, 6),
      additiveMat({ color: i % 2 ? sub.glow : sub.accent, opacity: 0.8 - i * 0.06 }));
    segment.position.z = 0.3 - i * 0.16;
    group.add(segment); segments.push(segment);
  }
  return { group, animate(t) { segments.forEach((segment, i) => { segment.position.x = Math.sin(t * 7 - i * 0.7) * i * 0.027; }); } };
}

/** A core and tilted orbiting satellites for celestial projectiles. */
function buildShapeOrbit(sub) {
  const group = new THREE.Group();
  const core = new THREE.Mesh(new THREE.IcosahedronGeometry(0.22, 1), additiveMat({ color: sub.core, opacity: 0.95 }));
  group.add(core);
  const rings = new THREE.Group(); group.add(rings);
  for (let i = 0; i < 3; i++) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.38 + i * 0.06, 0.012, 5, 40), additiveMat({ color: i % 2 ? sub.accent : sub.glow, opacity: 0.7 }));
    ring.rotation.set(i * 0.7, i * 0.9, 0); rings.add(ring);
    const moon = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 6), additiveMat({ color: sub.accent, opacity: 0.95 }));
    moon.position.set(0.38 + i * 0.06, 0, 0); ring.add(moon);
  }
  return { group, animate(t) { rings.rotation.set(t * 0.6, t * 0.9, t * 0.35); core.rotation.y = t * 1.5; } };
}

/** shape kind -> builder, for the branches `buildSubstanceBolt` dispatches to. */
const SHAPE_BUILDERS_BY_KIND = {
  vortex: buildShapeVortex,
  portal: buildShapePortal,
  star: buildShapeStar,
  spikes: buildShapeSpikes,
  wave: buildShapeWave,
  chainshot: buildShapeChainshot,
  swarm: buildShapeSwarm,
  wardplate: buildShapeWardplate,
  pulse: buildShapePulse,
  wings: buildShapeWings,
  bones: buildShapeBones,
  crystals: buildShapeCrystals,
  eye: buildShapeEye,
  hourglass: buildShapeHourglass,
  lance: buildShapeLance,
  sun: buildShapeSun,
  meteor: buildShapeMeteor,
  sword: buildShapeSword,
  blossom: buildShapeBlossom,
  hammer: buildShapeHammer,
  serpent: buildShapeSerpent,
  orbit: buildShapeOrbit,
};

/**
 * The travelling body of a bolt, built from its substance.
 *
 * `shape` changes the *silhouette* — a shard is a splinter of ice, a rocky
 * substance is an irregular lump, an arc is a crooked bolt — while `sub` decides
 * the colour and the surface. Both are read from the spell's own name, which is
 * the contract: what the player reads is what they see.
 */
export function buildSubstanceBolt(sub, shape = 'orb') {
  const group = new THREE.Group();
  const shapeKind = shape || 'orb';

  /*
   * A crescent is not a body with decorations, it is a finished visual with
   * its own flight behaviour — the same blade Wind Cutter flies. Hand the
   * whole contract to its builder rather than forcing it into the body/glow/
   * bits mould below.
   */
  if (shapeKind === 'crescent') {
    const c = buildCrescent(sub.glow, sub.accent, 0.95);
    c.color = sub.glow;
    c.group.userData.faceVelocity = true;
    return c;
  }

  // ---------------------------------------------------------------- body
  let body;
  let animateBody = null;
  if (shapeKind === 'shard') {
    // A long splinter: a narrow cone, doubled, so it reads as sharp from any
    // angle rather than as a spike seen end-on.
    body = new THREE.Group();
    for (const spin of [0, Math.PI / 2]) {
      const splinter = new THREE.Mesh(
        new THREE.ConeGeometry(0.12, 0.72, 4),
        standardMat({
          color: sub.core,
          emissive: sub.emissive,
          emissiveIntensity: 0.9,
          roughness: sub.roughness,
          metalness: sub.metalness,
          flatShading: true,
        }),
      );
      splinter.rotation.x = Math.PI / 2;
      splinter.rotation.z = spin;
      body.add(splinter);
    }
  } else if (shapeKind === 'rock') {
    const geo = new THREE.DodecahedronGeometry(0.3, 0);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const k = 0.82 + Math.random() * 0.36;
      pos.setXYZ(i, pos.getX(i) * k, pos.getY(i) * k, pos.getZ(i) * k);
    }
    geo.computeVertexNormals();
    body = new THREE.Mesh(
      geo,
      standardMat({
        color: sub.core, emissive: sub.emissive, emissiveIntensity: 0.55,
        roughness: sub.roughness, metalness: sub.metalness, flatShading: true,
      }),
    );
  } else if (shapeKind === 'arc') {
    // A crooked lightning bolt: three offset segments.
    body = new THREE.Group();
    for (let i = 0; i < 3; i++) {
      const seg = new THREE.Mesh(
        new THREE.CylinderGeometry(0.07 - i * 0.015, 0.09 - i * 0.02, 0.28, 4),
        additiveMat({ color: sub.core, opacity: 0.95 }),
      );
      seg.position.set((i - 1) * 0.075, (i - 1) * 0.05, 0);
      seg.rotation.z = (i - 1) * 0.5;
      body.add(seg);
    }
  } else if (SHAPE_BUILDERS_BY_KIND[shapeKind]) {
    // The name-driven silhouettes: a vortex, a portal, a star, a flight of
    // wings — fifteen shapes, each drawn from the substance's own palette so
    // every element can fly any of them.
    const made = SHAPE_BUILDERS_BY_KIND[shapeKind](sub);
    body = made.group;
    group.userData.faceVelocity = !!body.userData.faceVelocity;
    animateBody = made.animate;
  } else {
    // The default: an irregular crystal core inside a soft shell.
    body = new THREE.Mesh(
      new THREE.IcosahedronGeometry(0.24, sub.id === 'frost' ? 0 : 1),
      standardMat({
        color: sub.core,
        emissive: sub.emissive,
        emissiveIntensity: sub.id === 'void' ? 0.25 : 0.8,
        roughness: sub.roughness,
        metalness: sub.metalness,
        flatShading: sub.id === 'frost' || sub.id === 'steel',
      }),
    );
  }
  group.add(body);

  // ---------------------------------------------------------------- glow
  const glow = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: glowTex, color: sub.glow, transparent: true,
      depthWrite: false, blending: THREE.AdditiveBlending,
      // Void does not glow: it eats light, so its shell is dim on purpose.
      opacity: sub.id === 'void' ? 0.45 : 0.85,
    }),
  );
  glow.scale.setScalar(sub.id === 'void' ? 1.1 : 1.4);
  group.add(glow);

  // ------------------------------------------------------- substance detail
  const bits = [];

  if (sub.shards) {
    // Splinters orbiting the core: frost should look like it will cut you.
    for (let i = 0; i < 5; i++) {
      const flake = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.06, 0),
        additiveMat({ color: sub.accent, opacity: 0.75 }),
      );
      flake.scale.set(0.6, 1.6, 0.6);
      group.add(flake);
      bits.push({ mesh: flake, a: (i / 5) * 6.28, r: 0.34, axis: i % 2 ? 'x' : 'y' });
    }
  } else if (sub.rocky) {
    for (let i = 0; i < 4; i++) {
      const chip = new THREE.Mesh(
        new THREE.TetrahedronGeometry(0.07, 0),
        standardMat({ color: sub.core, roughness: 1, flatShading: true }),
      );
      group.add(chip);
      bits.push({ mesh: chip, a: (i / 4) * 6.28, r: 0.38, axis: 'spin' });
    }
  } else if (sub.arcs) {
    for (let i = 0; i < 3; i++) {
      const fork = new THREE.Mesh(
        new THREE.TorusGeometry(0.26, 0.012, 4, 12, Math.PI * 0.7),
        additiveMat({ color: sub.accent, opacity: 0.85 }),
      );
      group.add(fork);
      bits.push({ mesh: fork, a: (i / 3) * 6.28, r: 0.2, axis: 'flash' });
    }
  } else if (sub.halo) {
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(0.34, 0.016, 6, 32),
      additiveMat({ color: sub.accent, opacity: 0.8 }),
    );
    ring.rotation.x = Math.PI / 2;
    group.add(ring);
    bits.push({ mesh: ring, axis: 'halo' });
  } else if (sub.leafy) {
    for (let i = 0; i < 3; i++) {
      const leaf = new THREE.Mesh(
        new THREE.SphereGeometry(0.07, 6, 5),
        standardMat({ color: sub.accent, roughness: 0.9, flatShading: true }),
      );
      leaf.scale.set(0.5, 1.5, 0.25);
      group.add(leaf);
      bits.push({ mesh: leaf, a: (i / 3) * 6.28, r: 0.3, axis: 'spin' });
    }
  }

  return {
    group,
    update(t) {
      if (animateBody) {
        // The shape owns its motion: rings counter-rotate, wings beat, the
        // eye's pupil darts. The generic tumble would fight all of that.
        animateBody(t);
      } else if (body.rotation) {
        body.rotation.x += 0.05;
        body.rotation.y += 0.07;
      } else if (body.children) {
        body.rotation.y += 0.06;
      }
      glow.scale.setScalar(1.4 + Math.sin(t * 9) * 0.12);
      for (const b of bits) {
        if (b.axis === 'halo') { b.mesh.rotation.z = t * 1.2; continue; }
        if (b.axis === 'flash') { b.mesh.material.opacity = 0.3 + Math.abs(Math.sin(t * 14 + b.a)) * 0.6; continue; }
        const a = b.a + t * 2.2;
        b.mesh.position.set(Math.cos(a) * b.r, Math.sin(a * 1.3) * b.r, -0.18 - Math.abs(Math.sin(a)) * 0.2);
        b.mesh.rotation.z = a * (b.axis === 'x' ? 1.6 : 1);
      }
    },
    color: sub.glow,
  };
}

/**
 * Choose the right bolt body for a spell.
 *
 * `shape` is derived from the spell's delivery and name so the silhouette
 * matches: a spear-shaped spell gets a splinter, an arcing one gets a crooked
 * bolt, a rocky substance gets a lump, everything else an orb.
 */
export function boltBodyFor(spell) {
  const sub = spell && spell.substance ? spell.substance : null;
  const shape = projectileShapeFor(spell?.name, sub);
  return buildSubstanceBolt(sub || SUBSTANCES[0], shape);
}

// ---------------------------------------------------------------------------
// Spell system
// ---------------------------------------------------------------------------

/*
 * Squared distance between the two closest points of segments p1→p2 and
 * q1→q2 (Ericson, *Real-Time Collision Detection*, §5.1.9), with the contact
 * point on the first segment returned in `outA` so callers can put an impact
 * effect exactly where the bolt met the body.
 */
const _segD1 = new THREE.Vector3();
const _segD2 = new THREE.Vector3();
const _segR = new THREE.Vector3();
const _capA = new THREE.Vector3();
const _capB = new THREE.Vector3();
function segmentSegmentDistSq(p1, p2, q1, q2, outA) {
  _segD1.subVectors(p2, p1); // d1
  _segD2.subVectors(q2, q1); // d2
  _segR.subVectors(p1, q1); // r
  const a = _segD1.dot(_segD1);
  const e = _segD2.dot(_segD2);
  const f = _segD2.dot(_segR);
  let s = 0;
  let t = 0;
  if (a <= 1e-12 && e <= 1e-12) {
    // Both degenerate: two points.
    s = 0;
    t = 0;
  } else if (a <= 1e-12) {
    s = 0;
    t = Math.min(1, Math.max(0, f / e));
  } else {
    const c = _segD1.dot(_segR);
    if (e <= 1e-12) {
      t = 0;
      s = Math.min(1, Math.max(0, -c / a));
    } else {
      const b = _segD1.dot(_segD2);
      const denom = a * e - b * b;
      if (denom > 1e-12) s = Math.min(1, Math.max(0, (b * f - c * e) / denom));
      else s = 0;
      t = (b * s + f) / e;
      if (t < 0) {
        t = 0;
        s = Math.min(1, Math.max(0, -c / a));
      } else if (t > 1) {
        t = 1;
        s = Math.min(1, Math.max(0, (b - c) / a));
      }
    }
  }
  // |(p1 + d1·s) − (q1 + d2·t)|² — the scratch pair keeps this allocation-free.
  _capA.copy(p1).addScaledVector(_segD1, s);
  _capB.copy(q1).addScaledVector(_segD2, t);
  if (outA) outA.copy(_capA);
  return _capA.distanceToSquared(_capB);
}

/**
 * Did the bolt's flight segment `from→to` touch a body?
 *
 * The body is a vertical capsule: a circle of `pt.radius` swept from its feet
 * (`pt.position`) up to `pt.position.y + pt.height`. The bolt is a sphere of
 * its own radius. The test is the distance between the bolt's swept segment and
 * the capsule's axis segment against the sum of the two radii, so a graze
 * counts and a bolt that steps past between frames does not.
 *
 * @returns {THREE.Vector3|null} the contact point on the bolt's path, or null
 */
function boltTouchesBody(from, to, pt, boltRadius, out) {
  // Capsule axis: feet → head, at the body's x/z.
  _capTop.set(pt.position.x, pt.position.y + (pt.height || 1.75), pt.position.z);
  const distSq = segmentSegmentDistSq(from, to, pt.position, _capTop, out);
  const reach = boltRadius + (pt.radius || 0.45);
  return distSq <= reach * reach ? out : null;
}
const _capTop = new THREE.Vector3();

/**
 * @param {THREE.Scene} scene
 * @param {object} [opts]
 * @param {() => object[]} [opts.getTargets] everything a spell may hit
 * @param {() => object}   [opts.getPlayer]  the caster, for field effects that
 *   care whether the mage is standing in them
 * @param {(amount: number, field: object) => void} [opts.onHeal] called once a
 *   second by a healing field while the caster stands inside it
 * @param {() => object[]} [opts.getPlayers] the other mages' bodies, for the
 *   projectile-contact test. Each entry: { id, name, position (feet), radius,
 *   height, alive, isMe }. Empty in single player.
 * @param {(player: object, projectile: object) => void} [opts.onPlayerContact]
 *   called the instant a bolt physically touches a body. The shell decides
 *   what that means (in multiplayer: a hit claim the server referees).
 */
export function createSpellSystem(scene, { getTargets, getPlayer, onHeal, getPlayers, onPlayerContact } = {}) {
  const projectiles = [];
  const effects = [];

  /**
   * Deal damage to a target, through whatever seam it exposes.
   *
   * Four separate paths used to write `target.hp` directly, which meant a hit
   * by a moving bolt and a hit by a slash were the same arithmetic but not the
   * same *event* — so anything layered on top of a hit (status effects,
   * vulnerability, a dummy that records its own wounds) had to be reimplemented
   * four times and was, inevitably, remembered in two of them.
   *
   * Now there is one place that subtracts health, and it prefers the target's
   * own `damage` method when it has one so the target can apply its own rules
   * (a dummy's wobble, the player's shield) before the health comes off.
   *
   * @param {object} target  anything with `hp` and `damage`/`hits`
   * @param {number} amount  raw damage before the target's own mitigation
   * @param {object} meta    { element, title, spellId, delivery, direction, point }
   * @returns {number} the amount actually taken
   */
  const applyHit = (target, amount, meta = {}) => {
    if (!target || target.alive === false || !(amount > 0)) return 0;
    if (typeof target.damage === 'function') {
      /*
       * The target owns its mitigation, so it decides the final number. Ask it
       * what it lost rather than assuming: a shielded player takes less than
       * the raw value and the damage number has to agree.
       */
      const before = target.hp;
      target.damage(amount, meta);
      return Math.max(0, before - target.hp);
    }
    const dealt = Math.round(amount);
    if (dealt <= 0) return 0;
    target.hp = Math.max(0, target.hp - dealt);
    if (target.hp <= 0) {
      target.alive = false;
      if (target.onDeath) target.onDeath();
    }
    return dealt;
  };

  // Shaped attacks share their geometry with training targets, but multiplayer
  // health is never changed locally: only the caster submits a hit claim.
  function combatTargets(ownerId) {
    const targets = [...(getTargets ? getTargets() : [])];
    if (!ownerId || !getPlayers || !onPlayerContact) return targets;
    for (const player of getPlayers()) {
      if (!player || player.isMe || player.id === ownerId || player.alive === false) continue;
      targets.push({ ...player, _arenaMage: true });
    }
    return targets;
  }
  function combatHit(target, amount, meta, ownerId, direction) {
    if (target._arenaMage) {
      if (ownerId && Math.round(amount) > 0) onPlayerContact(target, {
        ownerId, damage: amount, element: meta.element, direction,
      });
      return 0; // only the server can confirm damage
    }
    return applyHit(target, amount, meta);
  }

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
   * @param {string} [opts.ownerId] which player fired this. Multiplayer uses it
   *   so a bolt never claims a hit on its own shooter's body, and so the shell
   *   knows which contact claims are *its* business. `null` in single player.
   * @returns {object} the projectile
   */
  function cast({ element, elements, delivery, power, damage, origin, direction, speed, title, analysis, spellId, ownerId = null, homing = null, radiusScale = 1 }) {
    const info = ELEMENT_INFO[element] || ELEMENT_INFO.arcane;
    /*
     * A spell may override its element's visual when its name promises a shape
     * the element does not have: Wind Cutter is a cutting arc, not an orb, and
     * Rock Throw is a boulder rather than a die.
     */
    /*
     * Three tiers of visual, in order of how specific they are:
     *
     *   1. a hand-built model for a spell whose name promises a shape no
     *      generic body can give (Wind Cutter's crescent, Rock Throw's boulder)
     *   2. a substance body, read from the spell's own name, so "Vacuum Lance"
     *      is a splinter of moving air and "Magma Bolt" is a lump of molten rock
     *      rather than the same blue orb the whole air school used to share
     *   3. the element's original bolt, which is now only reached by a spell
     *      that names no substance at all
     */
    let visual;
    if (spellId && SPELL_BUILDERS[spellId]) {
      visual = SPELL_BUILDERS[spellId]();
    } else if (analysis && analysis.substance) {
      visual = boltBodyFor({ name: title, substance: analysis.substance });
    } else {
      visual = (BUILDERS[element] || buildFireBolt)();
    }
    const hitboxScale = Math.max(0.1, Number(radiusScale) || 1);
    visual.group.scale.multiplyScalar(hitboxScale);
    visual.group.position.copy(origin);
    /*
     * A shape with a front — a portal ring, a ward plate, a lance tip, a pair
     * of wings, an iris — travels the way it is drawn. Yaw only, never pitch:
     * the same reason the slash refuses `lookAt`, a steep aim must not tip a
     * ward onto its face.
     */
    if (visual.group.userData.faceVelocity && direction) {
      visual.group.rotation.y = Math.atan2(direction.x, direction.z);
    }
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
      /*
       * Where the bolt was at the start of the current frame, and who fired it.
       *
       * `prevPos` exists so the player-body test below can be *swept*: a bolt
       * at 34 m/s covers half a metre per frame at 60 fps and a whole metre at
       * 30, which is wider than a body. Testing only where the bolt *arrived*
       * let fast bolts step clean through a mage between frames — the exact
       * "I hit him but nothing happened" complaint. `ownerId` keeps a bolt from
       * ever claiming a hit on the body that fired it.
       */
      prevPos: origin.clone(),
      ownerId: ownerId || null,
      /*
       * A little leash toward one target, when the caster put that target
       * inside the small centre circle at release: `{ target, turn, ttl, t }`.
       * The bolt bends toward the target's centre of mass at up to `turn`
       * radians per second for `ttl` seconds, and no further — speed is never
       * touched, so a leashed bolt still reads as a thrown thing, not a
       * missile. The target is the one the aim assist picked; if it dies or
       * the leash expires, the bolt flies straight and forgets.
       */
      homing: homing && homing.target
        ? { target: homing.target, turn: homing.turn || 1.3, ttl: homing.ttl || 1.1, t: 0 }
        : null,
      // A blade is wider than a bolt is round; the builder decides its own girth.
      radius: (visual.hitRadius || radius) * hitboxScale,
      /*
       * A slash is a plane, not a sphere, and the collision test below reads
       * this to decide how wide across the path it reaches. It is the same
       * number the crescent was built with, so the drawn blade and the hitbox
       * cannot disagree.
       */
      halfWidth: (visual.halfWidth || 0) * hitboxScale,
      spellId: spellId || null,
      // The schools this spell belongs to, which for a fusion is more than one.
      // Carried on the projectile so the hit can tell the status system exactly
      // what landed, rather than guessing from a single element.
      elements: elements || (element ? [element] : []),
      delivery: delivery || analysis?.delivery || null,
      life: 0,
      maxLife: 4.2,
      alive: true,
      trail: [],
      trailAccum: 0,
      /*
       * A slash's impact is as wide as the cut that caused it. A round bolt
       * bursts in a circle; a blade hits everything it swept through, so its
       * impact reach is scaled by the blade's half-span.
       */
      radiusDamage: (visual.halfWidth
        ? (2.2 + power * 0.85) + visual.halfWidth * 1.6
        : 2.2 + power * 0.85) * hitboxScale,
      wobble: Math.random() * Math.PI * 2,
    };
    projectiles.push(projectile);

    // Muzzle flash — the cast lighting up the mage's own face.
    spawnFlash(origin, info.color, 1.15 * Math.min(2, power * 0.4));
    impactLight.color.copy(new THREE.Color(info.accent));
    impactLight.position.copy(origin);
    impactLight.intensity = 13 * Math.min(2, 0.55 + power * 0.3);
    lightColor.copy(new THREE.Color(info.accent));
    lightT = 0.34;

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
    sprite.scale.setScalar(0.62 * strength);
    scene.add(sprite);
    effects.push({
      kind: 'flash',
      object: sprite,
      t: 0,
      life: 0.36,
      update(dt) {
        this.t += dt;
        const k = this.t / this.life;
        sprite.material.opacity = (1 - k) * (1 - k) * 0.72;
        sprite.scale.setScalar((0.62 + k * 1.5) * strength);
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
        ring.material.opacity = (1 - k) * (1 - k) * 0.78;
        return k >= 1;
      },
      dispose() {
        scene.remove(ring);
        ring.geometry.dispose();
        ring.material.dispose();
      },
    });
  }

  /**
   * The burst palette for a projectile.
   *
   * Resolved once per detonation rather than per layer, so every ring, spark and
   * wisp in one explosion is drawn from the same hand.
   */
  function paletteFor(p) {
    return impactPaletteFor(p.analysis && p.analysis.substance, p.element);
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
    /*
     * Colour comes from the palette, not from literals.
     *
     * This used to be four hardcoded oranges, which meant a magma spell, a fire
     * spell and a blood spell all burst identically, and a *frost* spell bolted
     * in pale ice and then exploded in fire orange. The shape still belongs to
     * the element — fire throws a rising pillar — but the colour belongs to the
     * substance that actually landed.
     */
    const pal = paletteFor(p);
    spawnRing(pos, pal.ring, 2.2 * scale, 0.45, { flat: true, thickness: 0.07 });
    spawnRing(pos.clone().setY(pos.y + 0.03), pal.body, 2.6 * scale, 0.6, { flat: true, thickness: 0.045 });
    spawnDebris(pos, pal.debris, 26, { speed: 7 * scale, gravity: 10, size: 0.08, elem: 'fire' });
    spawnFlash(pos, pal.flash, 1.9 * scale);

    // Rising flame pillar
    const pillar = new THREE.Group();
    const count = 9;
    for (let i = 0; i < count; i++) {
      const c = new THREE.Mesh(
        new THREE.ConeGeometry(0.3 + Math.random() * 0.2, 1.2 + Math.random(), 6),
        additiveMat({ color: i % 2 ? pal.rim : pal.body, opacity: 0.55 }),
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
        pillar.traverse((o) => {
          if (o.geometry) o.geometry.dispose();
          if (o.material && o.material.dispose) o.material.dispose();
        });
      },
    });
  }

  function impactWater(p, pos) {
    const scale = 0.8 + Math.min(2.2, p.power * 0.3);
    const pal = paletteFor(p);
    spawnRing(pos, pal.ring, 2.0 * scale, 0.5, { flat: true, thickness: 0.06 });
    spawnDebris(pos, pal.debris, 34, { speed: 8 * scale, gravity: 18, size: 0.06, elem: 'fire' });
    spawnFlash(pos, pal.flash, 1.7 * scale);

    // Splash crown of water droplets
    const splash = new THREE.Group();
    const n = 14;
    const drops = [];
    for (let i = 0; i < n; i++) {
      const d = new THREE.Mesh(
        new THREE.SphereGeometry(0.08 + Math.random() * 0.05, 5, 4),
        new THREE.MeshStandardMaterial({
          color: pal.core || 0x62c8f0,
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
        splash.traverse((o) => {
          if (o.geometry) o.geometry.dispose();
          if (o.material && o.material.dispose) o.material.dispose();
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
    const pal = paletteFor(p);
    spawnRing(pos, pal.ring, 2.6 * scale, 0.38, { flat: false, thickness: 0.05 });
    spawnRing(pos, pal.body, 1.8 * scale, 0.55, { flat: true, thickness: 0.04 });
    spawnFlash(pos, pal.flash, 1.6 * scale);
    spawnDebris(pos, pal.debris, 16, { speed: 10 * scale, gravity: 4, size: 0.05, elem: 'fire' });

    // Expanding shockwave disc
    const disc = new THREE.Mesh(
      new THREE.CircleGeometry(1, 32),
      additiveMat({ color: pal.rim, opacity: 0.28 }),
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
        additiveMat({ color: pal.ring, opacity: 0.4 }),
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
        vortex.traverse((o) => {
          if (o.geometry) o.geometry.dispose();
          if (o.material && o.material.dispose) o.material.dispose();
        });
      },
    });
  }

  function impactEarth(p, pos) {
    const scale = 0.8 + Math.min(2.2, p.power * 0.3);
    const pal = paletteFor(p);
    spawnRing(pos, pal.ring, 2.4 * scale, 0.5, { flat: true, thickness: 0.09 });
    spawnDebris(pos, pal.debris, 38, { speed: 8 * scale, gravity: 22, size: 0.11, elem: 'earth' });
    spawnFlash(pos, pal.flash, 1.5 * scale);

    // Rising stone spikes
    const spikeGroup = new THREE.Group();
    const spikeCount = 6 + Math.floor(p.power);
    /*
     * The spikes take the substance's own stone colour.
     *
     * They are real geometry with a lit material rather than additive light, so
     * they read as *matter* thrown up by the impact — which is right for earth,
     * and also right for an ice or steel spell, whose debris really is solid. The
     * body colour is the darker half of the palette for exactly that reason.
     */
    const spikeMat = standardMat({ color: pal.core || pal.body, roughness: 1, flatShading: true });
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
    const pal = paletteFor(p);
    spawnRing(pos, pal.rim, 2.2 * scale, 0.45, { flat: true, thickness: 0.05 });
    spawnRing(pos, pal.ring, 1.5 * scale, 0.65, { flat: false, thickness: 0.03 });
    spawnFlash(pos, pal.flash, 2.1 * scale);

    const sparks = [];
    const sparkGroup = new THREE.Group();
    for (let i = 0; i < 18; i++) {
      const m = new THREE.Mesh(
        new THREE.SphereGeometry(0.035 + Math.random() * 0.03, 5, 4),
        additiveMat({ color: pal.rim, opacity: 0.95 }),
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
        sparkGroup.traverse((o) => {
          if (o.geometry) o.geometry.dispose();
          if (o.material && o.material.dispose) o.material.dispose();
        });
      },
    });
  }

  /** Dark: the light pulls inward and collapses. */
  function impactDark(p, pos) {
    const scale = 0.8 + Math.min(2.2, p.power * 0.3);
    const pal = paletteFor(p);
    spawnRing(pos, pal.ring, 2.0 * scale, 0.55, { flat: true, thickness: 0.06 });
    spawnFlash(pos, pal.flash, 1.4 * scale);

    // A dark sphere that shrinks to nothing.
    const collapse = new THREE.Mesh(
      new THREE.IcosahedronGeometry(1, 1),
      /*
       * The void core stays dark on purpose even for a non-void substance: this
       * form is defined by *swallowing* light, and a bright centre would draw a
       * hole where a bulge should be. Only the tint moves.
       */
      new THREE.MeshBasicMaterial({ color: pal.core || 0x0c0616, transparent: true, opacity: 0.95 }),
    );
    collapse.position.copy(pos);
    scene.add(collapse);
    const rim = new THREE.Mesh(
      new THREE.TorusGeometry(1, 0.02, 4, 40),
      additiveMat({ color: pal.rim, opacity: 0.9 }),
    );
    rim.position.copy(pos);
    rim.rotation.x = Math.PI / 2;
    scene.add(rim);

    const wisps = [];
    for (let i = 0; i < 12; i++) {
      const w = new THREE.Mesh(
        new THREE.TetrahedronGeometry(0.05 + Math.random() * 0.04, 0),
        additiveMat({ color: pal.debris, opacity: 0.85 }),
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

  /**
   * A burst motif: what this *substance* does when it comes apart.
   *
   * The element impacts above say how a school fights — fire throws a pillar,
   * earth raises spikes, air rings a shockwave. That is the element's silhouette
   * and it should not change. But the substance inside is what the player
   * actually named when they chanted, and until now it only ever affected the
   * body in flight: a shard of ice and a lump of magma both ended in the same
   * generic pop.
   *
   * Each motif below is deliberately small and cheap — a handful of meshes for
   * under a second — because it is *added to* an element impact that is already
   * throwing rings and debris. It is the accent on the burst, not the burst.
   */
  function spawnMotif(p, pos, scale) {
    const pal = paletteFor(p);
    /*
     * The substance says how this stuff breaks; the name gets a vote when it
     * promises a whole different shape — a "Supernova" bursts as a shockwave
     * even though it is made of fire, and "Tidal Cataclysm" rolls in as a
     * wave even though the sea underneath it is not water.
     */
    let motif = pal.motif;
    const titleText = String((p && p.title) || '').toLowerCase();
    for (const [re, m] of MOTIF_RULES) {
      if (re.test(titleText)) {
        motif = m;
        break;
      }
    }
    if (!motif) return;
    const group = new THREE.Group();
    group.position.copy(pos);

    if (motif === 'shatter') {
      /*
       * Ice breaks *outward and up*, then hangs for a beat before falling.
       * Flat panes rather than lumps, so the pieces read as broken sheets.
       */
      const mat = additiveMat({ color: pal.rim, opacity: 0.75 });
      const bits = [];
      for (let i = 0; i < 12; i++) {
        const geo = new THREE.PlaneGeometry(0.16 + Math.random() * 0.3, 0.1 + Math.random() * 0.22);
        const m = new THREE.Mesh(geo, mat.clone());
        const a = Math.random() * Math.PI * 2;
        const up = 0.2 + Math.random() * 1.1;
        bits.push({
          mesh: m,
          v: new THREE.Vector3(Math.cos(a) * (1.8 + Math.random() * 2.4), up * 2.4, Math.sin(a) * (1.8 + Math.random() * 2.4)),
          spin: (Math.random() - 0.5) * 9,
        });
        group.add(m);
      }
      scene.add(group);
      effects.push({
        kind: 'motif',
        object: group,
        t: 0,
        life: 0.9,
        update(dt) {
          this.t += dt;
          const k = this.t / this.life;
          for (const b of bits) {
            b.v.y -= 7 * dt;
            b.mesh.position.addScaledVector(b.v, dt);
            b.mesh.rotation.z += b.spin * dt;
            b.mesh.rotation.x += b.spin * 0.4 * dt;
            b.mesh.material.opacity = 0.75 * (1 - k * k);
          }
          return k >= 1;
        },
        dispose() {
          scene.remove(group);
          /*
           * `traverse`, not `children`: some motifs nest a group inside the
           * motif group (the void's inhale ring owns a group of spokes), and
           * a Group has no geometry to dispose — walking children blindly
           * threw a TypeError there and never removed the effect.
           */
          group.traverse((o) => {
            if (o.geometry) o.geometry.dispose();
            if (o.material && o.material.dispose) o.material.dispose();
          });
        },
      });
    } else if (motif === 'inhale') {
      /*
       * Void pulls *inward* after the burst, which is the opposite motion to
       * every other motif and is what makes it read as a hole rather than a hit.
       * The ring is drawn large and collapses onto the point.
       */
      const mat = additiveMat({ color: pal.rim, opacity: 0.7 });
      const ring = new THREE.Mesh(new THREE.TorusGeometry(1, 0.03, 6, 48), mat);
      ring.position.y = 0.6;
      ring.rotation.x = Math.PI / 2;
      ring.scale.setScalar(3.2 * scale);
      group.add(ring);
      const spokes = new THREE.Group();
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2;
        const sp = new THREE.Mesh(new THREE.PlaneGeometry(0.03, 1.5), mat.clone());
        sp.position.set(Math.cos(a) * 0.8, 0.6, Math.sin(a) * 0.8);
        sp.rotation.y = -a;
        sp.rotation.z = Math.PI / 2;
        spokes.add(sp);
      }
      group.add(spokes);
      scene.add(group);
      effects.push({
        kind: 'motif',
        object: group,
        t: 0,
        life: 0.7,
        update(dt) {
          this.t += dt;
          const k = this.t / this.life;
          // Pull in hard at the end, so the motion accelerates toward the point.
          const r = 3.2 * scale * (1 - k * k);
          ring.scale.setScalar(r);
          ring.rotation.z += dt * 5;
          spokes.scale.setScalar(Math.max(0.001, 1 - k * 1.1));
          spokes.rotation.y += dt * 3;
          mat.opacity = 0.7 * (1 - k);
          spokes.children.forEach((c) => {
            c.material.opacity = 0.55 * (1 - k);
          });
          return k >= 1;
        },
        dispose() {
          scene.remove(group);
          /*
           * `traverse`, not `children`: some motifs nest a group inside the
           * motif group (the void's inhale ring owns a group of spokes), and
           * a Group has no geometry to dispose — walking children blindly
           * threw a TypeError there and never removed the effect.
           */
          group.traverse((o) => {
            if (o.geometry) o.geometry.dispose();
            if (o.material && o.material.dispose) o.material.dispose();
          });
        },
      });
    } else if (motif === 'fork') {
      /*
       * Lightning reaches out and *touches* the ground around the strike.
       *
       * These are the arcs that make an electric hit look like it travelled
       * somewhere rather than simply being bright at one point. Each is a thin
       * box, cheap, and they snap out and vanish rather than travelling smoothly
       * — electricity arrives, it does not glide.
       */
      const mat = additiveMat({ color: pal.rim, opacity: 0.9 });
      const arcs = [];
      for (let i = 0; i < 7; i++) {
        const a = Math.random() * Math.PI * 2;
        const len = 1.4 + Math.random() * 2.6 * scale;
        const m = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.035, len), mat.clone());
        m.position.set(Math.cos(a) * len * 0.5, 0.15 + Math.random() * 0.5, Math.sin(a) * len * 0.5);
        m.rotation.y = -a;
        m.rotation.z = (Math.random() - 0.5) * 0.6;
        arcs.push({ mesh: m, delay: i * 0.02 });
        group.add(m);
      }
      scene.add(group);
      effects.push({
        kind: 'motif',
        object: group,
        t: 0,
        life: 0.32,
        update(dt) {
          this.t += dt;
          const k = this.t / this.life;
          for (const a of arcs) {
            // Stutter on and off rather than fading: a flicker is the signal.
            const on = Math.random() > 0.35;
            a.mesh.visible = on && this.t > a.delay;
            a.mesh.material.opacity = (1 - k) * 0.9;
          }
          return k >= 1;
        },
        dispose() {
          scene.remove(group);
          /*
           * `traverse`, not `children`: some motifs nest a group inside the
           * motif group (the void's inhale ring owns a group of spokes), and
           * a Group has no geometry to dispose — walking children blindly
           * threw a TypeError there and never removed the effect.
           */
          group.traverse((o) => {
            if (o.geometry) o.geometry.dispose();
            if (o.material && o.material.dispose) o.material.dispose();
          });
        },
      });
    } else if (motif === 'spit') {
      /*
       * Lava throws embers *and keeps throwing them* — three staggered waves, so
       * a magma hit is still spitting after the flash has gone.
       */
      const mat = additiveMat({ color: pal.debris, opacity: 0.9 });
      const blobs = [];
      for (let i = 0; i < 14; i++) {
        const m = new THREE.Mesh(new THREE.TetrahedronGeometry(0.06 + Math.random() * 0.07, 0), mat.clone());
        const a = Math.random() * Math.PI * 2;
        blobs.push({
          mesh: m,
          v: new THREE.Vector3(Math.cos(a) * (2 + Math.random() * 3), 4 + Math.random() * 4, Math.sin(a) * (2 + Math.random() * 3)),
          wave: Math.floor(Math.random() * 3) * 0.12,
        });
        group.add(m);
      }
      scene.add(group);
      effects.push({
        kind: 'motif',
        object: group,
        t: 0,
        life: 1.05,
        update(dt) {
          this.t += dt;
          const k = this.t / this.life;
          for (const b of blobs) {
            if (this.t < b.wave) {
              b.mesh.visible = false;
              continue;
            }
            b.mesh.visible = true;
            b.v.y -= 13 * dt;
            b.mesh.position.addScaledVector(b.v, dt);
            if (b.mesh.position.y < 0.05) {
              b.mesh.position.y = 0.05;
              b.v.y *= -0.28;
              b.v.x *= 0.5;
              b.v.z *= 0.5;
            }
            b.mesh.material.opacity = 0.9 * (1 - k * k);
          }
          return k >= 1;
        },
        dispose() {
          scene.remove(group);
          /*
           * `traverse`, not `children`: some motifs nest a group inside the
           * motif group (the void's inhale ring owns a group of spokes), and
           * a Group has no geometry to dispose — walking children blindly
           * threw a TypeError there and never removed the effect.
           */
          group.traverse((o) => {
            if (o.geometry) o.geometry.dispose();
            if (o.material && o.material.dispose) o.material.dispose();
          });
        },
      });
    } else if (motif === 'gust') {
      // Wind: a second, wider ring that *overshoots* the impact and dissipates.
      const mat = additiveMat({ color: pal.rim, opacity: 0.4 });
      const ring = new THREE.Mesh(new THREE.TorusGeometry(1, 0.02, 6, 64), mat);
      ring.position.y = 0.35;
      ring.rotation.x = Math.PI / 2;
      group.add(ring);
      scene.add(group);
      effects.push({
        kind: 'motif',
        object: group,
        t: 0,
        life: 0.55,
        update(dt) {
          this.t += dt;
          const k = this.t / this.life;
          const e = 1 - Math.pow(1 - k, 2);
          ring.scale.setScalar(0.6 + e * 5.5 * scale);
          mat.opacity = 0.4 * (1 - k) * (1 - k);
          return k >= 1;
        },
        dispose() {
          scene.remove(group);
          ring.geometry.dispose();
          mat.dispose();
        },
      });
    } else if (motif === 'sprout') {
      // Nature: the burst grows something rather than throwing it.
      const mat = additiveMat({ color: pal.debris, opacity: 0.6 });
      const fronds = [];
      for (let i = 0; i < 9; i++) {
        const m = new THREE.Mesh(new THREE.PlaneGeometry(0.1, 1.1), mat.clone());
        const a = (i / 9) * Math.PI * 2 + Math.random() * 0.4;
        m.position.set(Math.cos(a) * 0.35, 0, Math.sin(a) * 0.35);
        m.rotation.y = -a;
        fronds.push({ mesh: m, a, delay: Math.random() * 0.15 });
        group.add(m);
      }
      scene.add(group);
      effects.push({
        kind: 'motif',
        object: group,
        t: 0,
        life: 1.1,
        update(dt) {
          this.t += dt;
          const k = this.t / this.life;
          for (const f of fronds) {
            const grow = Math.max(0, Math.min(1, (this.t - f.delay) / 0.35));
            f.mesh.scale.y = grow * (1 - Math.max(0, k - 0.6) * 2.5);
            f.mesh.position.y = grow * 0.55;
            // Lean outward as they grow, like something reaching for light.
            f.mesh.rotation.z = Math.cos(f.a) * grow * 0.5;
            f.mesh.rotation.x = Math.sin(f.a) * grow * 0.5;
            f.mesh.material.opacity = 0.6 * (1 - k);
          }
          return k >= 1;
        },
        dispose() {
          scene.remove(group);
          /*
           * `traverse`, not `children`: some motifs nest a group inside the
           * motif group (the void's inhale ring owns a group of spokes), and
           * a Group has no geometry to dispose — walking children blindly
           * threw a TypeError there and never removed the effect.
           */
          group.traverse((o) => {
            if (o.geometry) o.geometry.dispose();
            if (o.material && o.material.dispose) o.material.dispose();
          });
        },
      });
    } else if (motif === 'crumble') {
      // Earth: the ground drops a beat after the hit, then settles.
      const mat = additiveMat({ color: pal.rim, opacity: 0.5 });
      const ring = new THREE.Mesh(new THREE.TorusGeometry(1, 0.05, 5, 40), mat);
      ring.position.y = 0.06;
      ring.rotation.x = Math.PI / 2;
      group.add(ring);
      scene.add(group);
      effects.push({
        kind: 'motif',
        object: group,
        t: 0,
        life: 0.8,
        update(dt) {
          this.t += dt;
          const k = this.t / this.life;
          // Not a smooth ease: a couple of steps, so it reads as settling.
          const stepped = Math.floor(k * 4) / 4;
          ring.scale.setScalar(1.2 + stepped * 2.4 * scale);
          mat.opacity = 0.5 * (1 - k) * (1 - k);
          ring.position.y = 0.06 - k * 0.04;
          return k >= 1;
        },
        dispose() {
          scene.remove(group);
          ring.geometry.dispose();
          mat.dispose();
        },
      });
    } else if (motif === 'spatter') {
      // Blood and water: a low, flat spray that hugs the ground.
      const mat = additiveMat({ color: pal.debris, opacity: 0.7 });
      const drops = [];
      for (let i = 0; i < 16; i++) {
        const m = new THREE.Mesh(new THREE.SphereGeometry(0.05 + Math.random() * 0.05, 5, 4), mat.clone());
        const a = Math.random() * Math.PI * 2;
        drops.push({
          mesh: m,
          v: new THREE.Vector3(Math.cos(a) * (3 + Math.random() * 4), 1 + Math.random() * 1.6, Math.sin(a) * (3 + Math.random() * 4)),
        });
        group.add(m);
      }
      scene.add(group);
      effects.push({
        kind: 'motif',
        object: group,
        t: 0,
        life: 0.7,
        update(dt) {
          this.t += dt;
          const k = this.t / this.life;
          for (const d of drops) {
            d.v.y -= 16 * dt;
            d.mesh.position.addScaledVector(d.v, dt);
            if (d.mesh.position.y < 0.04) {
              d.mesh.position.y = 0.04;
              d.v.set(d.v.x * 0.4, -d.v.y * 0.15, d.v.z * 0.4);
            }
            d.mesh.scale.set(1, Math.max(0.2, 1 - k), 1);
            d.mesh.material.opacity = 0.7 * (1 - k);
          }
          return k >= 1;
        },
        dispose() {
          scene.remove(group);
          /*
           * `traverse`, not `children`: some motifs nest a group inside the
           * motif group (the void's inhale ring owns a group of spokes), and
           * a Group has no geometry to dispose — walking children blindly
           * threw a TypeError there and never removed the effect.
           */
          group.traverse((o) => {
            if (o.geometry) o.geometry.dispose();
            if (o.material && o.material.dispose) o.material.dispose();
          });
        },
      });
    } else if (motif === 'bloom') {
      /*
       * Light: a ring of small spokes fanning out flat, like a sunburst seen
       * from above. Distinct from radiant's halo because it lies *on the floor*
       * and is gone in a third of a second.
       */
      const mat = additiveMat({ color: pal.rim, opacity: 0.8 });
      const rays = [];
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        const m = new THREE.Mesh(new THREE.PlaneGeometry(0.06, 1), mat.clone());
        m.position.set(Math.cos(a) * 0.5, 0.05, Math.sin(a) * 0.5);
        m.rotation.x = -Math.PI / 2;
        m.rotation.z = -a;
        rays.push(m);
        group.add(m);
      }
      scene.add(group);
      effects.push({
        kind: 'motif',
        object: group,
        t: 0,
        life: 0.4,
        update(dt) {
          this.t += dt;
          const k = this.t / this.life;
          const grow = 1 - Math.pow(1 - k, 3);
          for (const r of rays) {
            r.scale.y = 0.4 + grow * 2.6 * scale;
            r.position.x = Math.cos(-r.rotation.z) * (0.5 + grow * 0.6 * scale);
            r.position.z = Math.sin(-r.rotation.z) * (0.5 + grow * 0.6 * scale);
            r.material.opacity = 0.8 * (1 - k);
          }
          return k >= 1;
        },
        dispose() {
          scene.remove(group);
          /*
           * `traverse`, not `children`: some motifs nest a group inside the
           * motif group (the void's inhale ring owns a group of spokes), and
           * a Group has no geometry to dispose — walking children blindly
           * threw a TypeError there and never removed the effect.
           */
          group.traverse((o) => {
            if (o.geometry) o.geometry.dispose();
            if (o.material && o.material.dispose) o.material.dispose();
          });
        },
      });
    } else if (motif === 'lick') {
      // Fire: tongues that run up from the ring, offset so they flicker.
      const mat = additiveMat({ color: pal.rim, opacity: 0.5 });
      const tongues = [];
      for (let i = 0; i < 10; i++) {
        const m = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.7 + Math.random() * 0.7, 5), mat.clone());
        const a = (i / 10) * Math.PI * 2 + Math.random() * 0.3;
        const r = 0.5 + Math.random() * 1.2 * scale;
        m.position.set(Math.cos(a) * r, 0.05, Math.sin(a) * r);
        tongues.push({ mesh: m, phase: Math.random() * 6.28, base: 0.5 + Math.random() * 0.5 });
        group.add(m);
      }
      scene.add(group);
      effects.push({
        kind: 'motif',
        object: group,
        t: 0,
        life: 0.55,
        update(dt) {
          this.t += dt;
          const k = this.t / this.life;
          for (const tng of tongues) {
            const flick = 0.6 + 0.4 * Math.sin(this.t * 22 + tng.phase);
            tng.mesh.scale.set(1, tng.base * flick * (1 - k * 0.7), 1);
            tng.mesh.position.y = 0.05 + tng.mesh.scale.y * 0.3;
            tng.mesh.material.opacity = 0.5 * (1 - k);
          }
          return k >= 1;
        },
        dispose() {
          scene.remove(group);
          /*
           * `traverse`, not `children`: some motifs nest a group inside the
           * motif group (the void's inhale ring owns a group of spokes), and
           * a Group has no geometry to dispose — walking children blindly
           * threw a TypeError there and never removed the effect.
           */
          group.traverse((o) => {
            if (o.geometry) o.geometry.dispose();
            if (o.material && o.material.dispose) o.material.dispose();
          });
        },
      });
    } else if (motif === 'shockwave') {
      /*
       * A detonation is *expansion*: two rings racing outward at different
       * speeds and a skirt of dust thrown ahead of the front. Nothing rises,
       * nothing falls back — it just gets wider and thinner until it is gone.
       */
      const rings = [];
      for (let i = 0; i < 2; i++) {
        const ring = new THREE.Mesh(
          new THREE.TorusGeometry(1, 0.05 - i * 0.018, 6, 42),
          additiveMat({ color: i ? pal.rim : pal.flash, opacity: 0.85 - i * 0.2 }),
        );
        ring.rotation.x = Math.PI / 2;
        ring.position.y = 0.12 + i * 0.1;
        group.add(ring);
        rings.push({ mesh: ring, speed: (3.2 + i * 2.4) * scale });
      }
      const dust = [];
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2 + Math.random() * 0.4;
        const m = new THREE.Mesh(
          new THREE.SphereGeometry(0.08 + Math.random() * 0.08, 5, 4),
          additiveMat({ color: pal.debris, opacity: 0.5 }),
        );
        group.add(m);
        dust.push({
          mesh: m,
          v: new THREE.Vector3(Math.cos(a) * 2.6 * scale, 1.3 + Math.random(), Math.sin(a) * 2.6 * scale),
        });
      }
      scene.add(group);
      effects.push({
        kind: 'motif',
        object: group,
        t: 0,
        life: 0.7,
        update(dt) {
          this.t += dt;
          const k = this.t / this.life;
          for (const r of rings) {
            r.mesh.scale.setScalar(0.25 + r.speed * this.t);
            r.mesh.material.opacity = 0.85 * (1 - k * k);
          }
          for (const d of dust) {
            d.v.y -= 5 * dt;
            d.mesh.position.addScaledVector(d.v, dt);
            d.mesh.material.opacity = 0.5 * (1 - k);
          }
          return k >= 1;
        },
        dispose() {
          scene.remove(group);
          /*
           * `traverse`, not `children`: some motifs nest a group inside the
           * motif group (the void's inhale ring owns a group of spokes), and
           * a Group has no geometry to dispose — walking children blindly
           * threw a TypeError there and never removed the effect.
           */
          group.traverse((o) => {
            if (o.geometry) o.geometry.dispose();
            if (o.material && o.material.dispose) o.material.dispose();
          });
        },
      });
    } else if (motif === 'pillar') {
      /*
       * A gate, a beacon, a judgement: the burst does not spread, it *rises*.
       * A column of the substance's own body-light shoots up from the point,
       * a hot core inside it, and the base ring expands once as it leaves.
       */
      const col = new THREE.Mesh(
        new THREE.CylinderGeometry(0.24 * scale, 0.36 * scale, 6.5, 10, 1, true),
        additiveMat({ color: pal.body, opacity: 0.5 }),
      );
      col.position.y = 3.25;
      const hot = new THREE.Mesh(
        new THREE.CylinderGeometry(0.07, 0.11, 6.5, 8, 1, true),
        additiveMat({ color: pal.flash, opacity: 0.9 }),
      );
      hot.position.y = 3.25;
      const base = new THREE.Mesh(
        new THREE.TorusGeometry(0.55 * scale, 0.06, 6, 30),
        additiveMat({ color: pal.rim, opacity: 0.9 }),
      );
      base.rotation.x = Math.PI / 2;
      base.position.y = 0.08;
      group.add(col, hot, base);
      scene.add(group);
      effects.push({
        kind: 'motif',
        object: group,
        t: 0,
        life: 0.8,
        update(dt) {
          this.t += dt;
          const k = this.t / this.life;
          // The column arrives in the first fifth of a second, then thins out.
          const rise = Math.min(1, this.t / 0.16);
          col.scale.set(rise, 0.2 + rise * 0.8, rise);
          hot.scale.set(rise, 0.2 + rise * 0.8, rise);
          col.material.opacity = 0.5 * (1 - k);
          hot.material.opacity = 0.9 * (1 - k * k);
          col.rotation.y += dt * 2.4;
          base.scale.setScalar(1 + k * 1.6);
          base.material.opacity = 0.9 * (1 - k);
          return k >= 1;
        },
        dispose() {
          scene.remove(group);
          /*
           * `traverse`, not `children`: some motifs nest a group inside the
           * motif group (the void's inhale ring owns a group of spokes), and
           * a Group has no geometry to dispose — walking children blindly
           * threw a TypeError there and never removed the effect.
           */
          group.traverse((o) => {
            if (o.geometry) o.geometry.dispose();
            if (o.material && o.material.dispose) o.material.dispose();
          });
        },
      });
    } else if (motif === 'groundspikes') {
      /*
       * The ground answers: a ring of spikes erupts outward from the point,
       * staggered so the row reads as a wave of stone rather than one pop.
       * They are opaque — this is matter, not light — and they sink back
       * rather than fading, so the earth looks like it closed over the hit.
       */
      const spikes = [];
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * Math.PI * 2 + Math.random() * 0.5;
        const r = (0.45 + Math.random() * 0.85) * scale;
        const h = (0.7 + Math.random() * 1.2) * scale;
        const m = new THREE.Mesh(
          new THREE.ConeGeometry(0.11 + Math.random() * 0.1, h, 5),
          standardMat({
            color: pal.debris, emissive: pal.body, emissiveIntensity: 0.35,
            roughness: 1, flatShading: true,
          }),
        );
        m.position.set(Math.cos(a) * r, 0, Math.sin(a) * r);
        m.rotation.z = (Math.random() - 0.5) * 0.34;
        m.rotation.x = (Math.random() - 0.5) * 0.34;
        m.scale.y = 0.001;
        group.add(m);
        spikes.push({ mesh: m, h, delay: i * 0.04 });
      }
      scene.add(group);
      effects.push({
        kind: 'motif',
        object: group,
        t: 0,
        life: 0.95,
        update(dt) {
          this.t += dt;
          const k = this.t / this.life;
          for (const s of spikes) {
            const grow = Math.min(1, Math.max(0, (this.t - s.delay) / 0.22));
            // Overshoot slightly on the way up — stone has weight but not grace.
            const up = grow < 1 ? grow * grow * (3 - 2 * grow) * 1.12 : 1.12 - Math.min(0.12, (grow - 1) * 0.4);
            const sink = k > 0.55 ? 1 - (k - 0.55) / 0.45 : 1;
            s.mesh.scale.y = Math.max(0.001, up * sink);
            s.mesh.position.y = (s.h * s.mesh.scale.y) / 2;
          }
          return k >= 1;
        },
        dispose() {
          scene.remove(group);
          /*
           * `traverse`, not `children`: some motifs nest a group inside the
           * motif group (the void's inhale ring owns a group of spokes), and
           * a Group has no geometry to dispose — walking children blindly
           * threw a TypeError there and never removed the effect.
           */
          group.traverse((o) => {
            if (o.geometry) o.geometry.dispose();
            if (o.material && o.material.dispose) o.material.dispose();
          });
        },
      });
    } else if (motif === 'vortexburst') {
      /*
       * A storm's arrival: three stacked rings that spin *inward*, collapsing
       * onto the point from above while the whole column lifts a little. The
       * motion is the opposite of the shockwave — everything converges.
       */
      const rings = [];
      for (let i = 0; i < 3; i++) {
        const ring = new THREE.Mesh(
          new THREE.TorusGeometry(1, 0.045, 6, 34),
          additiveMat({ color: i === 1 ? pal.flash : pal.rim, opacity: 0.8 }),
        );
        ring.rotation.x = Math.PI / 2;
        ring.position.y = 0.3 + i * 0.4;
        group.add(ring);
        rings.push({ mesh: ring, dir: i % 2 ? -1 : 1, phase: i * 0.7 });
      }
      scene.add(group);
      effects.push({
        kind: 'motif',
        object: group,
        t: 0,
        life: 0.8,
        update(dt) {
          this.t += dt;
          const k = this.t / this.life;
          for (const r of rings) {
            const squeeze = Math.max(0.05, 1.5 * scale * (1 - k * k) - r.phase * 0.1);
            r.mesh.scale.setScalar(squeeze);
            r.mesh.rotation.z += r.dir * dt * 7;
            r.mesh.position.y += dt * 0.5;
            r.mesh.material.opacity = 0.8 * (1 - k);
          }
          return k >= 1;
        },
        dispose() {
          scene.remove(group);
          /*
           * `traverse`, not `children`: some motifs nest a group inside the
           * motif group (the void's inhale ring owns a group of spokes), and
           * a Group has no geometry to dispose — walking children blindly
           * threw a TypeError there and never removed the effect.
           */
          group.traverse((o) => {
            if (o.geometry) o.geometry.dispose();
            if (o.material && o.material.dispose) o.material.dispose();
          });
        },
      });
    } else if (motif === 'crescentwave') {
      /*
       * Water arrives as a *front*: one wide flat arc that sweeps outward,
       * thinning as it goes, with two beads running ahead of it the way spray
       * runs ahead of a tide.
       */
      const yaw = Math.random() * Math.PI * 2;
      const arc = new THREE.Mesh(
        new THREE.TorusGeometry(1, 0.09, 6, 30, Math.PI * 1.15),
        additiveMat({ color: pal.rim, opacity: 0.85 }),
      );
      arc.rotation.x = Math.PI / 2;
      arc.rotation.z = yaw;
      arc.position.y = 0.14;
      group.add(arc);
      const beads = [];
      for (let i = 0; i < 2; i++) {
        const b = new THREE.Mesh(new THREE.SphereGeometry(0.1, 6, 5), additiveMat({ color: pal.flash, opacity: 0.9 }));
        b.position.y = 0.2;
        group.add(b);
        beads.push({ mesh: b, a: yaw + Math.PI + (i ? 0.5 : -0.5) });
      }
      scene.add(group);
      effects.push({
        kind: 'motif',
        object: group,
        t: 0,
        life: 0.65,
        update(dt) {
          this.t += dt;
          const k = this.t / this.life;
          const r = (0.4 + k * 2.6) * scale;
          arc.scale.set(r, r, 1);
          arc.material.opacity = 0.85 * (1 - k * k);
          for (const b of beads) {
            b.mesh.position.set(Math.cos(b.a) * r * 1.15, 0.2 - k * 0.1, Math.sin(b.a) * r * 1.15);
            b.mesh.material.opacity = 0.9 * (1 - k);
          }
          return k >= 1;
        },
        dispose() {
          scene.remove(group);
          /*
           * `traverse`, not `children`: some motifs nest a group inside the
           * motif group (the void's inhale ring owns a group of spokes), and
           * a Group has no geometry to dispose — walking children blindly
           * threw a TypeError there and never removed the effect.
           */
          group.traverse((o) => {
            if (o.geometry) o.geometry.dispose();
            if (o.material && o.material.dispose) o.material.dispose();
          });
        },
      });
    }
  }

  function detonate(p, point) {
    p.alive = false;
    const pos = point.clone();
    pos.y = Math.max(0.15, pos.y);
    (IMPACTS[p.element] || impactFire)(p, pos);
    /*
     * The element gave the burst its shape; the substance gives it its motion.
     * Both run for one detonation, and the motif is the shorter of the two so it
     * accents the burst rather than competing with it.
     */
    spawnMotif(p, pos, 1 + Math.min(2.6, p.power * 0.35));

    /*
     * The flash of light thrown onto the world is the *substance's* colour too.
     *
     * This is the layer players notice without being able to say why: if a frost
     * bolt lights the grass orange, the spell looks like a fire spell wearing an
     * ice costume. `info.accent` is the element's colour, so it only wins when
     * the spell named no substance at all.
     */
    const burstPal = paletteFor(p);
    impactLight.color.copy(new THREE.Color(burstPal.flash || p.info.accent));
    impactLight.position.copy(pos);
    impactLight.intensity = 14 * Math.min(2.4, 0.6 + p.power * 0.3);
    lightColor.copy(new THREE.Color(burstPal.flash || p.info.accent));
    lightT = 0.55;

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
        if (!(dmg > 0)) continue;
        totalDamage += dmg;
        /*
         * The full spell identity goes with the damage, not just the element.
         *
         * This is the seam the status system reads: `effectsFor` keys on
         * `spellId`, then the title words, then the school. Passing only
         * `element` left every projectile anonymous, so a spell that names fire
         * could not reliably burn and the four hardcoded ids were the only
         * abilities in the game that left anything behind.
         */
        target.damage(dmg, {
          element: p.element,
          elements: p.elements || [p.element],
          spellId: p.spellId,
          title: p.title,
          delivery: p.delivery,
          direction: p.velocity.clone().normalize(),
        });
        hits.push({ target, damage: dmg });
      }
    }

    // Layered ground scorch for fire/earth.
    return { point: pos, damage: totalDamage, hits, element: p.element, power: p.power, title: p.title };
  }

  function spawnTrail(p, dt) {
    const color = p.info.color;
    const accent = p.info.accent;
    /*
     * A blade leaves a *streak*, not a string of beads.
     *
     * The trail was one small sphere per blob for every projectile, so Wind
     * Cutter — which spawns a blob every 8ms — laid a dense chain of fat white
     * puffs down its path that buried the crescent and read as a cloud. A plane
     * instead leaves one wide, almost flat sliver so the trail follows the same
     * horizontal cut the blade does, and at a low opacity it hints at the wake
     * without competing with the blade itself.
     */
    const isPlane = p.halfWidth > 0;
    const geo = isPlane
      ? new THREE.SphereGeometry(1, 6, 3)
      : new THREE.SphereGeometry(p.radius * (0.22 + Math.random() * 0.18), 5, 4);
    const mat = additiveMat({
      color: Math.random() > 0.4 ? color : accent,
      opacity: isPlane ? 0.22 : 0.75,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.copy(p.mesh.position);
    if (isPlane) {
      // Wide across the cut, wafer-thin vertically, short along the path: the
      // silhouette of the wound the blade just made.
      mesh.scale.set(p.halfWidth * 0.8, 0.035, 0.22);
      mesh.rotation.y = Math.atan2(p.velocity.x, p.velocity.z);
    }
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
        if (isPlane) {
          // Spread outward as it fades, rather than growing into a ball.
          mesh.scale.set(
            p.halfWidth * (0.8 + k * 0.35),
            0.035 * (1 - k * 0.6),
            0.22 + k * 0.3,
          );
          mat.opacity = (1 - k) * 0.22;
        } else {
          mesh.scale.setScalar(1 + k * 0.9);
          mat.opacity = (1 - k) * 0.7;
        }
        return k >= 1;
      },
      dispose() {
        scene.remove(mesh);
        geo.dispose();
        mat.dispose();
      },
    });
  }

  const _contactScratch = new THREE.Vector3();

  function checkCollisions(p, players) {
    const pos = p.mesh.position;

    /*
     * Player bodies are tested *first*, and by contact alone.
     *
     * A bolt that physically touches a mage dies on them — that touch is the
     * only thing that can ever produce damage against a player. It runs before
     * the ground/cover/targets below so a graze at ankle height still counts,
     * and it is *swept* (prevPos → pos against the body capsule) so a fast bolt
     * cannot step through a mage between frames.
     */
    for (const pt of players || []) {
      if (!pt || pt.alive === false) continue;
      // A bolt never claims a hit on the body that fired it.
      if (p.ownerId && p.ownerId === pt.id) continue;
      const contact = boltTouchesBody(p.prevPos, pos, pt, p.radius, _contactScratch);
      if (contact) return { hit: true, point: contact.clone(), player: pt };
    }

    // Ground
    if (pos.y <= groundHeight(pos.x, pos.z) + p.radius * 0.5 + 0.05) {
      return { hit: true, point: pos.clone(), ground: true };
    }

    /*
     * Stone would stop a bolt outright. The table is empty in this game — the
     * arena has no walls — but the check stays, because `blockedAtHeight` is
     * also how any future scenery would protect anyone standing behind it.
     */
    // Sweep the full frame, so fast shots cannot tunnel through thin walls.
    const steps = Math.max(1, Math.ceil(p.prevPos.distanceTo(pos) / 0.2));
    for (let i = 1; i <= steps; i++) {
      const sample = tempVec.copy(p.prevPos).lerp(pos, i / steps);
      const wall = blockedAtHeight(sample.x, sample.y, sample.z);
      if (wall) return { hit: true, point: sample.clone(), cover: wall };
    }

    /*
     * Targets.
     *
     * A round bolt is a sphere and a distance test is exactly right for it. A
     * slash is not: it is a horizontal plane a couple of metres wide and a few
     * centimetres thick, so the distance test clipped only what happened to be
     * within half a metre of the plane's *centre*. Wind Cutter was drawn as a
     * broad crescent and flew through the arena cutting a narrow lane.
     *
     * When the projectile carries a `halfWidth` it is tested as a plane: the
     * target's offset from the blade's centre is split into "across" (in the
     * horizontal plane, where the blade is wide) and "vertical" (where it is
     * thin), and each is compared against its own reach.
     */
    const targets = getTargets ? getTargets() : [];
    for (const target of targets) {
      if (!target.alive) continue;
      tempVec.copy(target.position);
      tempVec.y += target.hitHeight || 1;
      const girth = target.radius || 0.9;

      if (p.halfWidth > 0) {
        /*
         * The flight direction is derived from the velocity rather than stored,
         * because the air element steers its projectile every frame.
         */
        const forward = tempVec2.copy(p.velocity).normalize();
        const to = tempVec.clone().sub(pos);
        const along = to.dot(forward);
        const side = to.clone().addScaledVector(forward, -along);
        const lateral = Math.hypot(side.x, side.z);
        const vertical = Math.abs(side.y);
        if (
          Math.abs(along) < 1.1 + girth &&
          lateral < p.halfWidth + girth &&
          vertical < 1.4 + girth * 0.5
        ) {
          return { hit: true, point: pos.clone(), target };
        }
      } else if (tempVec.distanceTo(pos) < p.radius + girth) {
        return { hit: true, point: pos.clone(), target };
      }
    }

    return null;
  }

  function update(dt, elapsed) {
    // Shaped abilities (slashes, fields, beams) resolve on their own clock.
    updateAbilities(dt);

    // Zones tick before everything else: their passive can kill a target this
    // frame, and the rest of the update should see a world where that happened.
    updateZones(dt);

    // The list of bodies is stable for the whole frame; build it once, not once
    // per bolt (an ultimate fans thirty of them out at once).
    const players = getPlayers ? getPlayers() : [];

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

      // The leash: bend toward the centred target, capped per frame.
      if (p.homing) {
        const h = p.homing;
        h.t += dt;
        const tgt = h.target;
        if (!tgt || !tgt.alive || h.t > h.ttl) {
          p.homing = null;
        } else {
          tempVec.copy(tgt.position);
          tempVec.y += 1.2; // the centre of mass every other hit test uses
          tempVec.sub(p.mesh.position);
          const toTarget = tempVec.length();
          const spd = p.velocity.length();
          if (toTarget > 0.001 && spd > 0.001) {
            tempVec.divideScalar(toTarget); // desired direction, unit
            tempVec2.copy(p.velocity).divideScalar(spd); // current, unit
            const angle = tempVec2.angleTo(tempVec);
            if (angle > 1e-5) {
              // Clamp how far the direction may move this frame. The lerp is
              // in direction space, so the bolt curves without ever speeding
              // up or slowing down — the leash steers, it does not thrust.
              const k = Math.min(1, (h.turn * dt) / angle);
              tempVec2.lerp(tempVec, k).normalize();
              p.velocity.copy(tempVec2).multiplyScalar(spd);
            }
          }
        }
      }

      // Remember where the bolt was before this frame's step: the swept
      // player-body test needs the whole path, not just the arrival point.
      p.prevPos.copy(p.mesh.position);
      p.mesh.position.addScaledVector(p.velocity, dt);
      p.mesh.updateMatrixWorld();

      /*
       * Orient the body along its path — but a blade only yaws.
       *
       * `lookAt` aims the group's +Z down the velocity, which is right for a
       * bolt: a lump of rock should tumble to face where it is going. A crescent
       * is not a lump. Its cut is the local XZ plane, so any pitch or roll tilts
       * the blade out of horizontal — and an air blade wobbles *vertically* every
       * frame, so `lookAt` was tipping the cut toward the sky and back. Wind
       * Cutter flew as a wobbling, raked wedge instead of a level crescent.
       * Planes therefore take a single yaw and keep their edge level, matching
       * the rule the slash ability already follows.
       */
      if (p.velocity.lengthSq() > 0.001) {
        if (p.halfWidth > 0) {
          p.mesh.rotation.set(0, Math.atan2(p.velocity.x, p.velocity.z), 0);
        } else {
          tempVec.copy(p.mesh.position).add(p.velocity);
          p.mesh.lookAt(tempVec);
        }
      }

      p.visual.update(p.life, p.velocity.clone().normalize());

      // Trail
      p.trailAccum += dt;
      const interval = p.halfWidth > 0 ? 0.022 : p.element === 'air' ? 0.008 : 0.018;
      while (p.trailAccum > interval) {
        p.trailAccum -= interval;
        spawnTrail(p, dt);
      }

      const hit = checkCollisions(p, players);
      if (hit) {
        const result = detonate(p, hit.point);
        result.hitTarget = hit.target || null;
        result.screenShake = Math.min(1.2, 0.12 + p.power * 0.075);
        if (hit.player) {
          /*
           * A bolt met a body. The burst above is the visual; the *consequence*
           * belongs to the shell, which knows the network: `onPlayerContact` is
           * called the same instant so the shooter's client can file the hit
           * claim. Nothing here subtracts health — in multiplayer the server is
           * the only thing that does.
           */
          result.playerHit = {
            id: hit.player.id,
            name: hit.player.name || 'Mage',
            damage: p.damage,
            element: p.element,
            // Where the body was when the bolt reached it — the shell pins
            // the damage number to this spot, not to wherever the proxy has
            // interpolated to by the time the event is drained.
            position: hit.player.position.clone(),
          };
          if (onPlayerContact) onPlayerContact(hit.player, p);
        }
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
  // Hits are still resolved by the original ray. This is a visual-only,
  // short-lived traveller so named abilities show their promised silhouette.
  function launchAbilityVisual(title, sub, origin, direction, distance) {
    const visual = boltBodyFor({ name: title, substance: sub });
    visual.group.position.copy(origin).addScaledVector(direction, 1.1);
    if (visual.group.userData.faceVelocity) {
      visual.group.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), direction);
    }
    scene.add(visual.group);
    abilities.push({ kind: 'named-projectile', group: visual.group, visual,
      direction: direction.clone(), distance: Math.max(1, distance - 1.1),
      life: 0, maxLife: 0.5 });
  }

  function spawnConstruct(id, origin, direction, duration, damage) {
    const def = CONSTRUCTS[id];
    if (!def) return false;
    const horizontal = direction.clone().setY(0).normalize();
    if (!horizontal.lengthSq()) horizontal.set(0, 0, 1);
    const ground = origin.clone().addScaledVector(horizontal, def.kind === 'wall' ? 5 : 2.4);
    ground.y = groundHeight(ground.x, ground.z);
    if (def.kind === 'wall') {
      const rot = Math.atan2(horizontal.x, horizontal.z);
      const wall = { x: ground.x, z: ground.z, w: def.width, d: def.depth, h: def.height, rot: -rot };
      const group = new THREE.Group();
      group.position.copy(ground);
      group.rotation.y = rot;
      const material = new THREE.MeshStandardMaterial({ color: def.color, roughness: 0.9, flatShading: true });
      const body = new THREE.Mesh(new THREE.BoxGeometry(def.width, def.height, def.depth), material);
      body.position.y = def.height / 2;
      body.castShadow = true;
      group.add(body);
      // Cap and buttresses are slightly raised above the surface.
      const cap = new THREE.Mesh(new THREE.BoxGeometry(def.width + 0.1, 0.16, def.depth + 0.12), material);
      cap.position.y = def.height + 0.04;
      group.add(cap);
      scene.add(group);
      const walls = activeWalls();
      walls.push(wall);
      abilities.push({ kind: 'construct-wall', group, wall, walls, life: 0, maxLife: duration || 8 });
      return true;
    }
    // All servants of this cast share one per-target damage budget.
    const summonLife = Math.max(0.1, Number(duration) || 15);
    const summonBudget = { hits: new Map(), count: Math.max(1, Math.ceil(summonLife / 1.6)) * def.count };
    for (let i = 0; i < def.count; i++) {
      const group = new THREE.Group();
      const bulky = def.kind === 'golem' || def.kind === 'crystal';
      const material = new THREE.MeshStandardMaterial({ color: def.kind === 'skeleton' ? 0xe3d9bd : def.kind === 'zombie' ? 0x688365 : def.kind === 'crystal' ? 0x7bcac9 : 0x858078, roughness: 0.85, flatShading: true });
      const add = (geometry, x, y, z) => { const mesh = new THREE.Mesh(geometry, material); mesh.position.set(x, y, z); mesh.castShadow = true; group.add(mesh); return mesh; };
      add(new THREE.BoxGeometry(bulky ? 0.75 : 0.4, bulky ? 0.75 : 0.55, bulky ? 0.5 : 0.25), 0, 1.05, 0);
      add(new THREE.SphereGeometry(bulky ? 0.26 : 0.2, 8, 6), 0, 1.65, 0);
      for (const side of [-1, 1]) {
        add(new THREE.BoxGeometry(bulky ? 0.22 : 0.11, 0.6, bulky ? 0.22 : 0.1), side * (bulky ? 0.48 : 0.28), 1.02, 0);
        add(new THREE.BoxGeometry(bulky ? 0.23 : 0.1, 0.65, bulky ? 0.25 : 0.12), side * (bulky ? 0.19 : 0.12), 0.33, 0);
      }
      group.position.copy(ground).add(new THREE.Vector3((i - (def.count - 1) / 2) * 0.8, 0, 0));
      group.position.y = groundHeight(group.position.x, group.position.z);
      scene.add(group);
      const minion = { kind: 'summoned-minion', group, position: group.position, def, hp: def.hp,
        maxHp: def.hp, element: id.startsWith('dark-') ? 'dark' : 'earth', alive: true, attackCooldown: 0.5, life: 0, maxLife: summonLife,
        damage: Math.max(0, Math.round(damage ?? def.damage)), budget: summonBudget };
      minion.takeDamage = (amount) => { minion.hp = Math.max(0, minion.hp - Math.max(0, amount)); minion.alive = minion.hp > 0; };
      abilities.push(minion);
    }
    return true;
  }

  function strike({
    element,
    elements,
    delivery,
    damage,
    origin,
    direction,
    radius = 0,
    range = 24,
    title,
    spellId,
    analysis,
    cone = Math.PI / 5,
    speed = 34,
    // The form the spell's own description promised, and how long to keep it.
    archetype = null,
    life = 0,
    constructDuration = 0,
    duration = 0,
    ownerId = null,
    tier = null,
    circle = null,
    radiusScale = 1,
  }) {
    /*
     * The colour a shaped spell draws in comes from its *substance* when it has
     * one. A frost spell cast by a water mage should be ice-pale, not the deep
     * blue of the tide; a lightning spell should arc white, not sit in the
     * air school's soft cyan.
     */
    const baseInfo = ELEMENT_INFO[element] || ELEMENT_INFO.arcane;
    const sub = (analysis && analysis.substance) || null;
    const info = sub
      ? { ...baseInfo, color: sub.glow, accent: sub.accent, css: baseInfo.css }
      : baseInfo;
    const targets = combatTargets(ownerId);
    let hits = 0;

    const aim = direction.clone().normalize();
    if (CONSTRUCTS[spellId]) return spawnConstruct(spellId, origin, aim, constructDuration || life, damage) ? 1 : 0;
    const origin2 = origin.clone();
    origin2.y = Math.max(origin2.y, 1.1);

    /*
     * Grand sky-forms get grander areas — and they follow.
     *
     * Heaven's Gate and its Judgement-rain cousins are ultimates about a
     * *place*: a column of light standing on the field. At ultimate tier and
     * above the area is widened by half again (and never below ten metres), and
     * the field is flagged to walk slowly toward the nearest living enemy — a
     * gate that pursues, rather than a monument to wherever the crosshair
     * happened to be when the chant finished.
     */
    radius *= Math.max(0.1, Number(radiusScale) || 1);
    const skyForm = !!archetype && (archetype.form === 'pillar' || archetype.form === 'rain');
    const grandTier =
      tier === 'ultimate' || tier === 'ancient' || tier === 'transformation';
    const skyGrand = skyForm && grandTier;
    if (skyGrand) {
      const base = radius > 0 ? radius : archetype.form === 'pillar' ? 6 : 5;
      radius = Math.max(radius, base * 1.55, 10);
    }

    /*
     * The archetype decides where the spell happens.
     *
     * A form that owns a place in the world — a pool, a pillar, a wall, a swarm
     * — is placed at the aim point (or at the mage's feet for a self-centred
     * one) and left standing for its own duration. Everything else keeps the
     * instantaneous shapes below. `fields` is the list of those places, ticked
     * by `updateAbilities`.
     */
    const fieldCentre = (() => {
      if (!archetype || !archetype.form || archetype.form === 'bolt') return null;
      /*
       * Things you wear belong on you.
       *
       * An armour spell is cast at yourself, so its shell has to sit at your
       * feet — placing it at the aim point put "Frozen Shell" twelve metres away
       * in the grass, which is the opposite of what a defensive buff means. The
       * archetype's own `self` flag is checked as well as the delivery, because a
       * buff can be authored with a range while still being about the caster.
       */
      if (delivery === 'self' || archetype.form === 'orbit' || archetype.self) {
        return origin.clone().setY(groundHeightAt(origin.x, origin.z));
      }
      /*
       * A field goes where the mage is *looking*, within its own reach.
       *
       * This used to be a flat 75% of the spell's maximum range, which for a
       * 26m zone meant the effect always appeared 12m away no matter what the
       * player was aiming at — and because that point was capped at 16m while the
       * aim ray runs to the horizon, every field spell in the game landed in the
       * middle distance, several metres short of the reticle. The placements were
       * correct and invisible: the spell was being cast at a patch of grass the
       * player had not chosen.
       *
       * Now the aim ray is intersected with the ground the player is actually
       * pointing at, that point is clamped to the spell's range, and a little
       * fraction of the range is allowed for a spell that can clearly reach
       * further. The effect lands where the crosshair is.
       */
      const cap = Math.min(range || 16, 22);
      const flatAim = new THREE.Vector2(aim.x, aim.z);
      if (flatAim.lengthSq() < 1e-6) flatAim.set(0, -1);
      flatAim.normalize();
      // Walk out along the aim and take the first point that is at ground level,
      // which is what the crosshair is resting on when it is not pointing at sky.
      let dist = cap;
      const maxLook = Math.max(cap * 2.2, 30);
      for (let d = 1.5; d <= maxLook; d += 0.5) {
        const px = origin2.x + flatAim.x * d;
        const pz = origin2.z + flatAim.y * d;
        const planeY = origin2.y + aim.y * d;
        if (planeY <= groundHeightAt(px, pz) + 0.4) {
          dist = Math.min(cap, d);
          break;
        }
      }
      return origin2.clone().addScaledVector(aim, dist).setY(0);
    })();
    const placed = fieldCentre
      ? buildField(archetype, {
          position: fieldCentre.clone().setY(groundHeightAt(fieldCentre.x, fieldCentre.z)),
          radius: radius || (archetype.form === 'pillar' ? 6 : 5),
          color: info.color,
          life: life || 4,
          circle,
        })
      : null;
    if (placed) {
      scene.add(placed.object);
      abilities.push({
        kind: 'archetype',
        tracks: skyGrand,
        field: placed,
        centre: placed.object.position.clone(),
        reach: placed.healRadius || radius || 5,
        element,
        elements: elements || (element ? [element] : []),
        info,
        title,
        spellId,
        // Pools restore health to the mage standing in them, which is the half
        // of "a pool of healing" that damage alone cannot express.
        healRate: archetype.heals ? Math.max(3, Math.round(damage * 0.05)) : 0,
        tick: 0,
        damage: 0,
        maxLife: life || 4,
      });
    }

    /** Damage one target, with a floating number at its chest. */
    const smite = (target, amount, point) => {
      if (!target || !target.alive) return;
      const dealt = Math.round(combatHit(target, amount, {
        element,
        // The schools, so a fusion in a strike still knows both halves.
        elements: elements || (element ? [element] : []),
        title,
        spellId,
        delivery,
        point: point.clone(),
      }, ownerId, aim));
      if (dealt <= 0) return;
      // The dummy records its own hits so the training readout and the HUD's
      // damage numbers both read the same event.
      (target.receivedHits || (target.receivedHits = [])).push({ amount: dealt, element, point: point.clone() });
      /*
       * And the ground remembers what landed on it. Every delivery that goes
       * through `smite` — a hitscan bolt, a nova arm, a cone, a spear, a chain
       * link, a cut — now breaks the earth the way its own substance says it
       * should, or the way its name promises when the name outvotes the
       * substance. A detonating projectile has always had this; a hitscan
       * bolt landing three metres away had nothing at all.
       */
      spawnMotif({ title, element, analysis }, point, Math.min(1.35, 0.75 + dealt / 110));
      hits++;
    };

    const flatPoint = (target) => target.position.clone().setY(target.position.y + 1.2);

    /*
     * Walk a straight ray and call `hit` for every target whose body it passes
     * through.
     *
     * Shared because four shapes need exactly this test — a bolt, a beam, a
     * slash's travel and a spear volley all ask "what is along this line, within
     * this girth?" — and having three private copies of it is how the slash and
     * the spear ended up testing distance-to-chest instead of distance-to-ray,
     * which misses anything not dead ahead by more than a body width.
     */
    const hitRay = (from, dir, length, girth, hit) => {
      const unit = dir.clone().normalize();
      for (const target of targets) {
        if (!target.alive) continue;
        const point = flatPoint(target);
        const to = point.clone().sub(from);
        const along = to.dot(unit);
        if (along < -0.5 || along > length) continue;
        const perp = to.clone().addScaledVector(unit, -along).length();
        if (perp <= girth + (target.radius || 0.9)) hit(target, point);
      }
    };

    switch (delivery) {
      /*
       * ------------------------------------------------------------- bolt
       *
       * The one shape with no case at all, which meant it fell through to
       * `default` — a flash, a ring, and *no damage*. That silently turned the
       * single most common shape in the game into a firework: an audit found
       * 110 of 138 castable abilities were bolt, slash, nova or spear, and four
       * of those five shapes did nothing when fired.
       *
       * A bolt is a fast, single, aimed impact. It is not a projectile — it is
       * resolved instantly along the aim ray, because the alternative is a
       * travelling object whose hit detection runs a frame later and misses at
       * high speed. The visible streak below is the projectile; the damage is
       * the ray.
       */
      case 'bolt': {
        const length = Math.max(6, Math.min(range, 48));
        let visualDistance = 0;
        if (spellId === 'fire-fireball') {
          // The skill-tree fireball bursts at its first impact, rather than
          // silently piercing everything in a straight line with no splash.
          let impact = null;
          let nearest = Infinity;
          hitRay(origin2, aim, length, 1.6, (target, point) => {
            const along = point.clone().sub(origin2).dot(aim);
            if (along < nearest) { nearest = along; impact = point.clone(); }
          });
          if (impact) {
            visualDistance = nearest;
            const reach = radius > 0 ? radius : 2.4;
            for (const target of targets) {
              if (!target.alive) continue;
              const point = flatPoint(target);
              const dist = point.distanceTo(impact);
              if (dist <= reach + (target.radius || 0.9)) {
                const falloff = 1 - Math.min(1, dist / (reach + 0.9)) * 0.55;
                smite(target, damage * falloff, point);
              }
            }
            spawnFlash(impact, info.color, 1.8);
            spawnRing(impact, info.accent, reach, 0.5);
          }
        } else {
          hitRay(origin2, aim, length, 1.6, (target, point) => {
            visualDistance = Math.max(visualDistance, point.clone().sub(origin2).dot(aim));
            smite(target, damage, point);
          });
        }
        launchAbilityVisual(title, sub || substanceOf(title, element, ''), origin2, aim, visualDistance || length);

        // A thin streak along the ray, so the shot is legible for one frame.
        const streakGeo = new THREE.CylinderGeometry(0.05, 0.015, length, 5, 1, true);
        streakGeo.translate(0, length / 2, 0);
        const streak = new THREE.Mesh(streakGeo, additiveMat({ color: info.accent, opacity: 0.75 }));
        streak.position.copy(origin2);
        streak.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), aim);
        scene.add(streak);
        abilities.push({ kind: 'line', group: streak, life: 0, maxLife: 0.16, element });
        spawnFlash(origin2, info.color, 1.1);
        break;
      }

      // ------------------------------------------------------------- slash
      case 'slash': {
        /*
         * A crescent of cutting air thrown flat and wide.
         *
         * It travels with its own lifetime rather than a projectile object,
         * because a slash is a short-lived plane rather than a sphere, and it
         * uses the same `buildCrescent` as Wind Cutter so a tree ability and a
         * basic spell cut with the same shape.
         *
         * The skill's own `radius` widens the cut. A slash is the one delivery
         * where a bigger number should read as a *broader* stroke rather than a
         * fatter ball, so the radius drives the crescent's half-span (clamped so
         * a radius-14 ultimate does not cover the whole arena in one stroke).
         */
        /*
         * The span is anchored at 2.4, not derived from radius alone.
         *
         * Every slash node in the tree authors no radius at all, so a formula
         * that started near zero gave them all a 1.15 half-span — *narrower*
         * than the flat 2.4 lane they used to have. The whole point of the
         * change was a wider cut, so the floor is the old reach and the
         * skill's own radius (when it has one) pushes out from there.
         */
        const span = radius > 0 ? radius : 0;
        const halfWidth = Math.min(3.6, 2.4 + span * 0.22);
        const visual = buildCrescent(info.accent, info.color, halfWidth);
        visual.group.position.copy(origin2);
        /*
         * No `lookAt` any more. A crescent has an up and a down; pointing it with
         * lookAt let the arc tilt wherever the aim ray went, which is how a
         * horizontal cut ended up angled toward the floor. The group is instead
         * yawed to face the aim and left level, so the cut is always a horizontal
         * plane — and it keeps its own orientation in flight rather than
         * re-aiming at every step.
         */
        visual.group.rotation.y = Math.atan2(aim.x, aim.z);
        scene.add(visual.group);

        abilities.push({
          kind: 'slash', group: visual.group, visual, element, damage, ownerId,
          // Carried so a hit can say what spell made it — the status system
          // reads the title to decide whether a cut bleeds.
          title, spellId,
          direction: aim.clone(), travelled: 0, life: 0, range, speed: speed * 1.6,
          halfWidth,
          hit: new Set(),
        });
        break;
      }

      // -------------------------------------------------------------- beam
      case 'beam': {
        const length = Math.min(range, 60);
        /*
         * A beam is three tubes, not one: a wide halo, an opaque core, and a
         * white-hot heart. The old beam was a single 90%-opacity sliver —
         * translucent enough that it read as a *hint* of a beam rather than a
         * lance of light. The core is fully opaque now, the halo wraps it, and
         * the heart sells the heat at the centre. The life is half a second
         * instead of a third, and the origin flash lights the caster's face.
         */
        const group = new THREE.Group();
        group.position.copy(origin2);
        group.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), aim);
        const tube = (rTop, rBot, color, opacity) => {
          const geo = new THREE.CylinderGeometry(rTop, rBot, length, 12, 1, true);
          geo.translate(0, length / 2, 0);
          const mesh = new THREE.Mesh(geo, additiveMat({ color, opacity }));
          group.add(mesh);
          return mesh;
        };
        const halo = tube(0.66, 0.38, info.accent, 0.55);
        const core = tube(0.3, 0.16, info.accent, 1);
        const heart = tube(0.12, 0.05, 0xffffff, 1);
        // Travelling rings make the stream's direction and sustained power clear.
        const rings = [];
        for (let i = 0; i < 6; i++) {
          const mesh = new THREE.Mesh(new THREE.TorusGeometry(0.52, 0.035, 6, 32),
            additiveMat({ color: i % 2 ? info.color : info.accent, opacity: 0.7 }));
          mesh.rotation.x = Math.PI / 2;
          mesh.position.y = length * (i + 1) / 7;
          group.add(mesh);
          rings.push(mesh);
        }
        scene.add(group);
        abilities.push({
          kind: 'beam', group, rings, length, life: 0, maxLife: 1.6, element, tickIndex: 1, tickCount: 4, beamTick,
          parts: [
            ...rings.map((mesh) => ({ mesh, base: 0.7 })),
            { mesh: halo, base: 0.55 },
            { mesh: core, base: 1 },
            { mesh: heart, base: 1 },
          ],
        });
        spawnFlash(origin2, info.color, 2.2);
        impactLight.color.copy(new THREE.Color(info.accent));
        impactLight.position.copy(origin2);
        impactLight.intensity = 15;
        lightColor.copy(new THREE.Color(info.accent));
        lightT = 0.45;

        function beamTick(index) {
          // Integer partitions add up to exactly the original total damage.
          const amount = damageShare(damage, 4, index);
          if (amount <= 0) return;
          for (const target of (getTargets ? getTargets() : [])) {
            if (!target.alive) continue;
            const to = flatPoint(target).sub(origin2);
            const along = to.dot(aim);
            if (along < 0 || along > length) continue;
            const perp = to.clone().addScaledVector(aim, -along).length();
            if (perp < 1.5 + (target.radius || 0.9)) smite(target, amount, flatPoint(target));
          }
          for (const player of combatTargets(ownerId)) {
            if (!player._arenaMage) continue;
            const centre = player.position.clone().add(new THREE.Vector3(0, (player.height || 1.7) * 0.5, 0));
            const delta = centre.sub(origin2);
            const along = delta.dot(aim);
            if (along < 0 || along > length) continue;
            if (delta.addScaledVector(aim, -along).length() <= 1.5 + (player.radius || 0.45)) {
              combatHit(player, amount, { element }, ownerId, aim);
            }
          }
        }
        beamTick(0);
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
        /*
         * A nova is centred on *you* and reaches everything nearby. It defaulted
         * to a 9-unit reach but was being handed `radius` from the spell node,
         * which is usually 0 or 2 — so the burst drew a ring you could see and
         * then found nothing inside it. The floor is the point: a nova that does
         * not reach the enemy standing next to you is not a nova.
         */
        /*
         * 11 units, not 7.5. The old floor was smaller than the training yard's
         * own standing distance, so a nova fired at a dummy nine paces away
         * found nothing — the ring drew, the flash lit, and no number appeared.
         * A radial burst that cannot reach the nearest target in the room is
         * indistinguishable from a broken spell.
         */
        const reach = Math.max(radius > 0 ? radius : 0, 11);
        spawnRing(origin2.clone().setY(groundHeightAt(origin2.x, origin2.z) + 0.2), info.color, reach, 0.7, { flat: true, thickness: 0.14 });
        spawnRing(origin2, info.accent, reach * 0.8, 0.5);
        spawnFlash(origin2, info.color, 2.6);
        impactLight.color.copy(new THREE.Color(info.accent));
        impactLight.position.copy(origin2);
        impactLight.intensity = 22;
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
        const reach = Math.max(radius > 0 ? radius : 0, 3.5);
        /*
         * The field lands where the caster is aiming — but *at the thing* they
         * are aiming at, not at a fixed fraction of the spell's maximum range.
         *
         * Dropping it at `range * 0.6` meant a zone cast at a dummy eight paces
         * away landed fourteen paces away, behind it: the patch appeared, ticked
         * for three seconds, and damaged nothing. The distance now snaps to the
         * aim point when the crosshair is within reach of a target, and only
         * falls back to a fixed throw when the player is aiming at empty ground.
         */
        let placeAt = Math.min(range || 16, 16);
        let bestAlong = Infinity;
        for (const target of targets) {
          if (!target.alive) continue;
          const to = flatPoint(target).sub(origin2);
          const along = to.dot(aim);
          if (along <= 0.5 || along > (range || 16)) continue;
          const perp = to.clone().addScaledVector(aim, -along).length();
          if (perp < 4 && along < bestAlong) bestAlong = along;
        }
        if (bestAlong < Infinity) placeAt = bestAlong;
        const centre = origin2.clone().addScaledVector(aim, placeAt);
        centre.y = groundHeightAt(centre.x, centre.z);
        if (spellId === 'fire-flame-burst') {
          // Its description promises an eruption under the target, not a nova
          // around the caster or a persistent damage-over-time field.
          spawnRing(centre.clone().setY(centre.y + 0.12), info.color, reach, 0.8, { flat: true, thickness: 0.12 });
          spawnMotif({ title: 'eruption pillar', element, analysis }, centre, 1.4);
          for (const target of targets) {
            if (target.alive && flatPoint(target).setY(0).distanceTo(centre.clone().setY(0)) <= reach + 0.9) {
              smite(target, damage, flatPoint(target));
            }
          }
          break;
        }
        spawnRing(centre.clone().setY(centre.y + 0.12), info.color, reach, 1.1, { flat: true, thickness: 0.1 });
        // Honour authored field duration while retaining one shared budget.
        const fieldLife = duration > 0 ? duration : 3.2;
        const fieldTicks = 1 + Math.floor(fieldLife / 0.5);
        abilities.push({
          kind: 'zone', group: null, centre, reach, life: 0, ownerId, direction: aim.clone(),
          maxLife: fieldLife, element, info, tickIndex: 1, tickCount: fieldTicks,
          // A grand sky-form's damage area walks with the column it belongs to.
          tracks: skyGrand,
          /*
           * The damage lived nowhere. The tick loop below reads `a.damage` to
           * work out each pulse, but the object was pushed with no `damage` at
           * all — so every tick computed `Math.round(undefined * 0.22)`, which
           * is NaN, and `Math.max(0, hp - NaN)` wrote NaN straight into the
           * target's health. A zone did not merely fail to hurt anything: it
           * made the target's hp unreadable, which is why the bar vanished too.
           */
          damage,
          // Same reasoning as the slash: a zone has to know what made it so its
          // pulses can set things alight rather than merely subtract health.
          title,
          spellId,
        });

        for (const target of targets) {
          if (flatPoint(target).setY(0).distanceTo(centre.clone().setY(0)) <= reach + 0.9) {
            smite(target, damageShare(damage, fieldTicks, 0), flatPoint(target));
          }
        }
        break;
      }

      // ------------------------------------------------------------ spear
      case 'spear': {
        /*
         * A volley of three narrow shards in a tight fan.
         *
         * This used to hand off to `cast()`, which spawns travelling projectiles
         * — but `strike()` is the shaped path, and its caller has already
         * decided this cast is instant. The projectiles flew, drew themselves
         * into the world, and were never added to the collision pass that
         * `strike` owns, so a spear dealt nothing. The shards are now resolved
         * on the same frame they are fired, one ray each, with the visual left
         * to sell the travel.
         */
        const shardLen = Math.min(range || 30, 40);
        // The shards fly in the substance's own light: ice shards are ice-coloured,
        // magma shards glow molten — the element's accent is only the floor.
        const shardPal = impactPaletteFor(analysis && analysis.substance, element);
        for (let i = -1; i <= 1; i++) {
          const spread = aim.clone();
          spread.applyAxisAngle(new THREE.Vector3(0, 1, 0), i * 0.05);
          let visualDistance = 0;
          hitRay(origin2, spread, shardLen, 0.8, (target, point) => {
            visualDistance = Math.max(visualDistance, point.clone().sub(origin2).dot(spread));
            smite(target, damageShare(damage, 3, i + 1), point);
          });

          launchAbilityVisual(title || 'spear', sub || substanceOf(title, element, ''), origin2, spread, visualDistance || shardLen);
          const geo = new THREE.CylinderGeometry(0.1, 0.01, 2.4, 5, 1, true);
          geo.translate(0, 1.2, 0);
          const shard = new THREE.Mesh(geo, additiveMat({ color: shardPal.glow ?? info.accent, opacity: 0.95 }));
          shard.position.copy(origin2).addScaledVector(spread, shardLen * 0.82);
          shard.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), spread);
          scene.add(shard);
          abilities.push({ kind: 'line', group: shard, life: 0, maxLife: 0.3, element });
        }
        spawnFlash(origin2, info.color, 1.5);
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
  /*
   * How fast a grand sky-form walks. Slower than a sprint, faster than a walk:
   * a moving enemy can outpace it, a standing one cannot ignore it.
   */
  const TRACK_SPEED = 1.7;

  /**
   * The nearest living enemy to a point — dummies in single player, mages in
   * the arena, and never the caster's own body.
   */
  function nearestEnemyPosition(from) {
    let best = null;
    let bestD = Infinity;
    const consider = (pos, alive, skip) => {
      if (!pos || skip || alive === false) return;
      const dx = pos.x - from.x;
      const dz = pos.z - from.z;
      const d = dx * dx + dz * dz;
      if (d < bestD) {
        bestD = d;
        best = pos;
      }
    };
    for (const tgt of getTargets ? getTargets() : []) {
      consider(tgt.position, tgt.alive, false);
    }
    for (const pt of getPlayers ? getPlayers() : []) {
      consider(pt.position, pt.alive, Boolean(pt.isMe));
    }
    return best;
  }

  /**
   * Walk a tracked field toward the nearest enemy, damage centre and drawn
   * column together — a gate that hurts where it *was* is a lie the eye can
   * check. The ground height is re-read as it moves, so the column stays
   * standing on the terrain instead of sinking into a hillside.
   */
  function trackNearest(a, dt) {
    const from = a.centre;
    const target = nearestEnemyPosition(from);
    if (!target) return;
    const dx = target.x - from.x;
    const dz = target.z - from.z;
    const dist = Math.hypot(dx, dz);
    if (dist < 0.35) return;
    const step = Math.min(dist, TRACK_SPEED * dt);
    from.x += (dx / dist) * step;
    from.z += (dz / dist) * step;
    from.y = groundHeightAt(from.x, from.z);
    if (a.field && a.field.object) a.field.object.position.copy(from);
  }

  /** Clear active combat effects between authoritative arena rounds. */
  function clearRound() {
    clearConstructs();
    const geometries = new Set(), materials = new Set();
    const disposeObject = (obj) => {
      if (!obj) return;
      obj.parent?.remove(obj);
      obj.traverse((part) => {
        if (part.geometry) geometries.add(part.geometry);
        if (part.material) for (const mat of (Array.isArray(part.material) ? part.material : [part.material])) materials.add(mat);
      });
    };
    for (const projectile of projectiles) disposeObject(projectile.mesh);
    projectiles.length = 0;
    for (const ability of abilities) {
      ability.field?.dispose?.();
      disposeObject(ability.group);
      if (ability.parts) for (const part of ability.parts) disposeObject(part.mesh);
    }
    abilities.length = 0;
    for (const zone of zones) zone.visual.dispose();
    zones.length = 0;
    zoneEvents.length = 0;
    zoneHits.length = 0;
    geometries.forEach((g) => g.dispose());
    materials.forEach((m) => m.dispose());
  }

  /** Remove session-owned constructs when leaving the yard or changing mode. */
  function clearConstructs() {
    for (let i = abilities.length - 1; i >= 0; i--) {
      const a = abilities[i];
      if (a.kind !== 'construct-wall' && a.kind !== 'summoned-minion') continue;
      if (a.wall) {
        const wallIndex = a.walls.indexOf(a.wall);
        if (wallIndex >= 0) a.walls.splice(wallIndex, 1);
      }
      a.alive = false;
      scene.remove(a.group);
      const geometries = new Set();
      const materials = new Set();
      a.group.traverse((part) => {
        if (part.geometry) geometries.add(part.geometry);
        if (part.material) for (const mat of (Array.isArray(part.material) ? part.material : [part.material])) materials.add(mat);
      });
      geometries.forEach((geometry) => geometry.dispose());
      materials.forEach((material) => material.dispose());
      abilities.splice(i, 1);
    }
  }

  function updateAbilities(dt) {
    for (let i = abilities.length - 1; i >= 0; i--) {
      const a = abilities[i];
      a.life += dt;
      let dead = false;

      if (a.kind === 'construct-wall') {
        if (a.life >= a.maxLife) {
          const index = a.walls.indexOf(a.wall);
          if (index >= 0) a.walls.splice(index, 1);
          dead = true;
        }
      } else if (a.kind === 'summoned-minion') {
        const targets = (getTargets ? getTargets() : []).filter((target) => target.alive && (a.budget.hits.get(target) || 0) < a.budget.count);
        const target = targets.reduce((best, candidate) => !best || candidate.position.distanceToSquared(a.group.position) < best.position.distanceToSquared(a.group.position) ? candidate : best, null);
        a.attackCooldown -= dt;
        if (target) {
          const delta = target.position.clone().sub(a.group.position).setY(0);
          const distance = delta.length();
          if (distance > 1.5) {
            a.group.position.addScaledVector(delta.normalize(), Math.min(distance - 1.5, a.def.speed * dt));
            a.group.position.y = groundHeight(a.group.position.x, a.group.position.z);
            a.group.rotation.y = Math.atan2(delta.x, delta.z);
          } else {
            if (a.attackCooldown <= 0) {
              a.attackCooldown = 1.6;
              const point = target.position.clone().add(new THREE.Vector3(0, 1, 0));
              const index = a.budget.hits.get(target) || 0;
              a.budget.hits.set(target, index + 1);
              const amount = damageShare(a.damage, a.budget.count, index);
              const dealt = amount > 0 ? applyHit(target, amount, { element: a.element, title: 'Summoned servant', point }) : 0;
              if (dealt > 0) (target.receivedHits || (target.receivedHits = [])).push({ amount: Math.round(dealt), element: a.element, point });
            }
          }
        }
        if (a.life >= a.maxLife || !a.alive) { a.alive = false; dead = true; }
      } else if (a.kind === 'named-projectile') {
        const step = Math.min(dt, Math.max(0, a.maxLife - (a.life - dt)));
        a.group.position.addScaledVector(a.direction, a.distance * step / a.maxLife);
        a.visual.update(a.life);
        if (a.life >= a.maxLife) dead = true;
      } else if (a.kind === 'slash') {
        a.travelled += a.speed * dt;
        a.group.position.addScaledVector(a.direction, a.speed * dt);
        /*
         * The blade keeps the yaw it was spawned with. It used to `lookAt` the
         * step direction every frame, which let the plane pitch and roll to
         * follow the aim — so a horizontal cut could end up standing on edge or
         * raking into the floor as the player looked up.
         */
        // Breathing and fading are the visual's own job, so it keeps the whole
        // of its animation in one place instead of being poked from the loop.
        a.visual.update(a.life);

        /*
         * Sweep hit test, widened to the crescent's own span.
         *
         * This used a hard-coded 2.4-unit perpendicular reach, so a slash only
         * ever clipped what was almost exactly in front of its centre — the
         * blade was drawn three metres wide and hit a two-metre lane. The reach
         * now comes from the *same* number the geometry was built with
         * (`halfWidth`), so what is drawn is what is hit.
         *
         * `along` is given a small positive window because the plane is thick
         * enough to overlap a target across a frame at these speeds; a negative
         * one would let a blade hit things it had already flown past.
         */
        const targets = combatTargets(a.ownerId);
        for (const target of targets) {
          const hitKey = target._arenaMage ? `player:${target.id}` : target;
          if (!target.alive || a.hit.has(hitKey)) continue;
          const to = target.position.clone().setY(target.position.y + 1.2).sub(a.group.position);
          const along = to.dot(a.direction);
          const side = to.clone().addScaledVector(a.direction, -along);
          // Horizontal reach is the blade's span; vertical is deliberately
          // shallow, because a cut is a plane and not a sphere.
          const lateral = Math.hypot(side.x, side.z);
          const vertical = Math.abs(side.y);
          if (Math.abs(along) < 1.7 && lateral < a.halfWidth + (target.radius || 0.9) && vertical < 2.0) {
            a.hit.add(hitKey);
            const dealt = combatHit(target, a.damage, {
              element: a.element,
              title: a.title,
              spellId: a.spellId,
              delivery: 'slash',
              point: target.position.clone().setY(target.position.y + 1.2),
            }, a.ownerId, a.direction);
            if (dealt > 0) (target.receivedHits || (target.receivedHits = [])).push({
              amount: Math.round(dealt), element: a.element,
              point: target.position.clone().setY(target.position.y + 1.2),
            });
            spawnFlash(target.position.clone().setY(target.position.y + 1.2), a.element === 'air' ? 0xb8f6ff : 0xffffff, 1.1);
          }
        }
        if (a.travelled > a.range || a.life > 0.85) dead = true;
      } else if (a.kind === 'zone') {
        // A grand sky-form's area walks toward the nearest enemy as it burns.
        if (a.tracks) trackNearest(a, dt);
        // The initial impact and half-second pulses share one budget.
        // Consume every due pulse after a slow frame without inventing extras.
        while (a.tickIndex < a.tickCount && a.life >= a.tickIndex * 0.5) {
          const amount = damageShare(a.damage, a.tickCount, a.tickIndex++);
          for (const target of combatTargets(a.ownerId)) {
            if (!target.alive || amount <= 0) continue;
            const p = target.position.clone().setY(0);
            if (p.distanceTo(a.centre.clone().setY(0)) <= a.reach + 0.9) {
              const point = target.position.clone().setY(target.position.y + 1.2);
              const dealt = Math.round(combatHit(target, amount, {
                element: a.element, title: a.title, spellId: a.spellId,
                delivery: 'zone', point,
              }, a.ownerId, a.direction));
              if (dealt > 0) (target.receivedHits || (target.receivedHits = [])).push({
                amount: dealt, element: a.element, point,
              });
            }
          }
          spawnRing(a.centre.clone().setY(a.centre.y + 0.1), a.info.color, a.reach * 0.9, 0.5, { flat: true });
        }
        if (a.life > a.maxLife) dead = true;
      } else if (a.kind === 'archetype') {
        /*
         * A placed form: the geometry animates itself, the game only has to
         * decide who is standing in it.
         *
         * A healing pool ticks once a second and restores the caster while they
         * remain inside it — that is what makes "a pool of healing" a *place*
         * rather than a burst that happens to be green. The damaged forms were
         * already applied at cast time by the delivery switch, so this loop
         * deliberately adds no damage of its own.
         */
        const finished = a.field.update(dt);
        if (a.healRate > 0) {
          a.tick += dt;
          if (a.tick >= 1) {
            a.tick = 0;
            const caster = getPlayer ? getPlayer() : null;
            if (caster?.position) {
              const here = caster.position.clone().setY(0);
              if (here.distanceTo(a.centre.clone().setY(0)) <= a.reach + 0.6) {
                onHeal?.(a.healRate, a);
              }
            }
          }
        }
        if (finished) {
          a.field.dispose();
          dead = true;
        }
      } else if (a.kind === 'beam') {
        while (a.tickIndex < a.tickCount && a.life >= a.tickIndex * a.maxLife / a.tickCount) {
          a.beamTick(a.tickIndex++);
        }
        /*
         * The beam holds at full brightness for the first third of its life,
         * then fades — a lance that blinks out rather than one that dims from
         * the first frame. Each layer keeps its own share of the fade.
         */
        const f = Math.max(0, 1 - a.life / a.maxLife);
        const hold = Math.min(1, f * 1.7);
        for (const part of a.parts) {
          part.mesh.material.opacity = part.base * hold;
        }
        a.rings.forEach((ring, i) => {
          ring.position.y = ((i / a.rings.length + a.life * 0.55) % 1) * a.length;
          ring.scale.setScalar(0.8 + 0.2 * Math.sin(a.life * 8 + i));
        });
        if (a.life > a.maxLife) dead = true;
      } else if (a.kind === 'line' || a.kind === 'fan') {
        if (a.group && a.kind !== 'fan') {
          a.group.material.opacity = Math.max(0, 0.9 * (1 - a.life / a.maxLife));
        }
        if (a.fan) a.fan.material.opacity = Math.max(0, 0.3 * (1 - a.life / a.maxLife));
        if (a.life > a.maxLife) dead = true;
      }

      if (dead) {
        if (a.group) {
          scene.remove(a.group);
          // The beam owns three tube geometries and materials of its own; a
          // single `remove` would leak all of them per cast.
          if (['named-projectile', 'line', 'construct-wall', 'summoned-minion'].includes(a.kind)) {
            const geometries = new Set();
            const materials = new Set();
            a.group.traverse((part) => {
              if (part.geometry) geometries.add(part.geometry);
              if (part.material) for (const mat of (Array.isArray(part.material) ? part.material : [part.material])) materials.add(mat);
            });
            geometries.forEach((geometry) => geometry.dispose());
            materials.forEach((material) => material.dispose());
          }
          if (a.parts) {
            for (const part of a.parts) {
              part.mesh.geometry.dispose();
              part.mesh.material.dispose();
            }
          }
        }
        abilities.splice(i, 1);
      }
    }
  }

  // -------------------------------------------------------------------------
  // Mana Zones
  // -------------------------------------------------------------------------

  /** Zones currently standing, oldest first. Usually zero or one. */
  const zones = [];

  /**
   * Raise a MANA ZONE.
   *
   * A zone is not an ability in the `abilities` list: those are things that hit
   * once and expire. A zone is a *rule that keeps applying* while it stands, and
   * the things it changes — damage taken, magic power, passive burn, grants —
   * are read by the combat loop every frame rather than resolved on a hit. So it
   * lives in its own list with its own update, and the caster asks it questions.
   *
   * @param {{elements: string[], position?: THREE.Vector3, tier?: string}} opts
   * @returns {object|null} the zone
   */
  function raiseZone({ elements = [], position = null, rank = 1, pool = [] } = {}) {
    const shape = zoneShape(elements);
    if (!shape.elements.length) return null;
    const centre = (position ? position.clone() : (getPlayer?.()?.position?.clone() || new THREE.Vector3()))
      .setY(groundHeightAt(position ? position.x : 0, position ? position.z : 0));

    const color = zoneColor(shape.elements);
    // The accent is the brightest of the elements named, so a multi-element
    // zone has one crisp rim colour rather than a muddy average of all of them.
    const accent = shape.elements
      .map((el) => (ELEMENT_INFO[el] || ELEMENT_INFO.arcane).color)
      .reduce((best, c) => (c > best ? c : best), 0);

    const visual = buildManaZone(shape.radius, color, {
      accent,
      interval: shape.grantInterval,
      // The elements decide the domain's *motion*, not just its colour: a fire
      // domain burns at the rim, a water domain churns, earth barely moves.
      elements: shape.elements,
      groundOffsetAt: (x, z) => groundHeightAt(centre.x + x, centre.z + z) - centre.y,
    });
    visual.object.position.copy(centre);
    scene.add(visual.object);

    const zone = {
      kind: 'mana-zone',
      shape,
      centre: centre.clone(),
      visual,
      // Ranking up is a real improvement rather than a rename; rank raises the
      // passive a little and lengthens the stay.
      rank: Math.max(1, Math.round(rank)),
      life: 0,
      maxLife: shape.duration * (1 + (Math.max(1, Math.round(rank)) - 1) * 0.08),
      granted: 0,
      // Seeded so the first burn is a moment after the zone lands, not the same
      // frame — a tick on frame zero reads as "it exploded" rather than "it is
      // burning".
      tickAccum: 0,
      shape0: shape,
      /*
       * What the zone is allowed to hand out, snapshotted when it is raised.
       *
       * Snapshot rather than live: a zone should pay out the spellbook the mage
       * had when they raised it, so spending a point mid-zone does not shuffle
       * the rewards they were already promised.
       */
      grantPool: Array.isArray(pool) ? pool.slice() : [],
    };
    zones.push(zone);
    return zone;
  }

  /**
   * Advance every standing zone.
   *
   * Passive damage is applied here rather than by the caller, because the zone
   * is the only thing that knows its own radius and its own elements. The
   * incoming events are shaped like a detonation so the status system treats a
   * burn from a zone exactly like a burn from a fireball.
   */
  function updateZones(dt) {
    const targetList = getTargets ? getTargets() : [];
    for (let i = zones.length - 1; i >= 0; i--) {
      const z = zones[i];
      z.life += dt;
      const gone = z.visual.update(dt, z.maxLife);
      if (gone || z.life >= z.maxLife) {
        z.visual.dispose();
        zones.splice(i, 1);
        drainZoneEvents(z, 'expired');
        continue;
      }

      // Passive burn, once per second, on everything standing inside.
      z.tickAccum += dt;
      if (z.tickAccum >= 1) {
        z.tickAccum -= 1;
        for (const target of targetList) {
          if (!target || target.alive === false) continue;
          const d = Math.hypot(target.position.x - z.centre.x, target.position.z - z.centre.z);
          /*
           * The zone is a sphere, so height counts: a target's feet are
           * measured against the sphere's centre, which sits above the floor
           * plane (see ZONE_SPHERE_LIFT). On flat ground this is the same
           * circle the rim is drawn on; on a hill above the zone it lets the
           * sphere reach up instead of stopping at the floor.
           */
          const h = (target.position.y ?? 0) - z.centre.y;
          const fx = zoneEffectAt(z.shape, d, h);
          if (!fx.inside || fx.passiveDps <= 0) continue;
          const dealt = applyHit(target, fx.passiveDps * z.rank, {
            element: z.shape.elements[0],
            elements: z.shape.elements,
            spellId: 'ancient-mana-zone',
            title: 'Mana Zone',
            delivery: 'zone',
            // The status the zone inflicts comes from the element burning them.
            zoneTick: z.shape.passives[0]?.status || 'wither',
          });
          if (dealt > 0) {
            zoneHits.push({ target, damage: dealt, element: z.shape.elements[0] });
          }
        }
      }

      // The payday: work out whether any grants are due and hand them over.
      const due = dueGrants(z.shape, z.life, z.granted, z.grantPool || []);
      for (const spell of due) {
        z.granted += 1;
        drainZoneEvents(z, 'grant', spell);
      }
    }
  }

  /** Queued zone events, drained by the combat loop. */
  const zoneEvents = [];
  const zoneHits = [];
  function drainZoneEvents(z, type, spell) {
    zoneEvents.push({ type, zoneElapsed: z.life, spell: spell || null });
  }

  return {
    /** Standing Mana Zones — exposed so probes can inspect them. */
    zones,
    raiseZone,
    updateZones,
    zoneEvents,
    zoneHits,
    /** What a point in the world is subject to, from every standing zone. */
    zoneAt(point) {
      const fx = { inside: false, damageScale: 1, powerScale: 1, passiveDps: 0, elements: [] };
      if (!point) return fx;
      for (const z of zones) {
        const d = Math.hypot(point.x - z.centre.x, point.z - z.centre.z);
        // Sphere, not disc: the point's height above the zone's floor plane
        // counts, measured against the sphere's lifted centre.
        const h = (point.y ?? 0) - z.centre.y;
        const e = zoneEffectAt(z.shape, d, h);
        if (!e.inside) continue;
        fx.inside = true;
        // The strongest zone wins rather than stacking: two overlapping zones
        // of armour would make the Ancient a defensive stacking exploit.
        fx.damageScale = Math.min(fx.damageScale, e.damageScale);
        fx.powerScale = Math.max(fx.powerScale, e.powerScale);
        fx.passiveDps = Math.max(fx.passiveDps, e.passiveDps);
        fx.elements = [...new Set([...fx.elements, ...z.shape.elements])];
      }
      return fx;
    },
    /** Shaped abilities in flight — exposed so probes can read their hitbox. */
    abilities,
    minions: () => abilities.filter((a) => a.kind === 'summoned-minion' && a.alive),
    clearConstructs,
    clearRound,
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
  return groundHeight(x, z);
}
