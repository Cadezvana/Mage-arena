/**
 * MAGE ARENA — first-person player controller.
 *
 * Pointer-lock mouse look + WASD movement + jump, with a smooth head-bob and
 * step detection. Movement keys are captured by the input layer so they can be
 * suppressed while the player is typing a chant.
 */
import * as THREE from 'three';
import { groundHeight } from './world.js';

const EYE_HEIGHT = 1.68;
const WALK_SPEED = 6.4;
const SPRINT_SPEED = 10.2;
const ACCEL = 46;
const DAMPING = 11;
const JUMP_SPEED = 6.4;
const GRAVITY = 17.5;
const MAX_PITCH = Math.PI / 2 - 0.04;

export function createPlayer(camera, domElement) {
  const player = {
    camera,
    position: new THREE.Vector3(0, EYE_HEIGHT, 9.5),
    velocity: new THREE.Vector3(),
    yaw: Math.PI,
    pitch: -0.03,
    onGround: true,
    bobPhase: 0,
    stepDistance: 0,
    enabled: true,
    sensitivity: 0.0021,
    invertY: false,
    fovBase: 74,
    fovTarget: 74,
    shake: 0,
    shakeDecay: 6,

    /*
     * Cover, installed by the game once the arena exists. Kept optional so the
     * player can be constructed (and tested) before there is a map.
     */
    collider: null,
  };

  /** How wide the player is, for pushing off walls. */
  const PLAYER_RADIUS = 0.42;

  // The last position that was not inside a wall. Restoring this is how a
  // collision resolves.
  const lastSafe = { x: player.position.x, z: player.position.z };

  /*
   * Input state is a *set of held keys*, not a running total.
   *
   * These used to be counters incremented on every keydown and decremented on
   * keyup. An operating system repeats keydown while a key is held, so holding W
   * pushed `forward` up to 2, 5, 30... and releasing it ran the counter down by one
   * per keyup, which cannot get back to zero. The character then walked forever in
   * whatever direction was last pressed. Held keys in a Set are idempotent: a
   * repeated keydown is a no-op, and one keyup always clears the key.
   */
  const held = new Set();
  let wantJump = false;

  const FORWARD_KEYS = new Set(['KeyW', 'ArrowUp', 'KeyS', 'ArrowDown']);
  const STRAFE_KEYS = new Set(['KeyA', 'ArrowLeft', 'KeyD', 'ArrowRight']);

  const handlers = {};

  // ------------------------------------------------------------------ input
  function onKeyDown(e) {
    // Auto-repeat must not re-trigger a jump, and must not matter at all to
    // direction, which is derived from the held set.
    const repeat = e.repeat === true;
    if (!repeat) held.add(e.code);
    if (e.code === 'Space') {
      if (!repeat) wantJump = true;
      e.preventDefault();
    }
  }

  function onKeyUp(e) {
    held.delete(e.code);
  }

  function onMouseMove(e) {
    if (!player.enabled) return;
    if (document.pointerLockElement !== domElement) return;
    player.yaw -= e.movementX * player.sensitivity;
    player.pitch -= e.movementY * player.sensitivity * (player.invertY ? -1 : 1);
    player.pitch = Math.max(-MAX_PITCH, Math.min(MAX_PITCH, player.pitch));
  }

  function releaseAll() {
    held.clear();
    wantJump = false;
  }

  /** Forward/strafe axis from the held set: -1, 0 or 1. */
  function axis() {
    let forward = 0;
    let strafe = 0;
    for (const code of held) {
      if (code === 'KeyW' || code === 'ArrowUp') forward += 1;
      else if (code === 'KeyS' || code === 'ArrowDown') forward -= 1;
      else if (code === 'KeyA' || code === 'ArrowLeft') strafe -= 1;
      else if (code === 'KeyD' || code === 'ArrowRight') strafe += 1;
    }
    return { forward: Math.max(-1, Math.min(1, forward)), strafe: Math.max(-1, Math.min(1, strafe)) };
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  document.addEventListener('mousemove', onMouseMove);
  document.addEventListener('pointerlockchange', () => {
    if (document.pointerLockElement !== domElement) releaseAll();
  });
  window.addEventListener('blur', releaseAll);

  // ------------------------------------------------------------------ update
  const desired = new THREE.Vector3();
  const forwardVec = new THREE.Vector3();
  const rightVec = new THREE.Vector3();
  const euler = new THREE.Euler(0, 0, 0, 'YXZ');

  player.shakeCamera = (amount) => {
    player.shake = Math.min(1.4, player.shake + amount);
  };

  player.getHeight = (x, z) => Math.max(0, groundHeight(x, z)) + EYE_HEIGHT;

  player.update = (dt) => {
    const t = performance.now() / 1000;
    /*
     * Whenever movement is not allowed, forget the held keys. Without this, a key
     * held at the moment you start typing (or pause) stays "down" forever and the
     * character walks off the moment input resumes — the same runaway symptom
     * from a different direction.
     */
    if (!player.enabled && held.size) releaseAll();

    // Movement vectors on the ground plane.
    forwardVec.set(-Math.sin(player.yaw), 0, -Math.cos(player.yaw));
    rightVec.set(Math.cos(player.yaw), 0, -Math.sin(player.yaw));

    const ax = axis();
    desired.set(0, 0, 0);
    if (player.enabled) {
      desired.addScaledVector(forwardVec, ax.forward);
      desired.addScaledVector(rightVec, ax.strafe);
    }

    const moving = desired.lengthSq() > 0.0001;
    const sprinting = held.has('ShiftLeft') || held.has('ShiftRight');
    const maxSpeed = sprinting ? SPRINT_SPEED : WALK_SPEED;
    if (moving) desired.normalize().multiplyScalar(maxSpeed);

    // Horizontal acceleration toward the desired velocity.
    const accel = player.onGround ? ACCEL : ACCEL * 0.35;
    player.velocity.x += (desired.x - player.velocity.x) * Math.min(1, accel * dt * 0.14);
    player.velocity.z += (desired.z - player.velocity.z) * Math.min(1, accel * dt * 0.14);
    if (!moving && player.onGround) {
      const damp = Math.max(0, 1 - DAMPING * dt);
      player.velocity.x *= damp;
      player.velocity.z *= damp;
    }

    // Jump + gravity.
    if (wantJump && player.onGround && player.enabled) {
      player.velocity.y = JUMP_SPEED;
      player.onGround = false;
    }
    wantJump = false;
    player.velocity.y -= GRAVITY * dt;

    player.position.addScaledVector(player.velocity, dt);

    // Keep the player inside the arena grounds.
    const maxRadius = 118;
    const distFromCenter = Math.hypot(player.position.x, player.position.z);
    if (distFromCenter > maxRadius) {
      const k = maxRadius / distFromCenter;
      player.position.x *= k;
      player.position.z *= k;
    }

    /*
     * Cover is solid. Resolving it by pushing back along the last safe position
     * rather than by sliding keeps this a dozen lines; walking into a wall stops
     * you, and the arena is open enough that you are never trapped by it.
     */
    if (player.collider) {
      const hit = player.collider.blockedAt(player.position.x, player.position.z, PLAYER_RADIUS);
      if (hit) {
        player.position.x = lastSafe.x;
        player.position.z = lastSafe.z;
      } else {
        lastSafe.x = player.position.x;
        lastSafe.z = player.position.z;
      }
    }

    const floor = player.getHeight(player.position.x, player.position.z);
    if (player.position.y <= floor) {
      player.position.y = floor;
      if (player.velocity.y < 0) player.velocity.y = 0;
      player.onGround = true;
    } else {
      player.onGround = false;
    }

    // Head bob while walking.
    const horizontalSpeed = Math.hypot(player.velocity.x, player.velocity.z);
    const movingFast = horizontalSpeed > 0.6 && player.onGround;
    player.bobPhase += dt * (movingFast ? 7.6 + horizontalSpeed * 0.7 : 1.3);
    player.stepDistance += horizontalSpeed * dt;
    const bobAmount = movingFast ? Math.min(0.075, horizontalSpeed * 0.011) : 0.012;
    const bobY = Math.sin(player.bobPhase * 2) * bobAmount;
    const bobX = Math.cos(player.bobPhase) * bobAmount * 0.6;
    const idle = Math.sin(t * 1.2) * 0.008;

    // Camera FOV kick when sprinting.
    player.fovTarget = player.fovBase + (sprinting && movingFast ? 7 : 0);
    camera.fov += (player.fovTarget - camera.fov) * Math.min(1, dt * 6);
    camera.updateProjectionMatrix();

    // Screen shake.
    player.shake = Math.max(0, player.shake - player.shakeDecay * dt);
    const shakeMag = player.shake * player.shake * 0.09;
    const shakeX = (Math.random() - 0.5) * shakeMag;
    const shakeY = (Math.random() - 0.5) * shakeMag;

    camera.position.set(
      player.position.x + bobX + shakeX,
      player.position.y + bobY + idle + shakeY,
      player.position.z,
    );
    euler.set(player.pitch + shakeY * 0.6, player.yaw, shakeX * 0.5);
    camera.quaternion.setFromEuler(euler);

    if (handlers.onStep && player.onGround) {
      const threshold = sprinting ? 2.1 : 1.65;
      if (player.stepDistance > threshold && movingFast) {
        player.stepDistance = 0;
        handlers.onStep(sprinting);
      }
    }
  };

  player.reset = (position = new THREE.Vector3(0, EYE_HEIGHT, 9.5), yaw = Math.PI) => {
    player.position.copy(position);
    player.position.y = player.getHeight(position.x, position.z);
    player.velocity.set(0, 0, 0);
    player.yaw = yaw;
    player.pitch = -0.03;
    player.onGround = true;
  };

  // Aim ray from the eye through the camera's forward direction.
  const aimDir = new THREE.Vector3();
  player.getAimDirection = () => {
    camera.getWorldDirection(aimDir);
    return aimDir.clone();
  };

  /** World position ~1.1m in front of the face, where spells originate. */
  player.getCastOrigin = () => {
    camera.getWorldDirection(aimDir);
    const origin = camera.position.clone().addScaledVector(aimDir, 1.15);
    origin.add(new THREE.Vector3(0, -0.12, 0));
    return origin;
  };

  player.handlers = handlers;
  player.dispose = () => {
    window.removeEventListener('keydown', onKeyDown);
    window.removeEventListener('keyup', onKeyUp);
    document.removeEventListener('mousemove', onMouseMove);
    window.removeEventListener('blur', releaseAll);
  };

  return player;
}
