/** Shared cosmetic wand/staff geometry. The grip is at y=0; the tip points +Y. */
import * as THREE from 'three';

export const WAND_SHAPES = ['classic', 'twig', 'short', 'long', 'staff', 'crook',
  'fork', 'orb', 'crescent', 'spiral', 'scepter', 'trident', 'blade'];

export function createWandModel(shape = 'classic', look = {}) {
  if (!WAND_SHAPES.includes(shape)) shape = 'classic';
  const group = new THREE.Group();
  group.name = 'wand-model';
  group.userData.shape = shape;
  const wood = new THREE.MeshStandardMaterial({ color: look.wood ?? 0x5b3a26, roughness: 0.68 });
  const binding = new THREE.MeshStandardMaterial({ color: look.binding ?? 0x2e1d14, roughness: 0.85 });
  const metal = new THREE.MeshStandardMaterial({ color: look.binding ?? 0xc9a86a, roughness: 0.32, metalness: 0.68 });
  const crystal = new THREE.MeshStandardMaterial({ color: 0xe3f9ff, emissive: 0x9fe8ff, emissiveIntensity: 0.7, roughness: 0.2 });
  const materials = [wood, binding, metal, crystal];
  const lengths = { short: 0.22, long: 0.42, staff: 0.52, crook: 0.5, fork: 0.46,
    orb: 0.48, crescent: 0.48, spiral: 0.37, scepter: 0.34, trident: 0.49, blade: 0.34, twig: 0.32, classic: 0.3 };
  const length = lengths[shape];
  const staff = ['staff', 'crook', 'fork', 'orb', 'crescent', 'trident'].includes(shape);
  const base = staff ? -0.21 : 0;
  const thickness = staff ? 0.011 : shape === 'short' ? 0.008 : 0.0065;
  const bend = shape === 'twig' ? 0.018 : shape === 'crook' ? 0.025 : 0;
  const shaftPath = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, base, 0), new THREE.Vector3(0, 0.05, 0),
    new THREE.Vector3(bend, length * 0.55, 0), new THREE.Vector3(0, length, 0),
  ]);
  const shaft = new THREE.Mesh(new THREE.TubeGeometry(shaftPath, 28, thickness, 9, false), wood);
  shaft.name = 'wand-shaft'; group.add(shaft);
  const grip = new THREE.Mesh(new THREE.CylinderGeometry(thickness * 1.3, thickness * 1.3, 0.085, 10), binding);
  grip.position.y = 0.04; group.add(grip);
  for (const y of [0, 0.085]) {
    const band = new THREE.Mesh(new THREE.TorusGeometry(thickness * 1.35, 0.0018, 5, 12), metal);
    band.rotation.x = Math.PI / 2; band.position.y = y; group.add(band);
  }
  const tip = new THREE.Vector3(0, length + 0.02, 0);
  const gem = new THREE.Mesh(shape === 'orb' ? new THREE.SphereGeometry(0.024, 12, 10) : new THREE.OctahedronGeometry(staff ? 0.019 : 0.012, 0), crystal);
  gem.position.copy(tip); gem.scale.y = shape === 'orb' ? 1 : 1.4; gem.name = 'wand-crystal'; group.add(gem);
  const curve = (points, radius = 0.004, material = metal) => {
    const mesh = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p))), 28, radius, 7, false), material);
    group.add(mesh); return mesh;
  };
  if (shape === 'crook' || shape === 'crescent') {
    curve([[0, length - .03, 0], [-.045, length + .015, 0], [-.055, length + .075, 0], [0, length + .10, 0], [.05, length + .055, 0]], .0045);
  } else if (shape === 'fork' || shape === 'trident') {
    for (const side of [-1, 1]) curve([[0, length - .06, 0], [side * .035, length - .01, 0], [side * .05, length + .06, 0]], .0045, wood);
    if (shape === 'trident') curve([[0, length, 0], [0, length + .09, 0]], .003, metal);
  } else if (shape === 'orb' || shape === 'scepter') {
    for (const side of [-1, 1]) curve([[side * .007, length - .03, 0], [side * .035, length, 0], [side * .026, length + .045, 0]], .003);
  } else if (shape === 'spiral') {
    const pts = []; for (let i = 0; i <= 36; i++) { const t = i / 36, a = t * Math.PI * 8; pts.push([Math.cos(a) * .012, .1 + t * (length - .1), Math.sin(a) * .012]); }
    curve(pts, .0025);
  } else if (shape === 'blade') {
    const blade = new THREE.Mesh(new THREE.ConeGeometry(.025, .13, 4), metal);
    blade.position.y = length - .045; blade.scale.z = .35; group.add(blade);
  } else if (shape === 'twig') {
    for (const side of [-1, 1]) curve([[0, length * .55, 0], [side * .023, length * .68, 0], [side * .03, length * .78, 0]], .0025, wood);
  }
  group.userData.tip = tip;
  return {
    group, crystal, shape, tip,
    recolor(next = {}) {
      if (typeof next.wood === 'number') wood.color.setHex(next.wood);
      if (typeof next.binding === 'number') { binding.color.setHex(next.binding); metal.color.setHex(next.binding); }
    },
    dispose() { group.traverse((obj) => obj.geometry?.dispose()); materials.forEach(mat => mat.dispose()); },
  };
}
