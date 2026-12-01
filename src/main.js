/**
 * MAGE ARENA — game bootstrap & main loop.
 *
 * Controls:
 *   Hold Shift        enter chanting mode (the magic circle forms)
 *   Type              compose your chant (live power feedback)
 *   Enter             new line (rhymes at line ends are rewarded)
 *   Release Shift     auto-submit: the chant is held as a ready spell
 *   Left click        fire the held spell
 *   WASD / Space      move & jump
 *   Esc               pause
 */
import * as THREE from 'three';
import './style.css';
import { createWorld, groundHeight, ARENA_RADIUS } from './world.js';
import { createMagicCircle } from './circle.js';
import { createSpellSystem } from './spells.js';
import { createPlayer } from './player.js';
import { createDummies } from './dummies.js';
import { createHud } from './hud.js';
import { createAudio } from './audio.js';
import { createWand } from './wand.js';
import { buildCharacter } from './character.js';
import { createSpellbook } from './spellbook.js';
import { analyzeChant, detectSpellName, ELEMENT_INFO, lookupSpell } from './magic.js';

// ---------------------------------------------------------------------------
// Renderer / scene
// ---------------------------------------------------------------------------

const canvas = document.getElementById('game');
const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: true,
  powerPreference: 'high-performance',
});
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
renderer.outputColorSpace = THREE.SRGBColorSpace;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(74, window.innerWidth / window.innerHeight, 0.05, 500);
camera.rotation.order = 'YXZ';
scene.add(camera);

const world = createWorld(scene);
const hud = createHud();
const audio = createAudio();
const player = createPlayer(camera, canvas);
player.handlers.onStep = (sprinting) => audio.step(sprinting);
const dummies = createDummies(scene);
const spells = createSpellSystem(scene, { getTargets: () => dummies.list });
const magicCircle = createMagicCircle(camera);
const wand = createWand(camera);
const spellbook = createSpellbook(hud);

// The player's own body. In first person it is hidden from the camera, but it
// still casts a shadow and it is what the wand-hand belongs to.
const character = buildCharacter();
// The camera sits inside the character's head, so the body is shown but the head
// is not — the standard first-person trick. Looking down shows your own robe,
// shoulders and boots; the body casts a shadow that grounds you in the world.
character.setHeadVisible(false);
character.group.traverse((obj) => {
  if (obj.isMesh) obj.castShadow = true;
});
scene.add(character.group);

// A soft light that follows the magic circle and lights the ground around it.
const circleLight = new THREE.PointLight(0xd8c8ff, 0, 26, 1.2);
scene.add(circleLight);

// ---------------------------------------------------------------------------
// Game state
// ---------------------------------------------------------------------------

const state = {
  started: false,
  paused: false,
  chanting: false, // Shift held
  composing: true, // composer overlays unlocked
  heldSpell: null, // analysis held ready after releasing Shift
  lastSubmittedText: '',
  autoSubmitted: false,
  shiftDown: false,
  castCooldown: 0,
  time: 0,
};

// ---------------------------------------------------------------------------
// Spell casting
// ---------------------------------------------------------------------------

const FIRE_COOLDOWN = 0.42;

function showPreview(analysis) {
  magicCircle.setAnalysis(analysis);
  // The wand's crystal takes the colour of whatever is being channelled.
  wand.setElement(analysis && analysis.wordCount ? analysis.elementInfo : null);
}

function currentAnalysis() {
  return analyzeChant(hud.el.chantInput.value);
}

/** Turn the current chant into a held spell (does not fire). */
function submitChant(text, { auto = false } = {}) {
  const analysis = analyzeChant(text);
  state.autoSubmitted = auto;

  if (!analysis.wordCount) {
    hud.toast('Your chant is empty — speak words of power', 'warn');
    audio.deny();
    return null;
  }
  if (!analysis.element || analysis.element === 'arcane') {
    hud.toast('No element found — name a force: fire, water, air or earth', 'warn', 2400);
    audio.deny();
    return null;
  }

  state.heldSpell = analysis;
  state.lastSubmittedText = text;

  hud.registerCast(analysis);
  const info = analysis.elementInfo;

  hud.toast(
    auto ? `${analysis.title} — auto-cast!` : `${analysis.title} held · ${analysis.power.toFixed(2)}×`,
    analysis.element,
    1600,
  );
  hud.flashScreen(info.css);
  if (analysis.rhymePairs > 0) {
    setTimeout(() => hud.toast(`Rhyme bonus ×${analysis.rhymePairs}`, 'info', 1400), 220);
  }

  hud.setTyping(false);
  document.exitPointerLock?.();
  audio.hold(analysis.element);
  if (analysis.rhymePairs > 0) setTimeout(() => audio.rhyme(), 120);

  // The circle stays charged, displaying the held spell.
  showPreview(analysis);
  hud.setHeldSpell(analysis);
  return analysis;
}

function fireHeldSpell() {
  if (state.castCooldown > 0) return;
  const analysis = state.heldSpell;
  if (!analysis) {
    // Gentle feedback: no spell ready.
    magicCircle.burst(0.4);
    audio.deny();
    hud.toast('No spell held — hold Shift to chant', 'warn', 1300);
    state.castCooldown = 0.3;
    return;
  }

  const element = analysis.element === 'arcane' ? 'fire' : analysis.element;
  const info = ELEMENT_INFO[element];
  const power = analysis.power;

  // Mana gate: a named spell costs its listed price, otherwise the cost scales
  // with how much power the chant actually carried.
  const named = lookupSpell(analysis.title);
  const manaCost = named ? named.cost : Math.round(8 + power * 7);
  if (!hud.vitals.spendMana(manaCost)) {
    hud.toast('Not enough mana — let it recover', 'warn', 1300);
    audio.deny();
    state.castCooldown = 0.3;
    return;
  }

  const origin = player.getCastOrigin();
  const direction = player.getAimDirection();

  // Slight aim assist toward what's near the crosshair.
  const aimPoint = new THREE.Vector3();
  const ray = new THREE.Raycaster(camera.position.clone(), direction.clone());
  let bestScore = Infinity;
  let bestTarget = null;
  for (const d of dummies.list) {
    if (!d.alive) continue;
    const center = d.position.clone().setY(d.position.y + 1.4);
    const toTarget = center.clone().sub(camera.position);
    const dist = toTarget.length();
    if (dist > 90) continue;
    const angle = toTarget.normalize().angleTo(direction);
    // generous cone, tighter at range
    const maxAngle = Math.atan2(1.15, Math.max(3, dist)) + 0.035;
    if (angle < maxAngle) {
      const score = angle * 10 + dist * 0.01;
      if (score < bestScore) {
        bestScore = score;
        bestTarget = d;
      }
    }
  }
  if (bestTarget) {
    aimPoint.copy(bestTarget.position).setY(bestTarget.position.y + 1.35);
    direction.copy(aimPoint).sub(origin).normalize();
  }
  ray.ray.direction.copy(direction);

  spells.cast({
    element,
    power,
    damage: analysis.damage,
    origin,
    direction,
    speed: element === 'earth' ? 27 : element === 'air' ? 40 : 33,
    title: analysis.title,
    analysis,
  });

  audio.cast(element, power);
  wand.kick(Math.min(1, 0.45 + power * 0.16));
  player.shakeCamera(Math.min(0.55, 0.12 + power * 0.05));
  magicCircle.burst(power);
  hud.flashScreen(info.css);

  // Clear the held spell; the next cast requires a fresh chant.
  state.heldSpell = null;
  state.castCooldown = FIRE_COOLDOWN;
  hud.setHeldSpell(null);
  hud.resetChant();
  showPreview(analyzeChant(''));
}

// ---------------------------------------------------------------------------
// Chant / input flow
// ---------------------------------------------------------------------------

function beginTyping() {
  if (!state.started || state.paused) return;
  if (document.pointerLockElement) document.exitPointerLock?.();
  hud.setTyping(true);
  hud.setLockHint(false);
  audio.openChant();
  state.autoSubmitted = false;
  lastRhymePairs = 0;
  lastChargeBucket = -1;
}

/**
 * Shift released -> discard the chant.
 *
 * Holding Shift no longer "submits" anything. A chant is bound only by typing a
 * complete spell name (which auto-casts), so letting go is always a cancel.
 */
function cancelChant({ quiet = false } = {}) {
  if (!hud.typing && !state.shiftDown) return;

  const hadText = hud.el.chantInput.value.trim().length > 0;

  state.shiftDown = false;
  state.chanting = false;
  state.autoSubmitted = false;

  hud.setTyping(false);
  hud.el.chantInput.value = '';
  hud.setHeldSpell(state.heldSpell);
  showPreview(state.heldSpell || analyzeChant(''));

  if (hadText && !quiet) {
    audio.deny();
    hud.toast('Chant cancelled', 'warn', 1100);
  }
}

/** Open the composer and make sure the very next keystroke lands in it. */
function armComposer() {
  if (hud.typing) {
    hud.primeInput();
    return;
  }
  if (state.paused || !state.started) return;
  state.chanting = true;
  beginTyping();
  hud.primeInput();
}

/**
 * Shift is a one-shot modifier, not a hold.
 *
 * The physical key stays down while the mage types, which would otherwise turn
 * every letter into a capital (or a symbol, with Shift+number). So rather than
 * leaving Shift "held", we consume the first Shift keystroke to open the
 * composer and then let go of it logically. The real keyup only cancels when no
 * typing has started yet, which means a quick tap is a clean no-op instead of
 * flashing an empty composer.
 */
window.addEventListener('keydown', (e) => {
  if (e.key === 'Shift') {
    if (hud.typing) {
      // The composer is open; Shift must not shadow the letters being typed.
      e.preventDefault();
      return;
    }
    if (state.shiftDown) return; // auto-repeat
    state.shiftDown = true;
    if (state.started && !state.paused) armComposer();
    e.preventDefault();
    return;
  }

  // Spellbook: Tab (or B) opens/closes it.
  if ((e.code === 'Tab' || e.code === 'KeyB') && state.started) {
    e.preventDefault();
    if (hud.typing) return; // typing mode owns the keyboard
    if (spellbook.isOpen) closeSpellbook();
    else if (!state.paused) openSpellbook();
    return;
  }

  if (e.code === 'Escape') {
    if (spellbook.isOpen) {
      closeSpellbook();
      return;
    }
    if (hud.typing) {
      hud.setTyping(false);
      showPreview(state.heldSpell || analyzeChant(''));
      hud.setHeldSpell(state.heldSpell);
      return;
    }
    if (state.started && document.pointerLockElement) {
      document.exitPointerLock?.();
      return;
    }
    if (state.started) {
      togglePause(true);
    }
  }
});

function releaseShift() {
  if (!state.shiftDown) return;

  if (hud.typing) {
    // Letting go of Shift cancels the chant.
    cancelChant();
    return;
  }

  // Tapped Shift without typing yet: just lower it, nothing to cancel.
  state.shiftDown = false;
  state.chanting = false;
}

// Capture phase so the composer textarea can't swallow the Shift release.
window.addEventListener('keyup', (e) => {
  if (e.key !== 'Shift' && e.code !== 'ShiftLeft' && e.code !== 'ShiftRight') return;
  releaseShift();
}, true);

// Fallback: if the keyup is lost (focus changes, window blur), poll the physical
// key state once gameplay input resumes.
window.addEventListener('blur', () => {
  if (state.shiftDown && !hud.typing) state.shiftDown = false;
});

/// Auto-submit the instant a spell name lands at the end of the chant.
///
/// This is now the *only* way a chant is bound, so it deliberately does not
/// depend on Shift still being down — releasing Shift just after typing the last
/// letter must not eat a valid spell. `hud.typing` is what says the chant is
/// still live; cancelling clears it.
hud.el.chantInput.addEventListener('input', () => {
  const text = hud.el.chantInput.value;
  if (!hud.typing || state.autoSubmitted) return;
  if (!detectSpellName(text)) return;

  const analysis = analyzeChant(text);
  if (!analysis.wordCount) return;
  if (!analysis.element || analysis.element === 'arcane') return;

  // Defer a tick so the final keystroke is painted into the composer first.
  setTimeout(() => {
    if (!hud.typing || state.autoSubmitted) return;
    if (hud.el.chantInput.value !== text) return;
    state.autoSubmitted = true;
    submitChant(text, { auto: true });
  }, 60);
});

// ---------------------------------------------------------------------------
// Pointer lock & mouse
// ---------------------------------------------------------------------------

function requestLock() {
  if (!state.started || state.paused) return;
  if (hud.typing) return;
  const promise = canvas.requestPointerLock?.({ unadjustedMovement: true });
  if (promise && promise.catch) {
    promise.catch(() => {
      canvas.requestPointerLock?.();
    });
  }
}

document.addEventListener('pointerlockchange', () => {
  const locked = document.pointerLockElement === canvas;
  document.body.classList.toggle('locked', locked);
  if (state.started && !state.paused && !hud.typing) {
    hud.setLockHint(!locked);
  } else {
    hud.setLockHint(false);
  }
  if (locked) hud.setLockHint(false);
});

// A single click both restores mouse look and casts, so the player never has to
// "wake up" the game with a wasted first click.
canvas.addEventListener('click', () => {
  if (!state.started || state.paused || hud.typing) return;
  if (document.pointerLockElement !== canvas) requestLock();
  fireHeldSpell();
});

// ---------------------------------------------------------------------------
// Start / pause
// ---------------------------------------------------------------------------

function startGame() {
  audio.resume();
  audio.ui();
  state.started = true;
  hud.showStartScreen(false);
  hud.showMenu(false);
  hud.setPlaying(true);
  player.reset(new THREE.Vector3(0, 0, 10.5), Math.PI);
  requestLock();
  hud.setLockHint(true, 'Click to look around');
  hud.toast('Hold Shift and speak your chant', 'info', 3200);
}

function togglePause(paused) {
  if (!state.started) return;
  state.paused = paused;
  if (paused && spellbook.isOpen) spellbook.close();
  hud.showMenu(paused);
  hud.setLockHint(false);
  if (paused) {
    if (hud.typing) hud.setTyping(false);
    document.exitPointerLock?.();
  } else {
    requestLock();
  }
}

// ---------------------------------------------------------------------------
// Spellbook
// ---------------------------------------------------------------------------

function openSpellbook() {
  if (!state.started || state.paused || hud.typing || spellbook.isOpen) return;
  state.bookWasRunning = true;
  document.exitPointerLock?.();
  spellbook.open();
}

function closeSpellbook() {
  spellbook.close();
  if (state.started && !state.paused) requestLock();
}

// Escape closes the book before anything else.
hud.onSpellbookClosed = () => {
  if (state.started && !state.paused) requestLock();
};

document.getElementById('start-button').addEventListener('click', startGame);
document.getElementById('resume-button').addEventListener('click', () => {
  togglePause(false);
  requestLock();
});

// The pause menu can open the book directly.
document.getElementById('menu-book-button').addEventListener('click', () => {
  hud.showMenu(false);
  spellbook.open();
});

// ---------------------------------------------------------------------------
// Resize
// ---------------------------------------------------------------------------

function onResize() {
  const w = window.innerWidth;
  const h = window.innerHeight;
  renderer.setSize(w, h);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}
window.addEventListener('resize', onResize);

// ---------------------------------------------------------------------------
// Main loop
// ---------------------------------------------------------------------------

const timer = new THREE.Timer();
let fpsAccum = 0;
let fpsFrames = 0;
const projected = new THREE.Vector3();
const ambient = { cooldown: 0, orbitalAngle: Math.random() * 6.28 };

function updateCircleLight(result) {
  if (!result) return;
  circleLight.color.copy(result.color);
  circleLight.intensity = result.lightIntensity;
  // Place the light a bit in front of the camera.
  const dir = new THREE.Vector3();
  camera.getWorldDirection(dir);
  circleLight.position.copy(camera.position).addScaledVector(dir, 2.2);
  circleLight.position.y += 0.4;
}

let lastRhymePairs = 0;
let lastChargeBucket = -1;
let lastTypedLength = 0;

function animate() {
  requestAnimationFrame(animate);
  timer.update();
  const dt = Math.min(0.05, timer.getDelta());
  state.time += dt;

  // Player
  player.enabled = !hud.typing && !state.paused && !spellbook.isOpen && state.started;
  player.update(dt);

  // Body follows the player. In first person the camera sits *inside* the head,
  // so rendering the model would fill the screen with the inside of a hood.
  // The body exists to cast a shadow (and to own the wand arm in third person),
  // so it is drawn to the shadow map only and skipped in the colour pass.
  const speedNow = Math.hypot(player.velocity.x, player.velocity.z);
  // Sit the body under and slightly behind the camera. In first person you
  // should see your own chest and robe when you look down, never your face.
  const back = new THREE.Vector3(Math.sin(player.yaw), 0, Math.cos(player.yaw));
  character.group.position.set(
    camera.position.x + back.x * 0.12,
    camera.position.y - 1.42,
    camera.position.z + back.z * 0.12,
  );
  character.group.rotation.y = player.yaw + Math.PI;

  // Simple walk cycle: arms swing out of phase with the stride.
  const walkPhase = state.time * (6 + speedNow * 0.6);
  const swing = Math.min(1, speedNow / 6) * (player.onGround ? 1 : 0.25);
  character.arms.left.group.rotation.x = Math.sin(walkPhase) * 0.55 * swing;
  character.arms.right.group.rotation.x = -Math.sin(walkPhase) * 0.55 * swing;
  character.arms.left.group.rotation.z = 0.08 + swing * 0.06;
  character.arms.right.group.rotation.z = -0.08 - swing * 0.06;
  character.group.position.y += Math.abs(Math.sin(walkPhase)) * 0.03 * swing;

  // World ambience
  for (const u of world.updaters) u(state.time);

  // Dummies
  dummies.update(dt, camera.position, state.time);

  // The magic circle always needs its per-frame update; while composing we
  // additionally refresh it with the live analysis of the chant.
  if (hud.typing) {
    const live = currentAnalysis();
    showPreview(live);
    hud.updateLivePreview(live);

    // Tactile feedback while composing.
    const input = hud.el.chantInput;
    if (input.value.length > lastTypedLength) audio.type();
    lastTypedLength = input.value.length;

    if (live.rhymePairs > lastRhymePairs) audio.rhyme();
    lastRhymePairs = live.rhymePairs;

    const bucket = Math.floor(live.charge * 6);
    if (bucket > lastChargeBucket && live.wordCount) audio.charge(live.charge);
    lastChargeBucket = bucket;
  } else {
    lastTypedLength = 0;
  }
  updateCircleLight(magicCircle.update(dt, state.time));

  // The wand breathes, bobs while walking, lifts while chanting, and kicks
  // when a spell leaves it.
  const speed = Math.hypot(player.velocity.x, player.velocity.z);
  wand.update(dt, {
    moving: speed > 0.6 && player.onGround ? 1 : 0,
    speed,
    typing: hud.typing,
    charging: hud.typing ? currentAnalysis().charge : 0,
  });

  // Spells + impacts
  spells.update(dt, state.time);
  for (const event of spells.drainEvents()) {
    player.shakeCamera(event.screenShake || 0);
    audio.impact(event.element, event.power || 1, camera.position.distanceTo(event.point));
    // Damage numbers at hit targets
    if (event.hits && event.hits.length) {
      for (const hit of event.hits) {
        const world = hit.target.position.clone();
        world.y += 2.15;
        projected.copy(world).project(camera);
        if (projected.z < 1) {
          const sx = (projected.x * 0.5 + 0.5) * window.innerWidth;
          const sy = (-projected.y * 0.5 + 0.5) * window.innerHeight;
          hud.damageNumber(world, { x: sx, y: sy }, hit.damage, event.element);
        }
      }
    }
  }

  // Cooldowns
  if (state.castCooldown > 0) state.castCooldown -= dt;

  // Vitals: mana and health trickle back over time.
  hud.vitals.restoreMana(14 * dt);
  if (hud.vitals.health < 100) hud.vitals.heal(2.5 * dt);

  renderer.render(scene, camera);

  // FPS
  fpsAccum += dt;
  fpsFrames += 1;
  if (fpsAccum > 0.5) {
    hud.setFps(Math.round(fpsFrames / fpsAccum));
    fpsAccum = 0;
    fpsFrames = 0;
  }
}

animate();

// Expose for debugging in the console.
window.__mageArena = {
  fireHeldSpell,
  state,
  scene,
  camera,
  player,
  spells,
  dummies,
  magicCircle,
  wand,
  spellbook,
  hud,
  analyzeChant,
  ELEMENT_INFO,
  ARENA_RADIUS,
  groundHeight,
};
