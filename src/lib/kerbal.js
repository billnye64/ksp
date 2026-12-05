import * as THREE from 'three';

/**
 * Shared Kerbal character model + third-person walk controller.
 * Used by the VAB/SPH hangar and by the outdoor Space Center campus.
 */

const SUITS = {
  eva: { body: '#e9eef1', trim: '#c8d2d8', helmet: '#f2f6f8', visor: '#2a3f4a', hardhat: null },
  orange: { body: '#d9702c', trim: '#a5521c', helmet: '#d9702c', visor: '#243038', hardhat: '#e8b81f' },
  blue: { body: '#2f5f8f', trim: '#22456a', helmet: '#2f5f8f', visor: '#22323c', hardhat: '#e8b81f' },
  engineer: { body: '#d9702c', trim: '#a5521c', helmet: '#d9702c', visor: '#243038', hardhat: '#f0c31d' },
};

const mat = (color, opts = {}) =>
  new THREE.MeshStandardMaterial({
    color,
    metalness: opts.metalness ?? 0.2,
    roughness: opts.roughness ?? 0.65,
    emissive: opts.emissive ? new THREE.Color(opts.emissive) : new THREE.Color('#000000'),
    emissiveIntensity: opts.emissiveIntensity ?? 0,
  });

/** Builds a Kerbal ~1.7 units tall standing on y = 0. */
export function createKerbal(options = {}) {
  const suit = SUITS[options.suit] || SUITS.eva;
  const group = new THREE.Group();
  const bodyMat = mat(suit.body);
  const trimMat = mat(suit.trim);
  const skin = mat('#c9b18c', { roughness: 0.8 });

  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.3, 0.34, 6, 12), bodyMat);
  torso.position.y = 0.98;
  torso.scale.z = 0.82;
  group.add(torso);

  const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.31, 0.31, 0.12, 12), trimMat);
  belt.position.y = 0.78;
  group.add(belt);

  // backpack / life support
  const pack = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.42, 0.2), mat('#9aa5aa'));
  pack.position.set(0, 1.0, -0.26);
  group.add(pack);

  const head = new THREE.Group();
  head.position.y = 1.42;
  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.23, 14, 12), skin);
  skull.scale.set(1, 1.05, 0.95);
  head.add(skull);
  const helmet = new THREE.Mesh(
    new THREE.SphereGeometry(0.27, 16, 14, 0, Math.PI * 2, 0, Math.PI * 0.72),
    new THREE.MeshStandardMaterial({
      color: suit.helmet,
      metalness: 0.15,
      roughness: 0.35,
      transparent: true,
      opacity: suit.visor === '#243038' ? 0.95 : 0.5,
    }),
  );
  helmet.position.y = 0.02;
  head.add(helmet);
  const visor = new THREE.Mesh(
    new THREE.SphereGeometry(0.2, 14, 10, -0.7, 1.4, 0.9, 0.8),
    mat(suit.visor, { metalness: 0.5, roughness: 0.15, emissive: '#3a6b80', emissiveIntensity: 0.25 }),
  );
  visor.position.set(0, 0.03, 0.06);
  head.add(visor);
  if (suit.hardhat) {
    const hat = new THREE.Mesh(
      new THREE.SphereGeometry(0.3, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.5),
      mat(suit.hardhat, { roughness: 0.45 }),
    );
    hat.position.y = 0.1;
    head.add(hat);
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.33, 0.33, 0.03, 16), mat(suit.hardhat));
    brim.position.y = 0.1;
    head.add(brim);
  }
  group.add(head);

  const limb = (x, y, len, radius, m) => {
    const pivot = new THREE.Group();
    pivot.position.set(x, y, 0);
    const seg = new THREE.Mesh(new THREE.CapsuleGeometry(radius, len, 5, 10), m);
    seg.position.y = -len / 2 - radius * 0.4;
    pivot.add(seg);
    return pivot;
  };

  const armL = limb(-0.34, 1.16, 0.3, 0.085, bodyMat);
  const armR = limb(0.34, 1.16, 0.3, 0.085, bodyMat);
  const legL = limb(-0.14, 0.78, 0.36, 0.1, trimMat);
  const legR = limb(0.14, 0.78, 0.36, 0.1, trimMat);
  group.add(armL, armR, legL, legR);

  const bootL = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.1, 0.26), mat('#3d474c'));
  bootL.position.set(0, -0.44, 0.04);
  legL.add(bootL);
  const bootR = bootL.clone();
  legR.add(bootR);

  group.userData.parts = { head, armL, armR, legL, legR, torso };
  group.userData.walkPhase = Math.random() * Math.PI * 2;
  group.userData.name = options.name || 'Kerbal';
  group.userData.suit = options.suit || 'eva';
  return group;
}

/** Animates a walk cycle; speed in units/second, waving plays on top. */
export function animateKerbal(kerbal, dt, speed = 0, waving = false, idleT = 0) {
  const parts = kerbal.userData.parts;
  if (!parts) return;
  const moving = speed > 0.05;
  kerbal.userData.walkPhase += dt * (moving ? Math.min(11, 4 + speed * 1.6) : 1.2);
  const phase = kerbal.userData.walkPhase;
  const amp = moving ? Math.min(0.85, 0.35 + speed * 0.09) : 0.06;
  parts.legL.rotation.x = Math.sin(phase) * amp;
  parts.legR.rotation.x = -Math.sin(phase) * amp;
  parts.armL.rotation.x = -Math.sin(phase) * amp * 0.8;
  parts.armR.rotation.x = Math.sin(phase) * amp * 0.8;
  if (waving) {
    parts.armR.rotation.z = -2.1 + Math.sin(idleT * 7) * 0.35;
    parts.armR.rotation.x = 0;
  } else {
    parts.armR.rotation.z = Math.sin(idleT * 1.3) * 0.05;
  }
  parts.torso.position.y = 0.98 + (moving ? Math.abs(Math.sin(phase * 2)) * 0.03 : Math.sin(idleT * 1.6) * 0.012);
  parts.head.rotation.y = waving ? Math.sin(idleT * 2) * 0.3 : 0;
}

export const KEY_HELP = [
  ['WASD', 'Walk'],
  ['Shift', 'Sprint'],
  ['Space', 'Jump'],
  ['G', 'Wave'],
  ['E', 'Inspect'],
  ['B', 'Board'],
  ['F', 'Lift'],
  ['Scroll', 'Zoom'],
  ['Esc', 'Exit walk'],
];

/**
 * Third-person walker. Reads keyboard state from the window while enabled,
 * keeps the Kerbal on a flat plane at y = groundHeight, and drives the camera.
 */
export function createWalker({ scene, camera, spawn = new THREE.Vector3(0, 0, 6), groundHeight = 0, bounds = 40 }) {
  const kerbal = createKerbal({ suit: 'engineer', name: 'Gene Kerman' });
  kerbal.visible = false;
  scene.add(kerbal);

  const state = {
    enabled: false,
    pos: spawn.clone(),
    yaw: Math.PI,
    vy: 0,
    speed: 0,
    jumping: false,
    waveTimer: 0,
    zoom: 5.2,
    groundHeight,
    bounds,
  };

  const keys = new Set();
  const onKeyDown = (event) => {
    if (!state.enabled) return;
    const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
    keys.add(key);
    if ([' ', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(event.key)) event.preventDefault();
  };
  const onKeyUp = (event) => {
    const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
    keys.delete(key);
  };
  const onBlur = () => keys.clear();
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', onBlur);

  const enable = (position) => {
    state.enabled = true;
    if (position) state.pos.copy(position);
    kerbal.visible = true;
    kerbal.position.copy(state.pos);
  };
  const disable = () => {
    state.enabled = false;
    keys.clear();
    kerbal.visible = false;
    state.speed = 0;
  };

  const update = (dt) => {
    if (!state.enabled) return;
    const forward = (keys.has('w') || keys.has('ArrowUp') ? 1 : 0) - (keys.has('s') || keys.has('ArrowDown') ? 1 : 0);
    const strafe = (keys.has('d') || keys.has('ArrowRight') ? 1 : 0) - (keys.has('a') || keys.has('ArrowLeft') ? 1 : 0);
    const sprint = keys.has('Shift');
    const targetSpeed = sprint ? 9.5 : 4.2;
    const dir = new THREE.Vector3(strafe, 0, -forward);
    if (dir.lengthSq() > 0) {
      dir.normalize().applyAxisAngle(new THREE.Vector3(0, 1, 0), state.yaw);
      state.pos.addScaledVector(dir, targetSpeed * dt);
      state.speed = targetSpeed;
      const wanted = Math.atan2(dir.x, dir.z);
      let delta = wanted - state.yaw;
      while (delta > Math.PI) delta -= Math.PI * 2;
      while (delta < -Math.PI) delta += Math.PI * 2;
      state.yaw += delta * Math.min(1, dt * 9);
    } else {
      state.speed = 0;
    }

    const limit = state.bounds;
    state.pos.x = THREE.MathUtils.clamp(state.pos.x, -limit, limit);
    state.pos.z = THREE.MathUtils.clamp(state.pos.z, -limit, limit);

    if (keys.has(' ') && !state.jumping) {
      state.vy = 5.4;
      state.jumping = true;
    }
    state.vy -= 15 * dt;
    state.pos.y += state.vy * dt;
    if (state.pos.y <= state.groundHeight) {
      state.pos.y = state.groundHeight;
      state.vy = 0;
      state.jumping = false;
    }

    if (state.waveTimer > 0) state.waveTimer = Math.max(0, state.waveTimer - dt);

    kerbal.position.copy(state.pos);
    kerbal.rotation.y = state.yaw;
    animateKerbal(kerbal, dt, state.speed, state.waveTimer > 0, performance.now() / 1000);

    const back = new THREE.Vector3(Math.sin(state.yaw), 0, Math.cos(state.yaw));
    const camTarget = state.pos.clone().addScaledVector(back, state.zoom).add(new THREE.Vector3(0, 1.9, 0));
    camera.position.lerp(camTarget, Math.min(1, dt * 7));
    camera.lookAt(state.pos.x, state.pos.y + 1.35, state.pos.z);
  };

  const wave = () => {
    state.waveTimer = 1.8;
  };
  const zoom = (delta) => {
    state.zoom = THREE.MathUtils.clamp(state.zoom + delta * 0.0035, 2.2, 16);
  };
  const keysDown = () => keys;

  const dispose = () => {
    window.removeEventListener('keydown', onKeyDown);
    window.removeEventListener('keyup', onKeyUp);
    window.removeEventListener('blur', onBlur);
    scene.remove(kerbal);
  };

  return { kerbal, state, enable, disable, update, wave, zoom, keysDown, dispose };
}

export function createSkyDome(radius = 300) {
  const geo = new THREE.SphereGeometry(radius, 24, 16);
  const colors = [];
  const top = new THREE.Color('#5fa8dc');
  const bottom = new THREE.Color('#cfe7f2');
  const position = geo.attributes.position;
  for (let i = 0; i < position.count; i += 1) {
    const y = position.getY(i) / radius;
    const c = bottom.clone().lerp(top, THREE.MathUtils.clamp((y + 0.2) / 1.1, 0, 1));
    colors.push(c.r, c.g, c.b);
  }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  const dome = new THREE.Mesh(
    geo,
    new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, depthWrite: false }),
  );
  return dome;
}
