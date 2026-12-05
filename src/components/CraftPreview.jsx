import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { OrbitCamera, createRenderer, disposeScene, resizeToDisplay } from '../lib/threeSetup.js';
import { buildCraftObject, craftBounds } from '../lib/threeParts.js';

/** Small orbitable 3D preview of a craft used by the editors and planner. */
export default function CraftPreview({ craft, showGrid = true, className = '' }) {
  const canvasRef = useRef(null);
  const containerRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return undefined;

    const renderer = createRenderer(canvas);
    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#0a1114');
    scene.fog = new THREE.Fog('#0a1114', 60, 160);

    const camera = new THREE.PerspectiveCamera(42, 1, 0.05, 500);
    const orbit = new OrbitCamera(camera, canvas, {
      distance: 18,
      minDistance: 4,
      maxDistance: 90,
      theta: 0.85,
      phi: 1.15,
      target: new THREE.Vector3(0, 4, 0),
      maxPhi: 1.45,
    });

    scene.add(new THREE.HemisphereLight('#bfe6f5', '#16221f', 1.15));
    const key = new THREE.DirectionalLight('#fff2d0', 2.1);
    key.position.set(14, 22, 12);
    scene.add(key);
    const rim = new THREE.DirectionalLight('#8fe36b', 0.7);
    rim.position.set(-16, 8, -12);
    scene.add(rim);

    if (showGrid) {
      const grid = new THREE.GridHelper(60, 30, '#2c3d38', '#1e2b27');
      grid.position.y = 0;
      scene.add(grid);
    }

    const model = craft ? buildCraftObject(craft) : new THREE.Group();
    scene.add(model);

    const bounds = craft ? craftBounds(craft) : { height: 6, centerY: 3 };
    const height = Math.max(bounds.height || 6, 2);
    orbit.target.set(0, (bounds.centerY || height / 2) + height * 0.05, 0);
    orbit.distance = Math.max(8, height * 1.9);
    orbit.phi = 1.2;

    let raf = 0;
    let spin = 0;
    let last = performance.now();

    const resizeObserver = new ResizeObserver(() => resizeToDisplay(renderer, camera, canvas));
    resizeObserver.observe(container);
    resizeToDisplay(renderer, camera, canvas);

    const tick = () => {
      const now = performance.now();
      const dt = Math.min((now - last) / 1000, 0.05);
      last = now;
      spin += dt * 0.12;
      model.rotation.y = Math.sin(spin) * 0.55;
      renderer.render(scene, camera);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(raf);
      resizeObserver.disconnect();
      orbit.dispose();
      disposeScene(scene);
      renderer.dispose();
    };
  }, [craft, showGrid]);

  return (
    <div className={`craft-preview ${className}`} ref={containerRef}>
      <canvas ref={canvasRef} />
    </div>
  );
}
