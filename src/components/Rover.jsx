import { useCallback, useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { buildCampusWorld, groundHeight } from './KSCScene.jsx';
import { createRenderer, resizeToDisplay } from '../lib/threeSetup.js';
import { BUILDINGS, coastX } from '../data/buildings.js';
import '../rover.css';

/**
 * Campus rover driving mode.
 *
 * A small, self-contained scene: it reuses the daylight KSC peninsula from
 * KSCScene (buildCampusWorld) and drives one of three stock ground vehicles
 * across the roads, grass, beach and runway with arcade ground physics.
 */

const VEHICLES = [
  {
    id: 'buggy',
    name: 'KSC Utility Buggy',
    short: '4x4 BUGGY',
    wheels: 4,
    wheelRadius: 0.6,
    maxSpeed: 27,
    accel: 11,
    turnRate: 1.75,
    mass: '1.1 t',
    body: '#f2b134',
    accent: '#2b3138',
    seats: '2 seats · electric',
    spawn: [-64, 46],
  },
  {
    id: 'science',
    name: 'Science Sampler Rover',
    short: 'SCIENCE ROVER',
    wheels: 6,
    wheelRadius: 0.62,
    maxSpeed: 16,
    accel: 6.5,
    turnRate: 1.25,
    mass: '2.4 t',
    body: '#d7dde5',
    accent: '#3d4c5c',
    seats: '1 seat · 4 experiments',
    spawn: [26, 34],
  },
  {
    id: 'transporter',
    name: 'Heavy Crew Transporter',
    short: 'CREW TRANSPORTER',
    wheels: 8,
    wheelRadius: 0.78,
    maxSpeed: 12,
    accel: 4.6,
    turnRate: 0.95,
    mass: '6.8 t',
    body: '#e08a2c',
    accent: '#3a2f24',
    seats: '4 Kerbals · flatbed',
    spawn: [-24, -16],
  },
];

const SCIENCE_KEY = 'ksc.v1.roverScience';

function biomeAt(x, z) {
  let best = { d: Infinity, building: null };
  BUILDINGS.forEach((building) => {
    const d = Math.hypot(x - building.position[0], z - building.position[1]);
    if (d < best.d) best = { d, building };
  });
  if (best.building && best.d < 34) return best.building.short || best.building.name;
  if (x > coastX(z) - 16) return 'Shores';
  if (Math.abs(z) > 300 || x < -320) return 'Highlands';
  return 'Grasslands';
}

function loadScience() {
  try {
    const raw = window.localStorage.getItem(SCIENCE_KEY);
    const parsed = raw ? JSON.parse(raw) : null;
    return Array.isArray(parsed) ? parsed.slice(0, 12) : [];
  } catch {
    return [];
  }
}

function buildRoverMesh(vehicle) {
  const group = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({ color: vehicle.body, metalness: 0.25, roughness: 0.55 });
  const darkMat = new THREE.MeshStandardMaterial({ color: vehicle.accent, metalness: 0.4, roughness: 0.6 });
  const glassMat = new THREE.MeshStandardMaterial({ color: '#9fd8ff', metalness: 0.1, roughness: 0.15, transparent: true, opacity: 0.6 });
  const tyreMat = new THREE.MeshStandardMaterial({ color: '#1b1f24', roughness: 0.95 });

  const chassis = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.85, 5.4), bodyMat);
  chassis.position.y = 1.15;
  group.add(chassis);

  const deck = new THREE.Mesh(new THREE.BoxGeometry(2.7, 0.3, 3.1), darkMat);
  deck.position.set(0, 1.68, -0.35);
  group.add(deck);

  const cabin = new THREE.Mesh(new THREE.BoxGeometry(2.5, 1.25, 2.1), bodyMat);
  cabin.position.set(0, 2.25, 0.75);
  group.add(cabin);

  const glass = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.72, 0.16), glassMat);
  glass.position.set(0, 2.38, 1.83);
  group.add(glass);

  const bumper = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.34, 0.4), darkMat);
  bumper.position.set(0, 0.98, 2.78);
  group.add(bumper);

  // roof beacon + antenna
  const beacon = new THREE.Mesh(
    new THREE.CylinderGeometry(0.16, 0.2, 0.28, 12),
    new THREE.MeshStandardMaterial({ color: '#ffb020', emissive: '#ff8c00', emissiveIntensity: 1.4 }),
  );
  beacon.position.set(0, 3.02, 0.7);
  group.add(beacon);

  const antenna = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 1.5, 6), darkMat);
  antenna.position.set(-0.9, 3.1, -1.2);
  group.add(antenna);

  // headlights
  const lights = new THREE.Group();
  [-1, 1].forEach((side) => {
    const lamp = new THREE.Mesh(
      new THREE.BoxGeometry(0.5, 0.26, 0.16),
      new THREE.MeshStandardMaterial({ color: '#fff8d6', emissive: '#ffe9a8', emissiveIntensity: 0.4 }),
    );
    lamp.position.set(side * 0.95, 1.5, 2.72);
    lights.add(lamp);
  });
  group.add(lights);

  const beam = new THREE.SpotLight('#ffeec4', 0, 70, Math.PI / 5.2, 0.45, 1.2);
  beam.position.set(0, 1.7, 2.7);
  beam.target.position.set(0, 0.4, 24);
  group.add(beam);
  group.add(beam.target);

  // wheels
  const wheelGeo = new THREE.CylinderGeometry(vehicle.wheelRadius, vehicle.wheelRadius, 0.42, 14);
  wheelGeo.rotateZ(Math.PI / 2);
  const wheels = [];
  const rows = vehicle.wheels > 4 ? [2.0, 0.55, -1.0, -2.15] : [1.95, -1.95];
  rows.forEach((z) => {
    [-1, 1].forEach((side) => {
      const wheel = new THREE.Mesh(wheelGeo, tyreMat);
      wheel.position.set(side * 1.72, vehicle.wheelRadius + 0.18, z);
      group.add(wheel);
      wheels.push(wheel);
    });
  });

  // science experiments on the sampler
  if (vehicle.id === 'science') {
    const goo = new THREE.Mesh(
      new THREE.SphereGeometry(0.34, 12, 10),
      new THREE.MeshStandardMaterial({ color: '#8ee06a', emissive: '#2f7d1f', emissiveIntensity: 0.5 }),
    );
    goo.position.set(0.95, 2.0, -1.15);
    group.add(goo);
    const dish = new THREE.Mesh(
      new THREE.SphereGeometry(0.42, 14, 10, 0, Math.PI * 2, 0, Math.PI / 2.4),
      new THREE.MeshStandardMaterial({ color: '#eef3f8', side: THREE.DoubleSide, metalness: 0.3, roughness: 0.4 }),
    );
    dish.rotation.x = -0.8;
    dish.position.set(-1.0, 2.15, -1.35);
    group.add(dish);
  }

  // crew seat for the buggy / transporter
  if (vehicle.id !== 'science') {
    const seat = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.16, 0.8), darkMat);
    seat.position.set(0.9, 2.0, -1.5);
    group.add(seat);
  }

  group.traverse((child) => {
    if (child.isMesh) {
      child.castShadow = false;
      child.receiveShadow = false;
    }
  });

  return { group, wheels, beam, lights };
}

export default function Rover({ navigate, settings }) {
  const canvasRef = useRef(null);
  const [vehicleId, setVehicleId] = useState('buggy');
  const [science, setScience] = useState(loadScience);
  const [hud, setHud] = useState({ speed: 0, heading: 0, biome: 'Grasslands', lights: false, handbrake: false });
  const [toast, setToast] = useState('');
  const apiRef = useRef(null);
  const lowQuality = (settings?.graphicsQuality || 'medium') === 'low';

  const addSample = useCallback((biome) => {
    setScience((prev) => {
      if (prev.some((entry) => entry.biome === biome)) {
        setToast(`Already sampled ${biome}`);
        return prev;
      }
      const next = [{ biome, at: Date.now() }, ...prev].slice(0, 12);
      try {
        window.localStorage.setItem(SCIENCE_KEY, JSON.stringify(next));
      } catch {
        /* storage may be unavailable */
      }
      setToast(`Science recovered from ${biome}`);
      return next;
    });
  }, []);

  const respawn = useCallback((id) => {
    setVehicleId(id);
    apiRef.current?.setVehicle(id);
  }, []);

  useEffect(() => {
    if (!toast) return undefined;
    const timer = window.setTimeout(() => setToast(''), 2600);
    return () => window.clearTimeout(timer);
  }, [toast]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;

    const renderer = createRenderer(canvas);
    renderer.shadowMap.enabled = false;

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(62, 1, 0.4, 9000);

    const hemi = new THREE.HemisphereLight('#cfe8ff', '#5c6f52', 1.05);
    scene.add(hemi);
    const sun = new THREE.DirectionalLight('#fff4d6', 1.5);
    sun.position.set(-160, 220, 120);
    scene.add(sun);

    const world = buildCampusWorld();
    scene.add(world);

    const state = {
      x: 0,
      z: 0,
      heading: 0,
      speed: 0,
      lights: false,
      handbrake: false,
      vehicle: VEHICLES[0],
    };

    let rig = buildRoverMesh(VEHICLES[0]);
    scene.add(rig.group);

    const place = (vehicle) => {
      state.vehicle = vehicle;
      state.x = vehicle.spawn[0];
      state.z = vehicle.spawn[1];
      state.heading = Math.atan2(120 - state.x, -40 - state.z);
      state.speed = 0;
      scene.remove(rig.group);
      rig.group.traverse((child) => {
        if (child.isMesh && child.geometry) child.geometry.dispose();
      });
      rig = buildRoverMesh(vehicle);
      rig.beam.intensity = state.lights ? 40 : 0;
      scene.add(rig.group);
    };

    apiRef.current = {
      setVehicle: (id) => {
        const vehicle = VEHICLES.find((item) => item.id === id) || VEHICLES[0];
        place(vehicle);
      },
    };
    place(VEHICLES[0]);

    const keys = { forward: false, back: false, left: false, right: false };
    const onKeyDown = (event) => {
      const key = event.key.toLowerCase();
      if (['w', 's', 'a', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(key)) {
        event.preventDefault();
      }
      if (key === 'w' || key === 'arrowup') keys.forward = true;
      if (key === 's' || key === 'arrowdown') keys.back = true;
      if (key === 'a' || key === 'arrowleft') keys.left = true;
      if (key === 'd' || key === 'arrowright') keys.right = true;
      if (key === ' ') state.handbrake = true;
      if (key === 'l') {
        state.lights = !state.lights;
        rig.beam.intensity = state.lights ? 40 : 0;
        setHud((prev) => ({ ...prev, lights: state.lights }));
      }
      if (key === 'e') {
        addSample(biomeAt(state.x, state.z));
      }
      if (key === 'escape') {
        navigate('/ksc');
      }
    };
    const onKeyUp = (event) => {
      const key = event.key.toLowerCase();
      if (key === 'w' || key === 'arrowup') keys.forward = false;
      if (key === 's' || key === 'arrowdown') keys.back = false;
      if (key === 'a' || key === 'arrowleft') keys.left = false;
      if (key === 'd' || key === 'arrowright') keys.right = false;
      if (key === ' ') state.handbrake = false;
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);

    let raf = 0;
    let last = performance.now();
    let hudClock = 0;
    const FRAME = 1000 / 30;

    const step = (now) => {
      raf = window.requestAnimationFrame(step);
      const elapsed = now - last;
      if (elapsed < FRAME) return;
      last = now;
      const dt = Math.min(elapsed / 1000, 0.08);
      const vehicle = state.vehicle;

      const throttle = (keys.forward ? 1 : 0) - (keys.back ? 1 : 0);
      if (throttle !== 0) {
        state.speed += throttle * vehicle.accel * dt;
      } else {
        state.speed *= 1 - Math.min(1, 1.6 * dt);
      }
      if (state.handbrake) state.speed *= 1 - Math.min(1, 5 * dt);
      state.speed = THREE.MathUtils.clamp(state.speed, -vehicle.maxSpeed * 0.45, vehicle.maxSpeed);

      const steer = (keys.left ? 1 : 0) - (keys.right ? 1 : 0);
      if (steer !== 0 && Math.abs(state.speed) > 0.15) {
        const grip = THREE.MathUtils.clamp(Math.abs(state.speed) / 7, 0.25, 1);
        state.heading += steer * vehicle.turnRate * grip * dt * Math.sign(state.speed);
      }

      state.x += Math.sin(state.heading) * state.speed * dt;
      state.z += Math.cos(state.heading) * state.speed * dt;
      state.x = THREE.MathUtils.clamp(state.x, -560, coastX(state.z) - 8);
      state.z = THREE.MathUtils.clamp(state.z, -560, 560);

      const ground = groundHeight(state.x, state.z);
      rig.group.position.set(state.x, ground, state.z);
      rig.group.rotation.y = state.heading;
      rig.wheels.forEach((wheel) => {
        wheel.rotation.x += state.speed * dt * 1.6;
      });

      const behind = 15 + Math.abs(state.speed) * 0.22;
      const camX = state.x - Math.sin(state.heading) * behind;
      const camZ = state.z - Math.cos(state.heading) * behind;
      const camY = groundHeight(camX, camZ) + 7.4;
      camera.position.lerp(new THREE.Vector3(camX, camY, camZ), Math.min(1, 6 * dt));
      camera.lookAt(state.x, ground + 2.4, state.z);

      hudClock += elapsed;
      if (hudClock > 180) {
        hudClock = 0;
        setHud({
          speed: Math.abs(state.speed),
          heading: ((state.heading * 180) / Math.PI + 360) % 360,
          biome: biomeAt(state.x, state.z),
          lights: state.lights,
          handbrake: state.handbrake,
        });
      }

      resizeToDisplay(renderer, camera, canvas);
      renderer.render(scene, camera);
    };
    raf = window.requestAnimationFrame(step);

    const onResize = () => resizeToDisplay(renderer, camera, canvas);
    window.addEventListener('resize', onResize);

    return () => {
      window.cancelAnimationFrame(raf);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('resize', onResize);
      apiRef.current = null;
      scene.remove(world);
      rig.group.traverse((child) => {
        if (child.isMesh && child.geometry) child.geometry.dispose();
        if (child.isMesh && child.material && child.material.dispose) child.material.dispose();
      });
      renderer.dispose();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [navigate, addSample, lowQuality]);

  const vehicle = VEHICLES.find((item) => item.id === vehicleId) || VEHICLES[0];

  return (
    <div className="rv-shell">
      <canvas ref={canvasRef} className="rv-canvas" aria-label="Kerbal Space Center rover driving view" />

      <header className="hud-panel rv-bar">
        <div className="rv-brand">
          <button type="button" className="rv-exit" onClick={() => navigate('/ksc')}>
            ← KSC
          </button>
          <div>
            <strong>DRIVE ROVER</strong>
            <small>{vehicle.name} · {vehicle.mass} · {vehicle.seats}</small>
          </div>
        </div>
        <div className="rv-switch">
          {VEHICLES.map((item) => (
            <button
              key={item.id}
              type="button"
              className={`rv-switch-btn ${item.id === vehicleId ? 'active' : ''}`}
              onClick={() => respawn(item.id)}
            >
              {item.short}
            </button>
          ))}
        </div>
      </header>

      <section className="hud-panel rv-readout" aria-label="Rover telemetry">
        <div className="rv-row">
          <span>SURFACE SPEED</span>
          <strong>{hud.speed.toFixed(1)} m/s</strong>
        </div>
        <div className="rv-row">
          <span>HEADING</span>
          <strong>{String(Math.round(hud.heading)).padStart(3, '0')}°</strong>
        </div>
        <div className="rv-row">
          <span>BIOME</span>
          <strong>{hud.biome}</strong>
        </div>
        <div className="rv-row">
          <span>HEADLIGHTS</span>
          <strong className={hud.lights ? 'rv-on' : ''}>{hud.lights ? 'ON' : 'OFF'}</strong>
        </div>
        <div className="rv-row">
          <span>HANDBRAKE</span>
          <strong className={hud.handbrake ? 'rv-warn' : ''}>{hud.handbrake ? 'ENGAGED' : 'RELEASED'}</strong>
        </div>
        <div className="rv-speedbar" aria-hidden="true">
          <i style={{ width: `${Math.min(100, (hud.speed / vehicle.maxSpeed) * 100)}%` }} />
        </div>
      </section>

      <section className="hud-panel rv-science" aria-label="Onboard science">
        <div className="rv-science-head">
          <strong>ONBOARD SCIENCE</strong>
          <span>{science.length} / {BUILDINGS.length + 2}</span>
        </div>
        <p className="rv-hint">Press E on the surface to run the sampler.</p>
        <ul>
          {science.length === 0 && <li className="rv-empty">No samples yet.</li>}
          {science.map((entry) => (
            <li key={entry.biome}>
              <span>{entry.biome}</span>
              <small>{new Date(entry.at).toLocaleTimeString()}</small>
            </li>
          ))}
        </ul>
      </section>

      <footer className="hud-panel rv-controls">
        <span><b>W / S</b> throttle</span>
        <span><b>A / D</b> steer</span>
        <span><b>SPACE</b> handbrake</span>
        <span><b>L</b> headlights</span>
        <span><b>E</b> sample science</span>
        <span><b>ESC</b> exit rover</span>
      </footer>

      {toast && <div className="rv-toast">{toast}</div>}
    </div>
  );
}
