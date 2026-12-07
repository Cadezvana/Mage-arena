/**
 * MAGE ARENA — the magic circle that forms in front of the caster.
 *
 * A cinematic, layered spell glyph: rotating rune rings, an inner sigil, orbiting
 * glyph shards, a particle halo and a core bloom. It lives in a group mounted on
 * the camera so it always floats "in front of you", then detaches and sweeps
 * outward when the spell is released.
 */
import * as THREE from 'three';
import { ELEMENT_INFO } from './magic.js';
import { CONSECUTIVE_GLOW } from './consecutive.js';
import { createCircleScan, CIRCLE_SCAN_DURATION } from './circle-scan.js';

/**
 * How far to each side of the hero circle the consecutive sigils stand, in rig
 * units. Exported so the headless tests can find them without guessing.
 */
export const CONSECUTIVE_SIGIL_X = 1.0;

/** The sigils are the hero circle at this fraction of its size. */
const SIGIL_SCALE = 0.42;

const RUNES = 'ᚠᚢᚦᚨᚱᚲᚷᚹᚺᚾᛁᛃᛈᛉᛊᛏᛒᛖᛗᛚᛜᛞᛟ';

/**
 * Tiers, plainest first.
 *
 * The caster's circle grows a ring for each step up this list, so the shape of
 * the sigil itself tells you what tier is loaded without reading a label.
 */
export const TIER_ORDER = ['basic', 'intermediate', 'advanced', 'master', 'ultimate', 'transformation'];

/**
 * A magic circle, drawn once into a canvas and used as a single quad.
 *
 * The reference this is built from is dense in a particular way: it is not one
 * ring with some decoration on it, it is *bands*. A heavy outer rim, a band of
 * glyphs turning between two hairlines, a ring of long ticks, a band of short
 * arcs, an inner polygon construction, a ring of small circles, and an empty
 * centre with spokes running into it. Each band is a different *density*, and the
 * eye reads the change of density as depth even though the whole thing is flat.
 *
 * So the generator is organised as a stack of bands, outermost first, each with
 * its own radius, line weight and opacity. Adding a band is one block; removing
 * one does not disturb the others. That is the difference between a texture that
 * can be made richer and one that has to be rewritten.
 *
 * @param {string} colorCss  fill/stroke colour, almost always white — the mesh's
 *                           own material supplies the spell's colour
 * @param {{ runeCount?: number, inner?: boolean, density?: number, spokes?: boolean }} [opts]
 */
function runeDiscTexture(colorCss, {
  runeCount = 28,
  inner = false,
  /*
   * `density` scales the number of elements in every band. The layered satellites
   * want quieter discs than the hero circle — a dozen satellites each as busy as
   * the centre would be noise — so the same generator serves both, at two volumes.
   */
  density = 1,
  spokes = true,
} = {}) {
  const size = inner ? 512 : 1024;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  ctx.translate(size / 2, size / 2);
  ctx.strokeStyle = colorCss;
  ctx.fillStyle = colorCss;
  ctx.lineCap = 'round';

  const R = size * 0.47;
  const band = (r, width, alpha = 1) => {
    ctx.globalAlpha = alpha;
    ctx.lineWidth = size * width;
    ctx.beginPath();
    ctx.arc(0, 0, R * r, 0, Math.PI * 2);
    ctx.stroke();
  };
  const poly = (n, r, rot = 0, alpha = 1) => {
    ctx.globalAlpha = alpha;
    ctx.lineWidth = size * 0.006;
    ctx.beginPath();
    for (let i = 0; i < n; i++) {
      const a = rot + (i / n) * Math.PI * 2 - Math.PI / 2;
      const x = Math.cos(a) * R * r;
      const y = Math.sin(a) * R * r;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.stroke();
  };

  // ---------------------------------------------------------- 1. outer rim
  // Heavy, and made of *arcs with gaps* rather than a continuous hoop: the eye
  // reads a broken ring as machined, and a continuous one as a drawn circle.
  ctx.globalAlpha = 1;
  ctx.lineWidth = size * 0.017;
  const rimSegments = 12;
  for (let i = 0; i < rimSegments; i++) {
    const a0 = (i / rimSegments) * Math.PI * 2 + 0.035;
    const a1 = ((i + 1) / rimSegments) * Math.PI * 2 - 0.035;
    ctx.beginPath();
    ctx.arc(0, 0, R, a0, a1);
    ctx.stroke();
  }
  band(0.955, 0.005, 0.7);
  band(0.895, 0.009, 0.95);

  // --------------------------------------------------- 2. glyph band (outer)
  // Long ticks and runes turning between two hairlines. This is the band that
  // makes the circle read as *written* rather than as decorative.
  const ticks = Math.round(96 * density);
  ctx.lineWidth = size * 0.005;
  for (let i = 0; i < ticks; i++) {
    ctx.save();
    ctx.rotate((i / ticks) * Math.PI * 2);
    const long = i % 4 === 0;
    ctx.globalAlpha = long ? 0.95 : 0.55;
    ctx.beginPath();
    ctx.moveTo(0, -R * 0.885);
    ctx.lineTo(0, -R * (long ? 0.8 : 0.845));
    ctx.stroke();
    ctx.restore();
  }
  const runes = Math.round(runeCount * density);
  ctx.font = `${size * 0.058}px "Segoe UI Symbol", "Noto Sans Runic", serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (let i = 0; i < runes; i++) {
    ctx.save();
    ctx.rotate((i / runes) * Math.PI * 2);
    ctx.translate(0, -R * 0.762);
    ctx.globalAlpha = 0.55 + (i % 3) * 0.2;
    ctx.fillText(RUNES[i % RUNES.length], 0, 0);
    ctx.restore();
  }
  band(0.79, 0.004, 0.6);
  band(0.73, 0.008, 0.9);

  // ------------------------------------------- 3. band of small open circles
  // The reference has a ring of little rings. They are cheap and they do the most
  // work of anything here for making the disc look inscribed rather than printed.
  const beads = Math.round(24 * density);
  ctx.lineWidth = size * 0.005;
  for (let i = 0; i < beads; i++) {
    const a = (i / beads) * Math.PI * 2;
    ctx.globalAlpha = 0.85;
    ctx.beginPath();
    ctx.arc(Math.cos(a) * R * 0.685, Math.sin(a) * R * 0.685, R * 0.024, 0, Math.PI * 2);
    ctx.stroke();
    // A dot in the middle of every third, so the ring is not perfectly regular.
    if (i % 3 === 0) {
      ctx.globalAlpha = 0.7;
      ctx.beginPath();
      ctx.arc(Math.cos(a) * R * 0.685, Math.sin(a) * R * 0.685, R * 0.007, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // ------------------------------------------------ 4. radial spokes
  /*
   * The reference's spokes are the thing that makes it feel like a *machine*:
   * twelve long hairlines running from the inner construction out through every
   * band to the rim, so the whole disc is visibly divided into sectors.
   *
   * Drawn before the polygons so the constructions sit on top of them.
   */
  if (spokes) {
    const spokeCount = Math.round(12 * density);
    ctx.globalAlpha = 0.26;
    ctx.lineWidth = size * 0.0022;
    for (let i = 0; i < spokeCount; i++) {
      const a = (i / spokeCount) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * R * 0.44, Math.sin(a) * R * 0.44);
      ctx.lineTo(Math.cos(a) * R * 0.99, Math.sin(a) * R * 0.99);
      ctx.stroke();
    }
  }

  // ------------------------------------- 5. inner constructions (polygons)
  // Two interlocking polygons of the same order, rotated half a step against each
  // other: the classic "star of {n}" that fills the middle of every circle like
  // this without any more geometry than two closed paths.
  /*
   * The constructions are the busiest part of the disc and they sit exactly
   * where the crosshair does, so they are the part that has to be *quiet*.
   *
   * Two interlocking heptagons plus a triangle is already a rich figure; adding a
   * hexagon and a square inside those turned the middle into a mandala that
   * fought the reticle and read as decoration. The inner two are gone and the
   * remaining three are drawn lighter.
   */
  poly(7, 0.6, 0.2, 0.62);
  poly(7, 0.6, 0.2 + Math.PI / 7, 0.62);
  poly(3, 0.55, Math.PI / 2, 0.78);
  band(0.44, 0.0035, 0.4);

  // ------------------------------------------ 6. inner ring of small circles
  const innerBeads = Math.round(8 * density);
  ctx.lineWidth = size * 0.0035;
  for (let i = 0; i < innerBeads; i++) {
    const a = (i / innerBeads) * Math.PI * 2 + Math.PI / innerBeads;
    ctx.globalAlpha = 0.4;
    ctx.beginPath();
    ctx.arc(Math.cos(a) * R * 0.322, Math.sin(a) * R * 0.322, R * 0.018, 0, Math.PI * 2);
    ctx.stroke();
  }

  // --------------------------------------------- 7. arcs of "text" between
  // Short runs set a little inside the glyph band, which read as writing at any
  // size without needing to be legible.
  ctx.lineWidth = size * 0.0035;
  ctx.globalAlpha = 0.6;
  for (let i = 0; i < 5; i++) {
    const start = (i / 5) * Math.PI * 2 + 0.3;
    ctx.beginPath();
    ctx.arc(0, 0, R * 0.63, start, start + 0.62);
    ctx.stroke();
  }

  /*
   * ------------------------------------------------ 8. an open centre
   *
   * The reference's middle is *dark* — the light is all in the rings around it,
   * and the centre is a hole you could fall through, with spokes running into it.
   * A bright sigil in the middle (what this drew before) makes the disc read as a
   * badge. Leaving it empty makes it read as an aperture, which is what the cast
   * circle is for.
   */
  band(0.185, 0.005, 0.8);
  band(0.09, 0.004, 0.5);
  ctx.globalAlpha = 0.5;
  ctx.lineWidth = size * 0.003;
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + 0.26;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * R * 0.09, Math.sin(a) * R * 0.09);
    ctx.lineTo(Math.cos(a) * R * 0.185, Math.sin(a) * R * 0.185);
    ctx.stroke();
  }

  ctx.globalAlpha = 1;
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

function glowTexture() {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.25, 'rgba(255,255,255,0.55)');
  g.addColorStop(0.6, 'rgba(255,255,255,0.12)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function runeSpriteTexture() {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  ctx.translate(size / 2, size / 2);
  ctx.fillStyle = '#ffffff';
  ctx.font = `${size * 0.62}px "Segoe UI Symbol", "Noto Sans Runic", serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(RUNES[Math.floor(Math.random() * RUNES.length)], 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const addMat = (opts) =>
  new THREE.MeshBasicMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    ...opts,
  });

// Rune discs use normal blending so the ink stays legible over a bright sky.
const glyphMat = (opts) =>
  new THREE.MeshBasicMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.NormalBlending,
    side: THREE.DoubleSide,
    ...opts,
  });

/**
 * Builds the magic circle effect.
 * @returns {{group: THREE.Group, update: Function, setAnalysis: Function, burst: Function, attachTo: Function}}
 */
export function createMagicCircle(camera) {
  const group = new THREE.Group();
  group.position.set(0, -0.08, -1.35);
  camera.add(group);

  const CIRCLE_COLORS = {
    fire: { base: 0xff3b00, accent: 0xff9a1e },
    water: { base: 0x0088ff, accent: 0x4fd8ff },
    air: { base: 0x4fd6ff, accent: 0xc8fbff },
    earth: { base: 0xb06a1e, accent: 0xe8c46a },
    light: { base: 0xffd166, accent: 0xfffbe8 },
    dark: { base: 0x7a3cff, accent: 0xc9a8ff },
    arcane: { base: 0x9a7cff, accent: 0xd8c8ff },
  };
  const color = new THREE.Color(CIRCLE_COLORS.arcane.base);
  const accent = new THREE.Color(CIRCLE_COLORS.arcane.accent);

  /*
   * The resting arcane colour is cosmetic: it is what the circle shows when no
   * chant is defining an element. Keeping it in its own slot means a sigil
   * choice never leaks into the six real schools — a Fire chant still burns
   * orange whatever colour you picked.
   */
  let arcaneBase = CIRCLE_COLORS.arcane.base;

  // --- core bloom (billboarded)
  const glowTex = glowTexture();
  const glowMat = addMat({ map: glowTex, color: color.clone(), opacity: 0 });
  const glow = new THREE.Mesh(new THREE.PlaneGeometry(1.15, 1.15), glowMat);
  group.add(glow);

  // --- outer rune disc
  const outerTex = runeDiscTexture('#ffffff');
  const outerMat = glyphMat({ map: outerTex, color: color.clone(), opacity: 0 });
  const outerDisc = new THREE.Mesh(new THREE.PlaneGeometry(1.15, 1.15), outerMat);
  group.add(outerDisc);

  // --- mid counter-rotating disc
  const midTex = runeDiscTexture('#ffffff', { runeCount: 20, inner: true });
  const midMat = glyphMat({ map: midTex, color: accent.clone(), opacity: 0 });
  const midDisc = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 0.8), midMat);
  midDisc.rotation.z = Math.PI;
  midDisc.position.z = 0.01;
  group.add(midDisc);

  // --- inner sigil
  const innerTex = runeDiscTexture('#ffffff', { runeCount: 12, inner: true });
  const innerMat = glyphMat({ map: innerTex, color: color.clone(), opacity: 0 });
  const innerDisc = new THREE.Mesh(new THREE.PlaneGeometry(0.52, 0.52), innerMat);
  innerDisc.position.z = 0.02;
  group.add(innerDisc);

  // --- orbiting shards (use simple materials; color updated per frame)
  const shardGroup = new THREE.Group();
  shardGroup.position.z = 0.03;
  group.add(shardGroup);
  const shardCount = 12;
  const shardMat = new THREE.SpriteMaterial({
    map: glowTex,
    color: accent.clone(),
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    opacity: 0.9,
  });
  const shards = [];
  for (let i = 0; i < shardCount; i++) {
    const m = new THREE.Sprite(shardMat);
    shardGroup.add(m);
    shards.push(m);
  }

  // --- particle halo
  const particleCount = 46;
  const pGeo = new THREE.BufferGeometry();
  const pPos = new Float32Array(particleCount * 3);
  const pSeed = [];
  for (let i = 0; i < particleCount; i++) {
    pSeed.push({
      angle: Math.random() * Math.PI * 2,
      radius: 0.35 + Math.random() * 0.35,
      speed: 0.4 + Math.random() * 1.4,
      wobble: Math.random() * Math.PI * 2,
      y: (Math.random() - 0.5) * 0.1,
    });
  }
  pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
  const pMat = new THREE.PointsMaterial({
    map: glowTex,
    size: 0.055,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    color: accent.clone(),
    opacity: 0,
    sizeAttenuation: true,
  });
  const particles = new THREE.Points(pGeo, pMat);
  particles.frustumCulled = false;
  group.add(particles);

  /*
   * Tier rings.
   *
   * Higher magic should not draw the same circle as a basic spell. These extra
   * discs are built once and faded in only when the spell's tier calls for them,
   * so a master spell stands inside three or four turning rings and a basic one
   * inside a single calm disc — the same glyph, argued at different volumes.
   *
   * They are added outermost-first so a higher tier always builds outward.
   */
  const tierRings = [];
  for (let i = 0; i < 3; i++) {
    const tex = runeDiscTexture('#ffffff', { runeCount: 34 + i * 12, inner: true });
    const mat = glyphMat({ map: tex, color: accent.clone(), opacity: 0 });
    const size = 0.98 + i * 0.22;
    const disc = new THREE.Mesh(new THREE.PlaneGeometry(size, size), mat);
    disc.position.z = -0.01 - i * 0.005;
    disc.rotation.z = i * 0.7;
    group.add(disc);
    tierRings.push({ disc, mat, dir: i % 2 === 0 ? 1 : -1, base: 0.5 - i * 0.12 });
  }
  // How many of them are visible right now, and how strongly.
  let tierLevel = 0; // 0..1, eased toward `tierTarget`
  let tierTarget = 0;
  /*
   * The whole rig grows with the tier of the spell being readied.
   *
   * The satellite cloud multiplies *what is on screen*; the hero disc itself
   * stayed the same size at every tier, so an ultimate looked like a fireball
   * with more jewellery rather than a grander circle. From master up the entire
   * rig scales — eased, so it swells as the chant resolves instead of popping —
   * and from ultimate up it is unmistakably a bigger circle.
   */
  let tierScale = 1;
  let tierScaleTarget = 1;

  /*
   * ======================= LAYERED SATELLITES =========================
   *
   * The reference is not one circle. It is a *cloud* of them: several discs at
   * different sizes, offsets and depths, some clearly in front of the hero circle
   * and some behind it, each turning at its own rate. That layering is what gives
   * the picture the sense of a mechanism rather than a drawing, and it is
   * completely absent from a single textured quad however detailed the texture is.
   *
   * They are built the same way as the hero disc — one quad, one texture — but at
   * two depths:
   *
   *   behind   negative z, so the hero circle occludes them where they overlap
   *   front    positive z, drawn over the hero, at low opacity so they read as
   *            being between the caster and the sigil rather than stuck on it
   *
   * Transparency and additive blending mean "behind" is not a hard occlusion —
   * light adds through — but the *scaling* and the parallax as the camera moves
   * do the depth cue, and that is what the eye actually uses.
   *
   * Count and spread scale with the tier: a basic spell keeps its single calm
   * disc, an ultimate sits inside a small orrery. `setAnalysis` sets the target.
   */
  const satelliteGroup = new THREE.Group();
  group.add(satelliteGroup);

  /** One satellite: a quad, its own material, and the motion it follows. */
  function makeSatellite({ radius, z, opacity, runeCount, density, spin, kind }) {
    const tex = runeDiscTexture('#ffffff', { runeCount, inner: radius < 0.5, density, spokes: radius > 0.5 });
    const mat = glyphMat({ map: tex, color: accent.clone(), opacity: 0 });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(radius * 2, radius * 2), mat);
    mesh.position.z = z;
    satelliteGroup.add(mesh);
    return { mesh, mat, radius, z, baseOpacity: opacity, spin, phase: Math.random() * Math.PI * 2, kind };
  }

  /*
   * The fixed cast of satellites. Sixteen is more than any one tier shows; the
   * extras simply never fade in. Building them once rather than per-cast keeps
   * the texture count fixed — each disc bakes a 512px canvas, which is not
   * something to be doing mid-fight.
   */
  const satellites = [];
  const SATELLITE_PLAN = [
    /*
     * Sizes are small on purpose.
     *
     * The hero disc is about 0.55 across at rest after the resize, and a
     * satellite of radius 0.5 sits *inside* the hero's footprint rather than
     * beside it — so the cloud reads as layered depth through one circle, which
     * is what the reference actually shows. The first pass used radii up to 1.6,
     * which made each satellite a second main disc and turned the whole rig into
     * a wall of light.
     */
    // Behind the hero circle: the slow ones that give the cloud its width.
    { radius: 0.46, z: -0.30, opacity: 0.20, runeCount: 18, density: 0.55, spin: 0.16, kind: 'behind' },
    { radius: 0.34, z: -0.22, opacity: 0.24, runeCount: 24, density: 0.7, spin: -0.24, kind: 'behind' },
    { radius: 0.60, z: -0.55, opacity: 0.13, runeCount: 40, density: 0.4, spin: 0.09, kind: 'behind' },
    { radius: 0.27, z: -0.14, opacity: 0.26, runeCount: 16, density: 0.9, spin: 0.34, kind: 'behind' },
    { radius: 0.76, z: -0.85, opacity: 0.09, runeCount: 48, density: 0.3, spin: -0.05, kind: 'behind' },
    // In front, small and faint: the ones that sell the layer being *ahead*.
    { radius: 0.17, z: 0.10, opacity: 0.34, runeCount: 12, density: 1.2, spin: 0.62, kind: 'front' },
    { radius: 0.12, z: 0.16, opacity: 0.30, runeCount: 10, density: 1.4, spin: -0.78, kind: 'front' },
    { radius: 0.23, z: 0.06, opacity: 0.20, runeCount: 14, density: 0.9, spin: 0.46, kind: 'front' },
    { radius: 0.09, z: 0.22, opacity: 0.26, runeCount: 8, density: 1.6, spin: 1.1, kind: 'front' },
    { radius: 0.30, z: 0.03, opacity: 0.14, runeCount: 20, density: 0.7, spin: -0.32, kind: 'front' },
  ];
  for (const plan of SATELLITE_PLAN) satellites.push(makeSatellite(plan));

  /*
   * Where each satellite sits. They are scattered on a rough ring around the hero
   * disc rather than evenly spaced — an even ring reads as a diagram of a cloud
   * rather than a cloud. `SATELLITE_SEAT` is fixed geometry, not random, so the
   * same spell looks the same on every machine and in every session.
   */
  const SATELLITE_SEAT = [
    { a: 0.0, r: 1.02 },
    { a: 2.35, r: 0.92 },
    { a: 4.1, r: 1.16 },
    { a: 1.2, r: 0.74 },
    { a: 5.3, r: 1.3 },
    { a: 0.7, r: 0.66 },
    { a: 3.5, r: 0.58 },
    { a: 5.9, r: 0.86 },
    { a: 2.8, r: 0.5 },
    { a: 4.7, r: 0.96 },
  ];
  satellites.forEach((sat, i) => {
    const seat = SATELLITE_SEAT[i % SATELLITE_SEAT.length];
    // The hero disc is ~1.15 across at rest; these are placed in that scale.
    sat.homeX = Math.cos(seat.a) * seat.r * 0.56;
    sat.homeY = Math.sin(seat.a) * seat.r * 0.56;
    sat.seatR = seat.r;
    sat.seatA = seat.a;
    sat.mesh.position.x = sat.homeX;
    sat.mesh.position.y = sat.homeY;
  });

  // How much of the cloud is present, 0..1, eased toward `satelliteTarget`.
  let satelliteLevel = 0;
  let satelliteTarget = 0;
  /* Chant tiers, mapped to the same 0..1 the tree tiers produce. */
  const CHANTRY = {
    Flicker: 0.14,
    Cantrip: 0.14,
    Rite: 0.29,
    'Greater Rite': 0.45,
    'Grand Rite': 0.43,
    Cataclysm: 0.57,
    Worldbreaker: 0.86,
  };

  // --- floating glyph sprites around the ring
  const glyphGroup = new THREE.Group();
  group.add(glyphGroup);
  const glyphMats = [];
  const glyphs = [];
  for (let i = 0; i < 5; i++) {
    const tex = runeSpriteTexture();
    const mat = new THREE.SpriteMaterial({
      map: tex,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      opacity: 0,
      color: accent.clone(),
    });
    glyphMats.push(mat);
    const sprite = new THREE.Sprite(mat);
    sprite.scale.setScalar(0.09);
    glyphGroup.add(sprite);
    glyphs.push(sprite);
  }

  /*
   * ======================= CONSECUTIVE SIDE SIGILS =========================
   *
   * When the chant says "consecutive", two sigils snap open on screen — one to
   * each side of the hero circle — and stay there for the length of the volley,
   * streaming half-power bolts at the middle of the screen.
   *
   * They are *the hero circle itself*, smaller: the same layered stack — core
   * bloom, outer rune disc, counter-turning mid disc, inner sigil, the orbiting
   * shard constellation and the particle halo — built from the very same baked
   * textures at `SIGIL_SCALE` of the hero's size. Identical in composition,
   * a third of the width, standing beside it.
   *
   * They wear the main circle's *base colour* and nothing else — one hue, the
   * hero's own, synced every frame: chant fire and the sigils are fire, chant
   * water and they are water. The gold belongs to the *word*: it is typed in
   * gold in the chant mirror, and the halo that breathes around the hero
   * circle while the word is being written is gold. Their materials are their
   * own, so the hero's per-element accents never bleed in. They are built
   * once, at rest and invisible, because the rune discs bake canvas textures
   * and that is not something to do mid-fight.
   */
  function makeSideCircle(side) {
    const g = new THREE.Group();
    g.position.set(side * CONSECUTIVE_SIGIL_X, 0, 0.012);
    g.scale.setScalar(SIGIL_SCALE);
    g.visible = false;

    // The hero's own stack, in the hero's own proportions, in gold.
    const sigCoreMat = addMat({
      map: glowTex,
      // Wears the hero's base colour, synced every frame while the sigil lives.
      color: new THREE.Color(0xffffff),
      opacity: 0,
    });
    const sigCore = new THREE.Mesh(new THREE.PlaneGeometry(1.15, 1.15), sigCoreMat);
    g.add(sigCore);

    const sigOuterMat = glyphMat({
      map: outerTex,
      color: new THREE.Color(0xffffff),
      opacity: 0,
    });
    const sigOuter = new THREE.Mesh(new THREE.PlaneGeometry(1.15, 1.15), sigOuterMat);
    sigOuter.position.z = 0.005;
    g.add(sigOuter);

    const sigMidMat = glyphMat({
      map: midTex,
      color: new THREE.Color(0xffffff),
      opacity: 0,
    });
    const sigMid = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 0.8), sigMidMat);
    sigMid.rotation.z = Math.PI;
    sigMid.position.z = 0.01;
    g.add(sigMid);

    const sigInnerMat = glyphMat({
      map: innerTex,
      color: new THREE.Color(0xffffff),
      opacity: 0,
    });
    const sigInner = new THREE.Mesh(new THREE.PlaneGeometry(0.52, 0.52), sigInnerMat);
    sigInner.position.z = 0.015;
    g.add(sigInner);

    // The shard constellation, eight of them turning the ring.
    const sigShardMat = new THREE.SpriteMaterial({
      map: glowTex,
      color: new THREE.Color(0xffffff),
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      opacity: 0,
    });
    const sigShards = [];
    for (let i = 0; i < 8; i++) {
      const m = new THREE.Sprite(sigShardMat);
      m.position.z = 0.02;
      g.add(m);
      sigShards.push(m);
    }

    // The particle halo, swirling.
    const SIGIL_PARTICLES = 26;
    const sigPGeo = new THREE.BufferGeometry();
    const sigPPos = new Float32Array(SIGIL_PARTICLES * 3);
    const sigPSeed = [];
    for (let i = 0; i < SIGIL_PARTICLES; i++) {
      sigPSeed.push({
        angle: Math.random() * Math.PI * 2,
        radius: 0.35 + Math.random() * 0.35,
        speed: 0.4 + Math.random() * 1.4,
        wobble: Math.random() * Math.PI * 2,
        y: (Math.random() - 0.5) * 0.1,
      });
    }
    sigPGeo.setAttribute('position', new THREE.BufferAttribute(sigPPos, 3));
    const sigPMat = new THREE.PointsMaterial({
      map: glowTex,
      size: 0.055,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      color: new THREE.Color(0xffffff),
      opacity: 0,
      sizeAttenuation: true,
    });
    const sigParticles = new THREE.Points(sigPGeo, sigPMat);
    sigParticles.frustumCulled = false;
    g.add(sigParticles);

    group.add(g);
    return {
      side, g,
      sigCore, sigCoreMat,
      sigOuter, sigOuterMat,
      sigMid, sigMidMat,
      sigInner, sigInnerMat,
      sigShards, sigShardMat,
      sigPGeo, sigPPos, sigPSeed, sigPMat,
      kick: 0,
    };
  }

  // One radial reveal for the hero's layered inscription and its tier discs.
  const heroScan = createCircleScan([outerMat, midMat, innerMat,
    ...tierRings.map((ring) => ring.mat), ...satellites.map((sat) => sat.mat)], 0.56);
  heroScan.group.position.z = 0.045;
  group.add(heroScan.group);
  let heroScanTime = 0;
  function beginHeroScan() {
    heroScanTime = 0;
    outerDisc.rotation.z = midDisc.rotation.z = innerDisc.rotation.z = 0;
    tierRings.forEach(({ disc }) => { disc.rotation.z = 0; });
  }

  const sideCircles = [makeSideCircle(-1), makeSideCircle(1)];
  for (const sc of sideCircles) {
    sc.scan = createCircleScan([sc.sigOuterMat, sc.sigMidMat, sc.sigInnerMat], 0.56);
    sc.scan.group.position.z = 0.045;
    sc.g.add(sc.scan.group);
  }
  let sideScanTime = 0;
  function beginSideScan() {
    sideScanTime = 0;
    for (const sc of sideCircles) sc.sigOuter.rotation.z = sc.sigMid.rotation.z = sc.sigInner.rotation.z = 0;
  }
  /** Are the sigils open (fading in / streaming)? */
  let volleyOpen = false;
  /** Eased 0..1 presence, so they snap in and fold away smoothly. */
  let volleyFade = 0;
  /** Seconds of volley left once the stream starts; -1 = open, stay. */
  let volleyWindowLeft = -1;
  /*
   * The main circle's hold: while it is counting down, the hero circle stays
   * active through the whole of the fire time instead of fading out with its
   * own release. -1 = no hold.
   */
  let volleyHoldT = -1;
  /** The sigils' own clock, so their breath never syncs with the hero's. */
  let volleyTime = 0;

  /*
   * The word's glow: a golden halo that burns around the hero circle while
   * "consecutive" is in the chant being typed — the spell knows it is a storm
   * before a single bolt leaves. Eased, so typing the word in lights it and
   * deleting the word lets it breathe out.
   */
  const haloMat = addMat({
    map: glowTex,
    color: new THREE.Color(CONSECUTIVE_GLOW.color),
    opacity: 0,
  });
  const halo = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 1.7), haloMat);
  halo.position.z = -0.04;
  halo.visible = false;
  group.add(halo);
  let consecutiveGlowOn = false;
  let haloFade = 0;

  function setConsecutiveGlow(on) {
    consecutiveGlowOn = !!on;
  }

  // ------------------------------------------------------------------ state
  let t = 0;
  let visibleAmount = 0; // 0..1 fade in/out
  let targetVisible = 0;
  let charge = 0;
  let targetCharge = 0;
  let spin = 0; // extra spin from casting
  let burstT = -1;
  let flash = 0;
  let circleColor = color.clone();
  let circleAccent = accent.clone();

  const analysisState = { active: false, element: 'arcane', power: 1 };

  // Re-inscribe the existing circles only when their displayed palette really
  // changes. Analysis can be updated on every keystroke while the hue stays put.
  function paletteChanged(previousColor, previousAccent) {
    if (circleColor.getHex() === previousColor && circleAccent.getHex() === previousAccent) return false;
    beginHeroScan();
    beginSideScan();
    return true;
  }

  function paintCirclePalette() {
    glowMat.color.copy(circleColor);
    outerMat.color.copy(circleColor);
    midMat.color.copy(circleAccent);
    innerMat.color.copy(circleColor);
    shardMat.color.copy(circleAccent);
    pMat.color.copy(circleAccent);
    for (const m of glyphMats) m.color.copy(circleAccent);
  }

  function setAnalysis(analysis) {
    /*
     * How many tier rings this spell earns. The analysis carries the spell tier
     * when a real ability is being readied; a free-form chant has none and keeps
     * the single calm disc it has always had.
     */
    const tierIndex = TIER_ORDER.indexOf(analysis.tier);
    tierTarget = tierIndex >= 0 ? (tierIndex + 1) / TIER_ORDER.length : 0;
    /*
     * The cloud follows the tier on a steeper curve than the tier rings.
     *
     * A basic spell should still feel like *one* circle. Two-thirds of the
     * satellites are held back until master, so the count jumps visibly at the
     * tier where the game starts calling something a great work. Chant tiers
     * resolve through the same table the cast time uses, so a Fireball that
     * climbed to Cataclysm gets a master's cloud.
     */
    const LADDER = ['basic', 'intermediate', 'advanced', 'master', 'ultimate', 'transformation', 'ancient'];
    /*
     * Below `advanced` the cloud does not exist at all.
     *
     * The first pass scaled the count from zero with the tier, which still lit
     * four satellites on a basic fireball — a spell that is thrown, not cast, and
     * whose whole visual is a small circle closing on the hand. The cloud starts
     * where the *ritual* starts, which is the same rung the cast time's
     * `isMajorCast` and the floor circles use: advanced.
     */
    /*
     * Advanced is the first rung with a cloud.
     *
     * The index matters: `advanced` sits at 2, so the guard is `rank >= 2`, not
     * `rank >= 3`. That off-by-one is exactly the kind of thing a picture hides —
     * a single frame at the wrong tier looks entirely plausible — so the tier
     * table is asserted in the test suite as well.
     */
    const rank = LADDER.indexOf(String(analysis.tier || '').toLowerCase());
    satelliteTarget = rank < LADDER.indexOf('advanced') ? 0 : (rank + 1) / LADDER.length;
    if (CHANTRY[analysis.tier] !== undefined) {
      satelliteTarget = CHANTRY[analysis.tier] < 0.43 ? 0 : CHANTRY[analysis.tier];
    }
    /*
     * The size ladder. Tree tiers map straight onto the ladder; chant tiers
     * ("Worldbreaker") borrow the satellite values as their stand-in rank —
     * 0.86 is the top of that table, 0.57 the master rung — so a chanted
     * ultimate draws a grown circle too, exactly like a bound one.
     */
    const chantVal = CHANTRY[analysis.tier];
    const sizeRank =
      rank >= 0
        ? rank
        : chantVal !== undefined
          ? chantVal >= 0.8
            ? 4
            : chantVal >= 0.5
              ? 3
              : -1
          : -1;
    tierScaleTarget =
      sizeRank >= 6 ? 1.42 : sizeRank === 5 ? 1.32 : sizeRank === 4 ? 1.24 : sizeRank === 3 ? 1.1 : 1;
    const el = analysis.element || 'arcane';
    const palette = CIRCLE_COLORS[el] || CIRCLE_COLORS.arcane;
    /*
     * The volley owns the palette while it lives.
     *
     * Firing a chant clears the composer, and that clear lands here as an
     * empty rest analysis — arcane, no words — in the same tick the spell
     * leaves the wand. With no volley that is exactly right: the circle rests
     * at its cosmetic colour. But a consecutive volley is still in the air
     * through that rest state — the hero circle is held alight for the length
     * of the window, and the sigils stand at its sides wearing this very
     * palette — and an empty analysis must not strip the colour off magic
     * that is still flying. A fireball that fires red and washes to violet
     * mid-stream reads as a bug, because it is one.
     *
     * So: a *rest* analysis (no words) that lands while the volley lives
     * leaves the palette alone. A real new chant — words, an element — always
     * wins, because the player has moved on to the next spell and the hold
     * lifts the moment a chant owns the circle again.
     */
    const volleyLives = volleyOpen || volleyHoldT > 0 || volleyFade > 0.001;
    const previousColor = circleColor.getHex();
    const previousAccent = circleAccent.getHex();
    if (!(!analysis.wordCount && volleyLives)) {
      // Only the arcane resting state takes the cosmetic colour.
      circleColor.set(el === 'arcane' ? arcaneBase : palette.base);
      circleAccent.set(palette.accent);
    }
    const changed = paletteChanged(previousColor, previousAccent);
    if (!changed && analysis.wordCount && !analysisState.active && visibleAmount < 0.25) beginHeroScan();
    analysisState.active = !!analysis.wordCount;
    analysisState.element = analysis.element;
    analysisState.power = analysis.power;
    targetCharge = analysis.charge;
    targetVisible = analysis.wordCount ? 1 : 0;
    paintCirclePalette();
  }

  /** Called when a spell is released — the circle flares and sweeps forward. */
  function burst(power = 1) {
    if (!analysisState.active && visibleAmount < 0.25) beginHeroScan();
    burstT = 0;
    flash = Math.min(1, 0.45 + power * 0.08);
    spin += 2.2 + power * 0.45;
    targetVisible = 0;
    targetCharge = 0;
    // The cloud flares out with the cast rather than snapping off.
    satelliteTarget = Math.min(1, satelliteTarget + 0.25);
    analysisState.active = false;
    // Keep the glyph visible during the burst sweep.
    visibleAmount = 1;
  }

  function update(dt, time) {
    t += dt;

    // Frame-rate independent exponential easing (so the circle appears in about
    // a quarter of a second regardless of the frame rate).
    const approach = (current, target, rate) =>
      target + (current - target) * Math.exp(-rate * dt);

    /*
     * The consecutive hold: the main circle stays *active* for the whole of
     * the fire time. The release burst's forward sweep is cancelled
     * while the hold counts (a held circle that jumps a metre and a half away
     * and snaps back reads as a glitch), and for as long as no new chant owns
     * the circle, its visibility and charge rest at a floor instead of fading
     * to nothing after the release flare. When the window is up, the floor is
     * lifted and the circle fades on its own.
     */
    if (volleyHoldT > 0) {
      burstT = -1;
      volleyHoldT -= dt;
      if (!analysisState.active) {
        targetVisible = Math.max(targetVisible, 0.62);
        targetCharge = Math.max(targetCharge, 0.3);
      }
      if (volleyHoldT <= 0 && !analysisState.active) {
        targetVisible = 0;
        targetCharge = 0;
        volleyHoldT = -1;
      }
    }

    visibleAmount = approach(visibleAmount, targetVisible, 14);
    charge = approach(charge, targetCharge, 9);
    // Snap tiny residuals so the fade actually completes.
    if (Math.abs(targetVisible - visibleAmount) < 0.002) visibleAmount = targetVisible;
    if (Math.abs(targetCharge - charge) < 0.002) charge = targetCharge;
    flash = Math.max(0, flash - dt * 2.6);

    const appear = Math.max(visibleAmount, flash);
    if (appear > 0.001 || targetVisible > 0) heroScanTime = Math.min(CIRCLE_SCAN_DURATION, heroScanTime + dt);
    const formation = heroScanTime / CIRCLE_SCAN_DURATION;
    heroScan.set(formation, appear, circleColor);

    // Sizing: charge expands the glyph and pulls it closer to the eye.
    /*
     * The rig is smaller than it was.
     *
     * Adding a cloud of satellites around the hero disc did not add to the
     * circle, it multiplied what is on screen — the outermost satellite turns a
     * 0.92-radius disc into a two-metre wall of light across the middle of the
     * frame. The hero disc shrinks and the cloud is pulled in with it, so the
     * whole rig subtends roughly what it used to while having far more going on
     * inside.
     */
    tierScale += (tierScaleTarget - tierScale) * Math.min(1, dt * 4);
    const radius = (0.62 + charge * 0.42) * tierScale;
    group.scale.setScalar(radius);

    // Position: settle in front of the camera, drifting gently + recoil on cast.
    let burstOffset = 0;
    if (burstT >= 0) {
      burstT += dt;
      const k = Math.min(1, burstT / 0.45);
      burstOffset = -1.9 * k; // push forward (away from the eye)
      if (k >= 1) burstT = -1;
    }
    const bob = Math.sin(t * 1.7) * 0.012 + Math.sin(t * 2.9) * 0.006;
    group.position.set(
      Math.sin(t * 0.9) * 0.01,
      -0.1 + bob - charge * 0.03,
      -1.35 - charge * 0.1 + burstOffset,
    );

    // The group is parented to the camera, so it already faces the viewer.
    group.rotation.set(0, 0, Math.sin(t * 0.5) * 0.04);

    const breathe = 0.82 + Math.sin(t * 2.2) * 0.07 + charge * 0.45;

    // Rotations
    outerDisc.rotation.z += formation >= 1 ? dt * (0.28 + charge * 1.5) + spin * dt : 0;
    midDisc.rotation.z -= formation >= 1 ? dt * (0.55 + charge * 2.2) + spin * dt * 1.4 : 0;
    innerDisc.rotation.z += formation >= 1 ? dt * (0.9 + charge * 3.0) : 0;
    spin *= Math.max(0, 1 - dt * 2.4);

    // Opacities
    const baseOpacity = Math.min(1, appear);
    /*
     * Ease the tier level toward its target and hand each tier ring its share.
     *
     * `tierLevel` is 0..1 across the whole tier ladder, so at 'master' two of the
     * three extra rings are lit and the third is just beginning — the sigil
     * visibly gains a ring per tier rather than switching shape at one threshold.
     */
    tierLevel = approach(tierLevel, tierTarget, 7);
    tierRings.forEach((ring, i) => {
      // Ring i is fully lit once the level passes (i + 1) / 4.
      const lit = Math.max(0, Math.min(1, (tierLevel * 3) - i));
      ring.mat.opacity = ring.base * lit * baseOpacity;
      ring.disc.visible = lit > 0.01;
      ring.disc.rotation.z += formation >= 1 ? dt * ring.dir * (0.22 + i * 0.16 + charge * 0.6) + spin * dt * 0.5 : 0;
      ring.disc.scale.setScalar(0.94 + lit * 0.06);
    });

    glowMat.opacity = baseOpacity * formation * (0.4 + charge * 0.3 + flash * 0.35) * breathe;
    outerMat.opacity = baseOpacity * (0.92 + charge * 0.08);
    midMat.opacity = baseOpacity * (0.8 + charge * 0.2);
    innerMat.opacity = baseOpacity * (0.85 + charge * 0.15);
    shardMat.opacity = baseOpacity * formation * 0.9;
    pMat.opacity = baseOpacity * formation * (0.7 + charge * 0.5);
    glyphMats.forEach((m, i) => {
      m.opacity = baseOpacity * (0.5 + charge * 0.4) * (0.7 + Math.sin(t * 3 + i * 1.7) * 0.3);
    });

    /*
     * The satellite cloud.
     *
     * Each disc turns at its own rate, orbits slowly around its seat, and fades by
     * its *rank* in the list: `satelliteLevel` of 0.5 lights the first half. That
     * makes the cloud grow from the inside out as the tier rises, rather than
     * every disc appearing at once at full strength.
     *
     * The orbit is small — a fraction of the seat radius — because the point is
     * that the cloud is *alive*, not that the circles wander. Big orbits read as
     * a loading spinner.
     */
    satelliteLevel = approach(satelliteLevel, satelliteTarget, 5);
    satellites.forEach((sat, i) => {
      const rank = (i + 1) / satellites.length;
      // How much this one is owed, given how much of the cloud is present.
      const lit = Math.max(0, Math.min(1, (satelliteLevel - (rank - 0.28)) / 0.3));
      // The front satellites only show for the highest tiers; the behind ones
      // carry the shape of the cloud at every tier that has one at all.
      const appear = lit * Math.max(visibleAmount, flash) * (sat.kind === 'front' ? 0.85 : 1);
      sat.mat.opacity = sat.baseOpacity * appear;
      sat.mesh.visible = appear > 0.004;
      if (!sat.mesh.visible) return;

      // Turn, and drift around the seat.
      sat.mesh.rotation.z += dt * sat.spin * (0.6 + charge * 1.4) + spin * dt * 0.22;
      const drift = 0.055 + charge * 0.05;
      const wob = t * (0.13 + i * 0.011) + sat.phase;
      sat.mesh.position.x = sat.homeX + Math.cos(wob) * sat.seatR * drift;
      sat.mesh.position.y = sat.homeY + Math.sin(wob * 0.8) * sat.seatR * drift;
      /*
       * *This* is the depth cue.
       *
       * A disc further from the eye is scaled up so it subtends the same angle it
       * would at the hero plane — but its parallax against the hero circle then
       * differs as the head moves, and its edges cross the hero's at a different
       * rate. Combined with the fixed z offsets, the cloud reads as occupying
       * space rather than being painted on.
       */
      const depthScale = 1 + Math.abs(sat.z) * 0.5;
      sat.mesh.scale.setScalar(depthScale * (0.94 + appear * 0.06));
    });

    // Glow scale pulses.
    glow.scale.setScalar(0.9 + Math.sin(t * 2.4) * 0.06 + charge * 0.5 + flash * 0.8);

    // Shards orbit
    const shardRadius = 0.44 + charge * 0.16;
    shards.forEach((s, i) => {
      const a = t * (0.9 + i * 0.05) + (i / shardCount) * Math.PI * 2;
      s.position.set(Math.cos(a) * shardRadius, Math.sin(a) * shardRadius, 0.03 + Math.sin(a * 3) * 0.02);
      const pulse = 0.055 + Math.sin(t * 5 + i * 1.7) * 0.016 + charge * 0.03;
      s.scale.setScalar(pulse);
    });

    // Particles: orbit + jitter outward with charge
    const pos = pGeo.attributes.position;
    for (let i = 0; i < particleCount; i++) {
      const s = pSeed[i];
      const a = s.angle + t * s.speed * (0.25 + charge * 1.1);
      const r = s.radius + Math.sin(t * 2.1 + s.wobble) * 0.035 + charge * 0.08;
      pos.setXYZ(
        i,
        Math.cos(a) * r,
        Math.sin(a) * r * 0.98 + s.y,
        Math.sin(t * 3 + s.wobble) * 0.03,
      );
    }
    pos.needsUpdate = true;

    // Floating glyphs
    glyphs.forEach((sprite, i) => {
      const a = -t * (0.45 + i * 0.06) + (i / glyphs.length) * Math.PI * 2;
      const r = 0.58 + Math.sin(t * 1.3 + i) * 0.03 + charge * 0.1;
      sprite.position.set(Math.cos(a) * r, Math.sin(a) * r, 0.06);
      sprite.scale.setScalar(0.075 + charge * 0.03 + Math.sin(t * 4 + i * 2) * 0.008);
    });

    /*
     * The word's golden halo, breathing while "consecutive" is in the chant.
     */
    haloFade = approach(haloFade, consecutiveGlowOn ? 1 : 0, 9);
    if (haloFade > 0.002) {
      halo.visible = true;
      haloMat.opacity = haloFade * Math.max(appear, 0.3) * (0.3 + 0.12 * Math.sin(t * 4.2));
      halo.scale.setScalar(1 + 0.05 * Math.sin(t * 2.6) + haloFade * 0.06);
    } else if (halo.visible) {
      halo.visible = false;
      haloMat.opacity = 0;
    }

    /*
     * The consecutive sigils: the hero circle at a third of the size, on their
     * own clock, on their own fade. They live and die independently of the hero
     * — the hero flares and is *held* through the stream, while the sigils
     * stand at its sides for the whole volley, and each shot leaves through a
     * kick of gold. Every layer turns the way its hero counterpart does: core
     * pulsing, discs counter-turning, the shard constellation orbiting, the
     * particle halo swirling.
     */
    if (volleyOpen || volleyFade > 0.001) {
      volleyTime += dt;
      sideScanTime = Math.min(CIRCLE_SCAN_DURATION, sideScanTime + dt);
      if (volleyOpen && volleyWindowLeft > 0) {
        volleyWindowLeft -= dt;
        if (volleyWindowLeft <= 0) volleyOpen = false;
      }
      volleyFade = approach(volleyFade, volleyOpen ? 1 : 0, 11);
      if (!volleyOpen && volleyFade < 0.004) {
        volleyFade = 0;
        for (const sc of sideCircles) {
          sc.g.visible = false;
          sc.scan.set(0, 0, circleColor);
          sc.sigCoreMat.opacity = 0;
          sc.sigOuterMat.opacity = 0;
          sc.sigMidMat.opacity = 0;
          sc.sigInnerMat.opacity = 0;
          sc.sigShardMat.opacity = 0;
          sc.sigPMat.opacity = 0;
        }
      } else {
        for (const sc of sideCircles) {
          sc.g.visible = true;
          sc.scan.set(sideScanTime / CIRCLE_SCAN_DURATION, volleyFade, circleColor);
          // The main circle's base colour, and nothing else: one hue, live.
          sc.sigCoreMat.color.copy(circleColor);
          sc.sigOuterMat.color.copy(circleColor);
          sc.sigMidMat.color.copy(circleColor);
          sc.sigInnerMat.color.copy(circleColor);
          sc.sigShardMat.color.copy(circleColor);
          sc.sigPMat.color.copy(circleColor);
          sc.kick = Math.max(0, sc.kick - dt * 3.4);
          const dirn = sc.side < 0 ? 1 : -1;
          const pulse = 0.72 + 0.28 * Math.sin(volleyTime * 3.2 + (sc.side < 0 ? 0 : Math.PI));
          sc.g.scale.setScalar(SIGIL_SCALE * (1 + Math.sin(volleyTime * 2.1 + sc.side) * 0.04 + sc.kick * 0.17));

          // The discs turn the way the hero's do — and faster, at this size.
          sc.sigOuter.rotation.z += sideScanTime >= CIRCLE_SCAN_DURATION ? dt * 0.5 * dirn : 0;
          sc.sigMid.rotation.z -= sideScanTime >= CIRCLE_SCAN_DURATION ? dt * 0.9 * dirn : 0;
          sc.sigInner.rotation.z += sideScanTime >= CIRCLE_SCAN_DURATION ? dt * 1.4 * dirn : 0;

          sc.sigCoreMat.opacity = (0.34 + 0.2 * pulse + sc.kick * 0.6) * volleyFade * (sideScanTime / CIRCLE_SCAN_DURATION);
          sc.sigCore.scale.setScalar(0.9 + Math.sin(volleyTime * 2.4 + sc.side) * 0.06 + sc.kick * 0.5);
          sc.sigOuterMat.opacity = (0.85 * pulse + sc.kick * 0.15) * volleyFade;
          sc.sigMidMat.opacity = (0.7 * pulse + sc.kick * 0.3) * volleyFade;
          sc.sigInnerMat.opacity = (0.8 * pulse + sc.kick * 0.25) * volleyFade;

          // The shard constellation, orbiting.
          sc.sigShardMat.opacity = 0.85 * volleyFade;
          const shardRadius = 0.44 + sc.kick * 0.1;
          sc.sigShards.forEach((sp, i) => {
            const a = volleyTime * (0.9 + i * 0.06) * dirn + (i / sc.sigShards.length) * Math.PI * 2;
            sp.position.set(
              Math.cos(a) * shardRadius,
              Math.sin(a) * shardRadius,
              0.02 + Math.sin(a * 3) * 0.02,
            );
            sp.scale.setScalar(0.055 + Math.sin(volleyTime * 5 + i * 1.7) * 0.016 + sc.kick * 0.05);
          });

          // The particle halo, swirling outward with each kick.
          for (let i = 0; i < sc.sigPSeed.length; i++) {
            const sd = sc.sigPSeed[i];
            const a = sd.angle + volleyTime * sd.speed * 0.5;
            const r = sd.radius + Math.sin(volleyTime * 2.1 + sd.wobble) * 0.035 + sc.kick * 0.06;
            sc.sigPPos[i * 3] = Math.cos(a) * r;
            sc.sigPPos[i * 3 + 1] = Math.sin(a) * r * 0.98 + sd.y;
            sc.sigPPos[i * 3 + 2] = Math.sin(volleyTime * 3 + sd.wobble) * 0.03;
          }
          sc.sigPGeo.attributes.position.needsUpdate = true;
          sc.sigPMat.opacity = (0.6 + 0.3 * pulse) * volleyFade;
        }
      }
    }

    /*
     * The cast pose, applied last so it wins over the resting animation.
     *
     * A cast is the circle doing something a resting circle never does: closing
     * in, accelerating its spin, and trembling at the end. Applying it after the
     * breathing rather than instead of it keeps the circle alive underneath.
     */
    if (castPoseState) {
      const p = castPoseState;
      group.scale.setScalar(p.scale);
      group.rotation.z += t * p.spin * 0.02;
      if (p.shake > 0) {
        // Deterministic jitter: the same cast looks the same on every machine,
        // which matters more than true randomness for something this brief.
        group.position.x = Math.sin(t * 71) * p.shake;
        group.position.y = -0.08 + Math.cos(t * 83) * p.shake;
      }
    } else {
      group.scale.setScalar(1);
      group.position.x = 0;
      group.position.y = -0.08;
    }

    // Gentle light from the circle onto the world.
    return {
      lightIntensity: appear * (1.2 + charge * 3.8 + (castPoseState ? castPoseState.glow * 3.4 : 0)),
      color: circleColor,
      accent: circleAccent,
    };
  }

  /*
   * A cast in progress reshapes the circle.
   *
   * Held here rather than composed in the update loop because the circle already
   * owns its own animation clock: a pose that came from outside would fight the
   * breathing and the glyph orbits. `setCastPose(null)` hands it back to rest,
   * which is what a completed or broken cast does.
   */
  let castPoseState = null;

  /*
   * The consecutive sigils' public face.
   *
   * `openVolley` snaps them in beside the hero circle the moment the word is
   * spoken; `volleyWindow(seconds)` is called when the spell fires, so they
   * stream for the length of the volley and fold away on their own;
   * `closeVolley` withdraws them at once (a broken cast, a death, a menu).
   * `volleyMuzzle(side)` is where a bolt leaves from — the sigil's own place
   * in the world, which is why the shots fly *out of the picture* rather than
   * out of the mage's hand.
   */
  function openVolley() {
    if (!volleyOpen && volleyFade < 0.25) beginSideScan();
    volleyOpen = true;
    volleyWindowLeft = -1;
    for (const sc of sideCircles) sc.kick = 0;
  }

  function closeVolley() {
    volleyOpen = false;
    volleyWindowLeft = -1;
    // The hold is lifted with the promise: the main circle fades on its own
    // unless a fresh chant already owns it.
    volleyHoldT = -1;
    if (!analysisState.active) {
      targetVisible = 0;
      targetCharge = 0;
    }
  }

  function volleyWindow(seconds) {
    volleyOpen = true;
    volleyWindowLeft = Math.max(0.2, Number(seconds) || 0);
    // The main circle stays active for the whole fire time, not just the flare.
    volleyHoldT = volleyWindowLeft;
  }

  function volleyKick(side) {
    const sc = sideCircles.find((c) => c.side === side) || sideCircles[0];
    sc.kick = 1;
  }

  const _muzzle = new THREE.Vector3();
  function volleyMuzzle(side) {
    const sc = sideCircles.find((c) => c.side === side) || sideCircles[0];
    sc.g.updateWorldMatrix(true, false);
    _muzzle.set(0, 0, 0.06);
    sc.g.localToWorld(_muzzle);
    return _muzzle.clone();
  }

  // Always billboarded: keep it in front of the camera.
  const api = {
    group,
    update,
    setAnalysis,
    burst,
    openVolley,
    closeVolley,
    volleyWindow,
    volleyKick,
    volleyMuzzle,
    setConsecutiveGlow,

    /**
     * Shape the circle for a cast that is building.
     *
     * @param {{ scale: number, glow: number, spin: number, shake: number } | null} pose
     */
    setCastPose(pose) {
      castPoseState = pose || null;
    },

    /**
     * Set the colour the circle rests at when nothing is being chanted.
     *
     * Cosmetic only: it is replaced the moment a chant names a real element.
     */
    setRestingAccent(hex) {
      if (typeof hex !== 'number') return;
      arcaneBase = hex;
      if (analysisState.element === 'arcane' || !analysisState.active) {
        const previousColor = circleColor.getHex();
        const previousAccent = circleAccent.getHex();
        circleColor.setHex(arcaneBase);
        paletteChanged(previousColor, previousAccent);
        paintCirclePalette();
      }
    },
    state: analysisState,
    get charge() {
      return charge;
    },
    get visible() {
      return visibleAmount;
    },
    get color() {
      return circleColor;
    },
  };

  // reset() convenience
  api.reset = () => {
    setAnalysis({
      element: 'arcane',
      elementInfo: ELEMENT_INFO.arcane,
      wordCount: 0,
      charge: 0,
      power: 1,
    });
    targetVisible = 0;
    visibleAmount = 0;
    heroScanTime = 0;
    heroScan.set(0, 0, circleColor);
    sideScanTime = 0;
    satelliteTarget = 0;
    satelliteLevel = 0;
    for (const sat of satellites) {
      sat.mesh.visible = false;
      sat.mat.opacity = 0;
    }
  };

  return api;
}
