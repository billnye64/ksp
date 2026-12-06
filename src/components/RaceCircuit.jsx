import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { createRenderer } from '../lib/threeSetup.js';
import { raceProfileOf } from '../data/motorsport.js';
import '../race.css';

const TRACK_HALF_WIDTH = 8;
const BEST_LAP_KEY = 'ksc.race.bestLap';

/** Closed-loop circuit: long main straight, sweeping turns, a tight hairpin. */
const CIRCUIT_POINTS = [
  [0, -150],
  [0, -60],
  [0, 20],
  [0, 60],
  [10, 96],
  [46, 114],
  [82, 100],
  [110, 70],
  [120, 28],
  [108, -8],
  [86, -24],
  [78, -48],
  [88, -70],
  [112, -76],
  [100, -104],
  [64, -118],
  [34, -106],
  [14, -134],
  [4, -152],
];

function buildCurve() {
  const points = CIRCUIT_POINTS.map(([x, z]) => new THREE.Vector3(x, 0, z));
  return new THREE.CatmullRomCurve3(points, true, 'catmullrom', 0.5);
}

function ribbonGeometry(curve, halfWidth, lift = 0) {
  const segments = 420;
  const positions = [];
  const uvs = [];
  const indices = [];
  const pts = curve.getSpacedPoints(segments);
  for (let i = 0; i <= segments; i += 1) {
    const p = pts[i % pts.length];
    const next = pts[(i + 1) % pts.length];
    const prev = pts[(i - 1 + pts.length) % pts.length];
    const tangent = new THREE.Vector3().subVectors(next, prev).normalize();
    const normal = new THREE.Vector3(-tangent.z, 0, tangent.x);
    const left = new THREE.Vector3().copy(p).addScaledVector(normal, halfWidth);
    const right = new THREE.Vector3().copy(p).addScaledVector(normal, -halfWidth);
    positions.push(left.x, lift, left.z, right.x, lift, right.z);
    uvs.push(0, i / 6, 1, i / 6);
    if (i < segments) {
      const a = i * 2;
      indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return { geometry, pts };
}

function makeCarGroup(type, color) {
  const group = new THREE.Group();
  const paint = new THREE.MeshStandardMaterial({ color, metalness: 0.55, roughness: 0.32 });
  const carbon = new THREE.MeshStandardMaterial({ color: '#14181d', metalness: 0.4, roughness: 0.5 });
  const tyre = new THREE.MeshStandardMaterial({ color: '#121316', roughness: 0.95 });
  const rim = new THREE.MeshStandardMaterial({ color: '#c9ccd2', metalness: 0.9, roughness: 0.25 });
  const glass = new THREE.MeshStandardMaterial({ color: '#0d1a24', metalness: 0.9, roughness: 0.15 });
  const accent = new THREE.MeshStandardMaterial({ color: '#e5b822', metalness: 0.6, roughness: 0.3, emissive: '#241a02' });

  const isF1 = type === 'f1';
  const bodyLength = isF1 ? 4.6 : 4.3;
  const bodyWidth = isF1 ? 1.0 : 1.9;

  const floor = new THREE.Mesh(new THREE.BoxGeometry(bodyWidth, 0.16, bodyLength), carbon);
  floor.position.y = 0.34;
  group.add(floor);

  const nose = new THREE.Mesh(new THREE.BoxGeometry(bodyWidth * (isF1 ? 0.45 : 0.92), isF1 ? 0.34 : 0.5, bodyLength * 0.62), paint);
  nose.position.set(0, isF1 ? 0.52 : 0.6, bodyLength * 0.1);
  group.add(nose);

  const cockpit = new THREE.Mesh(new THREE.BoxGeometry(bodyWidth * (isF1 ? 0.6 : 0.82), isF1 ? 0.42 : 0.72, bodyLength * 0.3), paint);
  cockpit.position.set(0, isF1 ? 0.72 : 0.9, -bodyLength * 0.12);
  group.add(cockpit);

  if (!isF1) {
    const roof = new THREE.Mesh(new THREE.BoxGeometry(bodyWidth * 0.72, 0.1, bodyLength * 0.2), glass);
    roof.position.set(0, 1.26, -bodyLength * 0.12);
    group.add(roof);
    const rearGlass = new THREE.Mesh(new THREE.BoxGeometry(bodyWidth * 0.66, 0.44, 0.08), glass);
    rearGlass.position.set(0, 1.06, -bodyLength * 0.24);
    group.add(rearGlass);
  } else {
    const halo = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.045, 8, 16, Math.PI), carbon);
    halo.position.set(0, 0.98, -bodyLength * 0.06);
    halo.rotation.x = Math.PI / 2;
    group.add(halo);
    const engineCover = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.42, 1.5), paint);
    engineCover.position.set(0, 0.68, -bodyLength * 0.32);
    group.add(engineCover);
  }

  // Wings
  const frontWing = new THREE.Mesh(new THREE.BoxGeometry(isF1 ? 2.0 : 1.94, 0.07, isF1 ? 0.62 : 0.3), carbon);
  frontWing.position.set(0, isF1 ? 0.24 : 0.4, bodyLength * 0.47);
  group.add(frontWing);
  const frontFlap = new THREE.Mesh(new THREE.BoxGeometry(isF1 ? 1.86 : 1.8, 0.05, 0.26), accent);
  frontFlap.position.set(0, isF1 ? 0.36 : 0.5, bodyLength * 0.52);
  group.add(frontFlap);

  const rearWing = new THREE.Mesh(new THREE.BoxGeometry(isF1 ? 1.2 : 1.6, 0.07, isF1 ? 0.42 : 0.32), carbon);
  rearWing.position.set(0, isF1 ? 1.06 : 1.16, -bodyLength * 0.47);
  group.add(rearWing);
  const rearFlap = new THREE.Mesh(new THREE.BoxGeometry(isF1 ? 1.16 : 1.56, 0.06, 0.2), paint);
  rearFlap.position.set(0, isF1 ? 1.16 : 1.26, -bodyLength * 0.5);
  group.add(rearFlap);

  if (isF1) {
    for (const side of [-1, 1]) {
      const plate = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.44, 0.5), carbon);
      plate.position.set(side * 0.6, 1.02, -bodyLength * 0.47);
      group.add(plate);
      const bargeboard = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.3, 0.9), carbon);
      bargeboard.position.set(side * 0.56, 0.44, bodyLength * 0.08);
      group.add(bargeboard);
      const sidepod = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.4, 1.5), paint);
      sidepod.position.set(side * 0.42, 0.56, -bodyLength * 0.1);
      group.add(sidepod);
    }
  }

  // Wheels
  const wheelRadius = isF1 ? 0.34 : 0.36;
  const wheels = [];
  const axleX = isF1 ? 0.92 : 0.92;
  for (const [x, z, steers] of [
    [-axleX, bodyLength * 0.32, true],
    [axleX, bodyLength * 0.32, true],
    [-axleX, -bodyLength * 0.32, false],
    [axleX, -bodyLength * 0.32, false],
  ]) {
    const pivot = new THREE.Group();
    pivot.position.set(x, wheelRadius, z);
    const spin = new THREE.Group();
    const wheel = new THREE.Mesh(
      new THREE.CylinderGeometry(wheelRadius, wheelRadius, isF1 ? 0.36 : 0.3, 18),
      tyre,
    );
    wheel.rotation.z = Math.PI / 2;
    spin.add(wheel);
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(wheelRadius * 0.52, wheelRadius * 0.52, isF1 ? 0.37 : 0.31, 12), rim);
    hub.rotation.z = Math.PI / 2;
    spin.add(hub);
    pivot.add(spin);
    group.add(pivot);
    wheels.push({ pivot, spin, steers });
  }

  // Brake lights
  const brakeMat = new THREE.MeshStandardMaterial({ color: '#3a0b0b', emissive: '#000000', emissiveIntensity: 1 });
  const brakeLights = [];
  for (const side of [-1, 1]) {
    const light = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.1, 0.06), brakeMat);
    light.position.set(side * (bodyWidth * 0.3), 0.62, -bodyLength * 0.5);
    group.add(light);
    brakeLights.push(light);
  }

  // DRS flap (animates open on boost)
  const drsFlap = new THREE.Mesh(new THREE.BoxGeometry(isF1 ? 1.1 : 1.5, 0.04, 0.24), carbon);
  drsFlap.position.set(0, isF1 ? 1.22 : 1.32, -bodyLength * 0.53);
  group.add(drsFlap);

  return { group, wheels, brakeMat, drsFlap, rearWing };
}

export default function RaceCircuit({ craft, onExit }) {
  const hostRef = useRef(null);
  const hudRef = useRef({ speed: 0, lap: 0, current: 0, best: 0, offTrack: false, drs: 0, throttle: 0, brake: 0, gear: 1 });
  const [hud, setHud] = useState(hudRef.current);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState('');
  const [paused, setPaused] = useState(false);

  const profile = useMemo(() => raceProfileOf(craft?.parts || []) || {
    type: 'f1',
    grip: 0.98,
    downforce: 3.2,
    drag: 0.53,
    drs: true,
    power: 12,
    mass: 0.75,
  }, [craft]);

  const carName = craft?.name || (profile.type === 'gt' ? 'Apex GT-R' : 'KSC Formula-K1');

  const resetRef = useRef(() => {});

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return undefined;

    const canvas = document.createElement('canvas');
    canvas.className = 'rc-canvas';
    canvas.setAttribute('aria-label', 'Race circuit view');
    host.appendChild(canvas);
    const renderer = createRenderer(canvas, { antialias: true, pixelRatio: 1.5, shadows: false });
    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#8fc4e8');
    scene.fog = new THREE.Fog('#a9d3ea', 320, 780);

    const camera = new THREE.PerspectiveCamera(62, 1, 0.3, 2400);
    const curve = buildCurve();

    scene.add(new THREE.HemisphereLight('#dff0ff', '#3f5c3a', 1.15));
    const sun = new THREE.DirectionalLight('#fff4dd', 1.5);
    sun.position.set(160, 220, -120);
    scene.add(sun);

    // Grass apron
    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(1600, 1600, 1, 1),
      new THREE.MeshStandardMaterial({ color: '#4d7a44', roughness: 1 }),
    );
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -0.06;
    scene.add(ground);

    // Run-off tarmac apron around the circuit
    const apron = new THREE.Mesh(
      new THREE.CircleGeometry(260, 48),
      new THREE.MeshStandardMaterial({ color: '#6f8a5d', roughness: 1 }),
    );
    apron.rotation.x = -Math.PI / 2;
    apron.position.y = -0.04;
    scene.add(apron);

    // Track surface + white edge lines
    const { geometry, pts } = ribbonGeometry(curve, TRACK_HALF_WIDTH, 0.02);
    const road = new THREE.Mesh(
      geometry,
      new THREE.MeshStandardMaterial({ color: '#2a2d33', roughness: 0.92, metalness: 0.04 }),
    );
    scene.add(road);

    const lineMat = new THREE.MeshStandardMaterial({ color: '#e8eef2', roughness: 0.7 });
    for (const side of [1, -1]) {
      const line = new THREE.Mesh(ribbonGeometry(curve, TRACK_HALF_WIDTH + 0.2, 0.03).geometry, lineMat);
      line.position.y = 0.01;
      const inner = new THREE.Mesh(ribbonGeometry(curve, TRACK_HALF_WIDTH - 0.35, 0.035).geometry, lineMat);
      inner.position.y = 0.012;
      scene.add(line, inner);
      void side;
      break;
    }

    // Kerbs: red/white blocks on the inside of every corner
    const kerbRed = new THREE.MeshStandardMaterial({ color: '#d63b2c', roughness: 0.8 });
    const kerbWhite = new THREE.MeshStandardMaterial({ color: '#f2f4f6', roughness: 0.8 });
    const kerbGeo = new THREE.BoxGeometry(1.1, 0.12, 2.4);
    for (let i = 0; i < 240; i += 1) {
      const t = i / 240;
      const p = curve.getPointAt(t);
      const tangent = curve.getTangentAt(t);
      const curvature = tangent.angleTo(curve.getTangentAt((t + 0.012) % 1));
      if (curvature < 0.09) continue;
      const normal = new THREE.Vector3(-tangent.z, 0, tangent.x);
      for (const side of [1, -1]) {
        const kerb = new THREE.Mesh(kerbGeo, i % 2 === 0 ? kerbRed : kerbWhite);
        kerb.position.copy(p).addScaledVector(normal, side * (TRACK_HALF_WIDTH + 0.6));
        kerb.position.y = 0.06;
        kerb.rotation.y = Math.atan2(tangent.x, tangent.z);
        scene.add(kerb);
      }
    }

    // Barriers / armco around the outside
    const barrierMat = new THREE.MeshStandardMaterial({ color: '#b8c2c9', metalness: 0.55, roughness: 0.45 });
    const barrierGeo = new THREE.BoxGeometry(0.24, 1.05, 5.4);
    for (let i = 0; i < 150; i += 1) {
      const t = i / 150;
      const p = curve.getPointAt(t);
      const tangent = curve.getTangentAt(t);
      const normal = new THREE.Vector3(-tangent.z, 0, tangent.x);
      for (const side of [1, -1]) {
        const barrier = new THREE.Mesh(barrierGeo, barrierMat);
        barrier.position.copy(p).addScaledVector(normal, side * (TRACK_HALF_WIDTH + 5.2));
        barrier.position.y = 0.52;
        barrier.rotation.y = Math.atan2(tangent.x, tangent.z);
        scene.add(barrier);
      }
    }

    // Start / finish gantry across the main straight
    const startPoint = curve.getPointAt(0);
    const startTangent = curve.getTangentAt(0);
    const startNormal = new THREE.Vector3(-startTangent.z, 0, startTangent.x);
    const gantry = new THREE.Group();
    const postMat = new THREE.MeshStandardMaterial({ color: '#d9dee3', metalness: 0.6, roughness: 0.4 });
    const bannerCanvas = document.createElement('canvas');
    bannerCanvas.width = 1024;
    bannerCanvas.height = 128;
    const ctx = bannerCanvas.getContext('2d');
    ctx.fillStyle = '#0d1117';
    ctx.fillRect(0, 0, 1024, 128);
    ctx.fillStyle = '#e5b822';
    ctx.font = 'bold 74px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('START / FINISH  ·  KSC RACE CIRCUIT', 512, 68);
    const bannerTexture = new THREE.CanvasTexture(bannerCanvas);
    for (const side of [1, -1]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.5, 8.6, 0.5), postMat);
      post.position.copy(startPoint).addScaledVector(startNormal, side * (TRACK_HALF_WIDTH + 1.4));
      post.position.y = 4.3;
      gantry.add(post);
    }
    const beam = new THREE.Mesh(
      new THREE.BoxGeometry((TRACK_HALF_WIDTH + 1.9) * 2, 1.5, 0.4),
      [postMat, postMat, postMat, postMat, new THREE.MeshBasicMaterial({ map: bannerTexture }), new THREE.MeshBasicMaterial({ map: bannerTexture })],
    );
    beam.position.copy(startPoint);
    beam.position.y = 8.2;
    beam.rotation.y = Math.atan2(startNormal.x, startNormal.z);
    gantry.add(beam);
    scene.add(gantry);

    // Grid boxes painted just after the line
    const gridMat = new THREE.MeshStandardMaterial({ color: '#f4f6f8', roughness: 0.8 });
    for (let row = 0; row < 4; row += 1) {
      for (const side of [-1, 1]) {
        const slot = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.02, 2.6), gridMat);
        const t = 0.012 + row * 0.008;
        const p = curve.getPointAt(t);
        const tangent = curve.getTangentAt(t);
        const normal = new THREE.Vector3(-tangent.z, 0, tangent.x);
        slot.position.copy(p).addScaledVector(normal, side * 2.6);
        slot.position.y = 0.04;
        slot.rotation.y = Math.atan2(tangent.x, tangent.z);
        scene.add(slot);
      }
    }

    // Simple pit wall + grandstand so the circuit reads as a venue
    const standMat = new THREE.MeshStandardMaterial({ color: '#c9d2d9', roughness: 0.7 });
    const stand = new THREE.Mesh(new THREE.BoxGeometry(48, 6, 9), standMat);
    stand.position.copy(startPoint).addScaledVector(startNormal, -(TRACK_HALF_WIDTH + 16));
    stand.position.y = 3;
    stand.rotation.y = Math.atan2(startTangent.x, startTangent.z);
    scene.add(stand);
    const roof = new THREE.Mesh(new THREE.BoxGeometry(50, 0.4, 10), new THREE.MeshStandardMaterial({ color: '#3d4a55', roughness: 0.6 }));
    roof.position.copy(stand.position);
    roof.position.y = 6.3;
    roof.rotation.y = stand.rotation.y;
    scene.add(roof);

    // Car
    const color = profile.type === 'gt' ? '#2f7fd0' : '#d8402f';
    const car = makeCarGroup(profile.type, color);
    scene.add(car.group);

    // Physics state
    const startTangentV = curve.getTangentAt(0.995);
    const state = {
      pos: curve.getPointAt(0.995).clone(),
      heading: Math.atan2(startTangentV.x, startTangentV.z),
      vel: new THREE.Vector2(0, 0),
      steer: 0,
      wheelSpin: 0,
      lapStart: performance.now(),
      lap: 0,
      best: Number(window.localStorage.getItem(BEST_LAP_KEY) || 0),
      progress: 0.995,
      offTrack: false,
      drs: 0,
      throttle: 0,
      brake: 0,
      lastIndex: null,
    };

    const reset = () => {
      state.pos.copy(curve.getPointAt(0.995));
      const tan = curve.getTangentAt(0.995);
      state.heading = Math.atan2(tan.x, tan.z);
      state.vel.set(0, 0);
      state.steer = 0;
      state.lapStart = performance.now();
      state.progress = 0.995;
      state.drs = 0;
    };
    resetRef.current = reset;

    const keys = new Set();
    const onKeyDown = (event) => {
      const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
      if (['w', 's', 'a', 'd', ' ', 'b', 'r', 'Shift', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Escape'].includes(key)) {
        event.preventDefault();
      }
      if (key === 'r') reset();
      if (key === 'Escape') onExit?.();
      keys.add(key);
    };
    const onKeyUp = (event) => {
      const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
      keys.delete(key);
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);

    const samples = curve.getSpacedPoints(480);
    const nearestIndex = (x, z) => {
      let best = 0;
      let bestDist = Infinity;
      for (let i = 0; i < samples.length; i += 1) {
        const dx = samples[i].x - x;
        const dz = samples[i].z - z;
        const d = dx * dx + dz * dz;
        if (d < bestDist) {
          bestDist = d;
          best = i;
        }
      }
      return { index: best, dist: Math.sqrt(bestDist) };
    };

    const resize = () => {
      const width = host.clientWidth || window.innerWidth;
      const height = host.clientHeight || window.innerHeight;
      renderer.setSize(width, height, false);
      camera.aspect = width / Math.max(1, height);
      camera.updateProjectionMatrix();
    };
    resize();
    window.addEventListener('resize', resize);

    const clock = new THREE.Clock();
    let raf = 0;
    let hudTimer = 0;
    let frame = 0;

    const mass = Math.max(0.55, profile.mass || 0.8);
    const power = Math.max(6, profile.power || 12);
    const baseGrip = 0.62 + (profile.grip || 0.9) * 0.42;
    const downforce = Math.max(0.6, profile.downforce || 2.4);
    const dragBase = Math.max(0.2, profile.drag || 0.4);
    const topSpeed = 88 + power * 4.2; // m/s

    const tick = () => {
      raf = requestAnimationFrame(tick);
      const dt = Math.min(0.05, clock.getDelta());

      const throttleKey = keys.has('w') || keys.has('ArrowUp');
      const reverseKey = keys.has('s') || keys.has('ArrowDown');
      const leftKey = keys.has('a') || keys.has('ArrowLeft');
      const rightKey = keys.has('d') || keys.has('ArrowRight');
      const brakeKey = keys.has(' ') || keys.has('b');
      const boostKey = keys.has('Shift');

      const speed = state.vel.length();
      // Speed-sensitive steering: less lock the faster we go, so it stays stable.
      const speedFactor = 1 / (1 + speed * 0.055);
      const maxSteer = 0.52 * speedFactor;
      const steerInput = (leftKey ? 1 : 0) - (rightKey ? 1 : 0);
      state.steer += (steerInput * maxSteer - state.steer) * Math.min(1, dt * 9);

      state.throttle = throttleKey ? 1 : 0;
      state.brake = brakeKey ? 1 : 0;

      const forward = new THREE.Vector2(Math.sin(state.heading), Math.cos(state.heading));
      const right = new THREE.Vector2(forward.y, -forward.x);

      let vForward = state.vel.dot(forward);
      let vLateral = state.vel.dot(right);

      // Engine / brakes
      const drsActive = boostKey && state.drs > 0.02;
      if (drsActive) state.drs = Math.max(0, state.drs - dt * 0.42);
      else state.drs = Math.min(1, state.drs + dt * 0.16);

      const boost = drsActive ? 1.45 : 1;
      const engineAccel = (power / mass) * 0.62 * boost;
      if (throttleKey) {
        const limit = topSpeed * boost;
        vForward += engineAccel * dt * (vForward < limit ? 1 : 0.12);
      }
      if (reverseKey) {
        if (vForward > 0.6) vForward -= 14 * dt;
        else vForward = Math.max(-9, vForward - 5.5 * dt);
      }
      if (brakeKey) {
        vForward -= Math.sign(vForward) * Math.min(Math.abs(vForward), 26 * dt);
      }

      // Drag + rolling resistance
      const dragCoef = dragBase + (drsActive ? -0.06 : 0.04);
      vForward -= vForward * dragCoef * dt * (0.09 + Math.abs(vForward) / 240);
      vForward -= vForward * 0.24 * dt;

      // Lateral grip: high grip, more downforce with speed, never ice-like
      const downforceGrip = 1 + Math.min(2.4, (speed * speed) / (topSpeed * topSpeed) * downforce * 0.55);
      let grip = baseGrip * downforceGrip * (state.offTrack ? 0.32 : 1);
      grip = Math.min(6.5, Math.max(0.25, grip));
      vLateral *= Math.exp(-grip * dt * 2.4);

      // Yaw from steering (bicycle-model style)
      const yawRate = state.steer * (vForward / 9) * (state.offTrack ? 0.6 : 1);
      state.heading += yawRate * dt * 1.15;

      const newForward = new THREE.Vector2(Math.sin(state.heading), Math.cos(state.heading));
      const newRight = new THREE.Vector2(newForward.y, -newForward.x);
      state.vel.set(
        newForward.x * vForward + newRight.x * vLateral,
        newForward.y * vForward + newRight.y * vLateral,
      );

      state.pos.x += state.vel.x * dt;
      state.pos.z += state.vel.y * dt;

      const near = nearestIndex(state.pos.x, state.pos.z);
      state.offTrack = near.dist > TRACK_HALF_WIDTH + 0.6;
      if (state.offTrack) {
        state.vel.multiplyScalar(1 - Math.min(0.5, dt * 0.9));
      }

      // Lap timing: forward crossing of the start/finish index
      const progress = near.index / samples.length;
      if (state.lastIndex !== null) {
        const wrapped = state.lastIndex > samples.length * 0.8 && near.index < samples.length * 0.2;
        if (wrapped) {
          const lapTime = (performance.now() - state.lapStart) / 1000;
          state.lap += 1;
          if (lapTime > 8 && (state.best === 0 || lapTime < state.best)) {
            state.best = lapTime;
            try {
              window.localStorage.setItem(BEST_LAP_KEY, String(lapTime));
            } catch {
              /* storage may be unavailable */
            }
          }
          state.lapStart = performance.now();
        }
      }
      state.lastIndex = near.index;
      state.progress = progress;

      // Pose the car
      car.group.position.set(state.pos.x, 0, state.pos.z);
      car.group.rotation.y = state.heading;
      const lean = THREE.MathUtils.clamp(-vLateral * 0.02, -0.06, 0.06);
      car.group.rotation.z = lean;
      state.wheelSpin += (vForward / 0.34) * dt;
      for (const wheel of car.wheels) {
        wheel.spin.rotation.x = state.wheelSpin;
        wheel.pivot.rotation.y = wheel.steers ? state.steer * 1.4 : 0;
      }
      car.brakeMat.emissive.setHex(brakeKey ? '#ff2b1a' : '#000000');
      car.brakeMat.emissiveIntensity = brakeKey ? 2.4 : 0;
      car.drsFlap.rotation.x = drsActive ? -0.55 : 0;

      // Chase camera
      const camTarget = new THREE.Vector3(state.pos.x, 1.1, state.pos.z);
      const behind = new THREE.Vector3(
        state.pos.x - Math.sin(state.heading) * 11,
        4.6,
        state.pos.z - Math.cos(state.heading) * 11,
      );
      camera.position.lerp(behind, Math.min(1, dt * 4.2));
      camera.lookAt(camTarget);

      frame += 1;
      hudTimer += dt;
      if (hudTimer > 0.1) {
        hudTimer = 0;
        hudRef.current = {
          speed: Math.abs(vForward) * 3.6,
          lap: state.lap,
          current: (performance.now() - state.lapStart) / 1000,
          best: state.best,
          offTrack: state.offTrack,
          drs: state.drs,
          throttle: state.throttle,
          brake: state.brake,
          gear: Math.max(1, Math.min(8, Math.ceil((Math.abs(vForward) / topSpeed) * 8))),
        };
        setHud({ ...hudRef.current });
        if (frame === 30) setReady(true);
      }

      renderer.render(scene, camera);
    };
    tick();

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('resize', resize);
      scene.traverse((object) => {
        if (object.geometry) object.geometry.dispose();
        if (object.material) {
          const materials = Array.isArray(object.material) ? object.material : [object.material];
          for (const material of materials) {
            if (material.map) material.map.dispose();
            material.dispose();
          }
        }
      });
      renderer.dispose();
      if (renderer.domElement.parentNode === host) host.removeChild(renderer.domElement);
    };
  }, [onExit, profile]);

  const fmt = useCallback((seconds) => {
    if (!seconds || !Number.isFinite(seconds)) return '--:--.---';
    const m = Math.floor(seconds / 60);
    const s = Math.floor(seconds % 60);
    const ms = Math.floor((seconds % 1) * 1000);
    return `${m}:${String(s).padStart(2, '0')}.${String(ms).padStart(3, '0')}`;
  }, []);

  return (
    <div className="rc-root">
      <div className="rc-scene" ref={hostRef} />

      <header className="rc-top">
        <button type="button" className="rc-exit" onClick={() => onExit?.()}>← KSC</button>
        <div className="rc-title">
          <strong>{carName}</strong>
          <span>KSC RACE CIRCUIT · START/FINISH GRID · {profile.type === 'gt' ? 'GT CLASS' : 'FORMULA CLASS'}</span>
        </div>
        <button type="button" className="rc-exit" onClick={() => resetRef.current()}>RESET (R)</button>
      </header>

      <div className="rc-hud" data-ready={ready ? 'true' : 'false'}>
        <div className="rc-speed">
          <strong>{Math.round(hud.speed)}</strong>
          <span>km/h</span>
          <small>GEAR {hud.gear}</small>
        </div>
        <div className="rc-times">
          <div className="rc-time-row">
            <span>LAP</span>
            <strong>{hud.lap}</strong>
          </div>
          <div className="rc-time-row">
            <span>CURRENT</span>
            <strong>{fmt(hud.current)}</strong>
          </div>
          <div className="rc-time-row rc-best">
            <span>BEST</span>
            <strong>{fmt(hud.best)}</strong>
          </div>
        </div>
        <div className="rc-bars">
          <div className="rc-bar"><span>THR</span><i style={{ width: `${hud.throttle * 100}%` }} /></div>
          <div className="rc-bar brake"><span>BRK</span><i style={{ width: `${hud.brake * 100}%` }} /></div>
          <div className="rc-bar drs"><span>DRS</span><i style={{ width: `${hud.drs * 100}%` }} /></div>
        </div>
        {hud.offTrack && <div className="rc-offtrack">OFF TRACK — REDUCED GRIP</div>}
      </div>

      <footer className="rc-foot">
        <span>W / S throttle · A / D steer · SPACE or B brakes · SHIFT DRS boost · R reset · ESC exit</span>
      </footer>

      {error ? <div className="rc-error">{error}</div> : null}
      {paused ? <div className="rc-paused">PAUSED</div> : null}
    </div>
  );
}
