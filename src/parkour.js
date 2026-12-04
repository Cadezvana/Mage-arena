/** Solo waiting-room parkour: solid columns with progressively narrower gaps. */
import * as THREE from 'three';
import { groundHeight } from './world.js';
import { useWalls } from './cover.js';

// The course sits beyond the eight spawn lanes, along the arena rim.
// Each rise is well below the player's 2m jump apex; the later gaps and smaller
// landing areas demand more control, not a different movement stat.
export function parkourLayout() {
  const z = 30;
  let x = -28;
  const base = Math.max(0, groundHeight(x, z));
  let previousWidth = 0;
  return Array.from({ length: 12 }, (_, i) => {
    const width = 3.8 - i * .17;
    if (i) x += (previousWidth + width) / 2 + .25 + i * .17;
    previousWidth = width;
    const top = base + .6 + i * .55;
    return { x, z, w: width, d: width,
      h: top - groundHeight(x, z), rot: 0, top, stage: i + 1 };
  });
}

export function createParkour(scene) {
  const layout = parkourLayout();
  const group = new THREE.Group();
  group.name = 'solo-parkour';
  group.visible = false;
  const colors = [0x59d893, 0x73d5b1, 0xd8bf63, 0xe69a58, 0xee6e69];
  const materials = colors.map(color => new THREE.MeshStandardMaterial({ color, roughness: .75 }));
  const trim = new THREE.MeshStandardMaterial({ color: 0xe4d6a4, roughness: .55, metalness: .15 });
  for (const p of layout) {
    const color = materials[Math.min(materials.length - 1, Math.floor((p.stage - 1) / 2.5))];
    const column = new THREE.Mesh(new THREE.BoxGeometry(p.w, p.h, p.d), color);
    column.position.set(p.x, p.top - p.h / 2, p.z);
    column.castShadow = column.receiveShadow = true;
    column.name = `parkour-stage-${p.stage}`;
    group.add(column);
    const cap = new THREE.Mesh(new THREE.BoxGeometry(p.w * .92, .05, p.d * .92), trim);
    cap.position.set(p.x, p.top + .025, p.z);
    cap.receiveShadow = true;
    group.add(cap);
  }
  // A tall green gate marks the easy end, and the colors warm toward the finish.
  const first = layout[0];
  for (const side of [-1, 1]) {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(.08, .08, 2.2, 8), materials[0]);
    pole.position.set(first.x - first.w / 2 - .3, first.top + 1.1, first.z + side * (first.d / 2 + .18));
    group.add(pole);
  }
  const arch = new THREE.Mesh(new THREE.BoxGeometry(.12, .12, first.d + .5), materials[0]);
  arch.position.set(first.x - first.w / 2 - .3, first.top + 2.2, first.z); group.add(arch);
  scene.add(group);
  let enabled = false;
  return {
    group, layout,
    get enabled() { return enabled; },
    setEnabled(on) {
      const next = Boolean(on);
      if (next === enabled) return;
      enabled = next;
      group.visible = enabled;
      useWalls(enabled ? layout : []);
    },
  };
}

/** Only a confirmed, connected room with no other mage is solo practice. */
export function isSoloWaitingRoom({ status, room, members } = {}) {
  return status === 'fighting' && Boolean(room) && Array.isArray(members) && members.length === 1;
}
