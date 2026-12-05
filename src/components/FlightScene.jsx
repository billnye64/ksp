import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { OrbitCamera, createRenderer, disposeScene, resizeToDisplay } from '../lib/threeSetup.js';
import {
  buildCraftObject,
  craftBounds,
  createParachute,
  createPlume,
} from '../lib/threeParts.js';

const SKY_LOW = new THREE.Color('#7fb6d6');
const SKY_HIGH = new THREE.Color('#05080d');

function starField() {
  const geometry = new THREE.BufferGeometry();
  const count = 1200;
  const positions = new Float32Array(count * 3);
  for (let i = 0; i < count; i += 1) {
    const r = 2600 + Math.random() * 900;
    const theta = Math.random() * Math.PI * 2;
    const phi = Math.acos(2 * Math.random() - 1);
    positions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
    positions[i * 3 + 1] = Math.abs(r * Math.cos(phi)) * 0.9 + 200;
    positions[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
  }
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  return new THREE.Points(
    geometry,
    new THREE.PointsMaterial({ color: '#dff2ff', size: 9, sizeAttenuation: true, transparent: true, opacity: 0 }),
  );
}

export default function FlightScene({ craft, state, view = 'chase' }) {
  const canvasRef = useRef(null);
  const containerRef = useRef(null);
  const stateRef = useRef(state);

  useEffect(() => {
    stateRef.current = state;
  }, [state]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return undefined;

    const renderer = createRenderer(canvas);
    const scene = new THREE.Scene();
    scene.background = SKY_LOW.clone();

    const camera = new THREE.PerspectiveCamera(50, 1, 0.2, 12000);
    const orbit = new OrbitCamera(camera, canvas, {
      distance: 32,
      minDistance: 12,
      maxDistance: 140,
      theta: 0.9,
      phi: 1.16,
      target: new THREE.Vector3(0, 5, 0),
      maxPhi: 1.42,
      autoRotate: view === 'orbit' ? 0.28 : 0.06,
    });

    scene.add(new THREE.HemisphereLight('#cfe9f7', '#1b2a24', 1.25));
    const sun = new THREE.DirectionalLight('#fff3d6', 2.0);
    sun.position.set(60, 90, 40);
    scene.add(sun);
    const fill = new THREE.DirectionalLight('#8fe36b', 0.45);
    fill.position.set(-40, 20, -30);
    scene.add(fill);

    const stars = starField();
    scene.add(stars);

    const groundGroup = new THREE.Group();
    scene.add(groundGroup);

    const terrain = new THREE.Mesh(
      new THREE.PlaneGeometry(60000, 60000),
      new THREE.MeshStandardMaterial({ color: '#22352c', roughness: 1 }),
    );
    terrain.rotation.x = -Math.PI / 2;
    terrain.receiveShadow = true;
    groundGroup.add(terrain);

    const grid = new THREE.GridHelper(60000, 120, '#2f443c', '#243730');
    grid.position.y = 0.05;
    groundGroup.add(grid);

    const padDeck = new THREE.Mesh(
      new THREE.CylinderGeometry(14, 16, 1.4, 26),
      new THREE.MeshStandardMaterial({ color: '#4a5254', roughness: 0.9 }),
    );
    padDeck.position.y = 0.7;
    groundGroup.add(padDeck);

    const tower = new THREE.Group();
    for (let i = 0; i < 3; i += 1) {
      const leg = new THREE.Mesh(
        new THREE.BoxGeometry(0.8, 34, 0.8),
        new THREE.MeshStandardMaterial({ color: '#8d9497', metalness: 0.5, roughness: 0.5 }),
      );
      leg.position.set(10 + i * 1.6, 17, -6);
      tower.add(leg);
    }
    for (let i = 0; i < 9; i += 1) {
      const arm = new THREE.Mesh(
        new THREE.BoxGeometry(5, 0.4, 0.4),
        new THREE.MeshStandardMaterial({ color: '#7c8487', metalness: 0.4 }),
      );
      arm.position.set(9, 4 + i * 3.6, -6);
      tower.add(arm);
    }
    groundGroup.add(tower);

    const model = craft ? buildCraftObject(craft) : new THREE.Group();
    scene.add(model);

    const bounds = craft ? craftBounds(craft) : { height: 8, centerY: 4 };
    const height = Math.max(bounds.height || 8, 3);
    orbit.target.set(0, height * 0.55, 0);
    orbit.distance = Math.max(18, height * 2.1);

    const plumes = [];
    const layout = model.userData.layout || [];
    for (const entry of layout) {
      if (!entry.def || !(entry.def.thrust > 0)) continue;
      const plume = createPlume(entry.def.category === 'srbs' ? '#ffd27a' : '#ffb15c');
      if (craft?.type === 'plane') {
        plume.position.set(entry.x + (entry.length || 1) / 2, entry.y, entry.z);
        plume.rotation.z = -Math.PI / 2;
      } else {
        plume.position.set(entry.x, entry.y - (entry.height || 1) / 2, entry.z);
        plume.rotation.x = Math.PI;
      }
      plume.visible = false;
      model.add(plume);
      plumes.push(plume);
    }

    const chute = createParachute();
    chute.position.set(0, height * 0.5 + 4, 0);
    chute.visible = false;
    model.add(chute);

    let raf = 0;
    let last = performance.now();

    const resizeObserver = new ResizeObserver(() => resizeToDisplay(renderer, camera, canvas));
    resizeObserver.observe(container);
    resizeToDisplay(renderer, camera, canvas);

    const skyLow = SKY_LOW.clone();
    const skyHigh = SKY_HIGH.clone();

    const tick = () => {
      const now = performance.now();
      const dt = Math.min((now - last) / 1000, 0.1);
      last = now;
      const s = stateRef.current;
      const altitude = s?.altitude || 0;
      const spaceT = Math.min(1, Math.max(0, (altitude - 18000) / 52000));

      scene.background.copy(skyLow).lerp(skyHigh, spaceT);
      stars.material.opacity = Math.max(0, spaceT - 0.15);
      groundGroup.position.y = -altitude;

      const throttle = s?.throttle ?? 0;
      const stage = s?.stages?.[s?.stageIndex ?? 0];
      const burning = s?.status === 'flying' && throttle > 0.02 && (stage?.fuelRemaining ?? 0) > 0;
      for (const plume of plumes) {
        plume.visible = !!burning;
        if (burning) {
          const flicker = 0.85 + Math.sin(now * 0.03) * 0.12;
          plume.scale.set(
            0.7 + throttle * 0.5,
            (0.6 + throttle * 1.5) * flicker,
            0.7 + throttle * 0.5,
          );
        }
      }

      if (s?.chuteDeployed) {
        chute.visible = true;
        const inflate = s.chuteTimer > 0 ? 0.4 + (1.5 - s.chuteTimer) / 2.2 : 1;
        chute.scale.setScalar(Math.min(1.15, inflate));
      } else {
        chute.visible = false;
      }

      const tilt = ((90 - (s?.pitch ?? 90)) * Math.PI) / 180;
      model.rotation.z = -tilt * 0.9;
      model.rotation.y = Math.sin(now * 0.0004) * 0.04;

      orbit.tick(dt);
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
  }, [craft, view]);

  return (
    <div className="flight-scene" ref={containerRef}>
      <canvas ref={canvasRef} />
      <div className="viewport-label">
        <strong>{view === 'orbit' ? 'Orbit camera' : 'Chase camera'}</strong>
        <span>drag to look · scroll to zoom</span>
      </div>
    </div>
  );
}
