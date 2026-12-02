/**
 * MAGE ARENA — world construction.
 * Bright blue sky, green grass, an ancient stone circle arena and rolling hills.
 */
import * as THREE from 'three';
import { PILLARS } from './cover.js';

function hash(x, y) {
  const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return n - Math.floor(n);
}

function noise2(x, y) {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const xf = x - xi;
  const yf = y - yi;
  const u = xf * xf * (3 - 2 * xf);
  const v = yf * yf * (3 - 2 * yf);
  const a = hash(xi, yi);
  const b = hash(xi + 1, yi);
  const c = hash(xi, yi + 1);
  const d = hash(xi + 1, yi + 1);
  return a * (1 - u) * (1 - v) + b * u * (1 - v) + c * (1 - u) * v + d * u * v;
}

export const ARENA_RADIUS = 30;
const WORLD_SIZE = 420;
const WORLD_SEGMENTS = 200;

export function groundHeight(x, z) {
  const d = Math.sqrt(x * x + z * z);
  const plain = d < 40 ? 0 : Math.pow(Math.min(1, (d - 40) / 170), 2) * 26;
  const hills =
    (noise2(x * 0.018 + 11, z * 0.018 - 4) - 0.5) * 7 +
    (noise2(x * 0.05 - 3, z * 0.05 + 8) - 0.5) * 2.2;
  return plain + hills * Math.min(1, Math.max(0, (d - 34) / 40));
}

function makeSoftCircleTexture(inner = 'rgba(255,255,255,0.95)', outer = 'rgba(255,255,255,0)') {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, inner);
  g.addColorStop(0.45, outer.replace(/,\s*0\)$/, ', 0.55)'));
  g.addColorStop(1, outer);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

export function createWorld(scene) {
  const updaters = [];
  const world = { updaters, arenaRadius: ARENA_RADIUS, groundHeight };

  // ------------------------------------------------------------------ sky
  scene.background = new THREE.Color(0x4fb8ff);
  scene.fog = new THREE.Fog(0x9fd9ff, 130, 330);

  const skyGeo = new THREE.SphereGeometry(400, 32, 20);
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      topColor: { value: new THREE.Color(0x1f7fdd) },
      midColor: { value: new THREE.Color(0x5cc0ff) },
      bottomColor: { value: new THREE.Color(0xcbecff) },
      sunDir: { value: new THREE.Vector3(-0.45, 0.72, 0.52).normalize() },
    },
    vertexShader: /* glsl */ `
      varying vec3 vWorld;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorld = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 topColor;
      uniform vec3 midColor;
      uniform vec3 bottomColor;
      uniform vec3 sunDir;
      varying vec3 vWorld;
      void main() {
        vec3 dir = normalize(vWorld);
        float h = clamp(dir.y * 1.25 + 0.08, 0.0, 1.0);
        vec3 color = mix(bottomColor, midColor, smoothstep(0.0, 0.45, h));
        color = mix(color, topColor, smoothstep(0.45, 1.0, h));
        float sun = pow(max(dot(dir, normalize(sunDir)), 0.0), 260.0);
        float halo = pow(max(dot(dir, normalize(sunDir)), 0.0), 12.0) * 0.22;
        color += vec3(1.0, 0.95, 0.82) * (sun * 1.6 + halo);
        gl_FragColor = vec4(color, 1.0);
      }
    `,
  });
  const sky = new THREE.Mesh(skyGeo, skyMat);
  sky.frustumCulled = false;
  scene.add(sky);

  // -------------------------------------------------------------- lighting
  const hemi = new THREE.HemisphereLight(0xd6efff, 0x5c8a3c, 1.25);
  scene.add(hemi);

  const sun = new THREE.DirectionalLight(0xfff4dc, 2.1);
  sun.position.set(-38, 62, 44);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.left = -48;
  sun.shadow.camera.right = 48;
  sun.shadow.camera.top = 48;
  sun.shadow.camera.bottom = -48;
  sun.shadow.camera.near = 5;
  sun.shadow.camera.far = 180;
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.03;
  scene.add(sun);
  scene.add(sun.target);

  const fill = new THREE.DirectionalLight(0xa8d8ff, 0.45);
  fill.position.set(30, 22, -40);
  scene.add(fill);

  // ---------------------------------------------------------------- terrain
  const groundGeo = new THREE.PlaneGeometry(WORLD_SIZE, WORLD_SIZE, WORLD_SEGMENTS, WORLD_SEGMENTS);
  groundGeo.rotateX(-Math.PI / 2);

  const pos = groundGeo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    let h = groundHeight(x, z);
    const d = Math.sqrt(x * x + z * z);
    // Make the arena floor perfectly flat.
    if (d < ARENA_RADIUS + 2) {
      const t = Math.min(1, Math.max(0, (d - (ARENA_RADIUS - 8)) / 10));
      h *= t * t;
    }
    pos.setY(i, h);
  }
  groundGeo.computeVertexNormals();

  const colors = new Float32Array(pos.count * 3);
  const c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const h = pos.getY(i);
    const n = noise2(x * 0.09, z * 0.09);
    const n2 = noise2(x * 0.31 + 4, z * 0.31 - 7);
    // Lush green with subtle variation; drier on the tall hills.
    c.setHSL(
      0.255 + n * 0.045,
      0.62 + n2 * 0.2,
      0.30 + n * 0.13 - Math.min(0.1, h * 0.004),
    );
    c.toArray(colors, i * 3);
  }
  groundGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

  const groundMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.95,
    metalness: 0.0,
  });
  const ground = new THREE.Mesh(groundGeo, groundMat);
  ground.receiveShadow = true;
  scene.add(ground);

  // ------------------------------------------- the arena: open grass meadow
  // The centre of the arena is plain grass. A worn ring of packed earth marks
  // where the old stones are, and a faint rune circle drifts across the turf.
  const wornTex = makeWornRingTexture();
  const wornRing = new THREE.Mesh(
    new THREE.CircleGeometry(ARENA_RADIUS + 0.4, 96),
    new THREE.MeshBasicMaterial({
      map: wornTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.55,
      polygonOffset: true,
      polygonOffsetFactor: -4,
      polygonOffsetUnits: -4,
    }),
  );
  wornRing.rotation.x = -Math.PI / 2;
  wornRing.position.y = 0.008;
  wornRing.renderOrder = 1;
  scene.add(wornRing);


  // ------------------------------------------------------- stone circle ruins
  /*
   * The stone circle is placed from `cover.js`'s PILLARS table, which is also
   * what the collision system reads. Placing stone from one set of numbers and
   * testing it with another is how a player ends up walking through a column
   * that is plainly in front of them; sharing the table makes that impossible.
   */
  const pillarGeo = new THREE.CylinderGeometry(0.62, 0.78, 5.2, 10);
  const stoneMat = new THREE.MeshStandardMaterial({ color: 0xb9b2a2, roughness: 0.9 });
  const stoneMatDark = new THREE.MeshStandardMaterial({ color: 0x9a9486, roughness: 0.95 });
  PILLARS.forEach((pil, i) => {
    const { x, z, broken } = pil;
    const a = Math.atan2(z, x);
    const p = new THREE.Mesh(pillarGeo, i % 2 ? stoneMat : stoneMatDark);
    const scale = broken ? 0.42 : 0.94 + hash(i, 3) * 0.16;
    p.scale.set(1 - hash(i, 1) * 0.12, scale, 1 - hash(i, 2) * 0.12);
    p.position.set(x, (5.2 * scale) / 2 - 0.1, z);
    p.rotation.y = a;
    p.castShadow = true;
    p.receiveShadow = true;
    scene.add(p);

    // Capital block on tall pillars. It overhangs the shaft, which is why the
    // collider takes the cap's radius at head height as well as the shaft's.
    if (!broken) {
      const cap = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.42, 1.7), stoneMat);
      cap.position.set(x, 5.2 * scale - 0.1, z);
      cap.rotation.y = a + Math.PI / 4;
      cap.castShadow = true;
      scene.add(cap);
    }
    // Broken rubble at the base: decoration only, deliberately smaller than the
    // pillar collider so nobody catches an invisible edge on a pebble.
    const rubble = new THREE.Mesh(
      new THREE.DodecahedronGeometry(0.55 + hash(i, 7) * 0.4, 0),
      stoneMatDark,
    );
    rubble.position.set(
      x + (hash(i, 8) - 0.5) * 2.4,
      0.35,
      z + (hash(i, 9) - 0.5) * 2.4,
    );
    rubble.rotation.set(hash(i, 10) * 3, hash(i, 11) * 3, hash(i, 12) * 3);
    rubble.castShadow = true;
    rubble.receiveShadow = true;
    scene.add(rubble);
  });

  // A faint rune circle sits on the grass at the centre of the arena.
  const innerRing = makeRuneRing(2.6, 0xffe9a8, 0.22);
  innerRing.mesh.position.y = 0.028;
  innerRing.mesh.renderOrder = 2;
  scene.add(innerRing.mesh);
  updaters.push(innerRing.update);

  // ---------------------------------------------------------------- trees
  const treeGroup = new THREE.Group();
  scene.add(treeGroup);
  const trunkGeo = new THREE.CylinderGeometry(0.26, 0.42, 2.6, 7);
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x6b4a2c, roughness: 1 });
  const leafMats = [0x3f8f2f, 0x4fa336, 0x357c29].map(
    (col) => new THREE.MeshStandardMaterial({ color: col, roughness: 0.92, flatShading: true }),
  );
  const leafGeo = new THREE.IcosahedronGeometry(1.55, 0);

  for (let i = 0; i < 150; i++) {
    const a = hash(i, 21) * Math.PI * 2;
    const r = 45 + Math.pow(hash(i, 22), 0.6) * 140;
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r;
    const y = groundHeight(x, z);
    const s = 0.8 + hash(i, 23) * 1.5;
    const tree = new THREE.Group();
    const trunk = new THREE.Mesh(trunkGeo, trunkMat);
    trunk.position.y = 1.3;
    trunk.castShadow = true;
    tree.add(trunk);
    const blobs = 3 + Math.floor(hash(i, 24) * 3);
    for (let b = 0; b < blobs; b++) {
      const leaf = new THREE.Mesh(leafGeo, leafMats[Math.floor(hash(i, 30 + b) * 3)]);
      leaf.position.set(
        (hash(i, 40 + b) - 0.5) * 1.9,
        3.0 + hash(i, 50 + b) * 1.7,
        (hash(i, 60 + b) - 0.5) * 1.9,
      );
      const ls = 0.75 + hash(i, 70 + b) * 0.8;
      leaf.scale.setScalar(ls);
      leaf.castShadow = true;
      leaf.receiveShadow = true;
      tree.add(leaf);
    }
    tree.position.set(x, y - 0.2, z);
    tree.scale.setScalar(s);
    tree.rotation.y = hash(i, 80) * Math.PI * 2;
    treeGroup.add(tree);
  }

  // --------------------------------------------------------------- grass tufts
  const tuftCount = 5200;
  const bladeGeo = new THREE.ConeGeometry(0.055, 0.42, 3, 1, true);
  bladeGeo.translate(0, 0.21, 0);
  const bladeMat = new THREE.MeshStandardMaterial({
    color: 0x4f9e33,
    roughness: 0.9,
    side: THREE.DoubleSide,
  });
  const blades = new THREE.InstancedMesh(bladeGeo, bladeMat, tuftCount);
  const dummy = new THREE.Object3D();
  const tint = new THREE.Color();
  for (let i = 0; i < tuftCount; i++) {
    const a = hash(i, 91) * Math.PI * 2;
    const r = 1 + Math.pow(hash(i, 92), 0.75) * 82;
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r;
    dummy.position.set(x, groundHeight(x, z), z);
    dummy.rotation.set((hash(i, 93) - 0.5) * 0.4, hash(i, 94) * 6.28, (hash(i, 95) - 0.5) * 0.4);
    // Grass stays low so it never blocks the view or reads as spikes.
    const inside = r < ARENA_RADIUS - 2;
    const s = (0.55 + hash(i, 96) * 0.9) * (inside ? 0.6 : 1);
    dummy.scale.set(s, s * (0.7 + hash(i, 97) * 0.75), s);
    dummy.updateMatrix();
    blades.setMatrixAt(i, dummy.matrix);
    tint.setHSL(0.245 + hash(i, 98) * 0.055, 0.66, 0.26 + hash(i, 99) * 0.15);
    blades.setColorAt(i, tint);
  }
  blades.instanceMatrix.needsUpdate = true;
  if (blades.instanceColor) blades.instanceColor.needsUpdate = true;
  blades.castShadow = true;
  blades.receiveShadow = true;
  scene.add(blades);

  // ------------------------------------------------------------------ rocks
  const rockMat = new THREE.MeshStandardMaterial({ color: 0xa7a08f, roughness: 1, flatShading: true });
  for (let i = 0; i < 34; i++) {
    const a = hash(i, 111) * Math.PI * 2;
    const r = 34 + hash(i, 112) * 60;
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r;
    const size = 0.5 + hash(i, 113) * 1.8;
    const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(size, 0), rockMat);
    rock.position.set(x, groundHeight(x, z) + size * 0.35, z);
    rock.rotation.set(hash(i, 114) * 3, hash(i, 115) * 3, hash(i, 116) * 3);
    rock.castShadow = true;
    rock.receiveShadow = true;
    scene.add(rock);
  }

  // ------------------------------------------------------------------ clouds
  // Clouds are groups of camera-facing sprites. A sprite always turns to meet
  // the viewer, so a cloud never shows a flat edge-on sheet the way a fixed
  // quad does — that "cardboard cut-out" look was what read as glitching.
  const cloudGroup = new THREE.Group();
  scene.add(cloudGroup);

  const cloudTex = makeCloudTexture();
  const clouds = [];

  for (let i = 0; i < 22; i++) {
    const cloud = new THREE.Group();
    const puffs = 7 + Math.floor(hash(i, 121) * 4);

    // Puffs overlap heavily and sit on a shallow arc, so the silhouette fuses
    // into one billowing mass instead of a string of separate blobs.
    for (let p = 0; p < puffs; p++) {
      const t = puffs === 1 ? 0 : p / (puffs - 1);
      const along = (t - 0.5) * 2;
      const px = along * 17 + (hash(i, 130 + p) - 0.5) * 5;
      // The arc is tallest at the middle and settles at the ends.
      const py = Math.cos(along * 1.35) * 4.4 + (hash(i, 140 + p) - 0.5) * 2.2;
      const pz = (hash(i, 150 + p) - 0.5) * 7;

      // Big central puffs, smaller shoulders.
      const bulk = 0.72 + Math.cos(along * 1.15) * 0.32;
      const size = (19 + hash(i, 160 + p) * 7) * bulk;

      const mat = new THREE.SpriteMaterial({
        map: cloudTex,
        color: 0xffffff,
        transparent: true,
        opacity: 0.86,
        depthWrite: false,
        fog: false,
      });
      const sprite = new THREE.Sprite(mat);
      sprite.position.set(px, py, pz);
      sprite.scale.set(size * 1.35, size * 0.95, 1);
      cloud.add(sprite);
    }

    const a = hash(i, 170) * Math.PI * 2;
    const r = 120 + hash(i, 171) * 170;
    cloud.position.set(Math.cos(a) * r, 82 + hash(i, 172) * 40, Math.sin(a) * r);
    cloudGroup.add(cloud);
    clouds.push({ cloud, speed: 0.30 + hash(i, 173) * 0.42 });
  }

  /*
   * Clouds drift at a constant ground speed, integrated from real elapsed time.
   *
   * `dt` arrives clamped (the main loop caps it at 0.05s so a stalled tab cannot
   * teleport the player), which means at low frame rates the clouds advance less
   * per second than at high ones — so a frame-rate dip reads as clouds that
   * suddenly speed up or stall. Integrating from a monotonic clock instead keeps
   * the drift identical at any frame rate.
   */
  const MAX_CLOUD_SPEED = 0.75; // units/s — a slow, even drift across the sky.
  const cloudClock = { t: null };
  updaters.push((dt) => {
    const now = performance.now() / 1000;
    if (cloudClock.t === null) cloudClock.t = now;
    // Never integrate a wild jump (tab resumed after minutes in the background).
    const step = Math.min(0.25, Math.max(0, now - cloudClock.t));
    cloudClock.t = now;

    for (const { cloud, speed } of clouds) {
      // Hard ceiling: no cloud may ever outrun the calm band, whatever a future
      // edit does to `speed`. This is the guard that keeps "they just accelerate
      // and become way too fast" from ever being true again.
      const v = Math.min(speed, MAX_CLOUD_SPEED);
      cloud.position.x += v * step;
      // Wrap well past the farthest visible radius so clouds never pop in view.
      if (cloud.position.x > 340) cloud.position.x = -340;
    }
    void dt;
  });

  // ------------------------------------------------------------------ birds
  const birdGroup = new THREE.Group();
  scene.add(birdGroup);
  const birdMat = new THREE.MeshBasicMaterial({ color: 0x2b3b47 });
  const birds = [];
  for (let i = 0; i < 9; i++) {
    const bird = new THREE.Group();
    const wingGeo = new THREE.ConeGeometry(0.16, 1.1, 3);
    wingGeo.rotateZ(Math.PI / 2);
    const l = new THREE.Mesh(wingGeo, birdMat);
    const r = new THREE.Mesh(wingGeo, birdMat);
    l.position.x = -0.5;
    r.position.x = 0.5;
    r.rotation.z = Math.PI;
    bird.add(l, r);
    bird.position.set(
      Math.cos(hash(i, 181) * 6.28) * (25 + hash(i, 182) * 45),
      26 + hash(i, 183) * 20,
      Math.sin(hash(i, 181) * 6.28) * (25 + hash(i, 184) * 45),
    );
    birdGroup.add(bird);
    birds.push({
      bird,
      l,
      r,
      phase: hash(i, 185) * 6.28,
      cx: bird.position.x,
      cz: bird.position.z,
      radius: 20 + hash(i, 186) * 60,
      speed: 0.16 + hash(i, 187) * 0.22,
    });
  }
  updaters.push((t) => {
    for (const b of birds) {
      const a = b.phase + t * b.speed;
      b.bird.position.x = Math.cos(a) * b.radius;
      b.bird.position.z = Math.sin(a) * b.radius;
      b.bird.position.y = 28 + Math.sin(t * 0.7 + b.phase) * 2.2;
      b.bird.rotation.y = -a - Math.PI / 2;
      const flap = Math.sin(t * 9 + b.phase) * 0.55;
      b.l.rotation.z = flap;
      b.r.rotation.z = Math.PI - flap;
    }
  });

  return world;
}

/** A soft, fluffy puff of cloud drawn onto a transparent canvas. */
function makeCloudTexture() {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  // Build one soft puff from concentric radial blobs. Every gradient fades to
  // fully transparent well before the canvas edge, so the sprite has no hard
  // border and no visible square — that edge was the "glitch".
  const blobs = [
    [0.50, 0.52, 0.40, 1.0],
    [0.34, 0.60, 0.27, 0.9],
    [0.66, 0.60, 0.27, 0.9],
    [0.44, 0.38, 0.25, 0.85],
    [0.62, 0.40, 0.22, 0.8],
    [0.50, 0.68, 0.24, 0.75],
  ];

  ctx.globalCompositeOperation = 'lighter';
  for (const [bx, by, br, alpha] of blobs) {
    const g = ctx.createRadialGradient(
      bx * size, by * size, 0,
      bx * size, by * size, br * size,
    );
    g.addColorStop(0.0, `rgba(255,255,255,${alpha})`);
    g.addColorStop(0.45, `rgba(255,255,255,${alpha * 0.55})`);
    g.addColorStop(0.75, `rgba(255,255,255,${alpha * 0.16})`);
    g.addColorStop(1.0, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
  }

  // Soften the whole thing a touch more.
  ctx.globalCompositeOperation = 'source-over';

  // Cool shade along the underside, clipped to the puff that exists already.
  ctx.globalCompositeOperation = 'source-atop';
  const shade = ctx.createLinearGradient(0, size * 0.5, 0, size * 0.95);
  shade.addColorStop(0, 'rgba(210, 224, 245, 0)');
  shade.addColorStop(1, 'rgba(188, 205, 232, 0.5)');
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, size, size);

  // A hair of warm light along the top, so clouds aren't uniformly white.
  const light = ctx.createLinearGradient(0, 0, 0, size * 0.45);
  light.addColorStop(0, 'rgba(255, 252, 242, 0.4)');
  light.addColorStop(1, 'rgba(255, 252, 242, 0)');
  ctx.fillStyle = light;
  ctx.fillRect(0, 0, size, size);
  ctx.globalCompositeOperation = 'source-over';

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = false;
  return tex;
}

/**
 * A ring of trodden earth where the old standing stones are. Drawn as a
 * transparent overlay so the grass shows through the middle of the arena.
 */
/**
 * A ring of trodden earth where the old standing stones are. Drawn as a
 * transparent overlay so the grass shows through the middle of the arena.
 *
 * This maps onto a THREE.RingGeometry, whose UVs run u = angle around the
 * ring and v = across its width (0 at the inner edge, 1 at the outer edge).
 */
/**
 * Trodden earth where the old standing stones are, drawn as a planar overlay.
 * Rendered on a THREE.CircleGeometry, so the canvas maps 1:1 onto the ground
 * and the middle of the arena stays clear grass.
 */
function makeWornRingTexture() {
  const size = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const c = size / 2;
  const R = size / 2;

  // A band of dirt around the perimeter, feathered at both edges.
  const band = ctx.createRadialGradient(c, c, R * 0.58, c, c, R);
  band.addColorStop(0, 'rgba(124, 101, 68, 0)');
  band.addColorStop(0.28, 'rgba(128, 104, 71, 0.42)');
  band.addColorStop(0.58, 'rgba(140, 116, 79, 0.62)');
  band.addColorStop(0.85, 'rgba(122, 100, 67, 0.34)');
  band.addColorStop(1, 'rgba(112, 92, 61, 0)');
  ctx.fillStyle = band;
  ctx.fillRect(0, 0, size, size);

  // Gravel and bare patches, concentrated in the band.
  for (let i = 0; i < 5000; i++) {
    const a = Math.random() * Math.PI * 2;
    const r = R * (0.6 + Math.random() * 0.39);
    const x = c + Math.cos(a) * r;
    const y = c + Math.sin(a) * r;
    const tone = Math.random();
    ctx.fillStyle =
      tone > 0.72
        ? 'rgba(172, 152, 116, 0.24)'
        : tone > 0.36
          ? 'rgba(92, 74, 50, 0.2)'
          : 'rgba(76, 98, 50, 0.18)';
    ctx.beginPath();
    ctx.arc(x, y, 0.8 + Math.random() * 3, 0, Math.PI * 2);
    ctx.fill();
  }

  // A single worn track running around the ring.
  ctx.strokeStyle = 'rgba(90, 72, 50, 0.14)';
  ctx.lineWidth = R * 0.06;
  ctx.beginPath();
  ctx.arc(c, c, R * 0.78, 0, Math.PI * 2);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}
/** A glowing rune ring drawn onto a transparent canvas. */
function makeRuneRing(radius, color, opacity = 0.85) {
  const size = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const hex = `#${color.toString(16).padStart(6, '0')}`;
  ctx.strokeStyle = hex;
  ctx.fillStyle = hex;
  ctx.translate(size / 2, size / 2);

  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.arc(0, 0, size * 0.46, 0, Math.PI * 2);
  ctx.stroke();

  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(0, 0, size * 0.42, 0, Math.PI * 2);
  ctx.stroke();

  // Rune glyphs around the ring.
  const glyphs = ['ᚠ', 'ᚢ', 'ᚦ', 'ᚨ', 'ᚱ', 'ᚲ', 'ᚷ', 'ᚹ', 'ᚺ', 'ᚾ', 'ᛁ', 'ᛃ', 'ᛈ', 'ᛉ', 'ᛊ', 'ᛏ', 'ᛒ', 'ᛖ', 'ᛗ', 'ᛚ', 'ᛜ', 'ᛞ', 'ᛟ'];
  ctx.font = `${size * 0.052}px serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const count = 44;
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2;
    const r = size * 0.385;
    ctx.save();
    ctx.rotate(a + Math.PI / 2);
    ctx.translate(0, -r);
    ctx.globalAlpha = 0.55 + (i % 3) * 0.15;
    ctx.fillText(glyphs[i % glyphs.length], 0, 0);
    ctx.restore();
  }

  ctx.globalAlpha = 0.9;
  ctx.lineWidth = 4;
  ctx.beginPath();
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 - Math.PI / 2;
    ctx.lineTo(Math.cos(a) * size * 0.3, Math.sin(a) * size * 0.3);
  }
  ctx.closePath();
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.MeshBasicMaterial({
    map: tex,
    transparent: true,
    opacity,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    color: 0xffffff,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(radius * 2, radius * 2), mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.renderOrder = 2;

  let time = 0;
  const update = (dt) => {
    time += dt;
    mesh.rotation.z += dt * 0.06;
    mat.opacity = opacity * (0.78 + Math.sin(time * 1.6) * 0.16);
  };
  return { mesh, update, material: mat };
}
