import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { OrbitCamera, createRenderer, disposeScene, resizeToDisplay } from '../lib/threeSetup.js';
import { buildCraftObject, createParachute, createPlume } from '../lib/threeParts.js';
import { buildCampusWorld } from './KSCScene.jsx';
import { launchSiteFor } from '../data/buildings.js';

const SKY_LOW = new THREE.Color('#8fc4e2');
const SKY_HIGH = new THREE.Color('#05080d');

function starField() {
  const count = 1400;
  const positions = new Float32Array(count * 3);
  for (let i = 0; i < count; i += 1) {
    const radius = 2600;
    const theta = Math.random() * Math.PI * 2;
    const phi = Math.acos(2 * Math.random() - 1);
    positions[i * 3] = radius * Math.sin(phi) * Math.cos(theta);
    positions[i * 3 + 1] = Math.abs(radius * Math.cos(phi)) * 0.9;
    positions[i * 3 + 2] = radius * Math.sin(phi) * Math.sin(theta);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const material = new THREE.PointsMaterial({
    color: '#e9f2ff',
    size: 7,
    sizeAttenuation: true,
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });
  return new THREE.Points(geometry, material);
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

    const isPlane = craft?.type === 'plane';
    // VAB builds launch from the pad, SPH builds from the west end of the runway.
    const site = launchSiteFor(craft);

    const renderer = createRenderer(canvas);
    renderer.shadowMap.enabled = false;

    const scene = new THREE.Scene();
    scene.background = SKY_LOW.clone();

    const camera = new THREE.PerspectiveCamera(50, 1, 0.5, 6000);
    const orbit = new OrbitCamera(camera, canvas, {
      distance: 30,
      minDistance: 8,
      maxDistance: 420,
      theta: isPlane ? -Math.PI / 2 + 0.5 : 0.9,
      phi: 1.18,
      target: new THREE.Vector3(0, 5, 0),
      maxPhi: 1.45,
    });

    scene.add(new THREE.HemisphereLight('#d6ecfa', '#3c5a38', 1.15));
    const sun = new THREE.DirectionalLight('#fff4dc', 2.1);
    sun.position.set(160, 220, 120);
    scene.add(sun);
    const bounce = new THREE.DirectionalLight('#9fe08a', 0.35);
    bounce.position.set(-120, 30, -90);
    scene.add(bounce);

    /* The full daylight Kerbal Space Center peninsula, shifted so the active
       launch site sits at the world origin directly under the vessel. */
    const world = buildCampusWorld();
    world.position.set(-site.position[0], -site.position[1], -site.position[2]);
    scene.add(world);

    const stars = starField();
    scene.add(stars);

    /* ---------------------------------------------------------- vessel */
    const vessel = new THREE.Group();
    const model = craft ? buildCraftObject(craft) : new THREE.Group();
    vessel.add(model);
    model.updateMatrixWorld(true);

    const bounds = new THREE.Box3().setFromObject(model);
    const minY = Number.isFinite(bounds.min.y) ? bounds.min.y : 0;
    const maxY = Number.isFinite(bounds.max.y) ? bounds.max.y : minY + 4;
    const height = Math.max(2.5, maxY - minY);
    const span = Math.max(
      2.5,
      (Number.isFinite(bounds.max.x) ? bounds.max.x : 1.5) -
        (Number.isFinite(bounds.min.x) ? bounds.min.x : -1.5),
    );
    // Lowest bounding-box point sits exactly on the pad deck / runway surface.
    model.position.y = -minY;
    scene.add(vessel);

    const plumes = [];
    if (craft?.parts) {
      craft.parts.forEach((part) => {
        const entry = part.instance?.def || part.def;
        if (!entry || !entry.thrust) return;
        const plume = createPlume(entry.thrust);
        const pos = part.position || { x: 0, y: 0, z: 0 };
        const len = entry.length || 2;
        if (isPlane) {
          plume.position.set(pos.x + len / 2, pos.y + 0.1, pos.z);
          plume.rotation.z = Math.PI / 2;
        } else {
          plume.position.set(pos.x, pos.y - len / 2, pos.z);
        }
        plume.visible = false;
        model.add(plume);
        plumes.push({ mesh: plume, stage: part.stage ?? 0 });
      });
    }

    const chute = createParachute();
    chute.position.set(0, height + 2.5, 0);
    chute.visible = false;
    vessel.add(chute);

    orbit.target.set(0, height * 0.5, 0);
    orbit.distance = Math.max(isPlane ? 24 : 18, height * 1.9, span * 1.7);
    orbit.apply();

    const resize = () => resizeToDisplay(renderer, camera, container);
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(container);

    let raf = 0;
    let last = performance.now();
    let disposed = false;

    const tick = () => {
      if (disposed) return;
      raf = requestAnimationFrame(tick);
      const now = performance.now();
      const dt = Math.min((now - last) / 1000, 0.1);
      last = now;

      const s = stateRef.current || {};
      const altitude = Math.max(0, s.altitude || 0);
      const spaceT = Math.min(1, Math.max(0, (altitude - 16000) / 48000));

      scene.background.copy(SKY_LOW).lerp(SKY_HIGH, spaceT);
      stars.material.opacity = Math.max(0, spaceT - 0.12);

      // Ground falls away as the vessel climbs; the craft stays at the origin.
      world.position.y = -site.position[1] - altitude;

      const pitch = Math.min(90, Math.max(0, s.pitch ?? 90));
      if (isPlane) {
        model.rotation.z = ((pitch * Math.PI) / 180) * 0.45;
      } else {
        model.rotation.z = -(((90 - pitch) * Math.PI) / 180) * 0.9;
      }

      const active = s.activeStage ?? 0;
      plumes.forEach(({ mesh, stage }) => {
        const live = s.throttle > 0.02 && stage >= active && !s.ended;
        mesh.visible = live;
        if (live) {
          mesh.scale.y = 0.6 + s.throttle * 1.1 + Math.sin(now * 0.03) * 0.08;
        }
      });

      chute.visible = Boolean(s.chuteDeployed);
      if (chute.visible) {
        chute.scale.setScalar(1 + Math.sin(now * 0.004) * 0.03);
      }

      orbit.target.y = height * 0.5 + altitude * 0;
      orbit.update?.(dt);
      orbit.apply();
      renderer.render(scene, camera);
    };
    raf = requestAnimationFrame(tick);

    return () => {
      disposed = true;
      cancelAnimationFrame(raf);
      observer.disconnect();
      disposeScene(scene, renderer);
    };
  }, [craft, view]);

  return (
    <div className="flight-scene" ref={containerRef}>
      <canvas ref={canvasRef} />
    </div>
  );
}
