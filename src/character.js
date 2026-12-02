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

  /*
   * A second layer of cloth, shorter and lighter, falling over the skirt.
   *
   * The first attempt at breaking up the cone was nine vertical fold panels,
   * which failed twice: pinned flat they z-fought into dark slits, and lifted
   * proud they read as fins on a rocket. Neither is a robe.
   *
   * What actually breaks a cone silhouette is *layering* — an overskirt ending
   * at the knee, in a slightly different tone, with its own trim. That gives the
   * eye a horizontal break and a second edge to catch light, and it is how real
   * robes are cut.
   */
  const overSkirtMat = new THREE.MeshStandardMaterial({
    color: ROBE,
    roughness: 0.93,
    side: THREE.DoubleSide,
  });
  const overSkirt = new THREE.Mesh(
    new THREE.CylinderGeometry(0.3, 0.405, 0.52, 16, 1, true),
    overSkirtMat,
  );
  overSkirt.position.y = 0.66;
  overSkirt.castShadow = true;
  root.add(overSkirt);

  // Its hem, in the same gold as the skirt's.
  const overHem = new THREE.Mesh(new THREE.TorusGeometry(0.404, 0.012, 5, 22), trimMat);
  overHem.rotation.x = Math.PI / 2;
  overHem.position.y = 0.402;
  root.add(overHem);

  /*
   * The opening of the overskirt: a slim wedge in the darker tone, not a gold
   * stripe. In trim gold it read as a single bright line floating on the robe
   * with nothing to connect to; as a shadowed gap it reads as cloth parting.
   */
  const opening = new THREE.Mesh(
    new THREE.CylinderGeometry(0.302, 0.398, 0.51, 6, 1, true, -0.09, 0.18),
    robeDarkMat,
  );
  opening.position.y = 0.665;
  root.add(opening);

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

  /*
   * Mantle. A short cape falling off the yoke at the back and sides, open at the
   * front so the torso and belt still show. It gives the shoulders a hard edge
   * — the one thing a capsuled torso cannot provide — and reads as rank: this is
   * a mage who has somewhere to be.
   */
  const mantle = new THREE.Mesh(
    new THREE.CylinderGeometry(0.285, 0.4, 0.34, 14, 1, true, Math.PI * 0.22, Math.PI * 1.56),
    new THREE.MeshStandardMaterial({
      color: ROBE,
      roughness: 0.92,
      side: THREE.DoubleSide,
    }),
  );
  mantle.position.y = 1.32;
  mantle.scale.set(1, 1, 0.9);
  mantle.castShadow = true;
  root.add(mantle);

  // Gold edge along the bottom of the mantle, so it catches the rim light.
  const mantleTrim = new THREE.Mesh(
    new THREE.TorusGeometry(0.398, 0.011, 5, 22, Math.PI * 1.56),
    trimMat,
  );
  mantleTrim.position.y = 1.15;
  mantleTrim.rotation.set(Math.PI / 2, 0, -Math.PI * 0.22);
  mantleTrim.scale.set(1, 0.9, 1);
  root.add(mantleTrim);

  // A clasp holding the mantle shut at the throat.
  const clasp = new THREE.Mesh(new THREE.OctahedronGeometry(0.036, 0), trimMat);
  clasp.position.set(0, 1.45, 0.225);
  root.add(clasp);

  // --------------------------------------------------------------------- head
  const head = new THREE.Group();
  head.position.y = 1.66;
  root.add(head);

  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.155, 14, 12), skinMat);
  skull.scale.set(1, 1.08, 0.95);
  skull.castShadow = true;
  head.add(skull);

  /*
   * Which way the mage is facing, made visible.
   *
   * The head is a bare sphere, so from outside there was no way to tell front
   * from back — and a turntable that opens on the back of a featureless head is
   * not worth having. A nose plus two eyes are the whole of the face: enough to
   * read direction at a glance, and nothing that shows in first person, where
   * the head is hidden anyway.
   */
  const faceMat = new THREE.MeshStandardMaterial({ color: 0x2a1a14, roughness: 0.6 });
  const eyeGeo = new THREE.SphereGeometry(0.019, 8, 6);
  for (const side of [-1, 1]) {
    const eye = new THREE.Mesh(eyeGeo, faceMat);
    eye.position.set(side * 0.055, 0.022, 0.132);
    head.add(eye);
  }
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.024, 0.05, 8), skinMat);
  nose.position.set(0, -0.018, 0.15);
  nose.rotation.x = Math.PI / 2;
  head.add(nose);

  /*
   * Brows. Two short bars over the eyes do more for a low-poly face than any
   * amount of extra geometry: they give the head a default expression (alert
   * rather than blank) and they catch the key light, which stops the face
   * reading as a smooth ball at turntable distance.
   */
  const browGeo = new THREE.BoxGeometry(0.042, 0.008, 0.01);
  for (const side of [-1, 1]) {
    const brow = new THREE.Mesh(browGeo, faceMat);
    brow.position.set(side * 0.055, 0.052, 0.138);
    brow.rotation.z = side * -0.16;
    head.add(brow);
  }

  // A mouth line, barely there: enough to break the jaw's silhouette.
  const mouth = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.006, 0.008), faceMat);
  mouth.position.set(0, -0.062, 0.146);
  head.add(mouth);

  /*
   * Beard. The archetype is a wizard, and a wizard without a beard is a person
   * in a robe. A tapered cone under the jaw reads as one from every angle the
   * turntable uses, and it hides the join between head and shoulders.
   */
  const beardMat = new THREE.MeshStandardMaterial({ color: 0xd8d2c4, roughness: 0.95 });
  const beard = new THREE.Mesh(new THREE.ConeGeometry(0.105, 0.24, 10), beardMat);
  beard.position.set(0, -0.135, 0.052);
  beard.rotation.x = 0.16;
  beard.castShadow = true;
  head.add(beard);
  // Two strands at the corners so the cone is not a perfect triangle.
  for (const side of [-1, 1]) {
    const lock = new THREE.Mesh(new THREE.ConeGeometry(0.026, 0.13, 7), beardMat);
    lock.position.set(side * 0.072, -0.1, 0.07);
    lock.rotation.set(0.1, 0, side * 0.22);
    head.add(lock);
  }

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
  /*
   * Cloth and metal are tracked apart, and this matters more than it looks.
   *
   * A recolour used to walk `hatMats` and set *every* material's colour to the
   * hat's accent, so the body of every hat was painted in the trim colour — a
   * cream hood on a cream face, which is why the starter hat read as a bald
   * head. Only the cloth takes `hatColor`; only the metal takes `hatAccent`.
   */
  let hatCloth = [];
  let hatMetal = [];

  function clearHat() {
    while (hatGroup.children.length) {
      const child = hatGroup.children.pop();
      child.geometry?.dispose?.();
      // Materials are shared within one build, so dispose once per material.
      const mat = child.material;
      if (mat && !hatMats.includes(mat)) mat.dispose?.();
    }
    hatMats = [];
    hatCloth = [];
    hatMetal = [];
  }

  function hatMaterial(hex, rough = 0.9, side = THREE.FrontSide) {
    const m = new THREE.MeshStandardMaterial({ color: hex, roughness: rough, side });
    hatMats.push(m);
    hatCloth.push(m);
    return m;
  }

  /** A metal trim material: takes the accent colour, never the cloth colour. */
  function hatMetalMaterial(hex, rough = 0.3) {
    const m = new THREE.MeshStandardMaterial({ color: hex, roughness: rough, metalness: 0.75 });
    hatMats.push(m);
    hatMetal.push(m);
    return m;
  }

  /**
   * Build one wizard hat.
   *
   * Every shape here is a wizard hat — the pointed, brimmed, crowned vocabulary
   * of the archetype. They are built from the same handful of primitives
   * (cylinders, cones, torus rims, octahedra) so a new one is a few lines, and
   * the difference between any two is silhouette, not just paint: a tall spire
   * and a slouched cap read differently from across the arena.
   *
   * `cloth` is the body of the hat, `metal` its band, buckle, stars or tips.
   */
  function buildHat(kind, color, accent) {
    clearHat();
    const cloth = hatMaterial(color, 0.92, THREE.DoubleSide);
    const metal = hatMetalMaterial(accent, 0.3);
    const glow = (hex) => {
      const m = new THREE.MeshStandardMaterial({
        color: hex,
        emissive: hex,
        emissiveIntensity: 0.85,
        roughness: 0.4,
      });
      hatMats.push(m);
      hatMetal.push(m);
      return m;
    };
    const glowMat = glow(accent);

    /** A cone point, which is what makes most of these read as wizard hats. */
    const point = (r, hgt, x = 0, y = 0, z = 0, tilt = 0, spin = 0) => {
      const c = new THREE.Mesh(new THREE.ConeGeometry(r, hgt, 12), cloth);
      c.position.set(x, y, z);
      c.rotation.set(tilt, spin, 0);
      hatGroup.add(c);
      return c;
    };
    const brimRing = (r, y, tube = 0.018) => {
      const b = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 0.016, 22), cloth);
      b.position.y = y;
      hatGroup.add(b);
      return b;
    };
    const bandAt = (r, y, hgt = 0.03) => {
      const b = new THREE.Mesh(new THREE.CylinderGeometry(r, r, hgt, 16), metal);
      b.position.y = y;
      hatGroup.add(b);
      return b;
    };

    switch (kind) {
      /*
       * The starter: a soft pointed hood, pushed back off the face.
       *
       * It used to be a hemisphere sitting *on* the skull, which from the front
       * is indistinguishable from a bald head with a tan scalp — the single
       * worst-reading piece in the wardrobe, and the one every new player wears.
       * It now comes down over the crown and past the ears, with a brim arc at
       * the brow and a tip that falls behind the head, so the silhouette is
       * unmistakably cloth.
       */
      case 'hood': {
        const hood = new THREE.Mesh(
          // A full sphere, clipped at the mouth line: it covers the crown rather
          // than perching on it, and the cut leaves the face clear.
          new THREE.SphereGeometry(0.185, 16, 14, 0, Math.PI * 2, 0, Math.PI * 0.74),
          cloth,
        );
        /*
         * Pulled back and up, not scaled forward. The first attempt sat the sphere
         * over the face and swallowed the eyes, which traded one bad silhouette
         * (bald head) for another (featureless egg).
         */
        hood.position.set(0, 0.052, -0.052);
        hood.rotation.x = -0.22;
        hood.scale.set(1.04, 1.06, 1.0);
        hatGroup.add(hood);

        // The opening: a ring of cloth framing the face, tilted back so the
        // brow is shaded and the eyes are still lit.
        const frame = new THREE.Mesh(
          new THREE.TorusGeometry(0.148, 0.019, 6, 20, Math.PI * 1.45),
          cloth,
        );
        frame.position.set(0, 0.03, 0.062);
        frame.rotation.set(1.24, 0, Math.PI * 0.78);
        hatGroup.add(frame);

        /*
         * The hood's hem, just above the brow.
         *
         * This was a gold torus, which at turntable scale read as a bright visor
         * strapped across the face — the eye went to the band instead of the
         * eyes. It is now a thin cloth roll in the darker robe tone, so it
         * separates hood from face without competing with either.
         */
        const hemRoll = new THREE.Mesh(
          new THREE.TorusGeometry(0.158, 0.009, 5, 22, Math.PI * 0.82),
          hatMaterial(ROBE, 0.95, THREE.DoubleSide),
        );
        hemRoll.position.set(0, 0.078, 0.026);
        hemRoll.rotation.set(1.5, 0, Math.PI * 0.59);
        hatGroup.add(hemRoll);

        // The point, falling back over the shoulders instead of standing up.
        const tip = point(0.062, 0.26, 0, 0.2, -0.075, -0.62);
        tip.rotation.z = 0.12;
        const tip2 = point(0.04, 0.16, 0.01, 0.31, -0.15, -1.02);
        void tip2;
        break;
      }

      // A wide traveller's brim under a crooked point.
      case 'brim': {
        brimRing(0.31, 0.07);
        const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.145, 0.16, 0.1, 14), cloth);
        crown.position.y = 0.12;
        hatGroup.add(crown);
        bandAt(0.152, 0.09, 0.028);
        point(0.12, 0.3, 0.01, 0.32, 0, 0, 0).rotation.z = -0.22;
        break;
      }

      // The plain tall cone, slightly too big for the head.
      case 'conical': {
        brimRing(0.235, 0.055, 0.015);
        const c = new THREE.Mesh(new THREE.ConeGeometry(0.175, 0.44, 16), cloth);
        c.position.y = 0.27;
        hatGroup.add(c);
        bandAt(0.168, 0.08, 0.026);
        break;
      }

      // A slouched cap whose point has given up on standing.
      case 'benttip': {
        brimRing(0.245, 0.05);
        const crown = new THREE.Mesh(new THREE.SphereGeometry(0.17, 14, 12, 0, Math.PI * 2, 0, Math.PI * 0.6), cloth);
        crown.position.y = 0.09;
        crown.scale.set(1, 0.85, 1);
        hatGroup.add(crown);
        const seg = point(0.085, 0.16, 0.02, 0.2, 0, -0.25, 0);
        void seg;
        point(0.06, 0.16, 0.09, 0.3, 0, -0.75, 0);
        point(0.04, 0.13, 0.19, 0.34, 0, -1.15, 0);
        break;
      }

      // A short flat-crowned hat for bad weather.
      case 'satchel': {
        brimRing(0.27, 0.045, 0.014);
        const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.155, 0.17, 0.13, 14), cloth);
        crown.position.y = 0.115;
        hatGroup.add(crown);
        bandAt(0.163, 0.07, 0.03);
        const tip = point(0.09, 0.15, 0.02, 0.205, 0, -0.5, 0);
        void tip;
        break;
      }

      // Thin silver under a thin point.
      case 'circlet': {
        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.158, 0.011, 6, 24), metal);
        ring.position.y = 0.06;
        ring.rotation.x = Math.PI / 2;
        hatGroup.add(ring);
        const stone = new THREE.Mesh(new THREE.OctahedronGeometry(0.03, 0), glowMat);
        stone.position.set(0, 0.068, 0.152);
        hatGroup.add(stone);
        const spire = new THREE.Mesh(new THREE.ConeGeometry(0.085, 0.2, 12), cloth);
        spire.position.y = 0.17;
        hatGroup.add(spire);
        break;
      }

      // Two curved horns rising from a pointed cowl.
      case 'horned': {
        const cowl = new THREE.Mesh(
          new THREE.SphereGeometry(0.205, 14, 12, 0, Math.PI * 2, 0, Math.PI * 0.58),
          cloth,
        );
        cowl.position.set(0, 0.012, -0.012);
        cowl.rotation.x = -0.14;
        hatGroup.add(cowl);
        point(0.07, 0.24, 0, 0.21, -0.02, -0.3);
        for (const side of [-1, 1]) {
          const horn = new THREE.Mesh(new THREE.ConeGeometry(0.032, 0.27, 8), cloth);
          horn.position.set(side * 0.13, 0.17, -0.01);
          horn.rotation.set(-0.22, 0, side * -0.62);
          hatGroup.add(horn);
        }
        break;
      }

      // Deep blue point scattered with frozen light.
      case 'starfall': {
        brimRing(0.25, 0.055);
        const c = new THREE.Mesh(new THREE.ConeGeometry(0.17, 0.4, 14), cloth);
        c.position.y = 0.25;
        hatGroup.add(c);
        bandAt(0.163, 0.075, 0.026);
        for (let i = 0; i < 7; i++) {
          const a = (i / 7) * Math.PI * 2;
          const r = 0.06 + (i % 3) * 0.045;
          const st = new THREE.Mesh(new THREE.OctahedronGeometry(0.018, 0), glowMat);
          st.position.set(Math.cos(a) * r, 0.14 + i * 0.045, Math.sin(a) * r);
          hatGroup.add(st);
        }
        break;
      }

      // Sea-green cloth that stays wet.
      case 'tidecap': {
        brimRing(0.27, 0.06, 0.02);
        const c = new THREE.Mesh(new THREE.ConeGeometry(0.165, 0.36, 16), cloth);
        c.position.y = 0.23;
        c.rotation.z = 0.06;
        hatGroup.add(c);
        const shell = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.02, 6, 16, Math.PI), metal);
        shell.position.y = 0.1;
        shell.rotation.set(Math.PI / 2, 0, 0);
        hatGroup.add(shell);
        point(0.055, 0.14, 0.0, 0.44, 0, 0.2);
        break;
      }

      // Charred at the peak, warm all the way down.
      case 'embertip': {
        brimRing(0.245, 0.055);
        const c = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.34, 14), cloth);
        c.position.y = 0.22;
        hatGroup.add(c);
        bandAt(0.155, 0.08, 0.03);
        const tip = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.16, 10), glowMat);
        tip.position.y = 0.44;
        hatGroup.add(tip);
        break;
      }

      // Seven gold points, none of them earned.
      case 'crown': {
        bandAt(0.152, 0.075, 0.06);
        for (let i = 0; i < 7; i++) {
          const a = (i / 7) * Math.PI * 2;
          const pt = new THREE.Mesh(new THREE.ConeGeometry(0.026, 0.085, 4), metal);
          pt.position.set(Math.cos(a) * 0.148, 0.135, Math.sin(a) * 0.148);
          hatGroup.add(pt);
        }
        const dome = new THREE.Mesh(new THREE.SphereGeometry(0.13, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.5), cloth);
        dome.position.y = 0.1;
        hatGroup.add(dome);
        point(0.05, 0.17, 0, 0.28, 0);
        break;
      }

      // The tall, wide-brimmed hat of a mage who expects to be listened to.
      case 'grand': {
        brimRing(0.36, 0.06, 0.022);
        const c = new THREE.Mesh(new THREE.ConeGeometry(0.19, 0.6, 16), cloth);
        c.position.y = 0.37;
        hatGroup.add(c);
        bandAt(0.185, 0.075, 0.05);
        const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.045, 0.02), metal);
        buckle.position.set(0, 0.078, 0.185);
        hatGroup.add(buckle);
        break;
      }

      // Woven from something that is still technically alive.
      case 'thorn': {
        brimRing(0.26, 0.055, 0.016);
        const c = new THREE.Mesh(new THREE.ConeGeometry(0.155, 0.32, 12), cloth);
        c.position.y = 0.21;
        hatGroup.add(c);
        for (let i = 0; i < 9; i++) {
          const a = (i / 9) * Math.PI * 2;
          const th = new THREE.Mesh(new THREE.ConeGeometry(0.014, 0.06, 5), metal);
          th.position.set(Math.cos(a) * 0.2, 0.085, Math.sin(a) * 0.2);
          th.rotation.set(Math.sin(a) * 0.9, 0, -Math.cos(a) * 0.9);
          hatGroup.add(th);
        }
        break;
      }

      // A point carrying its own miniature weather.
      case 'stormhelm': {
        brimRing(0.255, 0.055);
        const c = new THREE.Mesh(new THREE.ConeGeometry(0.17, 0.42, 14), cloth);
        c.position.y = 0.27;
        hatGroup.add(c);
        bandAt(0.163, 0.075, 0.026);
        for (let i = 0; i < 3; i++) {
          const bolt = new THREE.Mesh(new THREE.OctahedronGeometry(0.022, 0), glowMat);
          bolt.position.set(0.1 - i * 0.07, 0.2 + i * 0.1, 0.06);
          bolt.scale.set(1, 2.2, 1);
          hatGroup.add(bolt);
        }
        break;
      }

      // A tall point ringed with stars that stopped falling.
      case 'stellar': {
        brimRing(0.235, 0.055, 0.014);
        const c = new THREE.Mesh(new THREE.ConeGeometry(0.15, 0.38, 14), cloth);
        c.position.y = 0.25;
        hatGroup.add(c);
        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.008, 6, 24), metal);
        ring.position.y = 0.1;
        ring.rotation.x = Math.PI / 2;
        hatGroup.add(ring);
        for (let i = 0; i < 8; i++) {
          const a = (i / 8) * Math.PI * 2;
          const star = new THREE.Mesh(new THREE.OctahedronGeometry(0.024, 0), glowMat);
          star.position.set(Math.cos(a) * 0.19, 0.1 + Math.sin(i * 1.7) * 0.014, Math.sin(a) * 0.19);
          star.scale.set(1, 1.7, 1);
          hatGroup.add(star);
        }
        break;
      }

      // A spire of black glass that does not reflect the room it stands in.
      case 'voidspire': {
        brimRing(0.29, 0.05, 0.02);
        const c = new THREE.Mesh(new THREE.ConeGeometry(0.17, 0.52, 8), cloth);
        c.position.y = 0.31;
        hatGroup.add(c);
        bandAt(0.168, 0.075, 0.04);
        // A gap of nothing: a dark band that reads as a hole in the shape.
        const hole = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.02, 16), glowMat);
        hole.position.y = 0.28;
        hatGroup.add(hole);
        break;
      }

      // Mythic: a halo of first light over a tall pale point.
      case 'halospire': {
        brimRing(0.26, 0.055, 0.018);
        const c = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.46, 16), cloth);
        c.position.y = 0.29;
        hatGroup.add(c);
        bandAt(0.158, 0.075, 0.035);
        const halo = new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.011, 8, 32), glowMat);
        halo.position.y = 0.5;
        halo.rotation.x = Math.PI / 2;
        hatGroup.add(halo);
        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * Math.PI * 2;
          const ray = new THREE.Mesh(new THREE.ConeGeometry(0.012, 0.11, 4), glowMat);
          ray.position.set(Math.cos(a) * 0.13, 0.5, Math.sin(a) * 0.13);
          ray.rotation.set(Math.sin(a) * 2.4, 0, -Math.cos(a) * 2.4);
          hatGroup.add(ray);
        }
        break;
      }

      // Mythic: every school's colour at once, and somehow still a hat.
      case 'worldspire': {
        brimRing(0.34, 0.055, 0.024);
        const tiers = [
          { r: 0.2, h: 0.16, y: 0.11 },
          { r: 0.155, h: 0.16, y: 0.24 },
          { r: 0.11, h: 0.16, y: 0.37 },
          { r: 0.065, h: 0.15, y: 0.49 },
        ];
        for (const t of tiers) {
          const seg = new THREE.Mesh(new THREE.CylinderGeometry(t.r, t.r + 0.03, t.h, 14), cloth);
          seg.position.y = t.y;
          hatGroup.add(seg);
          const rim = new THREE.Mesh(new THREE.TorusGeometry(t.r + 0.032, 0.008, 5, 20), glowMat);
          rim.position.y = t.y - t.h / 2;
          rim.rotation.x = Math.PI / 2;
          hatGroup.add(rim);
        }
        const cap = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.2, 12), glowMat);
        cap.position.y = 0.63;
        hatGroup.add(cap);
        break;
      }

      default: {
        // An unknown id from an old save: fall back to the plainest works.
        const c = new THREE.Mesh(new THREE.ConeGeometry(0.17, 0.4, 14), cloth);
        c.position.y = 0.24;
        hatGroup.add(c);
      }
    }
  }

  let currentHat = null;
  buildHat('hood', ROBE_DARK, TRIM);
  currentHat = 'hood';

  // --------------------------------------------------------------- arms
  const arms = {};
  for (const side of [-1, 1]) {
    /*
     * The arms hang slightly proud of the torso and out toward the mantle's
     * edge, which is what stops them disappearing into the robe. At 0.27 they
     * were inside the mantle's 0.4 radius and simply vanished.
     */
    const arm = new THREE.Group();
    arm.position.set(side * 0.315, 1.4, 0.01);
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

  // ---------------------------------------------------------------- aura
  /*
   * Rings of light that turn around the mage. They live on the root rather than
   * the head so they hang at the body, and are deliberately additive and faint:
   * an aura is atmosphere, and must never obscure the arena behind it.
   *
   * `none` is a real option and builds nothing, which is what a player who has
   * not summoned an aura yet wears.
   */
  const auraGroup = new THREE.Group();
  root.add(auraGroup);

  let auraMats = [];
  function clearAura() {
    while (auraGroup.children.length) {
      const child = auraGroup.children.pop();
      child.geometry?.dispose?.();
      const mat = child.material;
      if (mat && !auraMats.includes(mat)) mat.dispose?.();
    }
    auraMats = [];
  }

  function auraMaterial(hex, opacity = 0.5) {
    const m = new THREE.MeshBasicMaterial({
      color: hex,
      transparent: true,
      opacity,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    auraMats.push(m);
    return m;
  }

  function buildAura(kind, color, accent) {
    clearAura();
    if (!kind || kind === 'none') return;
    const hot = auraMaterial(accent, 0.55);
    const cool = auraMaterial(color, 0.4);

    switch (kind) {
      case 'emberdrift': {
        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.5, 0.012, 6, 40), cool);
        ring.position.y = 1.05;
        ring.rotation.x = Math.PI / 2;
        auraGroup.add(ring);
        for (let i = 0; i < 10; i++) {
          const a = (i / 10) * Math.PI * 2;
          const mote = new THREE.Mesh(new THREE.SphereGeometry(0.022, 6, 5), hot);
          mote.position.set(Math.cos(a) * 0.5, 1.0 + Math.sin(i * 2.1) * 0.12, Math.sin(a) * 0.5);
          auraGroup.add(mote);
        }
        break;
      }

      case 'mothlight': {
        for (let r = 0; r < 2; r++) {
          const ring = new THREE.Mesh(new THREE.TorusGeometry(0.36 + r * 0.16, 0.008, 6, 32), r ? cool : hot);
          ring.position.y = 1.2 - r * 0.3;
          ring.rotation.x = Math.PI / 2 + (r ? 0.2 : -0.2);
          auraGroup.add(ring);
        }
        break;
      }

      case 'tidehalo': {
        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.022, 8, 44), cool);
        ring.position.y = 0.9;
        ring.rotation.x = Math.PI / 2;
        auraGroup.add(ring);
        const inner = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.01, 6, 36), hot);
        inner.position.y = 0.9;
        inner.rotation.x = Math.PI / 2;
        auraGroup.add(inner);
        break;
      }

      case 'verdancle': {
        for (let i = 0; i < 8; i++) {
          const a = (i / 8) * Math.PI * 2;
          const mote = new THREE.Mesh(new THREE.OctahedronGeometry(0.03, 0), i % 2 ? hot : cool);
          mote.position.set(Math.cos(a) * 0.42, 0.45 + i * 0.14, Math.sin(a) * 0.42);
          auraGroup.add(mote);
        }
        break;
      }

      case 'stormring': {
        for (let i = 0; i < 3; i++) {
          const ring = new THREE.Mesh(new THREE.TorusGeometry(0.4 + i * 0.05, 0.006, 5, 36), hot);
          ring.position.y = 1.3 - i * 0.42;
          ring.rotation.set(Math.PI / 2, 0, i * 0.6);
          auraGroup.add(ring);
        }
        break;
      }

      case 'solar': {
        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.44, 0.018, 8, 40), hot);
        ring.position.y = 1.35;
        ring.rotation.x = Math.PI / 2;
        auraGroup.add(ring);
        for (let i = 0; i < 12; i++) {
          const a = (i / 12) * Math.PI * 2;
          const ray = new THREE.Mesh(new THREE.ConeGeometry(0.014, 0.14, 4), hot);
          ray.position.set(Math.cos(a) * 0.44, 1.35, Math.sin(a) * 0.44);
          ray.rotation.set(Math.sin(a) * 2.1, 0, -Math.cos(a) * 2.1);
          auraGroup.add(ray);
        }
        break;
      }

      case 'voidwake': {
        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.52, 0.03, 8, 44), cool);
        ring.position.y = 0.75;
        ring.rotation.x = Math.PI / 2;
        auraGroup.add(ring);
        const shell = new THREE.Mesh(new THREE.SphereGeometry(0.68, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.5), hot);
        shell.position.y = 0.85;
        auraGroup.add(shell);
        break;
      }

      case 'aetherloop': {
        for (let i = 0; i < 2; i++) {
          const ring = new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.014, 6, 40), i ? hot : cool);
          ring.position.y = 1.1;
          ring.rotation.set(Math.PI / 2 + (i ? 0.5 : -0.5), i ? 0.6 : -0.6, 0);
          auraGroup.add(ring);
        }
        break;
      }

      case 'sunhaze': {
        for (let i = 0; i < 3; i++) {
          const ring = new THREE.Mesh(new THREE.TorusGeometry(0.3 + i * 0.13, 0.02, 6, 40), i === 1 ? hot : cool);
          ring.position.y = 0.7 + i * 0.34;
          ring.rotation.x = Math.PI / 2;
          auraGroup.add(ring);
        }
        break;
      }

      default: {
        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.012, 6, 36), cool);
        ring.position.y = 1.0;
        ring.rotation.x = Math.PI / 2;
        auraGroup.add(ring);
      }
    }
  }

  /** Turn the rings. Cheap enough to run every frame; nothing to animate if bare. */
  function updateAura(t) {
    if (!auraGroup.children.length) return;
    auraGroup.rotation.y = t * 0.45;
    for (let i = 0; i < auraGroup.children.length; i++) {
      const c = auraGroup.children[i];
      // Each ring breathes on its own phase so the aura never pulses in unison.
      const bob = Math.sin(t * 1.1 + i * 0.9);
      if (c.geometry?.type === 'TorusGeometry') c.position.y += bob * 0.0009;
      c.scale.setScalar(1 + bob * 0.012);
    }
  }

  let currentAura = null;
  buildAura('none', 0xd8c8ff, 0x8a7ab0);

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
      if (typeof look.robeDark === 'number') {
        robeDarkMat.color.setHex(look.robeDark);
        // The overskirt sits a touch darker than the robe so the layering reads
        // even on a dark outfit, where a straight tone match would vanish.
        overSkirtMat.color.setHex(look.robeDark).lerp(new THREE.Color(look.robe), 0.3);
      }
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
        // Two lists, two colours. Setting both on every material was the bug
        // that painted every hat in its trim colour.
        if (typeof look.hatColor === 'number') {
          for (const m of hatCloth) m.color.setHex(look.hatColor);
        }
        if (typeof look.hatAccent === 'number') {
          for (const m of hatMetal) {
            m.color.setHex(look.hatAccent);
            if (m.emissive) m.emissive.setHex(look.hatAccent);
          }
        }
      }

      // The aura is the same idea: a shape plus two colours, rebuilt only when
      // the shape changes so a colour swap is free.
      const auraKind = look.aura || 'none';
      if (auraKind !== currentAura) {
        buildAura(auraKind, look.auraColor ?? look.trim, look.auraAccent ?? look.trim);
        currentAura = auraKind;
      } else {
        const [hot, cool] = auraMats;
        if (cool && typeof look.auraColor === 'number') cool.color.setHex(look.auraColor);
        if (hot && typeof look.auraAccent === 'number') hot.color.setHex(look.auraAccent);
      }
    },

    /** The shape currently on the head, for tests and for the wardrobe. */
    get hat() {
      return currentHat;
    },

    /** The aura currently worn, for tests and for the wardrobe. */
    get aura() {
      return currentAura;
    },

    /** Advance the aura's turn and breathe. Called from the frame loop. */
    updateAura,
  };
}
