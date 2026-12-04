/**
 * MAGE ARENA — the Character view.
 *
 * A look at yourself from outside. The game is first person, so the only time you
 * ever see the mage you have spent fragments dressing is a reflection; this gives
 * the wardrobe a turntable instead.
 *
 * It is deliberately its own renderer, scene and camera rather than a second
 * view of the arena. Sharing the game's renderer would mean sharing its render
 * loop, its tone mapping and its camera, and the wardrobe would then have to
 * reason about the arena — which is exactly the coupling that leaks a cosmetic
 * into gameplay. This module knows about a character, lights and nothing else.
 */
import * as THREE from 'three';
import { buildCharacter } from './character.js';

export function createCharacterView(host) {
  if (!host) return null;

  const canvas = document.createElement('canvas');
  canvas.className = 'charview-canvas';
  host.appendChild(canvas);

  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: true,
    powerPreference: 'high-performance',
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;

  const scene = new THREE.Scene();
  // A narrow field of view used close in: it flattens the perspective the way a
  // portrait lens does, so the mage reads as a figure rather than a doll.
  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 40);
  // The first-person body is scaled to 0.62: center the turntable on the
  // displayed figure, not a full-size body's head.
  const camTarget = new THREE.Vector3(0, 0.78, 0);

  // ------------------------------------------------------------------ lights
  // Three-point lighting, warm key and cool rim: the same treatment the title
  // page gives the arena, so the mage looks like they belong to the game.
  const key = new THREE.DirectionalLight(0xfff2dc, 2.6);
  key.position.set(2.4, 4.2, 3.2);
  scene.add(key);

  const rim = new THREE.DirectionalLight(0x8fbcff, 1.9);
  rim.position.set(-3.0, 2.2, -2.6);
  scene.add(rim);

  const fill = new THREE.DirectionalLight(0xffd9a8, 0.85);
  fill.position.set(-1.4, 0.8, 3.4);
  scene.add(fill);

  scene.add(new THREE.AmbientLight(0x40384e, 1.5));

  /*
   * A pool of light under the feet, drawn as a radial gradient on a ground plane
   * rather than as geometry: a torus ring reads as a drawn circle, and a flat
   * disc fights the figure. A soft gradient fades to nothing at the edges.
   */
  const poolCanvas = document.createElement('canvas');
  poolCanvas.width = poolCanvas.height = 128;
  const pctx = poolCanvas.getContext('2d');
  const grad = pctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  grad.addColorStop(0, 'rgba(255,226,170,0.30)');
  grad.addColorStop(0.45, 'rgba(255,214,150,0.12)');
  grad.addColorStop(1, 'rgba(255,214,150,0)');
  pctx.fillStyle = grad;
  pctx.fillRect(0, 0, 128, 128);

  const poolTex = new THREE.CanvasTexture(poolCanvas);
  poolTex.colorSpace = THREE.SRGBColorSpace;

  const pool = new THREE.Mesh(
    new THREE.PlaneGeometry(2.6, 2.6),
    new THREE.MeshBasicMaterial({
      map: poolTex,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  );
  pool.rotation.x = -Math.PI / 2;
  pool.position.y = 0.004;
  scene.add(pool);


  // --------------------------------------------------------------- character
  const character = buildCharacter();
  character.setHeadVisible(true);
  /*
   * The model is authored facing +Z (the nose and eyes sit at positive z), so it
   * is turned by PI here to face the camera at the origin side, then turned back
   * by the orbit as the turntable comes round. Without this the view opens on the
   * back of a featureless head.
   */
  character.group.rotation.y = 0;
  scene.add(character.group);

  // ------------------------------------------------------------------ state
  // Opens three-quarters on, so both the face and the profile of the hat read.
  let orbit = -0.42;
  let dragging = false;
  let dragX = 0;
  let dragOrbit = 0;
  let zoom = 1;
  let frame = 0;
  let running = false;
  let disposed = false;
  let visible = false;

  function resize() {
    /*
     * Measure the host the canvas is actually in, not the one it was constructed
     * with: after a wardrobe repaint the view lives in a brand new element, and
     * a stale `host` would size the renderer against a detached node and leave it
     * at 1x1.
     */
    const el = canvas.parentElement || host;
    const w = el.clientWidth || host.clientWidth || 1;
    const h = el.clientHeight || host.clientHeight || 1;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    // Keep a little air above the hat point and below the hem, whatever the
    // stage's proportions turn out to be.
    camera.fov = w / h > 1.9 ? 34 : w / h > 1.15 ? 30 : 40;
    camera.updateProjectionMatrix();
  }

  function placeCamera() {
    const a = orbit + dragOrbit;
    // Frame the complete enlarged hats and body glow at every aspect ratio.
    // The 0.35 depth allowance keeps the front of the model inside the frame.
    const tangent = Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2);
    const dist = (Math.max(0.90 / tangent, 0.62 / (tangent * camera.aspect)) + 0.35) * zoom;
    camera.position.set(Math.sin(a) * dist, camTarget.y + 0.23 * zoom, Math.cos(a) * dist);
    camera.lookAt(camTarget);
  }

  function draw() {
    placeCamera();
    character.updateAura(performance.now() / 1000);
    renderer.render(scene, camera);
  }

  function loop() {
    if (disposed) return;
    frame = requestAnimationFrame(loop);
    if (!visible) return;
    orbit += 0.0045;
    draw();
  }

  // --------------------------------------------------------------- gestures
  // Dragging turns the mage; the slow orbit resumes from wherever you left them.
  const onDown = (e) => {
    if (e.button !== 0) return;
    dragging = true;
    dragX = e.clientX;
  };
  const onMove = (e) => {
    if (!dragging) return;
    dragOrbit += (e.clientX - dragX) * 0.012;
    dragX = e.clientX;
  };
  const onUp = () => {
    dragging = false;
  };
  host.addEventListener('pointerdown', onDown);
  window.addEventListener('pointermove', onMove);
  window.addEventListener('pointerup', onUp);

  const onWheel = (e) => {
    if (!visible) return;
    e.preventDefault();
    zoom = Math.max(0.62, Math.min(1.75, zoom + Math.sign(e.deltaY) * 0.08));
  };
  host.addEventListener('wheel', onWheel, { passive: false });

  const onResize = () => {
    if (visible) resize();
  };
  window.addEventListener('resize', onResize);

  loop();

  return {
    /**
     * Move the canvas into a host element.
     *
     * The wardrobe repaints by clearing its body, which would take the canvas
     * with it. The view owns its canvas, so it re-parents rather than rebuilding
     * — a fresh WebGL context on every wear would leak one per click.
     */
    attach(newHost) {
      if (disposed || !newHost) return;
      const moved = canvas.parentElement !== newHost;
      if (moved) newHost.appendChild(canvas);
      // The new host may not have been laid out yet, so size now and again after
      // the browser has had a frame to give it its real dimensions.
      if (visible) resize();
      if (moved) requestAnimationFrame(() => visible && resize());
    },

    /** Show the view and start drawing. */
    show() {
      if (disposed) return;
      visible = true;
      resize();
      draw();
    },

    hide() {
      visible = false;
    },

    get visible() {
      return visible;
    },

    /**
     * Put a resolved look on the model.
     *
     * The same `applyLook` the game uses, so the preview cannot drift from what
     * the arena shows — there is one implementation of "what a look is".
     */
    pose(look) {
      if (disposed || !look) return;
      character.applyLook(look);
      if (visible) draw();
    },

    /** The canvas element, so a parent can park it without disposing it. */
    get canvas() {
      return canvas;
    },

    /** The hat and aura currently built, for tests. */
    get state() {
      return { hat: character.hat, aura: character.aura };
    },

    /** Snap the turntable back to a front-on view. */
    resetView() {
      orbit = -0.42;
      dragOrbit = 0;
      zoom = 1;
      if (visible) draw();
    },

    dispose() {
      disposed = true;
      cancelAnimationFrame(frame);
      window.removeEventListener('resize', onResize);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      const geometries = new Set(), materials = new Set(), textures = new Set();
      scene.traverse((obj) => {
        if (obj.geometry) geometries.add(obj.geometry);
        if (obj.material) for (const mat of (Array.isArray(obj.material) ? obj.material : [obj.material])) materials.add(mat);
      });
      for (const mat of materials) if (mat.map) textures.add(mat.map);
      geometries.forEach((geometry) => geometry.dispose());
      materials.forEach((material) => material.dispose());
      textures.forEach((texture) => texture.dispose());
      renderer.dispose();
      canvas.remove();
    },
  };
}
