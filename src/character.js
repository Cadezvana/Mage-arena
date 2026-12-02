/**
 * MAGE ARENA — the player character model.
 *
 * A slim robed mage, seen only in third person (mirror) or in the wand hand.
 * Built low-poly to match the arena's faceted style: a tall tapered robe, a
 * hooded head, and two sleeved arms. The whole thing hangs from a pivot at the
 * hips so the walk cycle can swing it without the feet sliding.
 */
import * as THREE from 'three';

const ROBE = 0x2f4a63;
const ROBE_DARK = 0x22374a;
const TRIM = 0xc9a86a;
const SKIN = 0xc08464;
const BELT = 0x8a5a3a;

// The player's body is deliberately smaller than life: the camera sits at eye
// height, so a true-scale torso would press against the near plane. At 0.62 the
// robe reads correctly when you look down.
const BODY_SCALE = 0.62;

export function buildCharacter() {
  const root = new THREE.Group();
  root.scale.setScalar(BODY_SCALE);

  const robeMat = new THREE.MeshStandardMaterial({ color: ROBE, roughness: 0.88 });
  const robeDarkMat = new THREE.MeshStandardMaterial({ color: ROBE_DARK, roughness: 0.92 });
  const trimMat = new THREE.MeshStandardMaterial({
    color: TRIM,
    roughness: 0.35,
    metalness: 0.8,
  });
  const skinMat = new THREE.MeshStandardMaterial({ color: SKIN, roughness: 0.75 });
  const beltMat = new THREE.MeshStandardMaterial({ color: BELT, roughness: 0.85 });

  // ------------------------------------------------------------- lower robe
  // A cone frustum: wide at the hem, narrow at the waist.
  const skirt = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.46, 0.95, 12), robeMat);
  skirt.position.y = 0.475;
  skirt.castShadow = true;
  root.add(skirt);

  // Gold hem trim.
  const hem = new THREE.Mesh(new THREE.TorusGeometry(0.455, 0.018, 6, 16), trimMat);
  hem.rotation.x = Math.PI / 2;
  hem.position.y = 0.012;
  root.add(hem);

  // ------------------------------------------------------------- upper body
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.24, 0.34, 4, 12), robeMat);
  torso.position.y = 1.24;
  torso.scale.set(1, 1, 0.82);
  torso.castShadow = true;
  root.add(torso);

  // Belt at the waist.
  const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.255, 0.255, 0.09, 12), beltMat);
  belt.position.y = 0.96;
  root.add(belt);

  const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.07, 0.03), trimMat);
  buckle.position.set(0, 0.96, 0.235);
  root.add(buckle);

  // ---------------------------------------------------------------- shoulders
  // A yoke, slightly darker than the robe, to break up the silhouette.
  const yoke = new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.23, 0.2, 12), robeDarkMat);
  yoke.position.y = 1.45;
  yoke.scale.set(1, 1, 0.85);
  root.add(yoke);

  // --------------------------------------------------------------------- head
  const head = new THREE.Group();
  head.position.y = 1.66;
  root.add(head);

  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.155, 14, 12), skinMat);
  skull.scale.set(1, 1.08, 0.95);
  skull.castShadow = true;
  head.add(skull);

  // A hood, open at the front: a sphere shell pushed back off the face.
  const hoodMat = new THREE.MeshStandardMaterial({
    color: ROBE_DARK,
    roughness: 0.9,
    side: THREE.DoubleSide,
  });
  const hood = new THREE.Mesh(new THREE.SphereGeometry(0.2, 14, 12, 0, Math.PI * 2, 0, Math.PI * 0.62), hoodMat);
  hood.position.set(0, 0.015, -0.015);
  hood.rotation.x = -0.16;
  head.add(hood);

  // Hood brim.
  const brim = new THREE.Mesh(new THREE.TorusGeometry(0.175, 0.022, 6, 16, Math.PI * 1.25), hoodMat);
  brim.position.set(0, 0.03, -0.02);
  brim.rotation.set(1.45, 0, Math.PI * 0.38);
  head.add(brim);

  // --------------------------------------------------------------- arms
  const arms = {};
  for (const side of [-1, 1]) {
    const arm = new THREE.Group();
    arm.position.set(side * 0.27, 1.42, 0);
    root.add(arm);

    const upper = new THREE.Mesh(new THREE.CapsuleGeometry(0.072, 0.26, 3, 8), robeMat);
    upper.position.y = -0.17;
    upper.castShadow = true;
    arm.add(upper);

    const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.082, 0.072, 0.07, 10), robeDarkMat);
    cuff.position.y = -0.33;
    arm.add(cuff);

    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.055, 10, 8), skinMat);
    hand.position.y = -0.39;
    hand.scale.set(1, 1.15, 0.9);
    arm.add(hand);

    arms[side === -1 ? 'left' : 'right'] = { group: arm, upper, hand };
  }

  // ------------------------------------------------------------ walk pivot
  // Everything above the hips lives in `body`, so bobbing it doesn't move the
  // feet. The root stays at ground level.
  return {
    group: root,
    arms,
    head,
    setVisible(v) {
      root.visible = v;
    },

    /** Hide the head in first person: the camera lives inside it. */
    setHeadVisible(v) {
      head.visible = v;
    },

    /**
     * Repaint the robe from a resolved cosmetic look.
     *
     * Only the cloth materials change — skin, belt and the rest of the body are
     * part of the character, not the outfit. Mutating the existing materials
     * rather than building new ones means changing robe never leaks geometry.
     */
    applyLook(look) {
      if (!look) return;
      if (typeof look.robe === 'number') robeMat.color.setHex(look.robe);
      if (typeof look.robeDark === 'number') robeDarkMat.color.setHex(look.robeDark);
      if (typeof look.trim === 'number') trimMat.color.setHex(look.trim);
    },
  };
}
