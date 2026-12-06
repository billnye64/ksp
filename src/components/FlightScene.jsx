import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { OrbitCamera, createRenderer, disposeScene, resizeToDisplay } from '../lib/threeSetup.js';
import { buildCraftObject, createParachute, createPlume } from '../lib/threeParts.js';
import { buildCampusWorld } from './KSCScene.jsx';
import { createWalker } from '../lib/kerbal.js';
import { LAUNCH_SITES, launchSiteFor } from '../data/buildings.js';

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

export default function FlightScene({ craft, state, view = 'chase', launchSite, eva = false, onExitEva, crewName }) {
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

    // VAB builds launch from the pad, SPH builds from the west end of the runway.
    const site = (launchSite && LAUNCH_SITES[launchSite]) || launchSiteFor(craft);
    const isPlane = site.id === 'runway' || craft?.type === 'plane';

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
    </div>
  );
}
