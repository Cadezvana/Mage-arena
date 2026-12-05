/** Solo practice sky course: distinct floating challenges from meadow to stars. */
import * as THREE from 'three';
import { groundHeight } from './world.js';
import { useWalls, wallContains } from './cover.js';

export const PARKOUR_STAGES = 112;
export const CHECKPOINT_INTERVAL = 16;

// Deterministic per seed, so a course stays consistent for an entire session.
function sample(seed, stage, channel) {
  let n = (seed ^ Math.imul(stage + 1, 0x9e3779b1) ^ Math.imul(channel + 1, 0x85ebca6b)) >>> 0;
  n ^= n >>> 16; n = Math.imul(n, 0x7feb352d); n ^= n >>> 15;
  n = Math.imul(n, 0x846ca68b); n ^= n >>> 16;
  return (n >>> 0) / 4294967296;
}

export const PARKOUR_SECTIONS = [
  { name: 'Verdant Steps', hint: 'Find your footing', color: 0x5ee1a0 },
  { name: 'Shattered Causeway', hint: 'Zigzag across narrow ledges', color: 0x7fdaf1 },
  { name: 'Drifting Ruins', hint: 'Time the moving stones', color: 0xb5a2ff },
  { name: 'Astral Crown', hint: 'Precise leaps to the summit', color: 0xffc875 },
];

// A winding route with long runs, bends and changing orientation replaces the
// uniform circular staircase. Arc-length sampling keeps each leap fair.
const TRACK = new THREE.CatmullRomCurve3([
  new THREE.Vector3(-9, 0, 0), new THREE.Vector3(-9, 0, 9),
  new THREE.Vector3(0, 0, 9), new THREE.Vector3(9, 0, 9),
  new THREE.Vector3(9, 0, 0), new THREE.Vector3(9, 0, -9),
  new THREE.Vector3(0, 0, -9), new THREE.Vector3(-9, 0, -9),
], true, 'catmullrom', .28);
const TRACK_LENGTH = TRACK.getLength();
function courseTrack(distance) {
  const t = ((distance % TRACK_LENGTH) + TRACK_LENGTH) % TRACK_LENGTH / TRACK_LENGTH;
  const point = TRACK.getPointAt(t), tangent = TRACK.getTangentAt(t).normalize();
  return { x: point.x, z: point.z, nx: -tangent.z, nz: tangent.x };
}

export function parkourLayout(seed = 0x4d414745) {
  seed = Number(seed) >>> 0;
  const centerX = -13, centerZ = 20;
  const base = Math.max(0, groundHeight(centerX - 9, centerZ));
  let distance = 0, height = base + .12;
  const layout = [];
  for (let i = 0; i < PARKOUR_STAGES; i++) {
    const progress = i / (PARKOUR_STAGES - 1);
    const section = Math.min(PARKOUR_SECTIONS.length - 1, Math.floor(i * PARKOUR_SECTIONS.length / PARKOUR_STAGES));
    if (i) {
      // The former course needed sprint speed. These steps are short enough
      // to clear at ordinary walking speed while retaining visible air gaps.
      distance += 5.8 + .25 * progress + (section === 3 && i % 6 === 0 ? .1 : 0);
      height += .78 + .34 * progress;
    }
    const stagger = i === 0 ? 0 : (section === 1 ? .65 : section === 3 ? .55 : .22) * (i % 2 ? 1 : -1);
    const angle = .32 * Math.sin(i * .035);
    const ca = Math.cos(angle), sa = Math.sin(angle);
    const checkpoint = i > 0 && i % CHECKPOINT_INTERVAL === 0;
    const summit = i === PARKOUR_STAGES - 1;
    const type = Math.floor(sample(seed, i, 0) * 4);
    const shape = i === 0 || checkpoint || summit ? 'square' : section === 1 && i % 3 !== 0 ? 'plank'
      : section === 2 && i % 3 === 0 ? 'disc' : ['square', 'diamond', 'plank', 'disc'][type];
    const size = i === 0 ? 4.8 : checkpoint ? 4.4 : summit ? 4.6
      : (3.55 - 1.4 * progress) * (.94 + sample(seed, i, 1) * .12);
    const w = shape === 'plank' ? size * 1.2 : size;
    const d = shape === 'plank' ? size * .82 : size;
    const rot = shape === 'disc' || i === 0 || checkpoint || summit ? 0
      : shape === 'diamond' ? Math.PI / 4 : sample(seed, i, 2) * Math.PI;
    const moving = section === 2 && i % 3 === 0 && !checkpoint;
    const phase = sample(seed, i, 3) * Math.PI * 2;
    const offset = moving ? .4 * Math.sin(phase) : 0;
    const h = .32;

    // Curves and rotated shapes can shrink a straight-line gap much more than
    // the track distance suggests. Advance slightly when two tops would touch,
    // rather than making a bridge of overlapping islands for some seeds.
    let candidate;
    for (let attempt = 0; attempt < 30; attempt++) {
      const track = courseTrack(distance);
      const nx = ca * track.nx - sa * track.nz, nz = sa * track.nx + ca * track.nz;
      const originX = centerX + ca * track.x - sa * track.z + nx * stagger;
      const originZ = centerZ + sa * track.x + ca * track.z + nz * stagger;
      const x = originX + nx * offset, z = originZ + nz * offset;
      candidate = { x, z, originX, originZ, w, d, h, bottom: height - h, top: height,
        rot, shape, section, moving, motionX: nx, motionZ: nz,
        phase, stage: i + 1, checkpoint, summit };
      if (!i) break;
      const previous = layout[i - 1];
      const dx = x - previous.x, dz = z - previous.z, span = Math.hypot(dx, dz);
      const ux = dx / span, uz = dz / span;
      const edge = (p, direction) => {
        let low = 0, high = Math.max(p.w, p.d);
        for (let n = 0; n < 20; n++) {
          const mid = (low + high) / 2;
          if (wallContains(p, p.x + direction * ux * mid, p.z + direction * uz * mid)) low = mid;
          else high = mid;
        }
        return low;
      };
      if (span - edge(previous, 1) - edge(candidate, -1) >= .2) break;
      distance += .1;
    }
    layout.push(candidate);
  }
  return layout;
}

// A faceted, tapered mass beneath the exact landing footprint. The top ring
// meets the turf slab; the asymmetric lower rings make it read as earth and
// stone rather than a platform with a decorative spike.
function islandRockGeometry(round) {
  const outline = round
    ? Array.from({ length: 12 }, (_, i) => {
        const angle = i * Math.PI * 2 / 12;
        return [Math.cos(angle) * .5, Math.sin(angle) * .5];
      })
    : [[-.5, -.5], [0, -.5], [.5, -.5], [.5, 0], [.5, .5], [0, .5], [-.5, .5], [-.5, 0]];
  const rings = [
    outline.map(([x, z]) => [x, 0, z]),
    outline.map(([x, z], i) => [x * (.75 + .08 * Math.sin(i * 4.1)), -.35 - .05 * Math.cos(i * 2), z * (.75 + .08 * Math.sin(i * 4.1))]),
    outline.map(([x, z], i) => [x * (.37 + .08 * Math.cos(i * 3.7)), -.72 - .06 * Math.sin(i * 2.8), z * (.37 + .08 * Math.cos(i * 3.7))]),
  ];
  const positions = [], colors = [];
  const triangle = (a, b, c, shade) => {
    for (const vertex of [a, b, c]) {
      positions.push(...vertex);
      colors.push(shade, shade, shade);
    }
  };
  const n = outline.length;
  for (let r = 0; r < rings.length - 1; r++) {
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      const shade = .76 + .12 * Math.sin(i * 2.6 + r * 1.8) - r * .06;
      triangle(rings[r][i], rings[r + 1][i], rings[r][j], shade);
      triangle(rings[r][j], rings[r + 1][i], rings[r + 1][j], shade * .88);
    }
  }
  for (let i = 0; i < n; i++) {
    triangle(rings[2][i], [.06, -1, -.035], rings[2][(i + 1) % n], .58 + .07 * Math.cos(i * 3));
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  geometry.computeBoundingBox();
  return geometry;
}

export function createParkour(scene, { seed = Math.floor(Math.random() * 0x100000000) } = {}) {
  const layout = parkourLayout(seed);
  const group = new THREE.Group();
  group.name = 'solo-parkour';
  group.visible = false;
  const colors = PARKOUR_SECTIONS.map(section => section.color);
  // Four distinct landscapes, with earthy cliffs and soft vegetation rather
  // than neon slabs. The rings retain the section accent colours.
  const turfColors = [0x77b667, 0x94a86c, 0x829b87, 0xc4ad79];
  const rockColors = [0x8d785e, 0x8b8880, 0x85818d, 0x9c8a72];
  const grassColors = [0x9ad37b, 0xb4c080, 0xa8c4a0, 0xe6cd8b];
  const unit = new THREE.BoxGeometry(1, 1, 1);
  const disc = new THREE.CylinderGeometry(.5, .5, 1, 32);
  const transform = new THREE.Object3D();
  const movingVisuals = new Map();
  const applySlab = (mesh, index, p) => {
    transform.position.set(p.x, (p.bottom + p.top) / 2, p.z);
    transform.rotation.set(0, -p.rot, 0);
    transform.scale.set(p.w, p.h, p.d); transform.updateMatrix(); mesh.setMatrixAt(index, transform.matrix);
  };
  // Shapes and colour bands are instanced rather than one draw per island.
  for (let band = 0; band < colors.length; band++) {
    const material = new THREE.MeshStandardMaterial({ color: turfColors[band], roughness: .95, metalness: 0 });
    for (const round of [false, true]) {
      const slabs = layout.filter(p => p.section === band && (p.shape === 'disc') === round);
      if (!slabs.length) continue;
      const mesh = new THREE.InstancedMesh(round ? disc : unit, material, slabs.length);
      mesh.name = `parkour-band-${band}-${round ? 'disc' : 'stone'}`;
      slabs.forEach((p, i) => {
        applySlab(mesh, i, p);
        if (p.moving) movingVisuals.set(p, { mesh, index: i });
      });
      mesh.instanceMatrix.needsUpdate = true; mesh.castShadow = mesh.receiveShadow = true;
      group.add(mesh);
    }
  }
  // Golden inset caps mark checkpoints and the finish without extra colliders.
  const marks = layout.filter((p, i) => p.checkpoint || i === layout.length - 1);
  const caps = new THREE.InstancedMesh(unit, new THREE.MeshBasicMaterial({ color: 0xffe7a5 }), marks.length);
  caps.name = 'parkour-checkpoints';
  marks.forEach((p, i) => {
    transform.position.set(p.x, p.top + .015, p.z);
    transform.rotation.set(0, -p.rot, 0);
    transform.scale.set(p.w * .5, .03, p.d * .5); transform.updateMatrix(); caps.setMatrixAt(i, transform.matrix);
  });
  caps.instanceMatrix.needsUpdate = true; group.add(caps);

  // Every landing surface sits on a chunky, tapered floating island. Rock and
  // grass are visual only: the exact slab above remains the collision footprint.
  const islands = new THREE.Group();
  islands.name = 'parkour-floating-islands';
  group.add(islands);
  const rocks = [islandRockGeometry(false), islandRockGeometry(true)];
  const rockMaterial = new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true,
    roughness: 1, flatShading: true, side: THREE.DoubleSide });
  const applyRock = (mesh, index, p) => {
    transform.position.set(p.x, p.bottom, p.z);
    transform.rotation.set(0, -p.rot, 0);
    const depth = Math.min(2.3, Math.max(1.05, (p.w + p.d) * .29));
    transform.scale.set(p.w, depth, p.d);
    transform.updateMatrix(); mesh.setMatrixAt(index, transform.matrix);
  };
  for (let band = 0; band < colors.length; band++) {
    for (const round of [false, true]) {
      const pieces = layout.filter(p => p.section === band && (p.shape === 'disc') === round);
      if (!pieces.length) continue;
      const mesh = new THREE.InstancedMesh(rocks[round ? 1 : 0], rockMaterial, pieces.length);
      mesh.name = `parkour-island-rock-${band}-${round ? 'disc' : 'stone'}`;
      pieces.forEach((p, i) => {
        applyRock(mesh, i, p);
        const variation = .9 + sample(seed, p.stage, 7) * .2;
        mesh.setColorAt(i, new THREE.Color(rockColors[band]).multiplyScalar(variation));
        if (p.moving) Object.assign(movingVisuals.get(p), { rockMesh: mesh, rockIndex: i });
      });
      mesh.instanceMatrix.needsUpdate = true;
      mesh.castShadow = mesh.receiveShadow = true;
      if (pieces.some(p => p.moving)) mesh.frustumCulled = false;
      islands.add(mesh);
    }
  }
  // Tiny low tufts sit safely inside every collider; they add a natural grassy
  // top without hiding the edge or obstructing the jump.
  const grass = new THREE.InstancedMesh(new THREE.ConeGeometry(.13, .27, 5),
    new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, flatShading: true }), layout.length * 2);
  grass.name = 'parkour-island-grass';
  const applyGrass = (p, i, side) => {
    const lx = p.w * .25 * side, lz = p.d * .22 * side;
    const c = Math.cos(p.rot), sin = Math.sin(p.rot);
    transform.position.set(p.x + c * lx - sin * lz, p.top + .1, p.z + sin * lx + c * lz);
    transform.rotation.set(0, p.stage * .8 + side, side * .12);
    transform.scale.set(1, .75 + sample(seed, p.stage, side + 9) * .35, 1);
    transform.updateMatrix(); grass.setMatrixAt(i, transform.matrix);
  };
  layout.forEach((p, index) => {
    for (const [offset, side] of [-1, 1].entries()) {
      const i = index * 2 + offset;
      applyGrass(p, i, side);
      grass.setColorAt(i, new THREE.Color(grassColors[p.section]));
    }
    if (p.moving) movingVisuals.get(p).grassIndex = index * 2;
  });
  grass.instanceMatrix.needsUpdate = true;
  grass.frustumCulled = false; islands.add(grass);
  const moveIslands = () => {
    const dirty = new Set();
    for (const [p, visual] of movingVisuals) {
      applyRock(visual.rockMesh, visual.rockIndex, p);
      dirty.add(visual.rockMesh);
      applyGrass(p, visual.grassIndex, -1);
      applyGrass(p, visual.grassIndex + 1, 1);
    }
    for (const mesh of dirty) mesh.instanceMatrix.needsUpdate = true;
    grass.instanceMatrix.needsUpdate = true;
  };
  for (const { mesh } of movingVisuals.values()) mesh.frustumCulled = false;

  // Checkpoint pylons, hovering section rings and a golden summit monument make
  // the route readable from below without adding surprise collision obstacles.
  const posts = new THREE.InstancedMesh(new THREE.CylinderGeometry(.12, .24, 2.4, 6),
    new THREE.MeshBasicMaterial({ color: 0xffdc86 }), marks.length * 2);
  posts.name = 'parkour-checkpoint-pylons';
  marks.forEach((p, i) => {
    for (const [j, side] of [-1, 1].entries()) {
      transform.position.set(p.x + side * (p.w / 2 + .3), p.top + 1.2, p.z);
      transform.rotation.set(0, 0, 0); transform.scale.set(1, 1, 1); transform.updateMatrix();
      posts.setMatrixAt(i * 2 + j, transform.matrix);
    }
  });
  posts.instanceMatrix.needsUpdate = true; group.add(posts);
  const landmarks = [];
  const monuments = new THREE.Group();
  monuments.name = 'parkour-zone-monuments'; group.add(monuments);
  for (let section = 0; section < PARKOUR_SECTIONS.length; section++) {
    const p = layout[Math.floor(section * PARKOUR_STAGES / PARKOUR_SECTIONS.length)];
    const ring = new THREE.Mesh(new THREE.TorusGeometry(2.4, .09, 6, 40),
      new THREE.MeshBasicMaterial({ color: PARKOUR_SECTIONS[section].color }));
    ring.rotation.x = Math.PI / 2; ring.position.set(p.x, p.top + 3.3, p.z);
    ring.name = `parkour-landmark-${section}`; monuments.add(ring); landmarks.push(ring);
    const material = new THREE.MeshBasicMaterial({ color: PARKOUR_SECTIONS[section].color, wireframe: true });
    // A different silhouette announces each zone: leaves, broken pillars,
    // floating crystals and an eight-point astral star. All are scenery.
    const emblem = new THREE.Group();
    emblem.position.set(p.x, p.top + 6.5, p.z);
    if (section === 0) {
      for (let n = 0; n < 5; n++) {
        const leaf = new THREE.Mesh(new THREE.OctahedronGeometry(.75), material);
        leaf.scale.set(.48, 1.8, .48); leaf.rotation.z = n * Math.PI * 2 / 5;
        leaf.position.set(Math.sin(n * Math.PI * 2 / 5) * 1.1, Math.cos(n * Math.PI * 2 / 5) * 1.1, 0);
        emblem.add(leaf);
      }
    } else if (section === 1) {
      for (let n = -1; n <= 1; n++) {
        const fragment = new THREE.Mesh(new THREE.BoxGeometry(.48, 2.5 - Math.abs(n) * .65, .48), material);
        fragment.position.set(n * 1.1, n === 0 ? .3 : -.2, 0); fragment.rotation.z = n * .22;
        emblem.add(fragment);
      }
    } else if (section === 2) {
      for (let n = -1; n <= 1; n++) {
        const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(n === 0 ? 1.5 : .8), material);
        crystal.scale.y = 1.5; crystal.position.set(n * 1.5, n === 0 ? 0 : -.3, 0); emblem.add(crystal);
      }
    } else {
      for (let n = 0; n < 4; n++) {
        const ray = new THREE.Mesh(new THREE.OctahedronGeometry(1.5), material);
        ray.scale.set(.16, 1.3, .16); ray.rotation.z = n * Math.PI / 4; emblem.add(ray);
      }
    }
    emblem.name = `parkour-emblem-${section}`; monuments.add(emblem);
  }
  const finish = layout.at(-1);
  const crown = new THREE.Mesh(new THREE.IcosahedronGeometry(1.05, 1),
    new THREE.MeshBasicMaterial({ color: 0xffe29c, wireframe: true }));
  crown.position.set(finish.x, finish.top + 3.2, finish.z);
  crown.name = 'parkour-summit-crown'; group.add(crown);
  // Ground-hugging halo highlights the actual next platform, including movers.
  const nextHalo = new THREE.Mesh(new THREE.RingGeometry(.52, .68, 32),
    new THREE.MeshBasicMaterial({ color: 0xf7ffb0, transparent: true, opacity: .9,
      depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }));
  nextHalo.rotation.x = -Math.PI / 2;
  nextHalo.name = 'parkour-next-halo'; group.add(nextHalo);
  const first = layout[0];
  const gateMat = new THREE.MeshBasicMaterial({ color: 0x7dffb7 });
  for (const side of [-1, 1]) {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(.08, .08, 2.6, 8), gateMat);
    pole.position.set(first.x - first.w / 2 - .3, first.top + 1.3, first.z + side * (first.d / 2 + .18));
    group.add(pole);
  }
  const arch = new THREE.Mesh(new THREE.BoxGeometry(.14, .14, first.d + .5), gateMat);
  arch.position.set(first.x - first.w / 2 - .3, first.top + 2.6, first.z); group.add(arch);
  const beacon = new THREE.Mesh(new THREE.CylinderGeometry(.16, .32, 10, 10, 1, true),
    new THREE.MeshBasicMaterial({ color: 0x7dffb7, transparent: true, opacity: .28,
      depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }));
  beacon.position.set(first.x, first.top + 5, first.z);
  beacon.name = 'parkour-start-beacon'; group.add(beacon);
  scene.add(group);
  let enabled = false;
  let checkpoint = 0, currentStage = -1, elapsed = 0;
  const updateHalo = () => {
    const next = layout[Math.min(currentStage < 0 ? 0 : currentStage + 1, layout.length - 1)];
    nextHalo.position.set(next.x, next.top + .045, next.z);
  };
  updateHalo();
  return {
    group, layout,
    get enabled() { return enabled; },
    get checkpoint() { return checkpoint; },
    get currentStage() { return currentStage; },
    setEnabled(on) {
      const next = Boolean(on);
      if (next === enabled) return;
      enabled = next; checkpoint = 0; currentStage = -1; elapsed = 0;
      group.visible = enabled;
      if (enabled) {
        for (const [p, visual] of movingVisuals) {
          const offset = .4 * Math.sin(p.phase);
          p.x = p.originX + p.motionX * offset; p.z = p.originZ + p.motionZ * offset;
          applySlab(visual.mesh, visual.index, p); visual.mesh.instanceMatrix.needsUpdate = true;
        }
        moveIslands(); updateHalo();
      }
      // Copy: local summoned walls must not mutate the authored course layout.
      useWalls(enabled ? [...layout] : []);
    },
    update(dt, player, eyeHeight) {
      if (!enabled || !(dt > 0)) return;
      elapsed += dt;
      const dirty = new Set();
      for (const [p, visual] of movingVisuals) {
        const carrying = player?.onGround && Math.abs(player.position.y - eyeHeight - p.top) < .06 &&
          wallContains(p, player.position.x, player.position.z);
        const oldX = p.x, oldZ = p.z;
        const offset = .4 * Math.sin(elapsed * 1.2 + p.phase);
        p.x = p.originX + p.motionX * offset; p.z = p.originZ + p.motionZ * offset;
        if (carrying) {
          player.position.x += p.x - oldX; player.position.z += p.z - oldZ;
          player.syncCollisionOrigin?.();
        }
        applySlab(visual.mesh, visual.index, p); dirty.add(visual.mesh);
      }
      for (const mesh of dirty) mesh.instanceMatrix.needsUpdate = true;
      moveIslands();
      for (const ring of landmarks) ring.rotation.z += dt * .15;
      crown.rotation.y += dt * .35;
      updateHalo();
    },
    updateCheckpoint(position, onGround, eyeHeight) {
      if (!enabled || !onGround) return false;
      const feet = position.y - eyeHeight;
      const index = layout.findIndex((p) => Math.abs(feet - p.top) < .06 &&
        wallContains(p, position.x, position.z));
      currentStage = index;
      updateHalo();
      if (index < 0 || !layout[index].checkpoint || index <= checkpoint) return false;
      checkpoint = index;
      return true;
    },
  };
}

export function shouldShowSoloPractice({ started, mode, arenaActive, netState } = {}) {
  if (!started || mode !== 'arena') return false;
  if (!arenaActive) return true;
  return netState?.status === 'fighting' && Boolean(netState.room) &&
    Array.isArray(netState.members) && netState.members.length === 1;
}

export function parkourBearing(position, yaw, target) {
  const dx = target.x - position.x, dz = target.z - position.z;
  const forward = -dx * Math.sin(yaw) - dz * Math.cos(yaw);
  const right = dx * Math.cos(yaw) - dz * Math.sin(yaw);
  return { angle: Math.atan2(right, forward), distance: Math.hypot(dx, dz) };
}
