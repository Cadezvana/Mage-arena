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

  /*
   * ------------------------------------------------------------- headwear
   *
   * One group, rebuilt when the hat changes. Every shape is built from the same
   * primitives so a new one is a few lines, and every material is created here
   * so applyLook can recolour it without touching geometry.
   */
  const hatGroup = new THREE.Group();
  head.add(hatGroup);

  let hatMats = [];
  function clearHat() {
    while (hatGroup.children.length) {
      const child = hatGroup.children.pop();
      child.geometry?.dispose?.();
      // Materials are shared within one build, so dispose once per material.
      const mat = child.material;
      if (mat && !hatMats.includes(mat)) mat.dispose?.();
    }
    hatMats = [];
  }

  function hatMaterial(hex, rough = 0.9, side = THREE.FrontSide) {
    const m = new THREE.MeshStandardMaterial({ color: hex, roughness: rough, side });
    hatMats.push(m);
    return m;
  }

  /** Build one of the six headwear shapes. */
  function buildHat(kind, color, accent) {
    clearHat();
    const cloth = hatMaterial(color, 0.92, THREE.DoubleSide);
    const metal = hatMaterial(accent, 0.3);

    if (kind === 'hood') {
      // A hood, open at the front: a sphere shell pushed back off the face.
      const hood = new THREE.Mesh(
        new THREE.SphereGeometry(0.2, 14, 12, 0, Math.PI * 2, 0, Math.PI * 0.62),
        cloth,
      );
      hood.position.set(0, 0.015, -0.015);
      hood.rotation.x = -0.16;
      hatGroup.add(hood);

      const brim = new THREE.Mesh(new THREE.TorusGeometry(0.175, 0.022, 6, 16, Math.PI * 1.25), cloth);
      brim.position.set(0, 0.03, -0.02);
      brim.rotation.set(1.45, 0, Math.PI * 0.38);
      hatGroup.add(brim);
      return;
    }

    if (kind === 'brim') {
      // A low crown under a wide traveller's brim.
      const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.135, 0.155, 0.14, 14), cloth);
      crown.position.y = 0.135;
      hatGroup.add(crown);

      const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.018, 20), cloth);
      brim.position.y = 0.07;
      hatGroup.add(brim);

      const band = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.014, 5, 16), metal);
      band.position.y = 0.085;
      band.rotation.x = Math.PI / 2;
      hatGroup.add(band);
      return;
    }

    if (kind === 'circlet') {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.158, 0.012, 6, 22), metal);
      ring.position.y = 0.06;
      ring.rotation.x = Math.PI / 2;
      hatGroup.add(ring);

      const stone = new THREE.Mesh(new THREE.OctahedronGeometry(0.032, 0), metal);
      stone.position.set(0, 0.062, 0.152);
      hatGroup.add(stone);
      return;
    }

    if (kind === 'horned') {
      // A dark cowl with two horns sweeping up and out.
      const cowl = new THREE.Mesh(
        new THREE.SphereGeometry(0.205, 14, 12, 0, Math.PI * 2, 0, Math.PI * 0.58),
        cloth,
      );
      cowl.position.set(0, 0.012, -0.012);
      cowl.rotation.x = -0.14;
      hatGroup.add(cowl);

      for (const side of [-1, 1]) {
        const horn = new THREE.Mesh(new THREE.ConeGeometry(0.032, 0.26, 8), cloth);
        horn.position.set(side * 0.13, 0.19, -0.01);
        horn.rotation.set(-0.22, 0, side * -0.55);
        hatGroup.add(horn);
      }
      return;
    }

    if (kind === 'crown') {
      const band = new THREE.Mesh(new THREE.CylinderGeometry(0.152, 0.152, 0.06, 14, 1, true), metal);
      band.position.y = 0.075;
      hatGroup.add(band);

      // Seven points around the rim.
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * Math.PI * 2;
        const point = new THREE.Mesh(new THREE.ConeGeometry(0.028, 0.085, 4), metal);
        point.position.set(Math.cos(a) * 0.148, 0.135, Math.sin(a) * 0.148);
        hatGroup.add(point);
      }
      return;
    }

    // stellar: a ring of small floating stars above the head.
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.008, 6, 24), metal);
    ring.position.y = 0.1;
    ring.rotation.x = Math.PI / 2;
    hatGroup.add(ring);

    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const star = new THREE.Mesh(new THREE.OctahedronGeometry(0.026, 0), metal);
      star.position.set(Math.cos(a) * 0.17, 0.1 + Math.sin(i * 1.7) * 0.016, Math.sin(a) * 0.17);
      star.scale.set(1, 1.7, 1);
      hatGroup.add(star);
    }
  }

  let currentHat = null;
  buildHat('hood', ROBE_DARK, TRIM);
  currentHat = 'hood';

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

      /*
       * The hat is a shape as well as a colour. Rebuilding only when the shape
       * actually changes keeps a colour-only swap from tearing down geometry,
       * which would be a stall on every robe click.
       */
      const kind = look.hat || 'hood';
      if (kind !== currentHat) {
        buildHat(kind, look.hatColor ?? look.robeDark, look.hatAccent ?? look.trim);
        currentHat = kind;
      } else {
        const [cloth, metal] = hatMats;
        if (cloth && typeof look.hatColor === 'number') cloth.color.setHex(look.hatColor);
        if (metal && typeof look.hatAccent === 'number') metal.color.setHex(look.hatAccent);
      }
    },

    /** The shape currently on the head, for tests and for the wardrobe. */
    get hat() {
      return currentHat;
    },
  };
}
