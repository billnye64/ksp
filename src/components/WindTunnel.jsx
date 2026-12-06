import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { raceProfileOf } from '../data/motorsport.js';
import '../race.css';

const RHO = 1.225;
const STREAMS = 104;
const SEGS = 20;
const TUNNEL_LEN = 34;

function clamp01(v) {
  return Math.max(0, Math.min(1, v));
}

/** Telemetry from the current slider values (SI internally, display in HUD units). */
export function aeroTelemetry({ speedKmh, frontWing, rearWing, isCar }) {
  const v = speedKmh / 3.6;
  const area = isCar ? 1.35 : 2.05;
  const q = 0.5 * RHO * v * v;
  const cl = 0.42 + frontWing * 0.028 + rearWing * 0.035;
  const cd = 0.3 + frontWing * 0.004 + rearWing * 0.0055 + v * 0.00012;
  const downforceN = q * area * cl;
  const dragN = q * area * cd;
  const power = isCar ? 450000 : 300000;
  const vMax = Math.pow(power / (0.5 * RHO * area * cd), 1 / 3);
  return {
    q,
    cl,
    cd,
    downforceN,
    downforceKg: downforceN / 9.81,
    dragN,
    liftDrag: cl / cd,
    topSpeedKmh: vMax * 3.6,
  };
}

export default function WindTunnel({ craft, onExit }) {
  const mountRef = useRef(null);
  const paramsRef = useRef({ speed: 160, frontWing: 8, rearWing: 10 });
  const wingsRef = useRef(null);
  const [speed, setSpeed] = useState(160);
  const [frontWing, setFrontWing] = useState(8);
  const [rearWing, setRearWing] = useState(10);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState('');

  const profile = useMemo(() => raceProfileOf(craft?.parts || []), [craft]);
  const isCar = useMemo(() => {
    if (profile) return true;
    const ids = (craft?.parts || []).map((p) => p.partId || p.id || '');
    return ids.some((id) => /f1|gt|slick|wing|turbo|monocoque|sidepod/i.test(id));
  }, [craft, profile]);
  const vehicleName = craft?.name || (isCar ? 'KSC Formula-K1' : 'Aeris 3A');

  paramsRef.current = { speed, frontWing, rearWing };

  const telemetry = aeroTelemetry({ speedKmh: speed, frontWing, rearWing, isCar });

  useEffect(() => {
    const onKey = (event) => {
      if (event.key === 'Escape') onExit?.();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onExit]);

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return undefined;

    let renderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    } catch (err) {
      setError('WebGL is unavailable in this browser.');
      return undefined;
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    renderer.setSize(mount.clientWidth || window.innerWidth, mount.clientHeight || window.innerHeight);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    mount.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x05080c);
    scene.fog = new THREE.Fog(0x05080c, 26, 52);

    const camera = new THREE.PerspectiveCamera(46, 1, 0.1, 200);
    camera.position.set(8.4, 3.9, 12.6);
    camera.lookAt(0, 1.5, 0);

    scene.add(new THREE.AmbientLight(0x93a9bd, 0.55));
    const key = new THREE.DirectionalLight(0xd8ecff, 1.5);
    key.position.set(-8, 12, 8);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.camera.left = -14;
    key.shadow.camera.right = 14;
    key.shadow.camera.top = 14;
    key.shadow.camera.bottom = -14;
    scene.add(key);
    const rim = new THREE.DirectionalLight(0x6ec1ff, 0.7);
    rim.position.set(9, 5, -10);
    scene.add(rim);

    // --- chamber shell -------------------------------------------------------
    const shell = new THREE.Mesh(
      new THREE.BoxGeometry(26, 13, TUNNEL_LEN + 6),
      new THREE.MeshStandardMaterial({ color: 0x1a2430, roughness: 0.92, metalness: 0.05, side: THREE.BackSide }),
    );
    shell.position.set(0, 6.2, 0);
    scene.add(shell);

    const floorTex = (() => {
      const c = document.createElement('canvas');
      c.width = c.height = 512;
      const ctx = c.getContext('2d');
      ctx.fillStyle = '#2a333d';
      ctx.fillRect(0, 0, 512, 512);
      ctx.strokeStyle = 'rgba(120, 140, 160, 0.35)';
      ctx.lineWidth = 2;
      for (let i = 0; i <= 512; i += 64) {
        ctx.beginPath();
        ctx.moveTo(i, 0);
        ctx.lineTo(i, 512);
        ctx.moveTo(0, i);
        ctx.lineTo(512, i);
        ctx.stroke();
      }
      ctx.strokeStyle = 'rgba(229, 184, 34, 0.85)';
      ctx.lineWidth = 10;
      ctx.beginPath();
      ctx.moveTo(150, 0);
      ctx.lineTo(150, 512);
      ctx.moveTo(362, 0);
      ctx.lineTo(362, 512);
      ctx.stroke();
      const tex = new THREE.CanvasTexture(c);
      tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
      tex.repeat.set(3, 4);
      return tex;
    })();

    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(24, TUNNEL_LEN),
      new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.78, metalness: 0.16 }),
    );
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    scene.add(floor);

    // ceiling light strips
    const stripMat = new THREE.MeshStandardMaterial({
      color: 0xf3f8ff,
      emissive: 0xdfefff,
      emissiveIntensity: 2.1,
      roughness: 0.4,
    });
    for (let i = -2; i <= 2; i += 1) {
      const strip = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.16, 5.2), stripMat);
      strip.position.set(-5.6 + i * 2.8, 11.4, 0);
      scene.add(strip);
      const strip2 = strip.clone();
      strip2.position.x = 5.6 - i * 2.8;
      scene.add(strip2);
    }

    // observation windows on the side walls
    const glassMat = new THREE.MeshStandardMaterial({
      color: 0x7fd4ff,
      emissive: 0x1b6d94,
      emissiveIntensity: 0.5,
      transparent: true,
      opacity: 0.35,
      roughness: 0.1,
      metalness: 0.2,
    });
    [-12.9, 12.9].forEach((x) => {
      const win = new THREE.Mesh(new THREE.BoxGeometry(0.12, 2.2, 8), glassMat);
      win.position.set(x, 6.6, -2);
      scene.add(win);
    });

    // --- turbine fan ---------------------------------------------------------
    const fan = new THREE.Group();
    fan.position.set(0, 4.2, -TUNNEL_LEN / 2 - 1);
    const housing = new THREE.Mesh(
      new THREE.TorusGeometry(3.5, 0.32, 18, 48),
      new THREE.MeshStandardMaterial({ color: 0x8d9aa8, roughness: 0.42, metalness: 0.85 }),
    );
    fan.add(housing);
    const hub = new THREE.Mesh(
      new THREE.CylinderGeometry(0.55, 0.55, 0.9, 24),
      new THREE.MeshStandardMaterial({ color: 0x39434f, roughness: 0.4, metalness: 0.9 }),
    );
    hub.rotation.x = Math.PI / 2;
    fan.add(hub);
    const blades = new THREE.Group();
    const bladeMat = new THREE.MeshStandardMaterial({ color: 0xb9c6d2, roughness: 0.35, metalness: 0.8 });
    for (let i = 0; i < 11; i += 1) {
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.22, 3.1, 0.62), bladeMat);
      blade.position.y = 1.75;
      blade.rotation.z = 0.34;
      const holder = new THREE.Group();
      holder.rotation.z = (i / 11) * Math.PI * 2;
      holder.add(blade);
      blades.add(holder);
    }
    fan.add(blades);
    scene.add(fan);

    // --- vehicle under test --------------------------------------------------
    const vehicle = new THREE.Group();
    const bodyMat = new THREE.MeshStandardMaterial({
      color: isCar ? 0xb01b2e : 0xd7dde4,
      roughness: 0.32,
      metalness: 0.62,
    });
    const darkMat = new THREE.MeshStandardMaterial({ color: 0x14181e, roughness: 0.55, metalness: 0.5 });
    const wingMat = new THREE.MeshStandardMaterial({ color: 0x1e2630, roughness: 0.4, metalness: 0.7 });
    const glass = new THREE.MeshStandardMaterial({
      color: 0x9fe4ff,
      emissive: 0x2b6b8a,
      emissiveIntensity: 0.6,
      roughness: 0.08,
      metalness: 0.3,
    });

    const add = (geo, mat, pos, rot) => {
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(...pos);
      if (rot) mesh.rotation.set(...rot);
      mesh.castShadow = true;
      vehicle.add(mesh);
      return mesh;
    };

    if (isCar) {
      add(new THREE.BoxGeometry(1.55, 0.42, 4.3), bodyMat, [0, 0.62, 0]);
      add(new THREE.BoxGeometry(0.92, 0.36, 1.5), bodyMat, [0, 0.92, 0.15]);
      add(new THREE.BoxGeometry(0.86, 0.3, 0.7), glass, [0, 1.1, 0.3]);
      add(new THREE.CylinderGeometry(0.24, 0.34, 0.8, 16), bodyMat, [0, 0.6, 2.5], [Math.PI / 2, 0, 0]);
      add(new THREE.BoxGeometry(1.15, 0.16, 0.5), darkMat, [0, 0.86, -1.4]);
      const rearWingMesh = add(new THREE.BoxGeometry(1.9, 0.1, 0.55), wingMat, [0, 1.42, -2.05]);
      add(new THREE.BoxGeometry(0.12, 0.42, 0.24), wingMat, [0.55, 1.2, -2.05]);
      add(new THREE.BoxGeometry(0.12, 0.42, 0.24), wingMat, [-0.55, 1.2, -2.05]);
      add(new THREE.BoxGeometry(0.5, 0.14, 1.0), darkMat, [0, 0.5, -2.3]);
      const frontWingMesh = add(new THREE.BoxGeometry(2.15, 0.09, 0.62), wingMat, [0, 0.3, 2.5]);
      wingsRef.current = { front: frontWingMesh, rear: rearWingMesh };
      [[0.9, 1.4], [-0.9, 1.4], [0.95, -1.6], [-0.95, -1.6]].forEach(([x, z]) => {
        const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.46, 0.4, 20), darkMat);
        wheel.rotation.z = Math.PI / 2;
        wheel.position.set(x, 0.46, z);
        wheel.castShadow = true;
        vehicle.add(wheel);
      });
    } else {
      add(new THREE.CylinderGeometry(0.42, 0.34, 5.2, 20), bodyMat, [0, 1.2, 0], [Math.PI / 2, 0, 0]);
      add(new THREE.CylinderGeometry(0.3, 0.42, 0.8, 16), darkMat, [0, 1.2, -2.9], [Math.PI / 2, 0, 0]);
      add(new THREE.SphereGeometry(0.36, 18, 14), glass, [0, 1.45, 1.35]);
      add(new THREE.BoxGeometry(4.6, 0.1, 1.35), bodyMat, [0, 1.15, 0.15]);
      add(new THREE.BoxGeometry(2.1, 0.09, 0.7), bodyMat, [0, 1.12, -2.1]);
      add(new THREE.BoxGeometry(0.09, 0.85, 0.62), bodyMat, [0, 1.6, -2.5]);
      const frontWingMesh = add(new THREE.BoxGeometry(1.5, 0.09, 0.5), wingMat, [0, 0.75, 2.4]);
      const rearWingMesh = add(new THREE.BoxGeometry(1.7, 0.09, 0.45), wingMat, [0, 1.85, -2.6]);
      wingsRef.current = { front: frontWingMesh, rear: rearWingMesh };
      [[0.75, 0.9], [-0.75, 0.9], [0.75, -1.2], [-0.75, -1.2]].forEach(([x, z]) => {
        const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.22, 16), darkMat);
        wheel.rotation.z = Math.PI / 2;
        wheel.position.set(x, 0.32, z);
        vehicle.add(wheel);
      });
    }
    vehicle.position.y = 0.02;
    scene.add(vehicle);

    const mounts = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.5, 0.3), darkMat);
    mounts.position.set(0, 0.24, 0);
    scene.add(mounts);

    // --- streamlines ---------------------------------------------------------
    const positions = new Float32Array(STREAMS * SEGS * 2 * 3);
    const colors = new Float32Array(STREAMS * SEGS * 2 * 3);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    const streamMat = new THREE.LineBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const streams = new THREE.LineSegments(geo, streamMat);
    streams.frustumCulled = false;
    scene.add(streams);

    const lanes = Array.from({ length: STREAMS }, (_, i) => {
      const ring = i % 13;
      const tier = Math.floor(i / 13);
      const angle = (ring / 13) * Math.PI * 2;
      return {
        x: Math.cos(angle) * (1.1 + tier * 0.42),
        y: 0.35 + Math.abs(Math.sin(angle)) * 1.9 + tier * 0.42,
        phase: (i * 1.7) % TUNNEL_LEN,
        speedJitter: 0.82 + ((i * 37) % 23) / 60,
      };
    });

    const cold = new THREE.Color(0x4fa3ff);
    const hot = new THREE.Color(0xff5a4a);
    const tmp = new THREE.Color();

    const resize = () => {
      const w = mount.clientWidth || window.innerWidth;
      const h = mount.clientHeight || window.innerHeight;
      renderer.setSize(w, h);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    };
    resize();
    window.addEventListener('resize', resize);

    let raf = 0;
    let last = performance.now();
    let flowTime = 0;

    const animate = (now) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const p = paramsRef.current;
      const flow = p.speed / 350;
      flowTime += dt * (0.6 + flow * 2.4);

      blades.rotation.z += dt * (0.4 + flow * 7.5);

      if (wingsRef.current) {
        const frontAngle = (p.frontWing / 20) * 0.42;
        const rearAngle = (p.rearWing / 20) * 0.5;
        wingsRef.current.front.rotation.x = -frontAngle;
        wingsRef.current.rear.rotation.x = rearAngle;
      }

      const turbulence = clamp01(0.16 + flow * 0.5 + (p.frontWing + p.rearWing) / 90);

      for (let s = 0; s < STREAMS; s += 1) {
        const lane = lanes[s];
        const base = s * SEGS * 2 * 3;
        const travel = ((flowTime * lane.speedJitter * (0.5 + flow * 2)) % TUNNEL_LEN) - TUNNEL_LEN / 2;
        for (let seg = 0; seg < SEGS; seg += 1) {
          const zA = travel - seg * 1.55;
          const zB = travel - (seg + 1) * 1.55;
          const defl = (z) => {
            const near = Math.exp(-(z * z) / 5.5);
            const body = Math.abs(lane.x) < 1.5 ? 1 : 0.35;
            return near * body * (0.35 + turbulence * 1.15);
          };
          const i0 = base + seg * 6;
          positions[i0] = lane.x;
          positions[i0 + 1] = lane.y + defl(zA);
          positions[i0 + 2] = zA;
          positions[i0 + 3] = lane.x;
          positions[i0 + 4] = lane.y + defl(zB);
          positions[i0 + 5] = zB;

          const local = turbulence * (0.55 + 0.45 * Math.exp(-(zA * zA) / 6));
          tmp.copy(cold).lerp(hot, clamp01(local));
          colors[i0] = tmp.r;
          colors[i0 + 1] = tmp.g;
          colors[i0 + 2] = tmp.b;
          colors[i0 + 3] = tmp.r;
          colors[i0 + 4] = tmp.g;
          colors[i0 + 5] = tmp.b;
        }
      }
      geo.attributes.position.needsUpdate = true;
      geo.attributes.color.needsUpdate = true;

      renderer.render(scene, camera);
      raf = requestAnimationFrame(animate);
    };
    raf = requestAnimationFrame(animate);
    setReady(true);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', resize);
      geo.dispose();
      streamMat.dispose();
      floorTex.dispose();
      scene.traverse((obj) => {
        if (obj.geometry) obj.geometry.dispose();
        if (obj.material) {
          const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
          mats.forEach((m) => m.dispose && m.dispose());
        }
      });
      renderer.dispose();
      if (renderer.domElement.parentNode === mount) mount.removeChild(renderer.domElement);
      wingsRef.current = null;
    };
  }, [isCar]);

  return (
    <div className="wt-root">
      <div className="wt-scene" ref={mountRef} aria-label="Wind tunnel test chamber" />

      <header className="wt-top">
        <button type="button" className="wt-btn" onClick={() => onExit?.()}>
          ← KSC
        </button>
        <div className="rc-title">
          <strong>WIND TUNNEL · {vehicleName}</strong>
          <span>R&amp;D AERODYNAMICS CHAMBER · {isCar ? 'GROUND VEHICLE' : 'SPACEPLANE'} MODEL</span>
        </div>
      </header>

      <aside className="wt-panel" aria-label="Wind tunnel controls and telemetry">
        <h3>AIRFLOW &amp; TRIM</h3>

        <div className="wt-field">
          <label htmlFor="wt-speed">
            AIRFLOW <b>{speed} km/h</b>
          </label>
          <input
            id="wt-speed"
            type="range"
            min="0"
            max="350"
            step="5"
            value={speed}
            onChange={(e) => setSpeed(Number(e.target.value))}
          />
        </div>

        <div className="wt-field">
          <label htmlFor="wt-front">
            FRONT WING <b>{frontWing}°</b>
          </label>
          <input
            id="wt-front"
            type="range"
            min="0"
            max="20"
            step="1"
            value={frontWing}
            onChange={(e) => setFrontWing(Number(e.target.value))}
          />
        </div>

        <div className="wt-field">
          <label htmlFor="wt-rear">
            REAR WING {isCar ? '/ DRS' : ''} <b>{rearWing}°</b>
          </label>
          <input
            id="wt-rear"
            type="range"
            min="0"
            max="20"
            step="1"
            value={rearWing}
            onChange={(e) => setRearWing(Number(e.target.value))}
          />
        </div>

        <div className="wt-readouts">
          <div className="wt-readout">
            <span>DOWNFORCE</span>
            <strong>{Math.round(telemetry.downforceKg)} kg</strong>
            <em>{Math.round(telemetry.downforceN).toLocaleString()} N</em>
          </div>
          <div className="wt-readout">
            <span>DRAG COEFF.</span>
            <strong>C&#8203;d {telemetry.cd.toFixed(3)}</strong>
            <em>{Math.round(telemetry.dragN).toLocaleString()} N drag</em>
          </div>
          <div className="wt-readout">
            <span>LIFT / DRAG</span>
            <strong>{telemetry.liftDrag.toFixed(2)}</strong>
            <em>C&#8203;l {telemetry.cl.toFixed(2)}</em>
          </div>
          <div className="wt-readout">
            <span>TOP-SPEED BALANCE</span>
            <strong>{Math.round(telemetry.topSpeedKmh)} km/h</strong>
            <em>drag-limited</em>
          </div>
        </div>

        <p className="wt-note">
          Blue streamlines are laminar; red marks separated, high-drag airflow over the wings. More wing angle adds
          downforce and drag together — watch L/D before you set the car up for the circuit.
        </p>
      </aside>

      <div className="wt-foot">
        DRAG THE SLIDERS TO TRIM THE AERO · STREAMLINES COLOUR-CODE PRESSURE · ESC RETURNS TO KSC
      </div>

      {!ready && !error ? <div className="rc-paused">SPOOLING TURBINE…</div> : null}
      {error ? <div className="rc-error">{error}</div> : null}
    </div>
  );
}
