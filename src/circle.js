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

const RUNES = 'ᚠᚢᚦᚨᚱᚲᚷᚹᚺᚾᛁᛃᛈᛉᛊᛏᛒᛖᛗᛚᛜᛞᛟ';

/**
 * Tiers, plainest first.
 *
 * The caster's circle grows a ring for each step up this list, so the shape of
 * the sigil itself tells you what tier is loaded without reading a label.
 */
export const TIER_ORDER = ['basic', 'intermediate', 'advanced', 'master', 'ultimate', 'transformation'];

function runeDiscTexture(colorCss, { runeCount = 28, inner = false } = {}) {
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

  // Outer double band.
  ctx.lineWidth = size * 0.016;
  ctx.beginPath();
  ctx.arc(0, 0, R, 0, Math.PI * 2);
  ctx.stroke();
  ctx.lineWidth = size * 0.006;
  ctx.beginPath();
  ctx.arc(0, 0, R * 0.93, 0, Math.PI * 2);
  ctx.stroke();
  ctx.lineWidth = size * 0.009;
  ctx.beginPath();
  ctx.arc(0, 0, R * 0.72, 0, Math.PI * 2);
  ctx.stroke();

  // Rune band.
  ctx.font = `${size * 0.062}px "Segoe UI Symbol", "Noto Sans Runic", serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (let i = 0; i < runeCount; i++) {
    ctx.save();
    ctx.rotate((i / runeCount) * Math.PI * 2);
    ctx.translate(0, -R * 0.825);
    ctx.globalAlpha = 0.75 + (i % 2) * 0.25;
    ctx.fillText(RUNES[i % RUNES.length], 0, 0);
    ctx.restore();
  }

  // Tick marks.
  ctx.lineWidth = size * 0.006;
  for (let i = 0; i < 72; i++) {
    ctx.save();
    ctx.rotate((i / 72) * Math.PI * 2);
    const len = i % 6 === 0 ? R * 0.05 : R * 0.025;
    ctx.beginPath();
    ctx.moveTo(0, -R * 0.95);
    ctx.lineTo(0, -R * 0.95 + len);
    ctx.stroke();
    ctx.restore();
  }

  // Inner geometries: nested polygons + star.
  ctx.lineWidth = size * 0.009;
  const poly = (n, r, rot = 0) => {
    ctx.beginPath();
    for (let i = 0; i < n; i++) {
      const a = rot + (i / n) * Math.PI * 2 - Math.PI / 2;
      const x = Math.cos(a) * r;
      const y = Math.sin(a) * r;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.stroke();
  };
  poly(7, R * 0.62, 0.2);
  poly(7, R * 0.62, 0.2 + Math.PI / 7);
  poly(3, R * 0.55, Math.PI / 2);
  poly(6, R * 0.34, 0);

  // Runic sigil in the centre.
  ctx.font = `${size * 0.2}px "Segoe UI Symbol", "Noto Sans Runic", serif`;
  ctx.globalAlpha = 0.9;
  ctx.fillText(RUNES[6], 0, size * 0.01);

  // Small arcs of "text" between bands.
  ctx.globalAlpha = 0.85;
  ctx.lineWidth = size * 0.004;
  for (let i = 0; i < 3; i++) {
    ctx.beginPath();
    ctx.arc(0, 0, R * 0.79, (i / 3) * Math.PI * 2, (i / 3) * Math.PI * 2 + 0.9);
    ctx.stroke();
  }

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
    const size = 1.42 + i * 0.34;
    const disc = new THREE.Mesh(new THREE.PlaneGeometry(size, size), mat);
    disc.position.z = -0.01 - i * 0.005;
    disc.rotation.z = i * 0.7;
    group.add(disc);
    tierRings.push({ disc, mat, dir: i % 2 === 0 ? 1 : -1, base: 0.5 - i * 0.12 });
  }
  // How many of them are visible right now, and how strongly.
  let tierLevel = 0; // 0..1, eased toward `tierTarget`
  let tierTarget = 0;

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

  function setAnalysis(analysis) {
    /*
     * How many tier rings this spell earns. The analysis carries the spell tier
     * when a real ability is being readied; a free-form chant has none and keeps
     * the single calm disc it has always had.
     */
    const tierIndex = TIER_ORDER.indexOf(analysis.tier);
    tierTarget = tierIndex >= 0 ? (tierIndex + 1) / TIER_ORDER.length : 0;
    const el = analysis.element || 'arcane';
    const palette = CIRCLE_COLORS[el] || CIRCLE_COLORS.arcane;
    // Only the arcane resting state takes the cosmetic colour.
    circleColor.set(el === 'arcane' ? arcaneBase : palette.base);
    circleAccent.set(palette.accent);
    analysisState.active = !!analysis.wordCount;
    analysisState.element = analysis.element;
    analysisState.power = analysis.power;
    targetCharge = analysis.charge;
    targetVisible = analysis.wordCount ? 1 : 0;
    glowMat.color.copy(circleColor);
    outerMat.color.copy(circleColor);
    midMat.color.copy(circleAccent);
    innerMat.color.copy(circleColor);
    shardMat.color.copy(circleAccent);
    pMat.color.copy(circleAccent);
    for (const m of glyphMats) m.color.copy(circleAccent);
  }

  /** Called when a spell is released — the circle flares and sweeps forward. */
  function burst(power = 1) {
    burstT = 0;
    flash = Math.min(1, 0.45 + power * 0.08);
    spin += 2.2 + power * 0.45;
    targetVisible = 0;
    targetCharge = 0;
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
    visibleAmount = approach(visibleAmount, targetVisible, 14);
    charge = approach(charge, targetCharge, 9);
    // Snap tiny residuals so the fade actually completes.
    if (Math.abs(targetVisible - visibleAmount) < 0.002) visibleAmount = targetVisible;
    if (Math.abs(targetCharge - charge) < 0.002) charge = targetCharge;
    flash = Math.max(0, flash - dt * 2.6);

    const appear = Math.max(visibleAmount, flash);

    // Sizing: charge expands the glyph and pulls it closer to the eye.
    const radius = 0.92 + charge * 0.7;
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
    outerDisc.rotation.z += dt * (0.28 + charge * 1.5) + spin * dt;
    midDisc.rotation.z -= dt * (0.55 + charge * 2.2) + spin * dt * 1.4;
    innerDisc.rotation.z += dt * (0.9 + charge * 3.0);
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
      ring.disc.rotation.z += dt * ring.dir * (0.22 + i * 0.16 + charge * 0.6) + spin * dt * 0.5;
      ring.disc.scale.setScalar(0.94 + lit * 0.06);
    });

    glowMat.opacity = baseOpacity * (0.4 + charge * 0.3 + flash * 0.35) * breathe;
    outerMat.opacity = baseOpacity * (0.92 + charge * 0.08);
    midMat.opacity = baseOpacity * (0.8 + charge * 0.2);
    innerMat.opacity = baseOpacity * (0.85 + charge * 0.15);
    shardMat.opacity = baseOpacity * 0.9;
    pMat.opacity = baseOpacity * (0.7 + charge * 0.5);
    glyphMats.forEach((m, i) => {
      m.opacity = baseOpacity * (0.5 + charge * 0.4) * (0.7 + Math.sin(t * 3 + i * 1.7) * 0.3);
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

  // Always billboarded: keep it in front of the camera.
  const api = {
    group,
    update,
    setAnalysis,
    burst,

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
        circleColor.setHex(arcaneBase);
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
  };

  return api;
}
