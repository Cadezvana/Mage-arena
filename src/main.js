import * as THREE from 'three';
import { PointerLockControls } from 'three/examples/jsm/controls/PointerLockControls.js';
import { analyzeChant, detectAutoSubmit, describeAnalysis, ELEMENTS } from './spells.js';

// ---------- Tunables ----------
const PLAYER_SPEED = 6;          // m/s
const EYE_HEIGHT = 1.7;
const CIRCLE_DISTANCE = 2.6;     // how far in front of you the magic circle floats
const TARGET_HP = 30;
const TARGET_RESPAWN = 3.5;      // seconds
const TARGET_COUNT = 10;

// ---------- Renderer / scene ----------
const app = document.getElementById('app');
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
app.appendChild(renderer.domElement);

const SKY = new THREE.Color(0x5ec8ff);
const scene = new THREE.Scene();
scene.background = SKY;
scene.fog = new THREE.Fog(SKY, 90, 340);

const camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.05, 600);
camera.position.set(0, EYE_HEIGHT, 10);
scene.add(camera);

const controls = new PointerLockControls(camera, document.body);

scene.add(new THREE.HemisphereLight(0xeaf7ff, 0x4f8f2f, 1.5));
const sun = new THREE.DirectionalLight(0xffffff, 1.6);
sun.position.set(40, 80, 30);
scene.add(sun);

// ---------- Environment: bright sky, green grass ----------
function makeGrassTexture() {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  g.fillStyle = '#4fae32';
  g.fillRect(0, 0, size, size);
  for (let i = 0; i < 3000; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    g.strokeStyle = `hsl(${95 + Math.random() * 25} ${55 + Math.random() * 20}% ${30 + Math.random() * 28}%)`;
    g.lineWidth = 1.2;
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + (Math.random() - 0.5) * 3, y - 3 - Math.random() * 4);
    g.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(120, 120);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const ground = new THREE.Mesh(
  new THREE.PlaneGeometry(900, 900),
  new THREE.MeshLambertMaterial({ map: makeGrassTexture() }),
);
ground.rotation.x = -Math.PI / 2;
scene.add(ground);

function makeTree() {
  const g = new THREE.Group();
  const trunk = new THREE.Mesh(
    new THREE.CylinderGeometry(0.25, 0.35, 2.2, 8),
    new THREE.MeshLambertMaterial({ color: 0x7a4a22 }),
  );
  trunk.position.y = 1.1;
  const leaves = new THREE.Mesh(
    new THREE.IcosahedronGeometry(1.7, 1),
    new THREE.MeshLambertMaterial({ color: 0x2e9a35, flatShading: true }),
  );
  leaves.position.y = 3.3;
  g.add(trunk, leaves);
  return g;
}

function makeRock(size) {
  const rock = new THREE.Mesh(
    new THREE.DodecahedronGeometry(size, 0),
    new THREE.MeshLambertMaterial({ color: 0x8a9096, flatShading: true }),
  );
  rock.position.y = size * 0.4;
  rock.rotation.set(Math.random(), Math.random(), Math.random());
  return rock;
}

for (let i = 0; i < 70; i++) {
  const angle = Math.random() * Math.PI * 2;
  const dist = 14 + Math.random() * 160;
  const pos = new THREE.Vector3(Math.cos(angle) * dist, 0, Math.sin(angle) * dist);
  if (i % 3 === 0) {
    const rock = makeRock(0.5 + Math.random() * 1.2);
    rock.position.x = pos.x;
    rock.position.z = pos.z;
    scene.add(rock);
  } else {
    const tree = makeTree();
    const s = 0.8 + Math.random() * 0.6;
    tree.scale.setScalar(s);
    tree.position.copy(pos);
    scene.add(tree);
  }
}

// ---------- Training targets ----------
const targets = [];

function makeTarget(x, z) {
  const group = new THREE.Group();
  const pole = new THREE.Mesh(
    new THREE.CylinderGeometry(0.06, 0.06, 1.3, 8),
    new THREE.MeshLambertMaterial({ color: 0x6b4f2a }),
  );
  pole.position.y = 0.65;
  const board = new THREE.Group();
  board.position.y = 1.6;
  const rings = [
    { r: 0.8, c: 0xe53935 },
    { r: 0.6, c: 0xffffff },
    { r: 0.4, c: 0xe53935 },
    { r: 0.2, c: 0xffe066 },
  ];
  rings.forEach((ring, i) => {
    const disc = new THREE.Mesh(
      new THREE.CircleGeometry(ring.r, 32),
      new THREE.MeshLambertMaterial({ color: ring.c, side: THREE.DoubleSide }),
    );
    disc.position.z = 0.01 * i;
    board.add(disc);
  });
  group.add(pole, board);
  group.position.set(x, 0, z);
  group.lookAt(0, 0, 0); // boards face the spawn point
  scene.add(group);
  return {
    group,
    board,
    center: new THREE.Vector3(x, 1.6, z),
    hp: TARGET_HP,
    state: 'up', // 'up' | 'falling' | 'down'
    fallT: 0,
    respawnAt: 0,
  };
}

function placeTargets() {
  for (let i = 0; i < TARGET_COUNT; i++) {
    const angle = -Math.PI / 2 + (Math.random() - 0.5) * 1.8; // mostly in front
    const dist = 12 + Math.random() * 30;
    targets.push(makeTarget(Math.cos(angle) * dist, Math.sin(angle) * dist));
  }
}
placeTargets();

// ---------- Textures for effects ----------
function makeGlowTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grd.addColorStop(0, 'rgba(255,255,255,1)');
  grd.addColorStop(0.35, 'rgba(255,255,255,0.5)');
  grd.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}
const glowTex = makeGlowTexture();

// Magic circle texture: rings, runes, and a hexagram, drawn in the element colour.
const circleTextures = {};
function makeCircleTexture(color) {
  const size = 512;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  g.translate(size / 2, size / 2);
  g.strokeStyle = color;
  g.fillStyle = color;
  g.shadowColor = color;
  g.shadowBlur = 18;

  g.lineWidth = 10;
  g.beginPath(); g.arc(0, 0, 232, 0, Math.PI * 2); g.stroke();
  g.lineWidth = 5;
  g.beginPath(); g.arc(0, 0, 200, 0, Math.PI * 2); g.stroke();
  g.setLineDash([12, 10]);
  g.beginPath(); g.arc(0, 0, 150, 0, Math.PI * 2); g.stroke();
  g.setLineDash([]);

  // Runes between the two outer rings
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    g.save();
    g.rotate(a);
    g.translate(0, -216);
    g.lineWidth = 3;
    g.beginPath();
    g.moveTo(-8, -10);
    g.lineTo(0, 10);
    g.lineTo(8, -10);
    if (i % 2) { g.moveTo(-6, 0); g.lineTo(6, 0); }
    g.stroke();
    g.restore();
  }

  // Hexagram inside
  g.lineWidth = 4;
  for (const rot of [0, Math.PI / 3]) {
    g.beginPath();
    for (let k = 0; k < 4; k++) {
      const a = rot + (k * 2 * Math.PI) / 3 - Math.PI / 2;
      const x = Math.cos(a) * 140;
      const y = Math.sin(a) * 140;
      if (k === 0) g.moveTo(x, y); else g.lineTo(x, y);
    }
    g.closePath();
    g.stroke();
  }
  // Centre glow
  const grd = g.createRadialGradient(0, 0, 0, 0, 0, 90);
  grd.addColorStop(0, 'rgba(255,255,255,0.9)');
  grd.addColorStop(1, 'rgba(255,255,255,0)');
  g.shadowBlur = 0;
  g.fillStyle = grd;
  g.beginPath(); g.arc(0, 0, 90, 0, Math.PI * 2); g.fill();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
for (const [el, def] of Object.entries(ELEMENTS)) {
  circleTextures[el] = makeCircleTexture(def.color);
}

function makeGlow(color, size) {
  const sprite = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: glowTex,
      color,
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  sprite.scale.set(size, size, 1);
  return sprite;
}

// ---------- Held spell (magic circle) ----------
let held = null; // { element, power, analysis, mesh, t, baseSize }

function holdSpell(analysis) {
  if (held) releaseCircle();
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(1, 1),
    new THREE.MeshBasicMaterial({
      map: circleTextures[analysis.element],
      transparent: true,
      opacity: 1,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    }),
  );
  scene.add(mesh);
  held = {
    element: analysis.element,
    power: analysis.power,
    analysis,
    mesh,
    t: 0,
    baseSize: 1.4 + 0.12 * Math.min(analysis.power, 8),
  };
}

function releaseCircle() {
  if (!held) return;
  scene.remove(held.mesh);
  held.mesh.geometry.dispose();
  held.mesh.material.dispose();
  held = null;
}

function updateHeld(dt) {
  if (!held) return;
  held.t += dt;
  const grow = Math.min(1, held.t / 0.7);
  const ease = 1 - Math.pow(1 - grow, 3);

  const forward = camera.getWorldDirection(new THREE.Vector3());
  const pos = camera.position.clone()
    .addScaledVector(forward, CIRCLE_DISTANCE)
    .add(new THREE.Vector3(0, -0.25, 0));
  held.mesh.position.copy(pos);
  held.mesh.quaternion.copy(camera.quaternion);
  held.mesh.rotateZ(held.t * 0.8);
  held.mesh.scale.setScalar(held.baseSize * (0.15 + 0.85 * ease));
  held.mesh.material.opacity = 0.8 + 0.2 * Math.sin(held.t * 4);
}

// ---------- Projectiles & particles ----------
const projectiles = [];
const particles = [];

function spawnParticle(pos, color, size, life, vel) {
  const sprite = makeGlow(color, size);
  sprite.position.copy(pos);
  scene.add(sprite);
  particles.push({ obj: sprite, vel: vel || new THREE.Vector3(), life, maxLife: life, size });
}

function explode(pos, element, power) {
  const color = ELEMENTS[element].color;
  const count = 10 + Math.round(Math.min(power, 8) * 2);
  for (let i = 0; i < count; i++) {
    const v = new THREE.Vector3(
      Math.random() - 0.5,
      Math.random() * 0.8 + 0.2,
      Math.random() - 0.5,
    ).normalize().multiplyScalar(3 + Math.random() * 5);
    spawnParticle(pos, color, 0.6 + Math.random() * 0.8, 0.5 + Math.random() * 0.5, v);
  }
}

function spawnProjectile(element, power, origin, dir) {
  const def = ELEMENTS[element];
  const r = (element === 'earth' ? 0.45 : 0.22) + 0.06 * Math.min(power, 8);
  let mesh;
  if (element === 'earth') {
    mesh = new THREE.Mesh(
      new THREE.DodecahedronGeometry(r, 0),
      new THREE.MeshLambertMaterial({ color: def.color, flatShading: true }),
    );
  } else if (element === 'air') {
    mesh = new THREE.Mesh(
      new THREE.SphereGeometry(r, 16, 12),
      new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.55 }),
    );
  } else if (element === 'water') {
    mesh = new THREE.Mesh(
      new THREE.SphereGeometry(r, 16, 12),
      new THREE.MeshBasicMaterial({ color: 0x3fbfff, transparent: true, opacity: 0.8 }),
    );
  } else {
    mesh = new THREE.Mesh(
      new THREE.SphereGeometry(r, 16, 12),
      new THREE.MeshBasicMaterial({ color: 0xffc04a }),
    );
  }
  mesh.add(makeGlow(def.color, r * 7));
  mesh.position.copy(origin);
  scene.add(mesh);

  const baseSpeed = { fire: 24, water: 22, air: 34, earth: 16 }[element];
  const speed = baseSpeed + 1.5 * Math.min(power, 8);
  projectiles.push({
    mesh,
    element,
    power,
    r,
    life: 5,
    vel: dir.clone().normalize().multiplyScalar(speed),
    gravity: element === 'earth' ? 5 : 0,
    trailT: 0,
  });
}

function damageFor(power) {
  return Math.max(1, Math.round(10 * power));
}

// ---------- Hits ----------
let score = 0;
function hitTarget(t, damage) {
  t.hp -= damage;
  score += damage;
  if (t.hp <= 0) {
    t.state = 'falling';
    t.fallT = 0;
    score += 50;
    t.respawnAt = clock.elapsedTime + TARGET_RESPAWN;
    showMsg('Target down! +50', 1200);
  } else {
    showMsg(`Hit for ${damage}`, 700);
  }
}

// ---------- Input & chant panel ----------
const chantPanel = document.getElementById('chant-panel');
const chantInput = document.getElementById('chant');
const preview = document.getElementById('preview');
const startOverlay = document.getElementById('start');
const heldEl = document.getElementById('held');
const scoreEl = document.getElementById('score');
const msgEl = document.getElementById('msg');

let typing = false;
const keys = {};
let msgTimer = null;

function showMsg(text, ms = 2500) {
  msgEl.textContent = text;
  msgEl.classList.add('show');
  clearTimeout(msgTimer);
  msgTimer = setTimeout(() => msgEl.classList.remove('show'), ms);
}

function requestLock() {
  try {
    const p = document.body.requestPointerLock();
    if (p && typeof p.catch === 'function') p.catch(() => {});
  } catch {
    // Ignored: the browser may refuse without a user gesture.
  }
}

function updatePreview(text) {
  const a = analyzeChant(text);
  preview.textContent = describeAnalysis(a);
}

function openTyping() {
  typing = true;
  controls.unlock();
  chantPanel.hidden = false;
  chantInput.value = '';
  updatePreview('');
  chantInput.focus();
}

function closeTyping(relock) {
  typing = false;
  chantPanel.hidden = true;
  chantInput.value = '';
  chantInput.blur();
  if (relock) requestLock();
}

function submitChant() {
  const text = chantInput.value;
  const analysis = analyzeChant(text);
  closeTyping(true);
  if (analysis.fizzle) {
    showMsg('The chant fizzles... cast fireball, water, air or earth.', 3000);
    return;
  }
  holdSpell(analysis);
  showMsg(`${ELEMENTS[analysis.element].label} ready · ${analysis.tier} (x${analysis.power}). Left click to fire!`, 2500);
}

function fire() {
  if (!held) return;
  const origin = held.mesh.position.clone();
  const dir = camera.getWorldDirection(new THREE.Vector3());
  spawnProjectile(held.element, held.power, origin, dir);
  explode(origin, held.element, held.power * 0.3);
  showMsg(`${ELEMENTS[held.element].label} x${held.power} (${held.analysis.tier})`, 1200);
  releaseCircle();
}

document.addEventListener('keydown', (e) => {
  if (typing) {
    if (e.key === 'Escape') {
      e.preventDefault();
      closeTyping(true);
    } else if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      submitChant();
    }
    return; // everything else goes into the textarea
  }
  if (e.key === 'Shift' && !e.repeat) {
    openTyping();
    return;
  }
  keys[e.code] = true;
});

document.addEventListener('keyup', (e) => {
  keys[e.code] = false;
});

window.addEventListener('blur', () => {
  for (const k of Object.keys(keys)) keys[k] = false;
});

chantInput.addEventListener('input', () => {
  const text = chantInput.value;
  updatePreview(text);
  if (detectAutoSubmit(text)) submitChant();
});

document.addEventListener('mousedown', (e) => {
  if (typing || e.button !== 0) return;
  if (!controls.isLocked) requestLock();
  fire();
});

controls.addEventListener('lock', () => {
  startOverlay.classList.add('hidden');
});

controls.addEventListener('unlock', () => {
  if (!typing) startOverlay.classList.remove('hidden');
});

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

// ---------- Main loop ----------
const clock = new THREE.Clock();
const trailInterval = 0.03;

function updateMovement(dt) {
  if (typing) return;
  const f = (keys.KeyW || keys.ArrowUp ? 1 : 0) - (keys.KeyS || keys.ArrowDown ? 1 : 0);
  const r = (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0);
  if (f) controls.moveForward(f * PLAYER_SPEED * dt);
  if (r) controls.moveRight(r * PLAYER_SPEED * dt);
  camera.position.x = THREE.MathUtils.clamp(camera.position.x, -400, 400);
  camera.position.z = THREE.MathUtils.clamp(camera.position.z, -400, 400);
  camera.position.y = EYE_HEIGHT;
}

function updateProjectiles(dt) {
  for (let i = projectiles.length - 1; i >= 0; i--) {
    const p = projectiles[i];
    p.life -= dt;
    p.vel.y -= p.gravity * dt;
    p.mesh.position.addScaledVector(p.vel, dt);
    if (p.element === 'earth') p.mesh.rotation.x += dt * 4;

    p.trailT -= dt;
    if (p.trailT <= 0) {
      p.trailT = trailInterval;
      const color = ELEMENTS[p.element].color;
      spawnParticle(p.mesh.position, color, p.r * 4, 0.35, null);
    }

    let done = p.life <= 0 || p.mesh.position.y < 0.15 || p.mesh.position.length() > 400;
    if (!done) {
      for (const t of targets) {
        if (t.state !== 'up') continue;
        if (p.mesh.position.distanceTo(t.center) < p.r + 0.85) {
          hitTarget(t, damageFor(p.power));
          done = true;
          break;
        }
      }
    }
    if (done) {
      explode(p.mesh.position, p.element, p.power);
      scene.remove(p.mesh);
      p.mesh.traverse((o) => {
        if (o.geometry) o.geometry.dispose();
        if (o.material) o.material.dispose();
      });
      projectiles.splice(i, 1);
    }
  }
}

function updateParticles(dt) {
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.life -= dt;
    if (p.life <= 0) {
      scene.remove(p.obj);
      p.obj.material.dispose();
      particles.splice(i, 1);
      continue;
    }
    if (p.vel) {
      p.obj.position.addScaledVector(p.vel, dt);
      p.vel.multiplyScalar(0.93);
    }
    const k = p.life / p.maxLife;
    p.obj.material.opacity = 0.9 * k;
    p.obj.scale.setScalar(p.size * (0.4 + 0.6 * k));
  }
}

function updateTargets(dt) {
  const now = clock.elapsedTime;
  for (const t of targets) {
    if (t.state === 'falling') {
      t.fallT = Math.min(1, t.fallT + dt * 4); // ~0.25s to fall over
      t.board.rotation.x = -t.fallT * (Math.PI / 2);
      if (t.fallT >= 1) t.state = 'down';
    } else if (t.state === 'down' && now >= t.respawnAt) {
      t.hp = TARGET_HP;
      t.fallT = 0;
      t.board.rotation.x = 0;
      t.state = 'up';
    }
  }
}

function updateHud() {
  heldEl.textContent = held
    ? `Held: ${ELEMENTS[held.element].label} x${held.power} (${held.analysis.tier}) — left click to fire`
    : typing ? '' : 'No spell held · Shift to chant';
  scoreEl.textContent = `Score: ${score}`;
}

renderer.setAnimationLoop(() => {
  const dt = Math.min(clock.getDelta(), 0.05);
  updateMovement(dt);
  updateHeld(dt);
  updateProjectiles(dt);
  updateParticles(dt);
  updateTargets(dt);
  updateHud();
  renderer.render(scene, camera);
});
