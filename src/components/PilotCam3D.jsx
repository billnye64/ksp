import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { animateKerbal, createKerbal } from '../lib/kerbal.js';

/**
 * Real 3D mini-viewport for the Flight HUD pilot cam: a Kerbal strapped into a
 * cockpit seat, reacting to G-loads and staging with expressions and head motion.
 */
export default function PilotCam3D({ crew = 'JEBEDIAH KERMAN', gForce = 1, status = 'prelaunch', stageFlash = 0 }) {
  const mountRef = useRef(null);
  const dataRef = useRef({ gForce, status, stageFlash });

  useEffect(() => {
    dataRef.current = { gForce, status, stageFlash };
  }, [gForce, status, stageFlash]);

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return undefined;

    const width = mount.clientWidth || 220;
    const height = mount.clientHeight || 150;

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(1.5, window.devicePixelRatio || 1));
    renderer.setSize(width, height, false);
    renderer.setClearColor('#050a0f', 1);
    mount.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.fog = new THREE.Fog('#050a0f', 2.6, 5.5);

    const camera = new THREE.PerspectiveCamera(38, width / height, 0.05, 40);
    camera.position.set(0.05, 1.32, 1.95);
    camera.lookAt(0, 1.15, 0);

    scene.add(new THREE.AmbientLight('#9fb4c4', 0.75));
    const key = new THREE.DirectionalLight('#ffe9c2', 1.5);
    key.position.set(1.4, 2.4, 1.6);
    scene.add(key);
    const rim = new THREE.PointLight('#5fd0ff', 1.6, 6);
    rim.position.set(-1.1, 1.4, -0.9);
    scene.add(rim);
    const panelLight = new THREE.PointLight('#ffb347', 0.9, 4);
    panelLight.position.set(0, 0.85, 1.0);
    scene.add(panelLight);

    // cockpit seat
    const seat = new THREE.Group();
    const seatMat = new THREE.MeshStandardMaterial({ color: '#2b3742', roughness: 0.8, metalness: 0.2 });
    const cushion = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.14, 0.7), seatMat);
    cushion.position.set(0, 0.72, 0.05);
    seat.add(cushion);
    const back = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.95, 0.14), seatMat);
    back.position.set(0, 1.2, -0.32);
    seat.add(back);
    [-0.34, 0.34].forEach((x) => {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.5, 0.09), new THREE.MeshStandardMaterial({ color: '#8494a1', metalness: 0.6, roughness: 0.35 }));
      rail.position.set(x, 0.9, -0.3);
      seat.add(rail);
    });
    scene.add(seat);

    // instrument panel with lit buttons
    const panel = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.3, 0.1), new THREE.MeshStandardMaterial({ color: '#1b2730', roughness: 0.7 }));
    panel.position.set(0, 0.86, 0.72);
    panel.rotation.x = -0.35;
    scene.add(panel);
    const lights = ['#5fe08a', '#ffd964', '#ff7b5a'].map((color, index) => {
      const lamp = new THREE.Mesh(
        new THREE.BoxGeometry(0.1, 0.05, 0.02),
        new THREE.MeshStandardMaterial({ color, emissive: new THREE.Color(color), emissiveIntensity: 1.2 }),
      );
      lamp.position.set(-0.28 + index * 0.28, 0.9, 0.78);
      scene.add(lamp);
      return lamp;
    });

    const kerbal = createKerbal({ suit: 'eva', name: crew, helmet: false });
    kerbal.position.set(0, 0.62, 0.02);
    kerbal.scale.setScalar(0.92);
    scene.add(kerbal);

    const clock = new THREE.Clock();
    let raf = 0;
    const loop = () => {
      raf = requestAnimationFrame(loop);
      const dt = Math.min(0.05, clock.getDelta());
      const { gForce: g, status: st, stageFlash: flash } = dataRef.current;
      const now = performance.now() / 1000;
      const panic = g > 4 || (flash && now - flash < 1.6) || st === 'crashed';
      animateKerbal(kerbal, dt, 0, false, now, {
        expression: panic ? 'panic' : 'grin',
        gazeX: Math.sin(now * 1.7) * 0.9,
        gazeY: Math.sin(now * 1.1) * 0.5,
      });
      const parts = kerbal.userData.parts;
      if (parts) {
        const jitter = Math.min(0.14, Math.max(0, (g - 1) * 0.02));
        parts.head.position.x = Math.sin(now * 26) * jitter * 0.4;
        parts.head.rotation.z = Math.sin(now * 18) * jitter;
        parts.torso.rotation.z = Math.sin(now * 12) * jitter * 0.6;
      }
      kerbal.position.y = 0.62 + Math.sin(now * 2.4) * 0.006 + (panic ? Math.sin(now * 30) * 0.004 : 0);
      lights.forEach((lamp, index) => {
        lamp.material.emissiveIntensity = 0.6 + Math.abs(Math.sin(now * (2 + index))) * 1.6;
      });
      rim.intensity = 1.2 + Math.sin(now * 3) * 0.4;
      renderer.render(scene, camera);
    };
    loop();

    const resize = () => {
      const w = mount.clientWidth || width;
      const h = mount.clientHeight || height;
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    };
    window.addEventListener('resize', resize);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', resize);
      scene.traverse((child) => {
        if (child.geometry) child.geometry.dispose();
        if (child.material) {
          const mats = Array.isArray(child.material) ? child.material : [child.material];
          mats.forEach((m) => m.dispose());
        }
      });
      renderer.dispose();
      if (renderer.domElement.parentNode === mount) mount.removeChild(renderer.domElement);
    };
  }, [crew]);

  const readout = status === 'prelaunch' ? 'READY' : status === 'flying' ? `G ${gForce.toFixed(1)}` : status.toUpperCase();

  return (
    <div className="ck-pilot ck-pilot-3d" aria-label="3D pilot cam">
      <div className="ck-pilot-frame">
        <div ref={mountRef} className="ck-pilot-canvas" />
        <span className="ck-pilot-scan" />
        <span className="ck-pilot-live">LIVE · 3D</span>
      </div>
      <div className="ck-pilot-meta">
        <strong>{crew}</strong>
        <span className={gForce > 4 ? 'is-warn' : ''}>{readout}</span>
      </div>
    </div>
  );
}
