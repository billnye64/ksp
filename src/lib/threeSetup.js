import * as THREE from 'three';

export const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

export const SHADOW_MAP_SIZE = 2048;

/** Highest anisotropy the GPU supports (capped to keep texture memory sane). */
export function maxAnisotropy(renderer) {
  const supported = renderer?.capabilities?.getMaxAnisotropy?.() || 1;
  return Math.min(8, supported);
}

/**
 * Sharpen every material texture in a scene graph: anisotropic filtering keeps
 * planetary, terrain and part textures from smearing at grazing angles.
 */
export function applySceneAnisotropy(root, renderer) {
  if (!root?.traverse) return;
  const level = maxAnisotropy(renderer);
  const slots = ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'emissiveMap', 'aoMap', 'alphaMap', 'bumpMap'];
  root.traverse((child) => {
    const material = child.material;
    if (!material) return;
    const list = Array.isArray(material) ? material : [material];
    list.forEach((mat) => {
      slots.forEach((slot) => {
        const texture = mat[slot];
        if (texture && 'anisotropy' in texture && texture.anisotropy !== level) {
          texture.anisotropy = level;
          texture.needsUpdate = true;
        }
      });
    });
  });
}

export function createRenderer(canvas, { alpha = false, antialias = true, pixelRatio, shadows = true } = {}) {
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias,
    alpha,
    powerPreference: 'high-performance',
  });
  renderer.setPixelRatio(pixelRatio ?? Math.min(window.devicePixelRatio || 1, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.enabled = shadows;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  return renderer;
}

export function resizeToDisplay(renderer, camera, canvas) {
  const width = canvas.clientWidth || 1;
  const height = canvas.clientHeight || 1;
  // Retina / high-DPI: keep the drawing buffer matched to the CSS box so the
  // canvas is never upscaled from a low-resolution buffer.
  const ratio = Math.min(window.devicePixelRatio || 1, 2);
  if (renderer.getPixelRatio() !== ratio) renderer.setPixelRatio(ratio);
  if (canvas.width === Math.floor(width * renderer.getPixelRatio()) &&
      canvas.height === Math.floor(height * renderer.getPixelRatio())) {
    return;
  }
  renderer.setSize(width, height, false);
  camera.aspect = width / height;
  camera.updateProjectionMatrix();
}

/** Simple damped orbit controller: drag to rotate, wheel/pinch to zoom. */
export class OrbitCamera {
  constructor(camera, dom, options = {}) {
    this.camera = camera;
    this.dom = dom;
    this.target = options.target ? options.target.clone() : new THREE.Vector3();
    this.distance = options.distance ?? 40;
    this.minDistance = options.minDistance ?? 5;
    this.maxDistance = options.maxDistance ?? 400;
    this.theta = options.theta ?? 0.9;
    this.phi = options.phi ?? 1.05;
    this.minPhi = options.minPhi ?? 0.15;
    this.maxPhi = options.maxPhi ?? Math.PI / 2 - 0.04;
    this.dragging = false;
    this.moved = 0;
    this.last = { x: 0, y: 0 };
    this.onMove = options.onMove;

    this.pointerDown = (event) => {
      this.dragging = true;
      this.moved = 0;
      this.last = { x: event.clientX, y: event.clientY };
      this.dom.setPointerCapture?.(event.pointerId);
    };
    this.pointerMove = (event) => {
      if (!this.dragging) return;
      const dx = event.clientX - this.last.x;
      const dy = event.clientY - this.last.y;
      this.moved += Math.abs(dx) + Math.abs(dy);
      this.last = { x: event.clientX, y: event.clientY };
      this.theta -= dx * 0.006;
      this.phi = clamp(this.phi - dy * 0.005, this.minPhi, this.maxPhi);
      this.apply();
    };
    this.pointerUp = (event) => {
      if (!this.dragging) return;
      this.dragging = false;
      this.dom.releasePointerCapture?.(event.pointerId);
      this.onMove?.(this.moved);
    };
    this.wheel = (event) => {
      event.preventDefault();
      this.distance = clamp(
        this.distance * Math.exp(event.deltaY * 0.0012),
        this.minDistance,
        this.maxDistance,
      );
      this.apply();
    };

    this.dom.addEventListener('pointerdown', this.pointerDown);
    window.addEventListener('pointermove', this.pointerMove);
    window.addEventListener('pointerup', this.pointerUp);
    this.dom.addEventListener('wheel', this.wheel, { passive: false });
    this.dom.style.touchAction = 'none';
    this.apply();
  }

  setTarget(target) {
    this.target.copy(target);
    this.apply();
  }

  apply() {
    const sinPhi = Math.sin(this.phi);
    this.camera.position.set(
      this.target.x + this.distance * sinPhi * Math.sin(this.theta),
      this.target.y + this.distance * Math.cos(this.phi),
      this.target.z + this.distance * sinPhi * Math.cos(this.theta),
    );
    this.camera.lookAt(this.target);
  }

  dispose() {
    this.dom.removeEventListener('pointerdown', this.pointerDown);
    window.removeEventListener('pointermove', this.pointerMove);
    window.removeEventListener('pointerup', this.pointerUp);
    this.dom.removeEventListener('wheel', this.wheel);
  }
}

export function disposeScene(scene) {
  scene.traverse((child) => {
    if (child.geometry) child.geometry.dispose();
    if (child.material) {
      const materials = Array.isArray(child.material) ? child.material : [child.material];
      materials.forEach((mat) => {
        if (mat.map && mat.map.dispose) mat.map.dispose();
        mat.dispose?.();
      });
    }
  });
}
