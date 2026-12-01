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
  };

  let forward = 0;
  let strafe = 0;
  let wantJump = false;
  let sprinting = false;

  const handlers = {};

  // ------------------------------------------------------------------ input
  function onKeyDown(e) {
    if (!player.enabled) return;
    switch (e.code) {
      case 'KeyW':
      case 'ArrowUp':
        forward += 1;
        break;
      case 'KeyS':
      case 'ArrowDown':
        forward -= 1;
        break;
      case 'KeyA':
      case 'ArrowLeft':
        strafe -= 1;
        break;
      case 'KeyD':
      case 'ArrowRight':
        strafe += 1;
        break;
      case 'Space':
        wantJump = true;
        e.preventDefault();
        break;
      case 'ShiftLeft':
      case 'ShiftRight':
        sprinting = true;
        break;
      default:
        break;
    }
  }

  function onKeyUp(e) {
    switch (e.code) {
      case 'KeyW':
      case 'ArrowUp':
        forward = Math.max(0, forward - 1);
        break;
      case 'KeyS':
      case 'ArrowDown':
        forward = Math.min(0, forward + 1);
        break;
      case 'KeyA':
        strafe = Math.min(0, strafe + 1);
        break;
      case 'KeyD':
        strafe = Math.max(0, strafe - 1);
        break;
      case 'ShiftLeft':
      case 'ShiftRight':
        sprinting = false;
        break;
      default:
        break;
    }
  }

  function onMouseMove(e) {
    if (!player.enabled) return;
    if (document.pointerLockElement !== domElement) return;
    player.yaw -= e.movementX * player.sensitivity;
    player.pitch -= e.movementY * player.sensitivity * (player.invertY ? -1 : 1);
    player.pitch = Math.max(-MAX_PITCH, Math.min(MAX_PITCH, player.pitch));
  }

  function releaseAll() {
    forward = 0;
    strafe = 0;
    sprinting = false;
    wantJump = false;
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

    // Movement vectors on the ground plane.
    forwardVec.set(-Math.sin(player.yaw), 0, -Math.cos(player.yaw));
    rightVec.set(Math.cos(player.yaw), 0, -Math.sin(player.yaw));

    desired.set(0, 0, 0);
    if (player.enabled) {
      desired.addScaledVector(forwardVec, forward);
      desired.addScaledVector(rightVec, strafe);
    }

    const moving = desired.lengthSq() > 0.0001;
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
