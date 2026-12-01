/**
 * MAGE ARENA — the caster's hand.
 *
 * A first-person right hand gripping the wand. Built from primitives (palm,
 * four curled fingers, thumb) and parented to the same group as the wand so it
 * inherits the sway, bob, raise and cast recoil. It is deliberately low-detail:
 * part of a hand at the edge of the frame reads better than a whole one.
 */
import * as THREE from 'three';

const SKIN = 0xc08464;
const SKIN_SHADE = 0xa9704f;

export function buildHand() {
  const hand = new THREE.Group();

  const skin = new THREE.MeshStandardMaterial({
    color: SKIN,
    roughness: 0.72,
    metalness: 0.0,
  });
  const shade = new THREE.MeshStandardMaterial({
    color: SKIN_SHADE,
    roughness: 0.78,
    metalness: 0.0,
  });
  // Sclera/sleeve accents are not needed; keep the palette to skin + shade.

  // --------------------------------------------------------------- palm
  // A soft, rounded mass rather than a hard box: the back of the hand.
  const palm = new THREE.Mesh(new THREE.SphereGeometry(0.031, 14, 12), skin);
  palm.scale.set(0.86, 1.02, 0.62);
  palm.position.set(0, 0.022, 0.004);
  palm.rotation.set(0.16, 0.1, -0.12);
  hand.add(palm);

  // Heel of the hand, blending the palm into the wrist.
  const heel = new THREE.Mesh(new THREE.SphereGeometry(0.024, 12, 10), skin);
  heel.scale.set(0.92, 0.86, 0.7);
  heel.position.set(0, -0.004, 0.006);
  heel.rotation.copy(palm.rotation);
  hand.add(heel);

  // Knuckle ridge along the back of the hand.
  const knuckles = new THREE.Mesh(new THREE.SphereGeometry(0.024, 10, 8), skin);
  knuckles.scale.set(1.05, 0.4, 0.7);
  knuckles.position.set(0, 0.049, 0.001);
  knuckles.rotation.z = -0.12;
  hand.add(knuckles);

  // ------------------------------------------------------------- fingers
  // Four fingers, each two short segments, curling around the shaft.
  const fingerX = [-0.019, -0.0065, 0.0065, 0.019];
  for (let i = 0; i < 4; i += 1) {
    const len = i === 0 ? 0.021 : 0.023;
    const seg1 = new THREE.Mesh(new THREE.CapsuleGeometry(0.0062, len * 0.62, 4, 8), skin);
    seg1.position.set(fingerX[i], 0.062, 0.004);
    seg1.rotation.set(-0.42, 0, 0);
    hand.add(seg1);

    const seg2 = new THREE.Mesh(new THREE.CapsuleGeometry(0.0056, len * 0.5, 4, 8), shade);
    // The second segment curls in toward the wand.
    seg2.position.set(fingerX[i], 0.078, -0.006);
    seg2.rotation.set(-1.36, 0, 0);
    hand.add(seg2);
  }

  // --------------------------------------------------------------- thumb
  // Wraps across the front of the grip.
  const thumbBase = new THREE.Mesh(new THREE.CapsuleGeometry(0.0072, 0.021, 4, 8), skin);
  thumbBase.position.set(-0.026, 0.026, 0.006);
  thumbBase.rotation.set(0.2, 0, 0.72);
  hand.add(thumbBase);

  const thumbTip = new THREE.Mesh(new THREE.CapsuleGeometry(0.0062, 0.016, 4, 8), shade);
  thumbTip.position.set(-0.034, 0.034, -0.008);
  thumbTip.rotation.set(-0.5, 0.2, 1.1);
  hand.add(thumbTip);

  // -------------------------------------------------------------- forearm
  // A long sleeve that continues down past the bottom of the frame. This is
  // what makes the hand read as reaching in from outside the view, instead of
  // appearing from nowhere.
  const sleeveMat = new THREE.MeshStandardMaterial({
    color: 0x44618a,
    roughness: 0.85,
    metalness: 0.03,
  });

  const cuff = new THREE.Mesh(
    new THREE.CylinderGeometry(0.033, 0.037, 0.05, 12, 1, true),
    new THREE.MeshStandardMaterial({
      color: 0x22374a,
      roughness: 0.9,
      side: THREE.DoubleSide,
    }),
  );
  cuff.position.set(0, -0.022, 0.01);
  cuff.rotation.set(0.16, 0, -0.09);
  hand.add(cuff);

  // The arm itself, tapering as it leaves the frame.
  const forearm = new THREE.Mesh(
    new THREE.CylinderGeometry(0.029, 0.043, 0.3, 12, 1, true),
    sleeveMat,
  );
  forearm.position.set(-0.008, -0.19, 0.035);
  forearm.rotation.set(0.24, 0, -0.12);
  hand.add(forearm);

  // Cuff trim rings for a little costume detail.
  const trim = new THREE.MeshStandardMaterial({
    color: 0xb08a52,
    roughness: 0.4,
    metalness: 0.7,
  });
  for (const y of [-0.045, -0.006]) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.0355, 0.0035, 6, 14), trim);
    ring.rotation.x = Math.PI / 2;
    ring.position.set(0, y, 0.008);
    hand.add(ring);
  }

  return hand;
}
