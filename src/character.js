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

  // ------------------------------------------------------------ lower robe
  /*
   * The robe is a bell, but a *split* one: a flared skirt to the floor, and a
   * separate leggings block under a pair of boots that show through the front
   * opening. The old body was one unbroken cone from waist to ground, which at
   * any distance is a traffic cone — you could not tell which end was the head.
   *
   * Splitting the hem does two things at once: it gives the eye a place to stop
   * (the gold trim at the knee), and it puts two dark shapes at the bottom of the
   * silhouette so the figure stands rather than tapers.
   */
  /*
   * The front gap. A narrow wedge of the darker tone set *into* the skirt, so
   * the robe reads as slit and the legs behind it are visible. It is deliberately
   * dark: a light wedge would read as a panel pinned to the front.
   */
  const slitMat = new THREE.MeshStandardMaterial({
    color: ROBE_DARK,
    roughness: 0.95,
    side: THREE.DoubleSide,
  });
  const slit = new THREE.Mesh(
    new THREE.CylinderGeometry(0.234, 0.397, 0.855, 5, 1, true, -0.1, 0.2),
    slitMat,
  );
  slit.position.y = 0.5;
  slit.scale.set(1, 1, 0.86);
  root.add(slit);

  // Legs, only ever seen through that gap.
  const bootMat = new THREE.MeshStandardMaterial({ color: 0x2a1f18, roughness: 0.95 });
  const shinMat = new THREE.MeshStandardMaterial({ color: 0x1d2b38, roughness: 0.95 });
  for (const side of [-1, 1]) {
    const shin = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.055, 0.36, 8), shinMat);
    shin.position.set(side * 0.085, 0.24, 0.02);
    root.add(shin);

    const boot = new THREE.Mesh(new THREE.BoxGeometry(0.115, 0.1, 0.2), bootMat);
    boot.position.set(side * 0.085, 0.05, 0.045);
    boot.castShadow = true;
    root.add(boot);

    // A turned-up toe, which is the whole silhouette of a boot in one wedge.
    const toe = new THREE.Mesh(new THREE.ConeGeometry(0.058, 0.1, 6), bootMat);
    toe.position.set(side * 0.085, 0.055, 0.16);
    toe.rotation.x = Math.PI / 2;
    root.add(toe);
  }

  /*
   * The hem trim is a flat band, not a torus.
   *
   * It was a gold torus for two rounds, and a torus around a wide cone sits
   * proud of the surface like a hoop dropped over the mage — from the front it
   * hovered, because the cone's radius at that height is smaller than the tube's
   * ring. A shallow cylinder ring in the same radius as the hem hugs it exactly,
   * and reads as cloth bound in metal rather than as jewellery.
   */
  const hemTrim = new THREE.Mesh(
    new THREE.CylinderGeometry(0.401, 0.406, 0.05, 22, 1, true),
    new THREE.MeshStandardMaterial({
      color: TRIM,
      roughness: 0.34,
      metalness: 0.8,
      side: THREE.DoubleSide,
    }),
  );
  hemTrim.position.y = 0.04;
  hemTrim.scale.set(1, 1, 0.86);
  root.add(hemTrim);

  /*
   * Overskirt: a shorter, slightly proud layer of cloth ending at the knee.
   *
   * This is what gives the robe a waist. Without it the eye runs from shoulder
   * to floor in one sweep and the figure has no middle.
   */
  // Its hem: the same shape trick, small.
  const overHem = new THREE.Mesh(
    new THREE.CylinderGeometry(0.307, 0.311, 0.026, 20, 1, true),
    new THREE.MeshStandardMaterial({
      color: TRIM,
      roughness: 0.34,
      metalness: 0.8,
      side: THREE.DoubleSide,
    }),
  );
  overHem.position.y = 0.5;
  overHem.scale.set(1, 1, 0.86);
  root.add(overHem);

  // ------------------------------------------------------------- upper body
  /*
   * The torso is a tapered barrel, not a capsule.
   *
   * A capsule is the same width at the shoulders and the waist, so with a robe
   * over it the whole upper body was a cylinder and the mage read as a barrel on
   * a cone. Shoulder 0.29 down to waist 0.21 gives a chest, a taper, and a waist
   * for the belt to cinch.
   */
  /*
   * The trunk is one lathed profile from the shoulders to the hem.
   *
   * It used to be four separate cylinders — torso, hips, skirt, overskirt —
   * stacked so their ends met. Stacked cylinders only line up if every radius
   * agrees to the millimetre, and with a scale on some of them and not others
   * they never did: the waist had a step, the belt floated over it, and from the
   * side you could see where one tube stopped and the next began. A lathe takes
   * a single outline and revolves it, so the body is continuous by construction.
   */
  const trunkProfile = [
    new THREE.Vector2(0.0, 0.0), // closed at the hem: no hole to see up
    new THREE.Vector2(0.398, 0.0), // hem — the widest point of the figure
    new THREE.Vector2(0.372, 0.19), // the flare easing back in
    new THREE.Vector2(0.313, 0.46), // knee
    new THREE.Vector2(0.268, 0.7), // thigh
    new THREE.Vector2(0.222, 0.86), // waist (narrowest)
    new THREE.Vector2(0.248, 0.98), // ribs
    new THREE.Vector2(0.288, 1.13), // chest
    new THREE.Vector2(0.278, 1.25), // upper chest
    new THREE.Vector2(0.213, 1.33), // shoulder shelf
    new THREE.Vector2(0.0, 1.33), // closed at the neck
  ];
  const torso = new THREE.Mesh(new THREE.LatheGeometry(trunkProfile, 20), robeMat);
  torso.scale.set(1, 1, 0.86);
  torso.castShadow = true;
  root.add(torso);

  // Chest plate: a slightly proud panel so the torso is not one smooth taper.
  const chestMat = new THREE.MeshStandardMaterial({ color: ROBE_DARK, roughness: 0.9, side: THREE.DoubleSide });
  const chest = new THREE.Mesh(
    new THREE.CylinderGeometry(0.288, 0.245, 0.26, 14, 1, true, -1.25, 2.5),
    chestMat,
  );
  chest.position.y = 1.2;
  chest.scale.set(1, 1, 0.87);
  root.add(chest);

  // Belt, cinched at the narrowest point.
  const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.222, 0.222, 0.085, 16), beltMat);
  belt.position.y = 0.895;
  belt.scale.set(1, 1, 0.82);
  root.add(belt);

  const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.062, 0.026), trimMat);
  buckle.position.set(0, 0.895, 0.185);
  root.add(buckle);

  // ---------------------------------------------------------------- shoulders
  /*
   * The mantle is the one hard horizontal in the whole silhouette, and the old
   * one was a flat disc lying on the shoulders like a plate. Angling the walls
   * outward as they fall, and stopping it well above the elbow, turns it into
   * cloth hanging off a yoke.
   */
  const yoke = new THREE.Mesh(new THREE.CylinderGeometry(0.175, 0.262, 0.13, 16), robeDarkMat);
  yoke.position.y = 1.412;
  yoke.scale.set(1, 1, 0.84);
  yoke.castShadow = true;
  root.add(yoke);

  /*
   * A full ring, not a cut arc.
   *
   * The mantle used to be a partial cylinder open at the front, and its two cut
   * ends sat right on the shoulders as vertical seams — at the scale the wardrobe
   * uses, a flat wall of geometry with a hard step in it. A closed ring has no
   * ends to show, and the "open at the front" job is done instead by the cape at
   * the back, which is where a mantle actually hangs.
   */
  const mantle = new THREE.Mesh(
    new THREE.CylinderGeometry(0.252, 0.302, 0.185, 20),
    new THREE.MeshStandardMaterial({
      color: ROBE,
      roughness: 0.9,
      side: THREE.DoubleSide,
    }),
  );
  mantle.position.y = 1.36;
  mantle.scale.set(1, 1, 0.88);
  mantle.castShadow = true;
  root.add(mantle);

  // A thin band at the mantle's edge, not a hoop: same radius as the cloth.
  const mantleTrim = new THREE.Mesh(
    new THREE.CylinderGeometry(0.309, 0.313, 0.03, 20, 1, true),
    new THREE.MeshStandardMaterial({
      color: TRIM,
      roughness: 0.34,
      metalness: 0.8,
      side: THREE.DoubleSide,
    }),
  );
  mantleTrim.position.y = 1.257;
  mantleTrim.scale.set(1, 1, 0.88);
  root.add(mantleTrim);

  // A clasp holding the mantle shut at the throat.
  const clasp = new THREE.Mesh(new THREE.OctahedronGeometry(0.04, 0), trimMat);
  clasp.position.set(0, 1.405, 0.2);
  root.add(clasp);

  // --------------------------------------------------------------------- head
  const head = new THREE.Group();
  head.position.y = 1.665;
  root.add(head);

  /*
   * The head was 0.155 radius on a 1.7 m body — about a 9.5-head figure, which
   * is a fashion sketch, not a person. It read as a tiny ball on a bell. At 0.185
   * the figure is seven and a half heads, which is the heroic-but-human range
   * every stylised game character sits in.
   */
  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.185, 16, 14), skinMat);
  skull.scale.set(1, 1.06, 0.96);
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
  // A neck, mostly hidden by the collar, so the turn of the jaw has something
  // under it. Without one the head floats a visible gap above the shoulders.
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.098, 0.24, 10), skinMat);
  neck.position.y = -0.2;
  neck.scale.set(1, 1, 0.9);
  head.add(neck);

  /*
   * A raised collar standing around the neck. This is the piece that makes a
   * robed mage read as *wearing* a robe: without it the head appears to sprout
   * directly from the shoulders, which is what made the old model look like a
   * chess piece.
   */
  const collar = new THREE.Mesh(
    new THREE.CylinderGeometry(0.112, 0.138, 0.1, 16, 1, true, Math.PI * 0.58, Math.PI * 1.84),
    new THREE.MeshStandardMaterial({ color: ROBE_DARK, roughness: 0.92, side: THREE.DoubleSide }),
  );
  collar.position.y = -0.225;
  collar.scale.set(1, 1, 0.92);
  head.add(collar);

  const faceMat = new THREE.MeshStandardMaterial({ color: 0x2a1a14, roughness: 0.6 });
  /*
   * The eyes are an almond of skin-tone lid set into a dark socket, with a small
   * bright specular dot. Two flat black dots on a sphere (the old face) read as
   * beads stuck on; an eyelid over a dark eye reads as a look.
   */
  const eyeGeo = new THREE.SphereGeometry(0.026, 10, 8);
  const glintMat = new THREE.MeshBasicMaterial({ color: 0xf3ece2 });
  const glintGeo = new THREE.SphereGeometry(0.0068, 5, 4);
  for (const side of [-1, 1]) {
    const eye = new THREE.Mesh(eyeGeo, faceMat);
    eye.position.set(side * 0.066, 0.012, 0.158);
    eye.scale.set(1, 0.86, 0.6);
    head.add(eye);

    const glint = new THREE.Mesh(glintGeo, glintMat);
    glint.position.set(side * 0.074, 0.021, 0.182);
    head.add(glint);

    // A lower lid in skin tone catches light under the eye and stops the socket
    // reading as a hole punched through the face.
    const lid = new THREE.Mesh(new THREE.SphereGeometry(0.03, 9, 6, 0, Math.PI * 2, 0, Math.PI * 0.5), skinMat);
    lid.position.set(side * 0.066, 0.001, 0.152);
    lid.rotation.x = Math.PI;
    lid.scale.set(1, 0.7, 0.55);
    head.add(lid);
  }
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.027, 0.058, 8), skinMat);
  nose.position.set(0, -0.034, 0.182);
  nose.rotation.x = Math.PI / 2.2;
  head.add(nose);

  /*
   * Brows. Two short bars over the eyes do more for a low-poly face than any
   * amount of extra geometry: they give the head a default expression (alert
   * rather than blank) and they catch the key light, which stops the face
   * reading as a smooth ball at turntable distance.
   */
  const browGeo = new THREE.BoxGeometry(0.05, 0.011, 0.012);
  for (const side of [-1, 1]) {
    const brow = new THREE.Mesh(browGeo, faceMat);
    brow.position.set(side * 0.066, 0.056, 0.168);
    // Angled *down* toward the nose: the old ones tilted the other way and gave
    // the mage a permanently worried expression.
    brow.rotation.z = side * 0.2;
    head.add(brow);
  }

  // A mouth line, barely there: enough to break the jaw's silhouette.
  const mouth = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.007, 0.009), faceMat);
  mouth.position.set(0, -0.104, 0.163);
  head.add(mouth);

  /*
   * Beard. The archetype is a wizard, and a wizard without a beard is a person
   * in a robe. A tapered cone under the jaw reads as one from every angle the
   * turntable uses, and it hides the join between head and shoulders.
   */
  const beardMat = new THREE.MeshStandardMaterial({ color: 0xb8b2a6, roughness: 0.97 });
  /*
   * The beard is three overlapping cones rather than one.
   *
   * A single cone under the jaw is a triangle glued to a ball. Three, at
   * different lengths and slightly different z, give a ragged lower edge — and
   * the lower edge is the only part of a beard you actually see at distance.
   */
  /*
   * A cone points *up* out of the box, so a beard built on one has its apex at
   * the top and its wide base at the bottom — which is a pyramid, and worse, the
   * apex disappears inside the skull so all that shows is the base, reading as a
   * pale slice of neck. Flipping it puts the wide edge along the jaw where the
   * hair actually starts and the point at the chin, which is a beard.
   */
  /*
   * The beard is a jaw wrap plus a taper, not a cone.
   *
   * A cone has to be wide enough to meet the cheeks at the top, and once it is,
   * its rim shows all the way round the face and the whole thing reads as a
   * funnel or a lampshade — the last two attempts both did. A beard only exists
   * on the lower half of a head, so the mass is a sphere cut to the jaw line,
   * flattened front-to-back, with a tapered tip below it for the length.
   */
  const jawWrap = new THREE.Mesh(
    new THREE.SphereGeometry(0.178, 16, 10, 0, Math.PI * 2, Math.PI * 0.56, Math.PI * 0.44),
    beardMat,
  );
  jawWrap.position.set(0, -0.028, 0.016);
  jawWrap.scale.set(0.99, 1.16, 0.94);
  jawWrap.castShadow = true;
  head.add(jawWrap);

  // The length: a flattened taper hanging under the chin.
  const beard = new THREE.Mesh(new THREE.ConeGeometry(0.115, 0.3, 12), beardMat);
  beard.position.set(0, -0.315, 0.045);
  beard.rotation.set(Math.PI - 0.08, 0, 0);
  beard.scale.set(1, 1, 0.66);
  beard.castShadow = true;
  head.add(beard);
  // Two strands at the corners so the cone is not a perfect triangle.
  for (const side of [-1, 1]) {
    const lock = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.22, 7), beardMat);
    lock.position.set(side * 0.082, -0.255, 0.09);
    lock.rotation.set(Math.PI - 0.06, 0, side * 0.16);
    lock.scale.set(1, 1, 0.7);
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
        hood.position.set(0, 0.062, -0.038);
        hood.rotation.x = -0.22;
        hood.scale.set(1.06, 1.02, 1.04);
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
  /*
   * The arms are the part of a robed figure that says whether it is alive, so
   * they get a shoulder, a sleeve that widens toward the cuff, and a hand. The
   * old arm was a narrow capsule with the same radius top and bottom, hung out
   * at 0.315 from a body that is 0.29 at the shoulder — it floated clear of the
   * body with a visible gap at the armpit, which is why the mage looked like it
   * had sausages pinned to its sides.
   *
   * The fix is to start the sleeve *inside* the shoulder and let it taper down,
   * so the join is buried in the mantle and the widest point is at the elbow.
   */
  const arms = {};
  const sleeveMat = new THREE.MeshStandardMaterial({ color: ROBE, roughness: 0.9 });
  for (const side of [-1, 1]) {
    const arm = new THREE.Group();
    // Inside the mantle's 0.345 radius: the top of the sleeve is hidden.
    arm.position.set(side * 0.283, 1.388, 0.005);
    root.add(arm);

    /*
     * The shoulder is a ball, not the flat cap of a cylinder.
     *
     * A cylinder hanging from a group origin shows its open top face as a disc
     * floating beside the neck, which is what made the arms look bolted on. A
     * sphere at the joint buries that edge in the mantle and gives the arm a
     * rounded deltoid, which is the shape the eye expects at a shoulder.
     */
    const shoulder = new THREE.Mesh(new THREE.SphereGeometry(0.092, 10, 8), sleeveMat);
    shoulder.position.y = -0.005;
    shoulder.scale.set(1, 0.94, 1);
    shoulder.castShadow = true;
    arm.add(shoulder);

    // Sleeve: wide at the shoulder, gathered at the wrist.
    const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.088, 0.06, 0.37, 12), sleeveMat);
    upper.position.y = -0.19;
    upper.castShadow = true;
    // Rolled outward a few degrees: a sleeve that hangs dead vertical reads as
    // a pipe, and a real arm clears its own ribs.
    upper.rotation.z = side * 0.055;
    arm.add(upper);

    /*
     * A turned-back cuff. Cuffs are one of the few places a robe can afford a
     * second colour without looking striped, and they put a bright line at the
     * wrist that reads at arena distance.
     */
    const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.064, 0.075, 12), robeDarkMat);
    cuff.position.y = -0.385;
    arm.add(cuff);

    const cuffTrim = new THREE.Mesh(
      new THREE.CylinderGeometry(0.081, 0.079, 0.016, 10, 1, true),
      new THREE.MeshStandardMaterial({
        color: TRIM,
        roughness: 0.34,
        metalness: 0.8,
        side: THREE.DoubleSide,
      }),
    );
    cuffTrim.position.y = -0.422;
    arm.add(cuffTrim);

    // The hand, a little blockier than a sphere so it reads as a fist.
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.056, 10, 8), skinMat);
    hand.position.y = -0.478;
    hand.scale.set(0.92, 1.12, 0.86);
    hand.castShadow = true;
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
        // The trunk's darker layer: the slit and the chest panel pick this up so
        // a robe change repaints the whole outfit, not just its outer surface.
        const blend = new THREE.Color(look.robeDark).lerp(new THREE.Color(look.robe), 0.3);
        slitMat.color.copy(blend);
        chestMat.color.setHex(look.robeDark);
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
