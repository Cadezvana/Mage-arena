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
  /*
   * The palm is the whole problem with a low-poly hand: one blob reads as a
   * mitten. It is built here as three overlapping masses instead — the back of
   * the hand, the heel, and the thenar (the muscular pad under the thumb) —
   * because the *silhouette* of a hand is mostly those three bumps.
   */
  const palm = new THREE.Mesh(new THREE.SphereGeometry(0.031, 14, 12), skin);
  palm.scale.set(0.9, 1.06, 0.64);
  palm.position.set(0, 0.021, 0.004);
  palm.rotation.set(0.16, 0.1, -0.12);
  hand.add(palm);

  // Heel of the hand, blending the palm into the wrist.
  const heel = new THREE.Mesh(new THREE.SphereGeometry(0.025, 12, 10), skin);
  heel.scale.set(0.95, 0.9, 0.72);
  heel.position.set(0, -0.006, 0.008);
  heel.rotation.copy(palm.rotation);
  hand.add(heel);

  // Thenar pad: the mound at the base of the thumb. Small, but its absence is
  // exactly what makes a modelled hand look like a paddle.
  const thenar = new THREE.Mesh(new THREE.SphereGeometry(0.019, 10, 8), skin);
  thenar.scale.set(0.85, 1.35, 0.85);
  thenar.position.set(-0.019, 0.012, 0.012);
  thenar.rotation.set(0.2, 0, 0.3);
  hand.add(thenar);

  // Knuckle ridge along the back of the hand, and a bump per knuckle so the
  // ridge is not a single smooth bar.
  const knuckles = new THREE.Mesh(new THREE.SphereGeometry(0.024, 10, 8), skin);
  knuckles.scale.set(1.08, 0.42, 0.72);
  knuckles.position.set(0, 0.05, 0.001);
  knuckles.rotation.z = -0.12;
  hand.add(knuckles);
  for (let i = 0; i < 4; i += 1) {
    const bump = new THREE.Mesh(new THREE.SphereGeometry(0.0072, 8, 6), skin);
    bump.position.set(-0.018 + i * 0.0125, 0.058, 0.002);
    hand.add(bump);
  }

  // ------------------------------------------------------------- fingers
  // Four fingers, each two short segments, curling around the shaft.
  /*
   * Fingers get three segments, not two.
   *
   * A two-part finger is a hinge, and a hinge reads as a claw at this size. The
   * third knuckle is what lets the fingertip turn back toward the palm, which is
   * the single strongest cue that a hand is *gripping* something rather than
   * lying on top of it. Fingers taper: each segment is slightly thinner than the
   * one above it.
   */
  const fingerX = [-0.019, -0.0065, 0.0065, 0.019];
  for (let i = 0; i < 4; i += 1) {
    // The middle finger is longest; the index and pinky shorter. That length
    // stagger is most of what makes five cylinders read as a hand.
    const lengths = [0.021, 0.024, 0.022, 0.018];
    const len = lengths[i];

    const seg1 = new THREE.Mesh(new THREE.CapsuleGeometry(0.0064, len * 0.66, 4, 8), skin);
    seg1.position.set(fingerX[i], 0.062, 0.005);
    seg1.rotation.set(-0.38, 0, 0);
    hand.add(seg1);

    const seg2 = new THREE.Mesh(new THREE.CapsuleGeometry(0.0058, len * 0.52, 4, 8), skin);
    seg2.position.set(fingerX[i], 0.079, -0.005);
    seg2.rotation.set(-1.05, 0, 0);
    hand.add(seg2);

    const seg3 = new THREE.Mesh(new THREE.CapsuleGeometry(0.005, len * 0.4, 4, 8), shade);
    seg3.position.set(fingerX[i], 0.081, -0.021);
    seg3.rotation.set(-1.85, 0, 0);
    hand.add(seg3);
  }

  // --------------------------------------------------------------- thumb
  // Wraps across the front of the grip.
  const thumbBase = new THREE.Mesh(new THREE.CapsuleGeometry(0.0076, 0.019, 4, 8), skin);
  thumbBase.position.set(-0.027, 0.024, 0.006);
  thumbBase.rotation.set(0.22, 0, 0.78);
  hand.add(thumbBase);

  const thumbMid = new THREE.Mesh(new THREE.CapsuleGeometry(0.0064, 0.015, 4, 8), skin);
  thumbMid.position.set(-0.036, 0.031, -0.004);
  thumbMid.rotation.set(-0.2, 0.18, 1.02);
  hand.add(thumbMid);

  // The tip turns across the shaft: this is the part that actually presses
  // against the wood, and without it the thumb floats beside the grip.
  const thumbTip = new THREE.Mesh(new THREE.CapsuleGeometry(0.0056, 0.013, 4, 8), shade);
  thumbTip.position.set(-0.042, 0.03, -0.017);
  thumbTip.rotation.set(-0.7, 0.34, 1.25);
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
