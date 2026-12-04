/**
 * MAGE ARENA — the mage's shield.
 *
 * Hold F and a magic circle closes in front of the caster, halving blows arriving from the forward half-plane while it is up. The circle is a real object in the world, not a
 * screen tint: it sits on the camera, spins, brightens as damage is turned
 * aside, and gutters out when the guard is broken.
 *
 * The damage maths lives here rather than in the HUD so it can be tested
 * without a browser.
 */
import * as THREE from 'three';

/** How much of an incoming hit the raised shield turns aside. */
export const SHIELD_REDUCTION = 0.5;
/** Mana spent per second while the guard is held. */
export const SHIELD_HOLD_MANA_PER_SECOND = 2;
/** Five mana is spent per ten damage actually turned aside. */
export const SHIELD_BLOCK_MANA_PER_TEN_DAMAGE = 5;

/** Mana cost for holding the guard and absorbing a measured amount of damage. */
export function shieldManaCost(dt, blockedDamage = 0) {
  const seconds = Math.max(0, Number(dt) || 0);
  const blocked = Math.max(0, Number(blockedDamage) || 0);
  return seconds * SHIELD_HOLD_MANA_PER_SECOND + blocked * SHIELD_BLOCK_MANA_PER_TEN_DAMAGE / 10;
}

/**
 * 1 when nothing is raised, 0.5 when the shield is up.
 *
 * Kept as a plain function so "blocks 50% of damage" is one testable fact in
 * one place rather than a float sprinkled through the damage path.
 */
export function damageMultiplier(shielded) {
  return shielded ? 1 - SHIELD_REDUCTION : 1;
}

/**
 * The visible guard: a rune ring with an inner sigil, hung on the camera.
 *
 * Deliberately built from the same vocabulary as the casting circle — rune
 * band, counter-rotating inner ring, soft bloom — so the shield reads as the
 * same magic being used defensively rather than a second, unrelated effect.
 */
export function createShield(camera) {
  const group = new THREE.Group();
  // Slightly closer than the casting circle and a little lower, so the two can
  // both be visible at once without fighting for the same space.
  group.position.set(0, -0.14, -1.05);
  group.visible = false;
  camera.add(group);

  const baseColor = new THREE.Color(0x6fd4ff);
  const accentColor = new THREE.Color(0xd9f6ff);

  const makeRing = (radius, thickness, color) => {
    const geo = new THREE.RingGeometry(radius - thickness, radius, 96);
    const mat = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.9,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    return new THREE.Mesh(geo, mat);
  };

  // Outer band.
  const outer = makeRing(0.62, 0.012, baseColor);
  group.add(outer);

  // Inner band.
  const inner = makeRing(0.47, 0.006, accentColor);
  group.add(inner);

  // Rune ticks around the rim: short radial dashes, the same idea as the ticks
  // on the casting circle.
  const ticks = new THREE.Group();
  const tickGeo = new THREE.PlaneGeometry(0.012, 0.075);
  const tickMat = new THREE.MeshBasicMaterial({
    color: accentColor,
    transparent: true,
    opacity: 0.7,
    side: THREE.DoubleSide,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    const tick = new THREE.Mesh(tickGeo, tickMat);
    tick.position.set(Math.cos(a) * 0.545, Math.sin(a) * 0.545, 0);
    tick.rotation.z = a - Math.PI / 2;
    ticks.add(tick);
  }
  group.add(ticks);

  // The hexagram at the heart of the guard.
  const hex = new THREE.Group();
  const hexMat = new THREE.LineBasicMaterial({
    color: baseColor,
    transparent: true,
    opacity: 0.85,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  for (const offset of [0, Math.PI / 3]) {
    const pts = [];
    for (let i = 0; i < 3; i++) {
      const a = offset + (i / 3) * Math.PI * 2;
      pts.push(new THREE.Vector3(Math.cos(a) * 0.3, Math.sin(a) * 0.3, 0));
    }
    pts.push(pts[0].clone());
    hex.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), hexMat));
  }
  group.add(hex);

  // A soft bloom behind the whole thing so it glows rather than looking drawn.
  const bloomCanvas = document.createElement('canvas');
  bloomCanvas.width = bloomCanvas.height = 128;
  const bctx = bloomCanvas.getContext('2d');
  const grad = bctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  grad.addColorStop(0, 'rgba(190, 240, 255, 0.55)');
  grad.addColorStop(0.45, 'rgba(110, 200, 255, 0.22)');
  grad.addColorStop(1, 'rgba(80, 180, 255, 0)');
  bctx.fillStyle = grad;
  bctx.fillRect(0, 0, 128, 128);
  const bloomTex = new THREE.CanvasTexture(bloomCanvas);
  const bloom = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: bloomTex,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      opacity: 0.8,
    }),
  );
  bloom.scale.set(1.9, 1.9, 1);
  group.add(bloom);

  // State.
  let raised = 0; // 0..1, eased toward the goal
  let goal = 0;
  let flash = 0; // spikes when a blow is turned aside
  let spin = 0;

  /**
   * @param {boolean} up
   * @param {number} dt
   */
  function update(up, dt) {
    goal = up ? 1 : 0;
    // A fast raise, a slower settle: the guard should feel like it snaps up.
    const rate = goal > raised ? 12 : 7;
    raised += (goal - raised) * Math.min(1, dt * rate);
    if (Math.abs(goal - raised) < 0.002) raised = goal;

    flash = Math.max(0, flash - dt * 3.2);
    spin += dt * (0.35 + raised * 0.5);

    group.visible = raised > 0.01;
    if (!group.visible) return { active: false, intensity: 0 };

    // Scale in from small and settle, so raising it reads as forming.
    const s = 0.82 + raised * 0.18;
    group.scale.setScalar(s);
    outer.rotation.z = spin * 0.6;
    inner.rotation.z = -spin * 1.1;
    ticks.rotation.z = spin * 0.35;
    hex.rotation.z = -spin * 0.4;

    // Bloom and opacities breathe with the guard strength plus any hit flash.
    const pulse = 1 + Math.sin(spin * 7) * 0.05;
    const strength = raised * pulse + flash * 0.8;
    bloom.material.opacity = Math.min(1, 0.35 + strength * 0.5);
    bloom.scale.setScalar(1.9 + flash * 0.5);
    outer.material.opacity = Math.min(1, 0.5 + strength * 0.45);
    inner.material.opacity = Math.min(1, 0.4 + strength * 0.5);
    tickMat.opacity = Math.min(1, 0.35 + strength * 0.5);
    hexMat.opacity = Math.min(1, 0.4 + strength * 0.45);

    // The whole guard leans toward the camera as it strengthens, which sells
    // it as being held in front of the body rather than painted on the lens.
    group.position.z = -1.05 - raised * 0.16;

    return { active: raised > 0.5, intensity: strength };
  }

  return {
    group,
    update,
    /** A blow was turned aside: make the guard flare. */
    deflect() {
      flash = 1;
    },
    get raised() {
      return raised > 0.5;
    },
    /** True damage happened while the guard was up, for tests and feedback. */
    get blocking() {
      return raised > 0.1;
    },
  };
}
