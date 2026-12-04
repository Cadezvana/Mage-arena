/**
 * MAGE ARENA — the player character model.
 *
 * A slim robed mage, seen only in third person (mirror) or in the wand hand.
 * Built low-poly to match the arena's faceted style: a tall tapered robe, a
 * hooded head, and two sleeved arms. The whole thing hangs from a pivot at the
 * hips so the walk cycle can swing it without the feet sliding.
 */
import * as THREE from 'three';
import { createWandModel } from './wand-model.js';

const ROBE = 0x2f4a63;
const ROBE_DARK = 0x22374a;
const TRIM = 0xc9a86a;
const SKIN = 0xc08464;
const BELT = 0x8a5a3a;

/*
 * The player's own body is drawn smaller than life.
 *
 * The camera sits at eye height inside the head, so a true-scale torso presses
 * against the near plane and the robe fills the bottom third of the screen. At
 * 0.62 it reads correctly when you look down at yourself.
 *
 * This is a *first-person* correction and nothing else. The same number was
 * being applied to other players' bodies, which are viewed from outside — so
 * every mage you met in a duel was a two-thirds-scale doll, and the one thing you
 * need to judge in a fight (how tall the other person is, and therefore whether
 * your bolt is going to clear their head) was wrong by a third.
 */
const BODY_SCALE = 0.62;

/**
 * The scale another player's body should be drawn at.
 *
 * Full size: a remote mage is seen from outside, at range, and has to look like
 * a person standing on the same ground as you.
 */
export const REMOTE_BODY_SCALE = 1;

// One soft, reusable particle texture for every character and aura. It does not
// depend on a DOM canvas, so previews and headless geometry tests use it too.
let auraParticleTexture;
function getAuraParticleTexture() {
  if (auraParticleTexture) return auraParticleTexture;
  const size = 64;
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const dx = (x + 0.5 - size / 2) / (size / 2);
    const dy = (y + 0.5 - size / 2) / (size / 2);
    const d = Math.sqrt(dx * dx + dy * dy);
    const alpha = Math.pow(Math.max(0, 1 - d), 2.2);
    const i = (y * size + x) * 4;
    data[i] = data[i + 1] = data[i + 2] = 255;
    data[i + 3] = Math.round(alpha * 255);
  }
  auraParticleTexture = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  auraParticleTexture.needsUpdate = true;
  return auraParticleTexture;
}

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
    new THREE.CylinderGeometry(0.208, 0.352, 0.86, 6, 1, true, -0.09, 0.18),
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
    new THREE.CylinderGeometry(0.354, 0.359, 0.05, 24, 1, true),
    new THREE.MeshStandardMaterial({
      color: TRIM,
      roughness: 0.34,
      metalness: 0.8,
      side: THREE.DoubleSide,
    }),
  );
  hemTrim.position.y = 0.045;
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
    new THREE.CylinderGeometry(0.286, 0.29, 0.026, 20, 1, true),
    new THREE.MeshStandardMaterial({
      color: TRIM,
      roughness: 0.34,
      metalness: 0.8,
      side: THREE.DoubleSide,
    }),
  );
  overHem.position.y = 0.52;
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
  /*
   * A hem that is a hem, not a cone.
   *
   * The old profile was one straight taper from a 0.398 hem to a 0.213 shoulder
   * shelf — a bell, and at turntable distance it read as exactly that: a robed
   * traffic cone with a face on the narrow end. Real clothing does not taper
   * linearly, it *breaks*: the cloth falls from the shoulders almost straight,
   * gathers at the waist, and then flares only in the last third. The three
   * things that make the difference are a knee that is wider than the thigh, an
   * ankle that is wider than the knee (the hem pooling on the ground), and a
   * waist that is genuinely narrow rather than merely the midpoint of an
   * interpolation.
   *
   * Heights are in the same 0-to-1.33 frame as before, so every joint, trim and
   * accessory below keeps its position.
   */
  const trunkProfile = [
    new THREE.Vector2(0.0, 0.0), // closed at the hem: no hole to see up
    new THREE.Vector2(0.352, 0.0), // the hem, pooled on the floor
    new THREE.Vector2(0.336, 0.055), // it draws in immediately above the pool
    new THREE.Vector2(0.302, 0.24), // ankle level
    new THREE.Vector2(0.288, 0.4), // the calf, where a robe gathers
    new THREE.Vector2(0.283, 0.52), // knee — the widest point above the hem
    new THREE.Vector2(0.262, 0.68), // thigh
    new THREE.Vector2(0.231, 0.82), // hip
    new THREE.Vector2(0.203, 0.9), // waist (narrowest)
    new THREE.Vector2(0.216, 0.99), // the ribs opening out
    new THREE.Vector2(0.243, 1.1), // chest
    new THREE.Vector2(0.251, 1.19), // upper chest — the widest of the torso
    new THREE.Vector2(0.239, 1.27), // the shoulder shelf itself
    new THREE.Vector2(0.185, 1.32), // the trapezius, sloping into the neck
    new THREE.Vector2(0.0, 1.34), // closed at the neck
  ];
  const robeGeometry = new THREE.LatheGeometry(trunkProfile, 48);
  const clothVertices = robeGeometry.attributes.position;
  for (let i = 0; i < clothVertices.count; i++) {
    const x = clothVertices.getX(i), y = clothVertices.getY(i), z = clothVertices.getZ(i);
    const angle = Math.atan2(z, x);
    const fold = 1 + Math.sin(angle * 10 + 0.3) * 0.045 * Math.max(0, 1 - y / 0.9);
    clothVertices.setX(i, x * fold); clothVertices.setZ(i, z * fold);
  }
  robeGeometry.computeVertexNormals();
  const torso = new THREE.Mesh(robeGeometry, robeMat);
  torso.name = 'robe-folded-body';
  torso.scale.set(1, 1, 0.86);
  torso.castShadow = true;
  root.add(torso);

  // Chest plate: a slightly proud panel so the torso is not one smooth taper.
  const chestMat = new THREE.MeshStandardMaterial({ color: ROBE_DARK, roughness: 0.9, side: THREE.DoubleSide });
  const chest = new THREE.Mesh(
    new THREE.CylinderGeometry(0.2525, 0.2255, 0.31, 20, 1, true, -1.16, 2.32),
    chestMat,
  );
  chest.position.y = 1.135;
  chest.scale.set(1, 1, 0.87);
  root.add(chest);

  // Raised fastening and fine embroidery sit just ahead of the chest panel,
  // separated from the cloth rather than sharing its surface (no z-fighting).
  const brooch = new THREE.Mesh(new THREE.OctahedronGeometry(0.035, 0), trimMat);
  brooch.position.set(0, 1.18, 0.229);
  brooch.scale.set(0.8, 1.25, 0.4);
  root.add(brooch);
  for (const side of [-1, 1]) {
    const x = side * 0.085;
    const points = [[1.00, 0.228], [1.08, 0.235], [1.16, 0.244]].map(([y, r]) =>
      new THREE.Vector3(x, y, Math.sqrt(r * r - x * x) * 0.87 + 0.008));
    const seam = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), 12, 0.004, 5), trimMat);
    root.add(seam);
  }

  // Embroidered seams follow the flare of the skirt, set just off the
  // curved surface so they remain visible without flickering through the robe.
  for (const side of [-1, 1]) {
    const points = [[0.08, 0.339], [0.24, 0.305], [0.4, 0.291],
      [0.52, 0.286], [0.68, 0.265], [0.8, 0.237]].map(([y, r]) => {
      const x = side * 0.1;
      return new THREE.Vector3(x, y, Math.sqrt(r * r - x * x) * 0.86 + 0.009);
    });
    const seam = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), 24, 0.0035, 5), trimMat);
    root.add(seam);
  }

  // Two overlapping hanging front panels read as layered fabric, not a cone.
  // Follow the body contour so the hems stay attached for every robe palette.
  for (const side of [-1, 1]) {
    const vertices = [], indices = [];
    const rows = [[.1, .33, .16], [.25, .307, .145], [.45, .289, .13],
      [.65, .268, .11], [.84, .228, .075]];
    rows.forEach(([y, radius, width], row) => {
      for (const edge of [0, 1]) {
        const x = side * (edge ? width : .015);
        const z = Math.sqrt(Math.max(0, radius * radius - x * x)) * .86 + .018;
        vertices.push(x, y, z);
      }
      if (row) { const a = (row - 1) * 2, b = row * 2; indices.push(a, a + 1, b, a + 1, b + 1, b); }
    });
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
    geometry.setIndex(indices); geometry.computeVertexNormals();
    const panel = new THREE.Mesh(geometry, chestMat);
    panel.name = side < 0 ? 'robe-left-panel' : 'robe-right-panel';
    root.add(panel);
  }

  // Belt, cinched at the narrowest point.
  const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.206, 0.206, 0.082, 18), beltMat);
  belt.position.y = 0.9;
  belt.scale.set(1, 1, 0.82);
  root.add(belt);

  const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.072, 0.058, 0.024), trimMat);
  buckle.position.set(0, 0.9, 0.172);
  root.add(buckle);

  // ---------------------------------------------------------------- shoulders
  /*
   * The mantle is the one hard horizontal in the whole silhouette, and the old
   * one was a flat disc lying on the shoulders like a plate. Angling the walls
   * outward as they fall, and stopping it well above the elbow, turns it into
   * cloth hanging off a yoke.
   */
  /*
   * A shallow collar band where the mantle meets the neck.
   *
   * The old yoke was the "plate on the shoulders" the mantle replaced, and with
   * a lathed mantle above it the two disagreed about where the shoulder began.
   * What is left is the small band a cloak is actually fastened at — its job is
   * to hide the join between the mantle's neck opening and the body.
   */
  const yoke = new THREE.Mesh(new THREE.CylinderGeometry(0.128, 0.146, 0.045, 18), robeDarkMat);
  yoke.position.y = 1.462;
  yoke.scale.set(1, 1, 0.94);
  root.add(yoke);

  /*
   * The mantle is a lathed cap, not a cylinder.
   *
   * It was also once a partial cylinder open at the front, whose two cut ends sat
   * on the shoulders as vertical seams; a closed ring has no ends to show, and
   * the "open at the front" job is done by the way the cloth hangs rather than by
   * a hole in it.
   *
   * A straight-sided cylinder ending in a flat annulus is a bottle shoulder: the
   * profile view showed a hard horizontal shelf with a vertical wall under it,
   * which is the one shape a cloak never makes. A cloak falls *away* from the
   * neck — steep at the top, gathering pace as it goes, with the hem curling a
   * little back under itself.
   *
   * The profile is shared with the body underneath so the two cannot separate,
   * and it is revolved rather than built from stacked tubes for the same reason
   * the trunk is: a lathe has no seams to line up.
   */
  /*
   * The shape: a *drop*, not a dish.
   *
   * The first lathe still read as a flared collar from the side, because its
   * profile was almost horizontal — every point within 0.02 of the same height,
   * which is a plate however you revolve it. Cloth falls: from the neck it goes
   * out *and down* at roughly forty-five degrees, then steepens toward vertical
   * as it hangs. That is the difference between a cloak and a lampshade, and it
   * is entirely in the profile.
   *
   * The hem is 0.34 lower than the neck here rather than 0.19, which puts the
   * cloak's edge over the top of the arm instead of level with the shoulder.
   */
  const mantleProfile = [
    new THREE.Vector2(0.0, 0.0), // closed at the collar
    new THREE.Vector2(0.118, 0.0), // the neck opening
    new THREE.Vector2(0.155, 0.048), // the shoulder line, already falling
    new THREE.Vector2(0.207, 0.135), // over the deltoid
    new THREE.Vector2(0.243, 0.212), // the body of the fall
    new THREE.Vector2(0.262, 0.272), // nearly vertical at the hem
    new THREE.Vector2(0.259, 0.286), // the hem edge
    new THREE.Vector2(0.243, 0.298), // turned under, one step inside
    new THREE.Vector2(0.0, 0.302), // closed underneath
  ];
  const mantle = new THREE.Mesh(
    new THREE.LatheGeometry(mantleProfile, 26),
    new THREE.MeshStandardMaterial({
      color: ROBE,
      roughness: 0.9,
      side: THREE.DoubleSide,
    }),
  );
  mantle.position.y = 1.145;
  mantle.scale.set(1, 1, 0.88);
  mantle.castShadow = true;
  root.add(mantle);

  /*
   * The mantle's edge is *cloth*, not metal.
   *
   * It had a gold band around the hem for two rounds, and in the turntable it was
   * the single strongest tell that the figure was assembled rather than worn: a
   * machined ring floating exactly level around a falling cloak reads as a hoop
   * dropped over the shoulders. Real robes bind their hem *inside*, and the edge
   * you see from outside is a fold. A second lathe of the same profile, scaled a
   * hair outward and stopping just short of the hem, gives that fold in the
   * darker cloth — no metal, no level line, no hoop.
   */
  const mantleTrim = new THREE.Mesh(
    new THREE.LatheGeometry(
      [
        new THREE.Vector2(0.118, 0.0),
        new THREE.Vector2(0.156, 0.048),
        new THREE.Vector2(0.209, 0.135),
        new THREE.Vector2(0.245, 0.212),
        new THREE.Vector2(0.2645, 0.272),
        new THREE.Vector2(0.2665, 0.288),
        new THREE.Vector2(0.0, 0.288),
      ],
      26,
    ),
    new THREE.MeshStandardMaterial({
      color: ROBE_DARK,
      roughness: 0.94,
      side: THREE.DoubleSide,
    }),
  );
  mantleTrim.position.y = 1.145;
  mantleTrim.scale.set(1, 1, 0.88);
  root.add(mantleTrim);

  // A clasp holding the mantle shut at the throat.
  const clasp = new THREE.Mesh(new THREE.OctahedronGeometry(0.04, 0), trimMat);
  clasp.position.set(0, 1.408, 0.181);
  root.add(clasp);

  // --------------------------------------------------------------------- head
  /*
   * The head, sized and seated.
   *
   * It was 0.185 radius on a body whose shoulders are 0.25 wide and whose total
   * height is 1.34 — a head that was wider than the shoulder shelf, which is why
   * the figure in the turntable read as a bollard with a face. Human proportion
   * from a front view is roughly *one head wide per three shoulder widths* for a
   * stylised character; at 0.148 radius the skull is 0.296 across against a 0.5
   * shoulder, which is where it belongs.
   *
   * It also sat 0.335 above the shoulder shelf, leaving a visible neck of empty
   * air. Dropping it to 1.6 closes that to 0.26 and lets the collar do its job.
   */
  const HEAD_Y = 1.585;
  const head = new THREE.Group();
  head.position.y = HEAD_Y;
  root.add(head);

  /*
   * The head was 0.155 radius on a 1.7 m body — about a 9.5-head figure, which
   * is a fashion sketch, not a person. It read as a tiny ball on a bell. At 0.185
   * the figure is seven and a half heads, which is the heroic-but-human range
   * every stylised game character sits in.
   */
  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.148, 18, 16), skinMat);
  skull.scale.set(1, 1.08, 0.98);
  skull.name = 'character-skull';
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
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.084, 0.22, 12), skinMat);
  neck.position.y = -0.17;
  neck.scale.set(1, 1, 0.9);
  head.add(neck);

  /*
   * A raised collar standing around the neck. This is the piece that makes a
   * robed mage read as *wearing* a robe: without it the head appears to sprout
   * directly from the shoulders, which is what made the old model look like a
   * chess piece.
   */
  const collar = new THREE.Mesh(
    new THREE.CylinderGeometry(0.105, 0.142, 0.135, 20, 1, true, Math.PI * 0.62, Math.PI * 1.76),
    new THREE.MeshStandardMaterial({ color: ROBE_DARK, roughness: 0.92, side: THREE.DoubleSide }),
  );
  collar.position.y = -0.172;
  collar.scale.set(1, 1, 0.92);
  head.add(collar);

  // Small ears give the head a readable profile beneath open headwear.
  for (const side of [-1, 1]) {
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.026, 10, 8), skinMat);
    ear.position.set(side * 0.144, -0.012, 0);
    ear.scale.set(0.65, 1.25, 0.62);
    head.add(ear);
  }

  const faceMat = new THREE.MeshStandardMaterial({ color: 0x2a1a14, roughness: 0.6 });
  /*
   * The eyes are an almond of skin-tone lid set into a dark socket, with a small
   * bright specular dot. Two flat black dots on a sphere (the old face) read as
   * beads stuck on; an eyelid over a dark eye reads as a look.
   */
  const eyeGeo = new THREE.SphereGeometry(0.0205, 12, 10);
  const glintMat = new THREE.MeshBasicMaterial({ color: 0xf3ece2 });
  const glintGeo = new THREE.SphereGeometry(0.0054, 6, 5);
  for (const side of [-1, 1]) {
    const eye = new THREE.Mesh(eyeGeo, faceMat);
    eye.position.set(side * 0.053, 0.01, 0.126);
    eye.scale.set(1, 0.84, 0.62);
    head.add(eye);

    const glint = new THREE.Mesh(glintGeo, glintMat);
    glint.position.set(side * 0.059, 0.017, 0.145);
    head.add(glint);

    // A lower lid in skin tone catches light under the eye and stops the socket
    // reading as a hole punched through the face.
    const lid = new THREE.Mesh(new THREE.SphereGeometry(0.024, 10, 7, 0, Math.PI * 2, 0, Math.PI * 0.5), skinMat);
    lid.position.set(side * 0.053, 0.0, 0.121);
    lid.rotation.x = Math.PI;
    lid.scale.set(1, 0.7, 0.55);
    head.add(lid);
  }
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.0215, 0.048, 10), skinMat);
  nose.position.set(0, -0.026, 0.145);
  nose.rotation.x = Math.PI / 2.2;
  head.add(nose);

  /*
   * Brows. Two short bars over the eyes do more for a low-poly face than any
   * amount of extra geometry: they give the head a default expression (alert
   * rather than blank) and they catch the key light, which stops the face
   * reading as a smooth ball at turntable distance.
   */
  const browGeo = new THREE.BoxGeometry(0.041, 0.0095, 0.011);
  for (const side of [-1, 1]) {
    const brow = new THREE.Mesh(browGeo, faceMat);
    brow.position.set(side * 0.053, 0.045, 0.134);
    // Angled *down* toward the nose: the old ones tilted the other way and gave
    // the mage a permanently worried expression.
    brow.rotation.z = side * 0.2;
    head.add(brow);
  }

  // A mouth line, barely there: enough to break the jaw's silhouette.
  const mouth = new THREE.Mesh(new THREE.BoxGeometry(0.034, 0.0062, 0.008), faceMat);
  mouth.position.set(0, -0.083, 0.13);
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
    new THREE.SphereGeometry(0.143, 18, 12, 0, Math.PI * 2, Math.PI * 0.55, Math.PI * 0.45),
    beardMat,
  );
  jawWrap.position.set(0, -0.022, 0.013);
  jawWrap.scale.set(0.99, 1.15, 0.94);
  jawWrap.castShadow = true;
  head.add(jawWrap);

  // The length: a flattened taper hanging under the chin.
  const beard = new THREE.Mesh(new THREE.ConeGeometry(0.092, 0.245, 12), beardMat);
  beard.position.set(0, -0.253, 0.036);
  beard.rotation.set(Math.PI - 0.08, 0, 0);
  beard.scale.set(1, 1, 0.66);
  beard.castShadow = true;
  head.add(beard);
  // Two strands at the corners so the cone is not a perfect triangle.
  for (const side of [-1, 1]) {
    const lock = new THREE.Mesh(new THREE.ConeGeometry(0.036, 0.18, 8), beardMat);
    lock.position.set(side * 0.066, -0.205, 0.072);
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
  hatGroup.name = 'character-headwear';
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
      const child = hatGroup.children[0];
      hatGroup.remove(child);
      child.traverse((part) => part.geometry?.dispose());
    }
    for (const mat of new Set(hatMats)) mat.dispose();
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
    // Hats are authored around the head, not scaled down inside it. The hood
    // surrounds the face while brimmed hats sit a little higher on the crown.
    hatGroup.scale.setScalar(kind === 'hood' ? 1.08 : 1.16);
    hatGroup.position.y = kind === 'hood' ? 0 : 0.045;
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
      const c = new THREE.Mesh(new THREE.ConeGeometry(r, hgt, 16, 12), cloth);
      c.position.set(x, y, z);
      c.rotation.set(tilt, spin, 0);
      hatGroup.add(c);
      return c;
    };
    const brimRing = (r, y, tube = 0.018) => {
      const b = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 0.016, 22), cloth);
      b.position.y = y;
      const pos = b.geometry.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i), z = pos.getZ(i);
        const edge = Math.hypot(x, z) / r;
        pos.setY(i, pos.getY(i) + edge * edge * (0.012 * Math.sin(Math.atan2(z, x) * 2) + 0.007 * Math.cos(Math.atan2(z, x) * 3)));
      }
      b.geometry.computeVertexNormals();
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
        // An open-front shell plus a complete cap: the cloth wraps the sides
        // and back without drawing a solid sphere over the eyes and nose.
        const opening = 0.78;
        const hood = new THREE.Mesh(
          new THREE.SphereGeometry(0.188, 32, 20, Math.PI / 2 + opening,
            Math.PI * 2 - opening * 2, 0, Math.PI * 0.74), cloth,
        );
        hood.position.set(0, 0.002, -0.012);
        hatGroup.add(hood);

        const cap = new THREE.Mesh(
          new THREE.SphereGeometry(0.188, 24, 12, 0, Math.PI * 2, 0, Math.PI * 0.32), cloth,
        );
        cap.position.copy(hood.position);
        hatGroup.add(cap);

        // A soft fabric opening frames the face instead of crossing it.
        const frame = new THREE.Mesh(new THREE.TorusGeometry(0.165, 0.012, 8, 32), cloth);
        frame.position.set(0, 0.005, 0.135);
        frame.scale.set(1, 1.08, 1);
        hatGroup.add(frame);

        const tip = point(0.075, 0.27, 0, 0.225, -0.09, -0.55);
        tip.rotation.z = 0.12;
        point(0.045, 0.16, 0.01, 0.32, -0.16, -0.95);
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
        const c = new THREE.Mesh(new THREE.ConeGeometry(0.175, 0.44, 16, 12), cloth);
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
        const spire = new THREE.Mesh(new THREE.ConeGeometry(0.085, 0.2, 12, 12), cloth);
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
          const horn = new THREE.Mesh(new THREE.ConeGeometry(0.032, 0.27, 8, 12), cloth);
          horn.position.set(side * 0.13, 0.17, -0.01);
          horn.rotation.set(-0.22, 0, side * -0.62);
          hatGroup.add(horn);
        }
        break;
      }

      // Deep blue point scattered with frozen light.
      case 'starfall': {
        brimRing(0.25, 0.055);
        const c = new THREE.Mesh(new THREE.ConeGeometry(0.17, 0.4, 14, 12), cloth);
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
        const c = new THREE.Mesh(new THREE.ConeGeometry(0.165, 0.36, 16, 12), cloth);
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
        const c = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.34, 14, 12), cloth);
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
        const c = new THREE.Mesh(new THREE.ConeGeometry(0.19, 0.6, 16, 12), cloth);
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
        const c = new THREE.Mesh(new THREE.ConeGeometry(0.155, 0.32, 12, 12), cloth);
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
        const c = new THREE.Mesh(new THREE.ConeGeometry(0.17, 0.42, 14, 12), cloth);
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
        const c = new THREE.Mesh(new THREE.ConeGeometry(0.15, 0.38, 14, 12), cloth);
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
        const c = new THREE.Mesh(new THREE.ConeGeometry(0.17, 0.52, 8, 12), cloth);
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
        const c = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.46, 16, 12), cloth);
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
        const c = new THREE.Mesh(new THREE.ConeGeometry(0.17, 0.4, 14, 12), cloth);
        c.position.y = 0.24;
        hatGroup.add(c);
      }
    }
    // Bend cloth points continuously from a fixed base to a soft, crooked tip.
    // Star embroidery is attached to the surface and shares the hat accent.
    const decorated = new Set(['brim', 'conical', 'starfall', 'grand', 'stellar', 'stormhelm', 'halospire']);
    for (const cone of [...hatGroup.children]) {
      if (!cone.isMesh || cone.material !== cloth || cone.geometry.type !== 'ConeGeometry') continue;
      const { radius, height } = cone.geometry.parameters;
      if (height < .26) continue;
      const bend = kind === 'grand' ? .13 : kind === 'starfall' ? -.10 : .07;
      const pos = cone.geometry.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        const t = Math.max(0, Math.min(1, (pos.getY(i) + height / 2) / height));
        pos.setX(i, pos.getX(i) + bend * t * t);
        pos.setZ(i, pos.getZ(i) - .035 * t * t);
      }
      cone.geometry.computeVertexNormals();
      cone.name = 'hat-curved-point';
      if (!decorated.has(kind)) continue;
      const starShape = new THREE.Shape();
      for (let j = 0; j < 10; j++) {
        const a = Math.PI / 2 + j * Math.PI / 5, r = j % 2 ? .008 : .018;
        if (!j) starShape.moveTo(Math.cos(a) * r, Math.sin(a) * r);
        else starShape.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      }
      starShape.closePath();
      for (let i = 0; i < 9; i++) {
        const t = .17 + (i % 3) * .18;
        const angle = (Math.floor(i / 3) / 3) * Math.PI * 2 + (i % 3) * .45;
        const r = radius * (1 - t) + .004;
        const star = new THREE.Mesh(new THREE.ShapeGeometry(starShape), metal);
        star.position.set(Math.sin(angle) * r + bend * t * t, -height / 2 + t * height,
          Math.cos(angle) * r - .035 * t * t);
        star.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), new THREE.Vector3(Math.sin(angle), radius / height, Math.cos(angle)).normalize());
        star.name = 'hat-star-embroidery'; cone.add(star);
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
  const cuffMat = new THREE.MeshStandardMaterial({ color: ROBE_DARK, roughness: 0.92 });
  const trimMetalMat = new THREE.MeshStandardMaterial({
    color: TRIM,
    roughness: 0.34,
    metalness: 0.8,
    side: THREE.DoubleSide,
  });

  for (const side of [-1, 1]) {
    /*
     * An arm with a joint in it.
     *
     * The old arm was one cylinder from the shoulder to the wrist — which is not
     * what an arm looks like, and at the wardrobe's distance it is the single
     * thing that made the mage read as a doll. An arm has a *shoulder*, an upper
     * arm that hangs near-vertical, an elbow that sits proud of the body, and a
     * forearm that angles inward and forward toward wherever the hand is doing
     * something. Three segments, each a slightly different width, is the whole
     * difference between a sleeve and a limb.
     *
     * The elbow is also where a robe gathers: the sleeve is full down to it and
     * then narrows into the cuff, so the widest point of the arm is the joint
     * rather than the shoulder. That is the silhouette every robed figure in
     * every painting has, and it costs two extra cylinders.
     */
    const arm = new THREE.Group();
    arm.position.set(side * 0.243, 1.372, 0.004);
    root.add(arm);

    /*
     * The shoulder is a ball, not the flat cap of a cylinder.
     *
     * A cylinder hanging from a group origin shows its open top face as a disc
     * floating beside the neck, which is what made the arms look bolted on. A
     * sphere at the joint buries that edge in the mantle and gives the arm a
     * rounded deltoid, which is the shape the eye expects at a shoulder.
     */
    const shoulder = new THREE.Mesh(new THREE.SphereGeometry(0.084, 12, 10), sleeveMat);
    shoulder.position.y = -0.008;
    shoulder.scale.set(1, 0.9, 1.02);
    shoulder.castShadow = true;
    arm.add(shoulder);

    /*
     * The upper arm, angled out slightly so it clears the ribs.
     *
     * A sleeve that hangs dead vertical touches the torso all the way down,
     * which welds the arm to the body. `Z_ANGLE` opens a gap at the elbow that
     * the eye reads as a limb rather than as a seam.
     */
    /*
     * The upper arm angles *out* enough to clear the ribs, and the forearm comes
     * back in. That bend at the elbow is the whole reason the pair reads as limbs
     * rather than as two pipes: a straight line from shoulder to wrist is the one
     * thing no arm ever does.
     */
    const Z_ANGLE = 0.155;
    const upper = new THREE.Mesh(new THREE.CapsuleGeometry(0.074, 0.24, 5, 12), sleeveMat);
    upper.position.set(side * Math.sin(Z_ANGLE) * 0.17, -0.165, 0.004);
    upper.rotation.z = side * Z_ANGLE;
    upper.castShadow = true;
    arm.add(upper);

    // The elbow: a fuller bunch of cloth where the sleeve gathers.
    const elbow = new THREE.Mesh(new THREE.SphereGeometry(0.072, 12, 9), sleeveMat);
    elbow.position.set(side * Math.sin(Z_ANGLE) * 0.345, -0.335, 0.004);
    elbow.scale.set(1, 0.96, 1);
    arm.add(elbow);

    /*
     * The forearm, angling forward and — for the right arm — outward.
     *
     * The right hand is the wand hand, so its forearm carries a slight outward
     * cant that puts the hand clear of the robe; the left hangs closer to the
     * body. Both also come *forward* a little, which is what stops the pair from
     * reading as two pipes hanging straight down.
     */
    /*
     * The forearm hangs closer to vertical than the upper arm, so the wrist comes
     * back in toward the hip. On the right it also cants forward, because that is
     * the wand hand and it is forever a little in front of the body.
     */
    const forearmAngle = side > 0 ? 0.045 : -0.015;
    const forearm = new THREE.Mesh(new THREE.CylinderGeometry(0.067, 0.103, 0.27, 16, 4, true), sleeveMat);
    forearm.position.set(
      side * (Math.sin(Z_ANGLE) * 0.345 + Math.sin(forearmAngle) * 0.1),
      -0.468,
      0.026,
    );
    forearm.rotation.z = side * forearmAngle;
    // A small forward cant, so the hand sits where a hand actually sits.
    forearm.rotation.x = -0.2;
    forearm.name = 'robe-bell-sleeve';
    forearm.castShadow = true;
    arm.add(forearm);

    /*
     * A turned-back cuff. Cuffs are one of the few places a robe can afford a
     * second colour without looking striped, and they put a bright line at the
     * wrist that reads at arena distance.
     */
    const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.101, 0.106, 0.055, 16, 1, true), cuffMat);
    cuff.position.set(
      side * (Math.sin(Z_ANGLE) * 0.345 + Math.sin(forearmAngle) * 0.14),
      -0.583,
      0.05,
    );
    cuff.rotation.z = side * forearmAngle;
    cuff.rotation.x = -0.2;
    arm.add(cuff);

    const cuffTrim = new THREE.Mesh(
      new THREE.CylinderGeometry(0.108, 0.108, 0.014, 16, 1, true),
      trimMetalMat,
    );
    cuffTrim.position.copy(cuff.position);
    cuffTrim.position.y -= 0.038;
    cuffTrim.rotation.copy(cuff.rotation);
    arm.add(cuffTrim);

    /*
     * The hand: a palm, four fingers and a thumb.
     *
     * The old hand was a scaled sphere, which reads as a mitten from the front
     * and as a ball from the side. A hand is recognisable almost entirely by its
     * *outline* — a flat palm with a fan of fingers on one edge and a thumb on
     * the other — so that outline is what gets built, even at four boxes' worth
     * of geometry. Each is a capsule rather than a box so the silhouette is
     * rounded, which matters more than the polygon count at this scale.
     */
    const handGroup = new THREE.Group();
    handGroup.position.set(
      side * (Math.sin(Z_ANGLE) * 0.345 + Math.sin(forearmAngle) * 0.19),
      -0.655,
      0.064,
    );
    handGroup.rotation.z = side * forearmAngle;
    handGroup.rotation.x = -0.2;
    arm.add(handGroup);

    const palm = new THREE.Mesh(new THREE.CapsuleGeometry(0.038, 0.045, 4, 8), skinMat);
    palm.scale.set(1.0, 1.0, 0.62);
    palm.castShadow = true;
    handGroup.add(palm);

    /*
     * Four fingers, fanned.
     *
     * They are curled rather than straight — a hanging hand is never flat — so
     * each is rotated a little toward the palm and given a small downward reach.
     * The middle finger is the longest, as it should be, and the index and ring
     * sit either side of it.
     */
    const FINGER = [
      { x: -0.0245, len: 0.036, curl: 0.5 },
      { x: -0.0085, len: 0.043, curl: 0.42 },
      { x: 0.0085, len: 0.04, curl: 0.46 },
      { x: 0.0245, len: 0.031, curl: 0.58 },
    ];
    for (const f of FINGER) {
      const finger = new THREE.Mesh(new THREE.CapsuleGeometry(0.0092, f.len, 3, 6), skinMat);
      finger.position.set(f.x, -0.054 - f.len * 0.18, 0.008);
      finger.rotation.x = f.curl;
      handGroup.add(finger);
    }
    // The thumb, off the other edge and angled across the palm.
    const thumb = new THREE.Mesh(new THREE.CapsuleGeometry(0.0115, 0.038, 3, 6), skinMat);
    thumb.position.set(side * -0.036, -0.022, 0.016);
    thumb.rotation.set(0.35, 0, side * 0.85);
    handGroup.add(thumb);

    arms[side === -1 ? 'left' : 'right'] = { group: arm, upper, forearm, hand: handGroup, palm };
  }

  // The same focus model used in first person is held by the wardrobe figure.
  let heldFocus = createWandModel();
  const focusHand = arms.right.hand;
  heldFocus.group.name = 'character-held-focus';
  heldFocus.group.position.set(.005, -.02, .025);
  heldFocus.group.rotation.set(.25, 0, -.3);
  heldFocus.group.scale.setScalar(1.2);
  focusHand.add(heldFocus.group);

  // ---------------------------------------------------------------- aura
  /*
   * Each aura surrounds the whole body with softly animated light and motes,
   * with different colors and motion for each style, rather than rigid rings. The empty
   * option builds nothing; geometry is cosmetic and never affects combat.
   */
  const auraGroup = new THREE.Group();
  auraGroup.name = 'character-aura';
  root.add(auraGroup);

  let auraMats = [];
  let auraAtmosphere = null;
  function clearAura() {
    while (auraGroup.children.length) {
      const child = auraGroup.children[0];
      auraGroup.remove(child);
      child.traverse((part) => part.geometry?.dispose());
    }
    for (const mat of new Set(auraMats)) {
      if (mat.userData.ownsAuraTexture) mat.map?.dispose();
      mat.dispose();
    }
    auraMats = [];
    auraAtmosphere = null;
  }

  /** Two soft translucent volumes and a single batched cloud of drifting lights. */
  function buildAuraAtmosphere(kind, color, accent) {
    const motion = {
      emberdrift: 0.52, mothlight: 0.23, tidehalo: 0.19, verdancle: 0.3,
      stormring: 0.58, solar: 0.28, voidwake: 0.17, aetherloop: 0.35, sunhaze: 0.24,
    }[kind] ?? 0.28;
    const shells = [];
    const shell = (name, scale, strength, base, secondary) => {
      const material = new THREE.ShaderMaterial({
        uniforms: {
          uColor: { value: new THREE.Color(base) },
          uAccent: { value: new THREE.Color(secondary) },
          uTime: { value: 0 },
          uStrength: { value: strength },
        },
        transparent: true, depthWrite: false, side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        vertexShader: `
          uniform float uTime;
          varying vec3 vLocal;
          varying vec3 vNormalView;
          varying vec3 vView;
          void main() {
            vLocal = position;
            vNormalView = normalize(normalMatrix * normal);
            float wave = sin(position.y * 7.0 + position.z * 5.0 + uTime * 1.3)
              * cos(position.x * 9.0 - position.y * 4.0 - uTime * 0.8);
            vec3 displaced = position + normal * wave * 0.10;
            vec4 viewPos = modelViewMatrix * vec4(displaced, 1.0);
            vView = -viewPos.xyz;
            gl_Position = projectionMatrix * viewPos;
          }
        `,
        fragmentShader: `
          uniform vec3 uColor;
          uniform vec3 uAccent;
          uniform float uTime;
          uniform float uStrength;
          varying vec3 vLocal;
          varying vec3 vNormalView;
          varying vec3 vView;
          void main() {
            // Layered drifting filaments fade in and out instead of outlining a sphere.
            float flow = sin(vLocal.y * 11.0 + vLocal.x * 6.0 - uTime * 1.7);
            float crossflow = sin(vLocal.z * 12.0 - vLocal.y * 8.0 + uTime * 1.1);
            float detail = sin(vLocal.x * 18.0 + vLocal.z * 11.0 + uTime * 2.1);
            float wisps = smoothstep(0.1, 0.9, 0.5 + flow * 0.24 + crossflow * 0.21 + detail * 0.12);
            float fade = smoothstep(-1.0, -0.55, vLocal.y) * (1.0 - smoothstep(0.5, 1.0, vLocal.y));
            vec3 tint = mix(uColor, uAccent, 0.3 + 0.2 * flow);
            gl_FragColor = vec4(tint, uStrength * wisps * fade * 0.55);
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
          }
        `,
      });
      // Double-sided transparent meshes otherwise cost two draw calls each.
      material.forceSinglePass = true;
      auraMats.push(material);
      const mesh = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 18), material);
      mesh.name = name;
      mesh.position.y = 0.95;
      mesh.scale.set(...scale);
      mesh.userData.auraAtmosphere = true;
      auraGroup.add(mesh);
      shells.push(mesh);
    };
    shell('aura-glow-inner', [0.61, 1.02, 0.61], 0.33, color, accent);
    shell('aura-glow-outer', [0.82, 1.14, 0.82], 0.22, color, accent);

    const count = 56;
    const positions = new Float32Array(count * 3);
    const seeds = Array.from({ length: count }, (_, i) => ({
      angle: i * 2.399963,
      radius: 0.42 + ((i * 17) % 29) / 29 * 0.34,
      phase: ((i * 37) % count) / count,
      speed: 0.7 + ((i * 13) % 11) / 20,
    }));
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    // Each aura owns its texture wrapper, so removing a remote mage cannot
    // dispose the texture still in use by another character.
    const particleTexture = getAuraParticleTexture().clone();
    particleTexture.needsUpdate = true;
    const material = new THREE.PointsMaterial({
      color: accent, map: particleTexture, size: 0.21, sizeAttenuation: true,
      transparent: true, opacity: 0.82, depthWrite: false, blending: THREE.AdditiveBlending,
    });
    material.userData.auraRole = 'accent';
    material.userData.ownsAuraTexture = true;
    auraMats.push(material);
    const particles = new THREE.Points(geometry, material);
    particles.name = 'aura-glow-motes';
    particles.frustumCulled = false;
    particles.userData.auraAtmosphere = true;
    auraGroup.add(particles);
    auraAtmosphere = { shells, particles, positions, seeds, motion };
  }

  function buildAura(kind, color, accent) {
    clearAura();
    if (!kind || kind === 'none') return;
    buildAuraAtmosphere(kind, color, accent);
    updateAura(0);
  }

  /** Animate the surrounding glow, drifting motes and signature details. */
  function updateAura(t) {
    if (!auraGroup.children.length) return;
    auraGroup.rotation.y = t * 0.25;
    if (auraAtmosphere) {
      const { shells, particles, positions, seeds, motion } = auraAtmosphere;
      for (const mesh of shells) mesh.material.uniforms.uTime.value = t * (0.6 + motion);
      for (let i = 0; i < seeds.length; i++) {
        const seed = seeds[i];
        const angle = seed.angle + Math.sin(t * motion * .7 + seed.phase * 9) * 1.2;
        const rise = (seed.phase + t * motion * 0.22 * seed.speed) % 1;
        const radius = seed.radius + Math.sin(t * motion * 2 + seed.angle) * 0.12
          + Math.sin(t * motion * 1.3 + seed.phase * 8) * 0.08;
        positions[i * 3] = Math.cos(angle) * radius + Math.sin(t * motion + seed.phase * 12) * .09;
        positions[i * 3 + 1] = 0.12 + rise * 1.8;
        positions[i * 3 + 2] = Math.sin(angle) * radius + Math.cos(t * motion * .8 + seed.angle) * .09;
      }
      particles.geometry.attributes.position.needsUpdate = true;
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
      if (typeof look.robe === 'number') { robeMat.color.setHex(look.robe); sleeveMat.color.setHex(look.robe); mantle.material.color.setHex(look.robe); }
      if (typeof look.robeDark === 'number') {
        robeDarkMat.color.setHex(look.robeDark);
        cuffMat.color.setHex(look.robeDark);
        mantleTrim.material.color.setHex(look.robeDark);
        collar.material.color.setHex(look.robeDark);
        // The overskirt sits a touch darker than the robe so the layering reads
        // even on a dark outfit, where a straight tone match would vanish.
        // The trunk's darker layer: the slit and the chest panel pick this up so
        // a robe change repaints the whole outfit, not just its outer surface.
        const blend = new THREE.Color(look.robeDark).lerp(new THREE.Color(look.robe), 0.3);
        slitMat.color.copy(blend);
        chestMat.color.setHex(look.robeDark);
      }
      if (typeof look.trim === 'number') {
        trimMat.color.setHex(look.trim); trimMetalMat.color.setHex(look.trim);
        hemTrim.material.color.setHex(look.trim); overHem.material.color.setHex(look.trim);
      }
      const focusShape = look.wandShape || 'classic';
      if (focusShape !== heldFocus.shape) {
        focusHand.remove(heldFocus.group); heldFocus.dispose();
        heldFocus = createWandModel(focusShape, look);
        heldFocus.group.name = 'character-held-focus';
        heldFocus.group.position.set(.005, -.02, .025);
        heldFocus.group.rotation.set(.25, 0, -.3);
        heldFocus.group.scale.setScalar(1.2);
        focusHand.add(heldFocus.group);
      } else heldFocus.recolor(look);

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
        for (const material of auraMats) {
          const role = material.userData.auraRole;
          if (role === 'color' && typeof look.auraColor === 'number') material.color.setHex(look.auraColor);
          if (role === 'accent' && typeof look.auraAccent === 'number') material.color.setHex(look.auraAccent);
          if (material.uniforms?.uColor && typeof look.auraColor === 'number') material.uniforms.uColor.value.setHex(look.auraColor);
          if (material.uniforms?.uAccent && typeof look.auraAccent === 'number') material.uniforms.uAccent.value.setHex(look.auraAccent);
        }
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
