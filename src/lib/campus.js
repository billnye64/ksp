import * as THREE from 'three';
import { animateKerbal, createKerbal } from './kerbal.js';
import { BUILDINGS, CORE_GROUND } from '../data/buildings.js';

/**
 * Ambient ground crew walking around the Kerbal Space Center campus.
 * Each Kerbal loops a waypoint route with idle waves, and scatters away from
 * the Launchpad when a rocket ignites.
 */

const SUIT_ROTATION = ['orange', 'blue', 'eva', 'orange', 'blue', 'eva', 'orange', 'blue', 'eva', 'orange'];

const anchor = (id, fallback = [0, 0]) => {
  const building = BUILDINGS.find((entry) => entry.id === id);
  if (!building) return new THREE.Vector3(fallback[0], CORE_GROUND, fallback[1]);
  return new THREE.Vector3(building.position[0], CORE_GROUND, building.position[1]);
};

const offset = (base, dx, dz) => new THREE.Vector3(base.x + dx, base.y, base.z + dz);

/** Named walking loops used by the ambient crew. */
function buildRoutes() {
  const vab = anchor('vab', [-90, -70]);
  const sph = anchor('sph', [-20, 60]);
  const pad = anchor('pad', [130, -40]);
  const runway = anchor('runway', [120, 90]);
  const astro = anchor('astronaut', [10, -140]);
  const rnd = anchor('rnd', [-150, 30]);
  const tracking = anchor('tracking', [60, -170]);
  const flag = anchor('flag', [-40, -30]);

  return [
    // VAB apron -> Crawlerway -> Launchpad
    [offset(vab, 34, 10), offset(vab, 52, 6), offset(pad, -30, 4), offset(pad, -20, 22), offset(vab, 40, 18)],
    // Crawlerway return leg
    [offset(pad, -34, -16), offset(pad, -60, -12), offset(vab, 30, -14), offset(vab, 44, -6)],
    // Astronaut Complex plaza loop
    [offset(astro, -22, 14), offset(astro, 0, 26), offset(astro, 24, 12), offset(astro, 8, -6), offset(astro, -18, -2)],
    // R&D courtyard
    [offset(rnd, 18, -14), offset(rnd, 40, 6), offset(rnd, 16, 22), offset(rnd, -8, 6)],
    // Tracking station dishes
    [offset(tracking, -20, -10), offset(tracking, 16, -18), offset(tracking, 24, 12), offset(tracking, -12, 18)],
    // SPH doors <-> runway taxiway
    [offset(sph, 30, 6), offset(runway, -40, -20), offset(runway, -10, 8), offset(sph, 26, -12)],
    // Flag plaza to VAB
    [offset(flag, 12, 8), offset(vab, -28, 24), offset(vab, -18, 40), offset(flag, -14, 12)],
    // Pad perimeter safety walk
    [offset(pad, 26, -26), offset(pad, 40, 0), offset(pad, 22, 26), offset(pad, 6, 0)],
    // Runway overrun inspection
    [offset(runway, 30, -24), offset(runway, 60, -6), offset(runway, 26, 18)],
    // Administration <-> Mission Control (falls back to VAB apron)
    [offset(vab, -20, -30), offset(vab, 6, -44), offset(vab, 24, -30)],
  ];
}

/**
 * @returns {{update:Function, scatter:Function, pick:Function, kerbals:Array,
 *            inspectTargets:Function, nearest:Function, dispose:Function}}
 */
export function createCampusCrew({ scene, count = 10 }) {
  const routes = buildRoutes();
  const kerbals = [];
  const pickables = [];

  for (let i = 0; i < count; i += 1) {
    const route = routes[i % routes.length];
    const suit = SUIT_ROTATION[i % SUIT_ROTATION.length];
    const mesh = createKerbal({ suit, name: `Crew ${i + 1}` });
    mesh.scale.setScalar(1.15);
    mesh.traverse((child) => {
      if (child.isMesh) {
        child.castShadow = true;
        child.userData.crewIndex = i;
        pickables.push(child);
      }
    });
    const start = route[0].clone().add(new THREE.Vector3((i % 3) - 1, 0, ((i + 1) % 3) - 1));
    mesh.position.copy(start);
    scene.add(mesh);

    kerbals.push({
      index: i,
      mesh,
      route,
      waypoint: 1 % route.length,
      speed: 1.9 + ((i * 7) % 9) * 0.16,
      idleTimer: 1.4 + (i % 5) * 0.9,
      waveTimer: 0,
      walkSpeed: 0,
      fleeTimer: 0,
      fleeDir: new THREE.Vector3(),
    });
  }

  const update = (dt) => {
    kerbals.forEach((kerbal, i) => {
      const { mesh } = kerbal;
      kerbal.waveTimer = Math.max(0, kerbal.waveTimer - dt);

      if (kerbal.fleeTimer > 0) {
        kerbal.fleeTimer -= dt;
        const step = 7.4 * dt;
        mesh.position.addScaledVector(kerbal.fleeDir, step);
        mesh.position.y = CORE_GROUND;
        mesh.rotation.y = Math.atan2(kerbal.fleeDir.x, kerbal.fleeDir.z);
        kerbal.walkSpeed = 7.4;
        animateKerbal(mesh, dt, 7.4, false, 0);
        return;
      }

      if (kerbal.idleTimer > 0) {
        kerbal.idleTimer -= dt;
        kerbal.walkSpeed = 0;
        // Idle Kerbals occasionally wave at each other.
        if (kerbal.idleTimer < 0.6 && Math.random() < dt * 1.6) kerbal.waveTimer = 1.6;
        animateKerbal(mesh, dt, 0, kerbal.waveTimer > 0, i * 1.7);
        return;
      }

      const target = kerbal.route[kerbal.waypoint];
      const toTarget = new THREE.Vector3(target.x - mesh.position.x, 0, target.z - mesh.position.z);
      const distance = toTarget.length();
      if (distance < 2.4) {
        kerbal.waypoint = (kerbal.waypoint + 1) % kerbal.route.length;
        if (Math.random() < 0.45) kerbal.idleTimer = 1.8 + Math.random() * 2.6;
        kerbal.walkSpeed = 0;
        animateKerbal(mesh, dt, 0, false, i);
        return;
      }
      toTarget.normalize();
      mesh.position.addScaledVector(toTarget, kerbal.speed * dt);
      mesh.position.y = CORE_GROUND;
      mesh.rotation.y = Math.atan2(toTarget.x, toTarget.z);
      kerbal.walkSpeed = kerbal.speed;
      animateKerbal(mesh, dt, kerbal.speed, kerbal.waveTimer > 0, 0);
    });
  };

  /** Send everyone running away from an ignition point. */
  const scatter = (origin) => {
    const source = origin
      ? new THREE.Vector3(origin.x, CORE_GROUND, origin.z)
      : anchor('pad', [130, -40]);
    kerbals.forEach((kerbal) => {
      const away = new THREE.Vector3().subVectors(kerbal.mesh.position, source);
      away.y = 0;
      if (away.lengthSq() < 0.01) away.set(1, 0, 1);
      kerbal.fleeDir.copy(away.normalize());
      kerbal.fleeTimer = 2.6;
      kerbal.idleTimer = 0;
      kerbal.waveTimer = 0;
    });
  };

  const ray = new THREE.Raycaster();
  const pick = (ndc) => {
    ray.setFromCamera(ndc, arguments[1]);
    const hits = ray.intersectObjects(pickables, false);
    if (!hits.length) return null;
    const index = hits[0].object.userData.crewIndex;
    return kerbals.find((entry) => entry.index === index) || null;
  };

  /** Kerbals within `radius` metres of a position (for waving/inspecting). */
  const nearest = (position, radius = 9) =>
    kerbals.filter((kerbal) => kerbal.mesh.position.distanceTo(position) <= radius);

  const inspectTargets = () => kerbals.map((kerbal) => ({
    id: `crew-${kerbal.index}`,
    name: `Ground Crew ${kerbal.index + 1}`,
    position: kerbal.mesh.position.clone(),
    kind: 'kerbal',
    detail: 'KSC ground crew · yellow hardhat',
  }));

  const dispose = () => {
    kerbals.forEach((kerbal) => {
      scene.remove(kerbal.mesh);
      kerbal.mesh.traverse((child) => {
        if (child.isMesh) {
          child.geometry?.dispose?.();
          if (Array.isArray(child.material)) child.material.forEach((m) => m.dispose?.());
          else child.material?.dispose?.();
        }
      });
    });
    kerbals.length = 0;
    pickables.length = 0;
  };

  return { update, scatter, pick, kerbals, nearest, inspectTargets, dispose };
}
