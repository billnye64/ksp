import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { OrbitCamera, applySceneAnisotropy, createRenderer, disposeScene, resizeToDisplay } from '../lib/threeSetup.js';
import { buildCraftObject, createParachute, createPlume } from '../lib/threeParts.js';
import { buildCampusWorld } from './KSCScene.jsx';
import { createWalker } from '../lib/kerbal.js';
import { LAUNCH_SITES, launchSiteFor } from '../data/buildings.js';
import { plasmaColor } from '../lib/reentry.js';
import { isModEnabled } from '../lib/mods.js';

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

export default function FlightScene({
  craft,
  state,
  view = 'chase',
  launchSite,
  eva = false,
  onExitEva,
  crewName,
  thermal = null,
}) {
  const canvasRef = useRef(null);
  const containerRef = useRef(null);
  const stateRef = useRef(state);
  const thermalRef = useRef(thermal);

  useEffect(() => {
    stateRef.current = state;
  }, [state]);

  useEffect(() => {
    thermalRef.current = thermal;
  }, [thermal]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return undefined;

    // VAB builds launch from the pad, SPH builds from the west end of the runway.
    const site = (launchSite && LAUNCH_SITES[launchSite]) || launchSiteFor(craft);
    const isPlane = site.id === 'runway' || craft?.type === 'plane';

    const renderer = createRenderer(canvas);
    renderer.shadowMap.enabled = true;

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
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.camera.near = 1;
    sun.shadow.camera.far = 520;
    sun.shadow.camera.left = -70;
    sun.shadow.camera.right = 70;
    sun.shadow.camera.top = 90;
    sun.shadow.camera.bottom = -70;
    sun.shadow.bias = -0.0007;
    scene.add(sun);
    const bounce = new THREE.DirectionalLight('#9fe08a', 0.35);
    bounce.position.set(-120, 30, -90);
    scene.add(bounce);

    /* The full daylight Kerbal Space Center peninsula, shifted so the active
       launch site sits at the world origin directly under the vessel. */
    const world = buildCampusWorld();
    world.position.set(-site.position[0], -site.position[1], -site.position[2]);
    scene.add(world);
    applySceneAnisotropy(world, renderer);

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
    model.traverse((child) => {
      if (child.isMesh) child.castShadow = true;
    });
    scene.add(vessel);

    const plumes = [];
    (model.userData.layout || []).forEach((entry) => {
      if (!entry.def || !entry.def.thrust) return;
      const plume = createPlume();
      const len = entry.length || entry.height || 2;
      if (isPlane) {
        plume.position.set(entry.x + len / 2, entry.y + 0.1, entry.z || 0);
        plume.rotation.z = Math.PI / 2;
      } else {
        plume.position.set(entry.x, entry.y - len / 2, entry.z || 0);
      }
      plume.visible = false;
      model.add(plume);
      plumes.push({ mesh: plume, stage: entry.stage ?? 0 });
    });

    const chute = createParachute();
    chute.position.set(0, height + 2.5, 0);
    chute.visible = false;
    vessel.add(chute);

    /* ------------------------------- separated stages (debris) --------------- */
    const debrisGroup = new THREE.Group();
    scene.add(debrisGroup);
    const debrisPool = new Map();
    const debrisGeometry = new THREE.CylinderGeometry(0.6, 0.5, 1.8, 12);
    const syncDebris = (s, now) => {
      const pieces = Array.isArray(s.debris) ? s.debris : [];
      const live = new Set();
      pieces.forEach((piece) => {
        live.add(piece.id);
        let entry = debrisPool.get(piece.id);
        if (!entry) {
          const mesh = new THREE.Mesh(
            debrisGeometry,
            new THREE.MeshStandardMaterial({
              color: '#c3cbd4',
              metalness: 0.6,
              roughness: 0.42,
              transparent: true,
              opacity: 1,
            }),
          );
          mesh.castShadow = true;
          debrisGroup.add(mesh);
          entry = { mesh, born: now };
          debrisPool.set(piece.id, entry);
        }
        // Detached boosters stay where they separated and tumble under gravity.
        entry.mesh.visible = (piece.opacity ?? 1) > 0.02;
        entry.mesh.material.opacity = piece.opacity ?? 1;
        entry.mesh.position.set(
          (piece.downrange || 0) - (s.downrange || 0),
          (piece.altitude || 0) - (s.altitude || 0),
          piece.radial || 0,
        );
        const age = (now - entry.born) / 1000;
        entry.mesh.rotation.set(age * 0.85, age * 0.55, age * 1.25);
        const size = Math.max(0.35, Math.min(1.5, Math.sqrt(piece.mass || 1) * 0.5));
        entry.mesh.scale.setScalar(size);
      });
      debrisPool.forEach((entry, id) => {
        if (live.has(id)) return;
        debrisGroup.remove(entry.mesh);
        entry.mesh.material.dispose();
        debrisPool.delete(id);
      });
    };

    /* ---------------------------------------- Firefly / Deadly Reentry plasma */
    const plasmaGroup = new THREE.Group();
    const plasmaShell = new THREE.Mesh(
      new THREE.SphereGeometry(1, 20, 14),
      new THREE.MeshBasicMaterial({
        color: new THREE.Color('#7c6cff'),
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        side: THREE.BackSide,
        depthWrite: false,
      }),
    );
    plasmaShell.scale.setScalar(Math.max(span, height) * 0.85);
    plasmaShell.position.y = height * 0.5;
    plasmaGroup.add(plasmaShell);

    const plasmaTrail = [];
    for (let i = 0; i < 44; i += 1) {
      const spark = new THREE.Mesh(
        new THREE.SphereGeometry(0.28 + Math.random() * 0.55, 5, 4),
        new THREE.MeshBasicMaterial({
          color: new THREE.Color('#ffb347'),
          transparent: true,
          opacity: 0,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        }),
      );
      spark.userData.seed = Math.random();
      spark.userData.speed = 0.6 + Math.random() * 1.6;
      plasmaGroup.add(spark);
      plasmaTrail.push(spark);
    }
    vessel.add(plasmaGroup);

    // Waterfall: an extra additive glow sleeve around every engine plume.
    const waterfall = isModEnabled('waterfall');
    if (waterfall) {
      plumes.forEach(({ mesh }) => {
        const glow = new THREE.Mesh(
          new THREE.CylinderGeometry(0.85, 1.35, 3.4, 10, 1, true),
          new THREE.MeshBasicMaterial({
            color: new THREE.Color('#8fd4ff'),
            transparent: true,
            opacity: 0.34,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
            side: THREE.DoubleSide,
          }),
        );
        glow.position.y = -1.9;
        mesh.add(glow);
      });
    }

    // EVA: a controllable Kerbal walks the pad next to the vessel.
    let walker = null;
    if (eva) {
      walker = createWalker({
        scene,
        camera,
        domElement: canvas,
        spawn: new THREE.Vector3(isPlane ? 9 : 7, 0, 7),
        groundHeight: 0,
        bounds: 70,
        suit: 'eva',
        name: crewName || 'Jebediah Kerman',
        onBoard: () => onExitEva?.(),
      });
      walker.enable();
      walker.kerbal.visible = true;
    }

    orbit.target.set(0, height * 0.5, 0);
    orbit.distance = Math.max(isPlane ? 24 : 18, height * 1.9, span * 1.7);

    /* FreeIVA: sit the camera inside the command pod looking out the window. */
    const interior = view === 'iva';
    if (interior) {
      model.visible = false;
      orbit.target.set(0, height * 0.72, 0);
      orbit.distance = 5.2;
      orbit.phi = 1.36;
    }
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

      const heat = thermalRef.current;
      const plasma = heat?.plasma || 0;
      plasmaGroup.visible = plasma > 0.02;
      if (plasmaGroup.visible) {
        const tint = plasmaColor(plasma);
        plasmaShell.material.color.set(tint);
        plasmaShell.material.opacity = Math.min(0.72, plasma * 0.62) * (0.85 + Math.sin(now * 0.012) * 0.15);
        plasmaShell.scale.setScalar(Math.max(span, height) * (0.8 + plasma * 0.35));
        plasmaTrail.forEach((spark) => {
          const phase = (now * 0.0012 * spark.userData.speed + spark.userData.seed) % 1;
          spark.position.set(
            (spark.userData.seed - 0.5) * span * 1.1,
            -phase * height * 1.9,
            (Math.sin(spark.userData.seed * 9.1) * 0.5) * span * 0.7,
          );
          spark.material.color.set(tint);
          spark.material.opacity = plasma * 0.75 * (1 - phase);
          spark.scale.setScalar(0.7 + (1 - phase) * 0.9);
        });
      }
      if (chute.visible) {
        const agl = Math.max(0, Number(s.altitude ?? 0));
        // reefing: 0.05 on deployment high up, fully open as altitude drops
        const reef = THREE.MathUtils.clamp((4500 - agl) / 3000, 0.05, 1);
        chute.scale.setScalar(reef * (1 + Math.sin(now * 0.004) * 0.03));
        // keep the canopy dome pointing skyward whatever the vessel attitude
        const invQuat = vessel.getWorldQuaternion(new THREE.Quaternion()).invert();
        const localUp = new THREE.Vector3(0, 1, 0).applyQuaternion(invQuat).normalize();
        chute.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), localUp);
        chute.rotateZ(Math.sin(now * 0.0016) * 0.09);
        chute.rotateX(Math.cos(now * 0.0013) * 0.06);
      }

      orbit.target.y = height * 0.5 + altitude * 0;
      syncDebris(s, now);
      if (walker) {
        // the Kerbal rides the ground as the vessel climbs away
        walker.state.groundHeight = -altitude;
        walker.update(dt);
      } else {
        orbit.update?.(dt);
        orbit.apply();
      }
      renderer.render(scene, camera);
    };
    raf = requestAnimationFrame(tick);

    return () => {
      disposed = true;
      cancelAnimationFrame(raf);
      observer.disconnect();
      if (walker) walker.dispose();
      disposeScene(scene, renderer);
    };
  }, [craft, view, launchSite, eva]);

  return (
    <div className="flight-scene" ref={containerRef}>
      <canvas ref={canvasRef} />
      {view === 'iva' && (
        <div className="iva-frame" aria-label="FreeIVA interior view">
          <span className="iva-window" />
          <div className="iva-meta">
            <strong>FREEIVA · CABIN VIEW</strong>
            <span>{crewName || 'Jebediah Kerman'} at the forward window</span>
          </div>
          <div className="iva-dash">
            <i />
            <i />
            <i />
          </div>
        </div>
      )}
    </div>
  );
}
