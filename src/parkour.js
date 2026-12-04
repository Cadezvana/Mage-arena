/** Solo practice sky course: a ground-level start and floating spiral to space. */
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

// Shapes and dimensions vary naturally, while the average footprint shrinks,
// gaps widen, and the rise grows on the way to space. Checkpoints are wider.
export function parkourLayout(seed = 0x4d414745) {
  seed = Number(seed) >>> 0;
  const centerX = -13, centerZ = 20, radius = 9;
  const x0 = centerX - radius, z0 = centerZ;
  const base = Math.max(0, groundHeight(x0, z0));
  return Array.from({ length: PARKOUR_STAGES }, (_, i) => {
    const progress = i / (PARKOUR_STAGES - 1);
    const angle = Math.PI + i * .455 + .00015 * i * i;
    const x = centerX + radius * Math.cos(angle);
    const z = centerZ + radius * Math.sin(angle);
    const checkpoint = i > 0 && i % CHECKPOINT_INTERVAL === 0;
    const type = Math.floor(sample(seed, i, 0) * 4);
    const shape = i === 0 || checkpoint ? 'square' : ['square', 'diamond', 'plank', 'disc'][type];
    const size = i === 0 ? 4.8 : checkpoint ? 4.4 : (3.55 - 1.15 * progress) * (.94 + sample(seed, i, 1) * .12);
    const w = shape === 'plank' ? size * 1.2 : size;
    const d = shape === 'plank' ? size * .82 : size;
    const rot = shape === 'disc' || i === 0 || checkpoint ? 0
      : shape === 'diamond' ? Math.PI / 4 : sample(seed, i, 2) * Math.PI;
    const top = base + .12 + i * .70 + .13 * i * i / (PARKOUR_STAGES - 1);
    const h = .32;
    return { x, z, w, d, h, bottom: top - h, top, rot, shape, stage: i + 1, checkpoint };
  });
}

export function createParkour(scene, { seed = Math.floor(Math.random() * 0x100000000) } = {}) {
  const layout = parkourLayout(seed);
  const group = new THREE.Group();
  group.name = 'solo-parkour';
  group.visible = false;
  const colors = [0x59d893, 0x53cbd7, 0x8c9cff, 0xca85e6, 0xffc676];
  const unit = new THREE.BoxGeometry(1, 1, 1);
  const disc = new THREE.CylinderGeometry(.5, .5, 1, 32);
  const transform = new THREE.Object3D();
  // Shapes and colour bands are instanced rather than one draw per platform.
  for (let band = 0; band < colors.length; band++) {
    const material = new THREE.MeshStandardMaterial({ color: colors[band], roughness: .7, metalness: .12 });
    for (const round of [false, true]) {
      const slabs = layout.filter((p, i) => Math.min(colors.length - 1, Math.floor(i * colors.length / layout.length)) === band && (p.shape === 'disc') === round);
      if (!slabs.length) continue;
      const mesh = new THREE.InstancedMesh(round ? disc : unit, material, slabs.length);
      mesh.name = `parkour-band-${band}-${round ? 'disc' : 'stone'}`;
      slabs.forEach((p, i) => {
        transform.position.set(p.x, (p.bottom + p.top) / 2, p.z);
        // The collision solver's x/z rotation is the inverse of Three's Y rotation.
        transform.rotation.set(0, -p.rot, 0);
        transform.scale.set(p.w, p.h, p.d); transform.updateMatrix(); mesh.setMatrixAt(i, transform.matrix);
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
  let checkpoint = 0, currentStage = -1;
  return {
    group, layout,
    get enabled() { return enabled; },
    get checkpoint() { return checkpoint; },
    get currentStage() { return currentStage; },
    setEnabled(on) {
      const next = Boolean(on);
      if (next === enabled) return;
      enabled = next; checkpoint = 0; currentStage = -1;
      group.visible = enabled;
      // Copy: local summoned walls must not mutate the authored course layout.
      useWalls(enabled ? [...layout] : []);
    },
    updateCheckpoint(position, onGround, eyeHeight) {
      if (!enabled || !onGround) return false;
      const feet = position.y - eyeHeight;
      const index = layout.findIndex((p) => Math.abs(feet - p.top) < .06 &&
        wallContains(p, position.x, position.z));
      currentStage = index;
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
