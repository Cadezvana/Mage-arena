/**
 * MAGE ARENA — the caster's wand.
 *
 * A small first-person wand parented to the camera so it swings with the view.
 * It idles with a gentle breath, bobs when walking, lifts while a chant is being
 * composed, kicks on cast, and its crystal takes the colour of the live element.
 *
 * The model is built along +Y (grip at the origin, crystal at the tip) and the
 * whole group is rotated so the shaft leans in from the lower right of the
 * screen, pointing forward.
 */
import * as THREE from 'three';
import { castGesture } from './cast-feedback.js';
import { buildHand } from './hand.js';

// Camera-space placement. The model is built at ~0.33m tall and then scaled
// down, so it reads as a wand held at arm's length rather than a staff.
const WAND_SCALE = 0.72;
// The hand enters from below and right of the frame: at rest the wrist sits
// mostly off-screen and only the wand and the top of the grip are visible.
const REST_POS = new THREE.Vector3(0.34, -0.36, -0.4);
/*
 * Aiming moves the wand *left and up* to point at the crosshair. It also used
 * to pull it forward, toward the camera — which is why the hand swelled to fill
 * the screen at exactly the moment the player was reading their own chant. The
 * aim pose now pushes further away instead, so raising the wand tilts it without
 * enlarging the grip.
 */
const AIM_POS = new THREE.Vector3(0.2, -0.26, -0.52);
// Lean the shaft steeply up and inwards, tilting the tip toward the crosshair.
const REST_ROT = new THREE.Euler(-0.18, 0.2, 0.72);
const AIM_ROT = new THREE.Euler(-0.05, 0.06, 0.34);

const SHAFT_LEN = 0.3;

export function createWand(camera) {
  const root = new THREE.Group();
  root.position.copy(REST_POS);
  root.rotation.copy(REST_ROT);
  root.scale.setScalar(WAND_SCALE);
  camera.add(root);

  // ---------------------------------------------------------------- handle
  // Lathe profile: a slightly waisted grip that tapers toward the tip.
  const profile = [];
  const segs = 14;
  for (let i = 0; i <= segs; i += 1) {
    const t = i / segs;
    const r = 0.0055 + 0.0035 * Math.sin(t * Math.PI * 1.05) + 0.0018 * (1 - t) ** 3;
    profile.push(new THREE.Vector2(r, t * SHAFT_LEN));
  }
  const wood = new THREE.MeshStandardMaterial({ color: 0x5b3a26, roughness: 0.68, metalness: 0.04 });
  const shaft = new THREE.Mesh(new THREE.LatheGeometry(profile, 12), wood);
  root.add(shaft);

  // The hand that holds it, parented to the shaft so it inherits every sway.
  // `forearm` runs down past the grip and off the bottom of the screen, which
  // is what sells the hand as coming from outside the frame rather than
  // floating in it.
  /*
   * The hand is scaled *up* relative to the wand, not with it.
   *
   * At 1:1 the hand sat at the bottom of the frame as a small blob and the wand
   * looked enormous — a twig held by a doll. A real hand at this distance
   * occupies much more of the lower-right corner, so it is grown by a fifth and
   * moved slightly further out and down, where the frame cuts it naturally.
   */
  /*
   * 1.28, not 1. Scale matters more than detail here: at 1:1 the hand read as a
   * doll's mitten at the edge of the frame, and at 1.5 — while it looked
   * convincing at rest — it filled the middle of the screen once the wand
   * raised to aim during a chant, which is exactly when the player needs to see
   * the words, not a knuckle.
   */
  const hand = buildHand();
  hand.position.set(0.005, 0.024, 0.014);
  hand.rotation.set(0.05, 0.12, -0.1);
  hand.scale.setScalar(1.28);
  root.add(hand);

  // Leather grip band at the base.
  const leather = new THREE.MeshStandardMaterial({ color: 0x2e1d14, roughness: 0.95 });
  const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.0078, 0.0074, 0.075, 12), leather);
  grip.position.y = 0.045;
  root.add(grip);

  const brass = new THREE.MeshStandardMaterial({
    color: 0xc9a86a,
    roughness: 0.28,
    metalness: 0.9,
  });

  // Two narrow brass ferrules.
  for (const y of [0.088, 0.004]) {
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.0082, 0.0014, 6, 16), brass);
    band.rotation.x = Math.PI / 2;
    band.position.y = y;
    root.add(band);
  }

  // ---------------------------------------------------------------- crown
  // A brass collar at the head, plus three short prongs cradling the crystal.
  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.0092, 0.0078, 0.016, 12), brass);
  collar.position.y = SHAFT_LEN - 0.004;
  root.add(collar);

  const TIP_Y = SHAFT_LEN + 0.026;
  for (let i = 0; i < 3; i += 1) {
    const a = (i / 3) * Math.PI * 2 + Math.PI / 6;
    const prong = new THREE.Mesh(new THREE.CylinderGeometry(0.0022, 0.0032, 0.034, 6), brass);
    prong.position.set(Math.cos(a) * 0.0075, SHAFT_LEN + 0.016, Math.sin(a) * 0.0075);
    // Splay outward from the collar.
    prong.rotation.z = -Math.cos(a) * 0.3;
    prong.rotation.x = Math.sin(a) * 0.3;
    root.add(prong);
  }

  // --------------------------------------------------------------- crystal
  // Small, faceted, and emissive. Kept physically tiny so it never blooms into
  // a white blob up close.
  const neutral = new THREE.Color(0xbfefff);
  const crystalMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: neutral.clone(),
    emissiveIntensity: 0.7,
    roughness: 0.08,
    metalness: 0.0,
    transparent: true,
    opacity: 0.92,
  });
  const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.0135, 0), crystalMat);
  crystal.position.y = TIP_Y;
  crystal.scale.set(1, 1.55, 1);
  root.add(crystal);

  // A small additive sprite for the glow — a sprite reads far better than a
  // sphere, and never eats the whole frame.
  const glowTex = (() => {
    const size = 64;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.35, 'rgba(255,255,255,0.42)');
    g.addColorStop(0.75, 'rgba(255,255,255,0.07)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  })();

  const glow = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: glowTex,
      color: neutral.clone(),
      transparent: true,
      opacity: 0.36,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      depthTest: false,
    }),
  );
  glow.position.y = TIP_Y;
  glow.scale.setScalar(0.055);
  root.add(glow);

  // A close, weak light so the wand tints its own surroundings.
  const light = new THREE.PointLight(0x9fe8ff, 0.4, 1.5, 2);
  light.position.y = TIP_Y;
  root.add(light);

  // ----------------------------------------------------------------- state
  let t = 0;
  let raise = 0;
  let kick = 0;
  let bob = 0;
  let charge = 0;
  let gesture = null;
  const tint = neutral.clone();
  const targetTint = neutral.clone();
  let glowStrength = 1;
  const white = new THREE.Color(0xffffff);

  return {
    group: root,

    /**
     * Repaint the wand from a resolved cosmetic look.
     *
     * Wood and grip only. The brass ferrules and the crystal are the wand's
     * construction, and the crystal already takes the colour of whatever is
     * being channelled, so neither belongs to the cosmetic.
     */
    applyLook(look) {
      if (!look) return;
      if (typeof look.wood === 'number') wood.color.setHex(look.wood);
      if (typeof look.binding === 'number') leather.color.setHex(look.binding);
    },

    /** elementInfo from magic.js, or null for the neutral arcane look. */
    setElement(info) {
      targetTint.set(info ? info.css : '#bfefff');
      glowStrength = info && info.name !== 'Arcane' ? 1.35 : 1.0;
    },

    /** Recoil pulse (0..1). */
    kick(strength = 1, delivery = 'bolt', element = 'arcane') {
      kick = Math.min(1, Math.max(kick, strength));
      gesture = { elapsed: 0, duration: 0.3 + Math.min(1, Math.max(0, strength)) * 0.18, strength, delivery, element };
    },

    update(dt, { moving = 0, speed = 0, typing = false, charging = 0 } = {}) {
      t += dt;

      const wantRaise = typing ? 1 : 0;
      raise += (wantRaise - raise) * Math.min(1, dt * 8);
      kick = Math.max(0, kick - dt * 4.2);
      bob += ((moving ? Math.min(1, speed / 6) : 0) - bob) * Math.min(1, dt * 6);
      charge += (charging - charge) * Math.min(1, dt * 5);

      if (gesture) { gesture.elapsed += dt; if (gesture.elapsed >= gesture.duration) gesture = null; }
      const pose = gesture ? castGesture(gesture.delivery, gesture.element, gesture.elapsed / gesture.duration, gesture.strength) : { x: 0, y: 0, z: 0, pitch: 0, yaw: 0, roll: 0 };
      const breath = Math.sin(t * 1.6) * 0.0035;
      const walkY = Math.sin(t * 9) * 0.008 * bob;
      const walkRoll = Math.sin(t * 9 + 1.1) * 0.03 * bob;
      const breathRot = Math.sin(t * 1.6 + 0.7) * 0.014;

      root.position.set(
        THREE.MathUtils.lerp(REST_POS.x, AIM_POS.x, raise) + breath * 0.5 + pose.x,
        THREE.MathUtils.lerp(REST_POS.y, AIM_POS.y, raise) + breath + walkY + pose.y,
        THREE.MathUtils.lerp(REST_POS.z, AIM_POS.z, raise) - kick * 0.045 + pose.z,
      );

      root.rotation.set(
        THREE.MathUtils.lerp(REST_ROT.x, AIM_ROT.x, raise) + breathRot + kick * 0.3 + pose.pitch,
        THREE.MathUtils.lerp(REST_ROT.y, AIM_ROT.y, raise) + Math.sin(t * 1.05) * 0.03 + pose.yaw,
        THREE.MathUtils.lerp(REST_ROT.z, AIM_ROT.z, raise) + walkRoll - kick * 0.12 + pose.roll,
      );

      // Element tint eases in so switching element doesn't snap.
      tint.lerp(targetTint, Math.min(1, dt * 6));
      const pulse = 1 + Math.sin(t * 2.9) * 0.12 + charge * 0.55;

      crystalMat.emissive.copy(tint);
      crystalMat.emissiveIntensity = (0.55 + charge * 1.1) * glowStrength;
      crystalMat.color.copy(tint).lerp(white, 0.55);

      glow.material.color.copy(tint);
      glow.material.opacity = Math.min(0.8, (0.3 + charge * 0.38) * glowStrength) * pulse;
      glow.scale.setScalar(0.05 * pulse + kick * 0.02 + charge * 0.015);

      light.color.copy(tint);
      light.intensity = (0.4 + charge * 1.1) * glowStrength;
      light.distance = 1.4 + charge * 0.8;
    },
  };
}
