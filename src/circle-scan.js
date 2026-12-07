import * as THREE from 'three';

/** Seconds for a new casting circle to be inscribed, independent of cast time. */
export const CIRCLE_SCAN_DURATION = 0.42;

/**
 * Reveal circle materials clockwise from twelve o'clock and draw the moving
 * radar hand. Each scan owns its uniform; textures, geometry and spell timing
 * are unchanged. Materials may be textured planes or UV-mapped ring geometry.
 */
export function createCircleScan(materials, radius = 0.55) {
  const progress = { value: 0 };
  for (const material of materials) {
    material.onBeforeCompile = (shader) => {
      shader.uniforms.circleScanProgress = progress;
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec2 circleScanUv;')
        .replace('#include <uv_vertex>', '#include <uv_vertex>\ncircleScanUv = uv;');
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec2 circleScanUv;\nuniform float circleScanProgress;')
        .replace('#include <color_fragment>', `#include <color_fragment>
          float scanAngle = mod(atan(circleScanUv.x - 0.5, circleScanUv.y - 0.5) + 6.28318530718, 6.28318530718) / 6.28318530718;
          float revealed = circleScanProgress <= 0.0 ? 0.0 : (circleScanProgress >= 1.0 ? 1.0 : smoothstep(scanAngle - 0.012, scanAngle + 0.012, circleScanProgress));
          diffuseColor.a *= revealed;
        `);
    };
    material.customProgramCacheKey = () => 'circle-radar-reveal-v1';
    material.needsUpdate = true;
    material.userData.circleScanProgress = progress;
  }

  // A translucent wedge and fine leading ray make the direction of the scan
  // visible even over an intricate rune texture. Both disappear on completion.
  const group = new THREE.Group();
  const wedge = new THREE.BufferGeometry();
  wedge.setAttribute('position', new THREE.Float32BufferAttribute([
    0, 0, 0, 0, radius, 0, -radius * 0.27, radius * 0.963, 0,
  ], 3));
  const wedgeMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0,
    depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending });
  group.add(new THREE.Mesh(wedge, wedgeMat));
  const ray = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3(0, radius, 0)]);
  const rayMat = new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0,
    depthWrite: false, blending: THREE.AdditiveBlending });
  group.add(new THREE.Line(ray, rayMat));
  group.visible = false;

  function set(value, opacity = 1, color = 0xffffff) {
    progress.value = Math.max(0, Math.min(1, Number(value) || 0));
    group.visible = progress.value > 0 && progress.value < 1 && opacity > 0;
    group.rotation.z = -progress.value * Math.PI * 2;
    wedgeMat.opacity = Math.max(0, Math.min(1, opacity)) * 0.12;
    rayMat.opacity = Math.max(0, Math.min(1, opacity)) * 0.8;
    wedgeMat.color.set(color);
    rayMat.color.set(color);
  }
  function dispose() {
    wedge.dispose(); ray.dispose(); wedgeMat.dispose(); rayMat.dispose();
  }
  return { group, set, dispose, get progress() { return progress.value; } };
}
