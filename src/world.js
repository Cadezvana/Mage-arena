/**
 * MAGE ARENA — world construction.
 * Bright blue sky, green grass, one wide-open arena field and rolling hills.
 */
import * as THREE from 'three';
import { ARENA_BOUNDARY_RADIUS } from './arena-bounds.js';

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

/**
 * The world's fog, as named constants.
 *
 * The shell scales these by the player's vision status every frame — Mana
 * Overuse closes the fog in at half range — so the resting values live here
 * once, next to the arena they describe, instead of as anonymous numbers
 * buried in `createWorld`.
 */
export const FOG_NEAR = 130;
export const FOG_FAR = 330;
const WORLD_SIZE = 420;
const WORLD_SEGMENTS = 200;

export function groundHeight(x, z) {
  const d = Math.sqrt(x * x + z * z);
  const plain = d < 40 ? 0 : Math.pow(Math.min(1, (d - 40) / 170), 2) * 26;
  /*
   * The hills run ~50% taller than they used to.
   *
   * The arena itself (inside r=34) stays dead flat — the gate below is what
   * guarantees it — but the country around it is meant to read as country:
   * rolling ground you can see over from the rim, not a flat plain with a
   * plateau on the horizon.
   */
  const hills =
    (noise2(x * 0.018 + 11, z * 0.018 - 4) - 0.5) * 10.5 +
    (noise2(x * 0.05 - 3, z * 0.05 + 8) - 0.5) * 3.4;
  // Soft, positive undulations keep the centre walkable and continuous with
  // the surrounding landscape. The same function drives physics and meshes.
  const inner = 0.6 * (0.5 + 0.25 * Math.sin(x * 0.13) * Math.cos(z * 0.11)
    + 0.25 * Math.sin((x + z) * 0.09));
  const innerWeight = Math.max(0, Math.min(1, (50 - d) / 16));
  return plain + hills * Math.min(1, Math.max(0, (d - 34) / 40)) + inner * innerWeight;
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
  scene.fog = new THREE.Fog(0x9fd9ff, FOG_NEAR, FOG_FAR);

  const skyGeo = new THREE.SphereGeometry(400, 32, 20);
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      topColor: { value: new THREE.Color(0x1f7fdd) },
      midColor: { value: new THREE.Color(0x5cc0ff) },
      bottomColor: { value: new THREE.Color(0xcbecff) },
      night: { value: 0 },
      space: { value: 0 },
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
      uniform float night;
      uniform float space;
      varying vec3 vWorld;
      void main() {
        vec3 dir = normalize(vWorld);
        float h = clamp(dir.y * 1.25 + 0.08, 0.0, 1.0);
        vec3 color = mix(bottomColor, midColor, smoothstep(0.0, 0.45, h));
        color = mix(color, topColor, smoothstep(0.45, 1.0, h));
        vec3 sd = normalize(sunDir);
        float sunDot = max(dot(dir, sd), 0.0);
        float sun = pow(sunDot, 260.0);
        float halo = pow(sunDot, 12.0) * 0.22;
        // A broad warm wash around the sun's side of the sky, so the light
        // has a source you can feel even looking away from the disc.
        float warm = pow(sunDot, 3.2) * 0.14;
        // And a thin bright haze hugging the horizon line, the way real
        // atmosphere thickens where you look through the most of it.
        float haze = pow(1.0 - abs(dir.y), 9.0) * 0.10;
        color += vec3(1.0, 0.95, 0.82) * (sun * 1.6 + halo + warm);
        color += vec3(0.82, 0.91, 1.0) * haze;
        vec3 nightColor = mix(vec3(0.075, 0.10, 0.19), vec3(0.012, 0.018, 0.065), smoothstep(0.0, 0.85, h));
        // Sparse procedural stars: no additional meshes or textures.
        if (space > 0.001) {
          vec3 cell = floor(dir * 420.0);
          float star = fract(sin(dot(cell, vec3(12.9898, 78.233, 37.719))) * 43758.5453);
          vec3 spaceColor = mix(vec3(0.025, 0.035, 0.12), vec3(0.003, 0.005, 0.025), h);
          spaceColor += vec3(step(0.997, star) * 0.8);
          color = mix(color, spaceColor, space);
        }
        gl_FragColor = vec4(mix(color, nightColor, night * (1.0 - space * 0.7)), 1.0);
      }
    `,
  });
  const sky = new THREE.Mesh(skyGeo, skyMat);
  sky.frustumCulled = false;
  scene.add(sky);
  const dayFog = new THREE.Color(0x9fd9ff);
  const nightFog = new THREE.Color(0x192343);
  const spaceFog = new THREE.Color(0x10152e);
  let nightBlend = 0, spaceBlend = 0;
  world.setAltitude = (height, active, dt) => {
    const target = active ? THREE.MathUtils.smoothstep(height, 45, 85) : 0;
    spaceBlend += (target - spaceBlend) * (1 - Math.exp(-Math.max(0, dt) * 2));
    skyMat.uniforms.space.value = spaceBlend;
  };
  world.setZoneNight = (inside, dt) => {
    nightBlend += ((inside ? 1 : 0) - nightBlend) * (1 - Math.exp(-Math.max(0, dt) * 2));
    skyMat.uniforms.night.value = nightBlend;
    scene.fog.color.copy(dayFog).lerp(nightFog, nightBlend).lerp(spaceFog, spaceBlend);
    scene.background.copy(scene.fog.color);
  };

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


  // ------------------------------------------------------- open ground
  /*
   * The stone circle that used to stand at the arena rim came down with the
   * walls: the field is open from edge to edge, so there is no rim scenery to
   * place and nothing here reads `PILLARS` any more.
   */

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

  // A visible arcane barrier matches the full-height circular movement limit.
  // It is deliberately translucent so the landscape beyond remains visible.
  const boundary = new THREE.Group();
  boundary.name = 'arena-boundary';
  const field = new THREE.Mesh(
    new THREE.CylinderGeometry(ARENA_BOUNDARY_RADIUS, ARENA_BOUNDARY_RADIUS, 24, 96, 1, true),
    new THREE.MeshBasicMaterial({ color: 0x72bfff, transparent: true, opacity: .085,
      depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }),
  );
  field.position.y = 10;
  boundary.add(field);
  const lineMat = new THREE.MeshBasicMaterial({ color: 0x9de9ff, transparent: true, opacity: .53,
    depthWrite: false, blending: THREE.AdditiveBlending });
  for (let i = 0; i < 48; i++) {
    const a = i * Math.PI * 2 / 48;
    const x = Math.cos(a) * ARENA_BOUNDARY_RADIUS, z = Math.sin(a) * ARENA_BOUNDARY_RADIUS;
    const base = Math.max(0, groundHeight(x, z));
    const post = new THREE.Mesh(new THREE.CylinderGeometry(.035, .035, 8, 5), lineMat);
    post.position.set(x, base + 4, z); boundary.add(post);
  }
  const rim = new THREE.Mesh(new THREE.TorusGeometry(ARENA_BOUNDARY_RADIUS, .08, 6, 128), lineMat);
  rim.rotation.x = Math.PI / 2; rim.position.y = 1.1; boundary.add(rim);
  scene.add(boundary);
  world.boundary = boundary;

  // --------------------------------------------------------------- grass tufts
  const tuftCount = 5200;
  // Three height segments, not one: the wind bends the blade along a curve,
  // and a curve needs vertices to curve through. One segment could only lean.
  const bladeGeo = new THREE.ConeGeometry(0.055, 0.42, 3, 3, true);
  bladeGeo.translate(0, 0.21, 0);
  const bladeMat = new THREE.MeshStandardMaterial({
    color: 0x4f9e33,
    roughness: 0.9,
    side: THREE.DoubleSide,
  });

  /*
   * Wind through the meadow.
   *
   * The bend happens in the vertex shader — 5200 instanced blades never
   * touch the CPU again per frame — and it is weighted by height, so roots
   * stay planted and tips swing. Each tuft gets its own phase from its world
   * position, which turns the gust into something that *travels* across the
   * field instead of the whole meadow flexing in unison like one sheet of
   * plywood. Two detuned sine waves keep the rhythm from looking metronomic.
   *
   * The shadows keep the old static shape; at this scale a blade is a soft
   * dapple and nobody reads the difference between a dappling and a
   * swaying one.
   */
  const windUniform = { value: 0 };
  bladeMat.onBeforeCompile = (shader) => {
    shader.uniforms.uWind = windUniform;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', /* glsl */ `
        #include <common>
        uniform float uWind;
      `)
      .replace('#include <begin_vertex>', /* glsl */ `
        #include <begin_vertex>
        #ifdef USE_INSTANCING
          {
            vec3 iOrigin = instanceMatrix[3].xyz;
            float phase = iOrigin.x * 0.35 + iOrigin.z * 0.27;
            float height = clamp(position.y / 0.42, 0.0, 1.0);
            float bend = height * height;
            float gust = sin(uWind * 1.7 + phase) * 0.62
                       + sin(uWind * 0.83 + phase * 1.7) * 0.38;
            transformed.x += gust * bend * 0.17;
            transformed.z += gust * bend * 0.10;
          }
        #endif
      `);
  };
  // Without a distinct cache key the injected shader can collide with the
  // cache entry of a plain MeshStandardMaterial elsewhere in the scene.
  bladeMat.customProgramCacheKey = () => 'grass-wind';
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
  world.setQuality = (preset) => { blades.count = Math.min(tuftCount, preset?.grassCount ?? tuftCount); };
  updaters.push((t) => {
    windUniform.value = t;
  });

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

  // ------------------------------------------------------ drifting motes
  /*
   * Pollen and dust hanging in the light.
   *
   * A sunlit meadow with nothing in the air reads as a screenshot: the eye
   * has no depth cue between the grass and the far hills. A couple of hundred
   * warm specks, drifting on slow arcs and twinkling as they turn, give the
   * air something to hold — and because they are additive, they sit *in* the
   * light rather than on top of it. Bloom in postfx picks the bright ones up
   * for free.
   *
   * One draw call, 260 points, positions and colours rewritten per frame —
   * cheap enough to run on the performance preset too.
   */
  const moteCount = 260;
  const motePos = new Float32Array(moteCount * 3);
  const moteCol = new Float32Array(moteCount * 3);
  const moteState = [];
  for (let i = 0; i < moteCount; i++) {
    const a = hash(i, 201) * Math.PI * 2;
    const r = 4 + Math.pow(hash(i, 202), 0.6) * 92;
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r;
    const y = 0.4 + hash(i, 203) * 8.5;
    motePos[i * 3] = x;
    motePos[i * 3 + 1] = y;
    motePos[i * 3 + 2] = z;
    moteState.push({
      x, y, z,
      phase: hash(i, 204) * Math.PI * 2,
      speed: 0.12 + hash(i, 205) * 0.25,
      drift: 0.3 + hash(i, 206) * 0.7,
      twinkle: 0.7 + hash(i, 207) * 1.5,
      warm: 0.85 + hash(i, 208) * 0.15,
    });
  }
  const moteGeo = new THREE.BufferGeometry();
  moteGeo.setAttribute('position', new THREE.BufferAttribute(motePos, 3));
  moteGeo.setAttribute('color', new THREE.BufferAttribute(moteCol, 3));
  const moteMat = new THREE.PointsMaterial({
    size: 0.11,
    map: makeSoftCircleTexture('rgba(255,246,220,0.95)', 'rgba(255,246,220,0)'),
    transparent: true,
    opacity: 0.8,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    sizeAttenuation: true,
    vertexColors: true,
    fog: false,
  });
  const motes = new THREE.Points(moteGeo, moteMat);
  // The positions move every frame and the bounding sphere is computed once;
  // culling against a stale sphere would pop motes out at the screen edges.
  motes.frustumCulled = false;
  scene.add(motes);
  updaters.push((t) => {
    const pos = moteGeo.attributes.position;
    const col = moteGeo.attributes.color;
    for (let i = 0; i < moteCount; i++) {
      const m = moteState[i];
      const a = m.phase + t * m.speed * 0.22;
      pos.setXYZ(
        i,
        m.x + Math.sin(a) * m.drift,
        m.y + Math.sin(t * m.speed * 1.7 + m.phase * 2.1) * 0.55,
        m.z + Math.cos(a * 0.8) * m.drift,
      );
      // Twinkle in warm gold: dark points under additive blending read as
      // faint ones, so this is a fade without touching per-point opacity.
      const tw = (0.4 + 0.6 * (0.5 + 0.5 * Math.sin(t * m.twinkle + m.phase * 3.3))) * m.warm;
      col.setXYZ(i, tw, tw * 0.93, tw * 0.74);
    }
    pos.needsUpdate = true;
    col.needsUpdate = true;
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
