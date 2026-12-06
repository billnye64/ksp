import * as THREE from 'three';

/**
 * Shared Kerbal character model + third-person walk / EVA controller.
 * Authentic KSP proportions: the tall lime-green head is ~45% of total height,
 * with big bulging eyes, hair tufts (or an EVA helmet with a gold visor),
 * a compact suit, articulated arms and short stubby legs.
 */

export const KERBAL_SKIN = '#6ab04c';
export const HAIR_COLOR = '#4a3220';

const SUITS = {
  eva: { body: '#eef3f6', trim: '#c3ced5', accent: '#d9702c', helmet: '#f4f8fa', visor: '#2a3f4a', hardhat: null },
  orange: { body: '#d9702c', trim: '#a5521c', accent: '#f4f8fa', helmet: '#d9702c', visor: '#243038', hardhat: '#e8b81f' },
  blue: { body: '#2f5f8f', trim: '#22456a', accent: '#f4f8fa', helmet: '#2f5f8f', visor: '#22323c', hardhat: '#e8b81f' },
  engineer: { body: '#d9702c', trim: '#a5521c', accent: '#f4f8fa', helmet: '#d9702c', visor: '#243038', hardhat: '#f0c31d' },
};

const mat = (color, opts = {}) =>
  new THREE.MeshStandardMaterial({
    color,
    metalness: opts.metalness ?? 0.15,
    roughness: opts.roughness ?? 0.6,
    emissive: new THREE.Color(opts.emissive || '#000000'),
    emissiveIntensity: opts.emissiveIntensity ?? 0,
  });

/** Total standing height of the generated Kerbal. */
export const KERBAL_HEIGHT = 1.62;

/** Builds an authentic Kerbal standing on y = 0 (roughly 1.62 units tall). */
export function createKerbal(options = {}) {
  const suit = SUITS[options.suit] || SUITS.eva;
  const group = new THREE.Group();
  const bodyMat = mat(suit.body);
  const trimMat = mat(suit.trim);
  const accentMat = mat(suit.accent);
  const skin = mat(KERBAL_SKIN, { roughness: 0.55 });

  // ---- legs (short and stubby: 0.34 of 1.62 total) ----
  const limb = (x, y, len, radius, m) => {
    const pivot = new THREE.Group();
    pivot.position.set(x, y, 0);
    const seg = new THREE.Mesh(new THREE.CapsuleGeometry(radius, len, 5, 10), m);
    seg.position.y = -len / 2 - radius * 0.35;
    pivot.add(seg);
    return pivot;
  };
  const legL = limb(-0.15, 0.36, 0.2, 0.095, trimMat);
  const legR = limb(0.15, 0.36, 0.2, 0.095, trimMat);
  group.add(legL, legR);
  const boot = (parent) => {
    const b = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.12, 0.28), mat('#39424a', { roughness: 0.8 }));
    b.position.set(0, -0.26, 0.05);
    parent.add(b);
  };
  boot(legL);
  boot(legR);

  // ---- torso (compact suit) ----
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.26, 0.26, 6, 14), bodyMat);
  torso.position.y = 0.62;
  torso.scale.z = 0.82;
  group.add(torso);

  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.24, 0.1, 16), accentMat);
  collar.position.y = 0.82;
  group.add(collar);

  // chest life-support box
  const chest = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.13, 0.06), mat('#dfe7ec'));
  chest.position.set(0, 0.66, 0.2);
  group.add(chest);
  const chestLight = new THREE.Mesh(
    new THREE.BoxGeometry(0.06, 0.03, 0.02),
    mat('#5fe08a', { emissive: '#5fe08a', emissiveIntensity: 1.4 }),
  );
  chestLight.position.set(0.05, 0.68, 0.235);
  group.add(chestLight);

  // EVA RCS jetpack
  const pack = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.4, 0.2), mat('#9aa5aa', { metalness: 0.35 }));
  pack.position.set(0, 0.66, -0.24);
  group.add(pack);
  [-0.12, 0.12].forEach((x) => {
    const nozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.05, 0.08, 8), mat('#5b676d'));
    nozzle.position.set(x, 0.5, -0.28);
    group.add(nozzle);
  });

  // ---- arms with dark gloves ----
  const armL = limb(-0.3, 0.78, 0.24, 0.075, bodyMat);
  const armR = limb(0.3, 0.78, 0.24, 0.075, bodyMat);
  group.add(armL, armR);
  [armL, armR].forEach((arm) => {
    const glove = new THREE.Mesh(new THREE.SphereGeometry(0.085, 10, 8), mat('#333c42'));
    glove.position.y = -0.3;
    arm.add(glove);
  });

  // ---- head: tall rounded cylinder, ~45% of the total height ----
  const head = new THREE.Group();
  head.position.y = 0.98;
  const skull = new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.25, 0.5, 20, 1, false), skin);
  skull.position.y = 0.28;
  head.add(skull);
  const crown = new THREE.Mesh(new THREE.SphereGeometry(0.27, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.55), skin);
  crown.position.y = 0.53;
  head.add(crown);

  // bulging eyes
  const makeEye = (x) => {
    const eye = new THREE.Group();
    eye.position.set(x, 0.32, 0.2);
    const white = new THREE.Mesh(new THREE.SphereGeometry(0.105, 14, 12), mat('#ffffff', { roughness: 0.25 }));
    eye.add(white);
    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.048, 10, 8), mat('#101418', { roughness: 0.2 }));
    pupil.position.set(0, 0.005, 0.088);
    eye.add(pupil);
    return eye;
  };
  const eyeL = makeEye(-0.115);
  const eyeR = makeEye(0.115);
  head.add(eyeL, eyeR);

  // mouth: wide grin that can flip to a panicked "O"
  const mouthGrin = new THREE.Mesh(
    new THREE.TorusGeometry(0.09, 0.02, 6, 14, Math.PI),
    mat('#2b1d16', { roughness: 0.9 }),
  );
  mouthGrin.rotation.z = Math.PI;
  mouthGrin.position.set(0, 0.16, 0.24);
  head.add(mouthGrin);
  const mouthO = new THREE.Mesh(new THREE.TorusGeometry(0.05, 0.018, 6, 12), mat('#2b1d16', { roughness: 0.9 }));
  mouthO.position.set(0, 0.16, 0.245);
  mouthO.visible = false;
  head.add(mouthO);

  // spiky hair tufts (hidden when wearing a helmet)
  const hair = new THREE.Group();
  for (let i = 0; i < 7; i += 1) {
    const tuft = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.16, 5), mat(HAIR_COLOR, { roughness: 0.95 }));
    const angle = (i / 7) * Math.PI * 2;
    tuft.position.set(Math.cos(angle) * 0.16, 0.58 + (i % 2) * 0.03, Math.sin(angle) * 0.16);
    tuft.rotation.z = Math.cos(angle) * 0.5;
    tuft.rotation.x = -Math.sin(angle) * 0.5;
    hair.add(tuft);
  }
  head.add(hair);

  // EVA helmet with a toggleable gold visor
  let helmet = null;
  let visor = null;
  if (options.helmet) {
    helmet = new THREE.Mesh(
      new THREE.SphereGeometry(0.33, 20, 16),
      new THREE.MeshStandardMaterial({
        color: suit.helmet,
        metalness: 0.1,
        roughness: 0.18,
        transparent: true,
        opacity: 0.32,
      }),
    );
    helmet.position.y = 0.36;
    head.add(helmet);
    visor = new THREE.Mesh(
      new THREE.SphereGeometry(0.305, 18, 14, -0.85, 1.7, 0.75, 0.95),
      new THREE.MeshStandardMaterial({
        color: '#e2b43a',
        metalness: 0.85,
        roughness: 0.12,
        emissive: new THREE.Color('#7a5a12'),
        emissiveIntensity: 0.25,
        side: THREE.DoubleSide,
      }),
    );
    visor.position.y = 0.36;
    visor.visible = Boolean(options.visor);
    head.add(visor);
    hair.visible = false;
  } else if (suit.hardhat) {
    const hat = new THREE.Mesh(
      new THREE.SphereGeometry(0.3, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.5),
      mat(suit.hardhat, { roughness: 0.45 }),
    );
    hat.position.y = 0.56;
    head.add(hat);
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.33, 0.33, 0.03, 16), mat(suit.hardhat));
    brim.position.y = 0.56;
    head.add(brim);
    hair.visible = false;
  }
  group.add(head);

  group.userData.parts = {
    head,
    torso,
    armL,
    armR,
    legL,
    legR,
    eyeL,
    eyeR,
    mouthGrin,
    mouthO,
    hair,
    helmet,
    visor,
    chestLight,
  };
  group.userData.walkPhase = Math.random() * Math.PI * 2;
  group.userData.blinkAt = 2 + Math.random() * 3;
  group.userData.blinkT = 0;
  group.userData.expression = 'grin';
  group.userData.gaze = new THREE.Vector2();
  group.userData.name = options.name || 'Kerbal';
  group.userData.suit = options.suit || 'eva';
  group.userData.height = KERBAL_HEIGHT;
  return group;
}

/**
 * Animates a walk cycle, blinking, gaze and facial expression.
 * `opts.expression` is 'grin' | 'panic'; `opts.jetpack` lifts the arms.
 */
export function animateKerbal(kerbal, dt, speed = 0, waving = false, idleT = 0, opts = {}) {
  const parts = kerbal.userData.parts;
  if (!parts) return;
  const moving = speed > 0.05;
  const data = kerbal.userData;
  data.walkPhase += dt * (moving ? Math.min(11, 4 + speed * 1.6) : 1.2);
  const phase = data.walkPhase;
  const amp = moving ? Math.min(0.85, 0.35 + speed * 0.09) : 0.06;

  parts.legL.rotation.x = Math.sin(phase) * amp;
  parts.legR.rotation.x = -Math.sin(phase) * amp;
  parts.armL.rotation.x = -Math.sin(phase) * amp * 0.8;
  parts.armR.rotation.x = Math.sin(phase) * amp * 0.8;

  if (opts.jetpack) {
    // RCS arms out, legs tucked
    parts.armL.rotation.z = 0.9 + Math.sin(idleT * 3) * 0.08;
    parts.armR.rotation.z = -0.9 - Math.sin(idleT * 3) * 0.08;
    parts.legL.rotation.x = 0.35;
    parts.legR.rotation.x = 0.35;
  } else if (waving) {
    parts.armR.rotation.z = -2.1 + Math.sin(idleT * 7) * 0.35;
    parts.armR.rotation.x = 0;
    parts.armL.rotation.z = 0;
  } else {
    parts.armR.rotation.z = Math.sin(idleT * 1.3) * 0.05;
    parts.armL.rotation.z = -Math.sin(idleT * 1.3) * 0.05;
  }

  // waddle: torso sway + head bob
  parts.torso.position.y = 0.62 + (moving ? Math.abs(Math.sin(phase * 2)) * 0.03 : Math.sin(idleT * 1.6) * 0.012);
  parts.torso.rotation.z = moving ? Math.sin(phase) * 0.08 : 0;
  parts.head.position.y = 0.98 + (moving ? Math.abs(Math.sin(phase * 2)) * 0.02 : 0);
  parts.head.rotation.y = waving ? Math.sin(idleT * 2) * 0.3 : Math.sin(idleT * 0.6) * 0.12;
  parts.head.rotation.z = moving ? Math.sin(phase) * 0.05 : 0;

  // blinking
  data.blinkAt -= dt;
  if (data.blinkAt <= 0) {
    data.blinkT = 0.12;
    data.blinkAt = 2.4 + Math.random() * 3.6;
  }
  if (data.blinkT > 0) data.blinkT = Math.max(0, data.blinkT - dt);
  const lid = data.blinkT > 0 ? 0.12 : 1;
  parts.eyeL.scale.y = lid;
  parts.eyeR.scale.y = lid;

  // gaze looks around
  const gazeX = (opts.gazeX ?? Math.sin(idleT * 0.7) * 0.5) * 0.02;
  const gazeY = (opts.gazeY ?? Math.sin(idleT * 0.4) * 0.3) * 0.015;
  parts.eyeL.position.x = -0.115 + gazeX;
  parts.eyeR.position.x = 0.115 + gazeX;
  parts.eyeL.position.y = 0.32 + gazeY;
  parts.eyeR.position.y = 0.32 + gazeY;

  // expression
  const panic = (opts.expression || data.expression) === 'panic';
  parts.mouthGrin.visible = !panic;
  parts.mouthO.visible = panic;
  if (panic) parts.mouthO.scale.setScalar(1 + Math.sin(idleT * 18) * 0.12);
  parts.eyeL.scale.x = panic ? 1.15 : 1;
  parts.eyeR.scale.x = panic ? 1.15 : 1;
  if (parts.chestLight) parts.chestLight.material.emissiveIntensity = panic ? 2.2 : 1.2;
}

/** Toggles the gold sun visor on an EVA-helmeted Kerbal. */
export function toggleVisor(kerbal, force) {
  const visor = kerbal.userData.parts?.visor;
  if (!visor) return false;
  visor.visible = force ?? !visor.visible;
  return visor.visible;
}

export const KERBAL_CREW = [
  { name: 'Jebediah Kerman', suit: 'eva', expression: 'panic' },
  { name: 'Valentina Kerman', suit: 'eva', expression: 'grin' },
  { name: 'Bill Kerman', suit: 'engineer', expression: 'grin' },
  { name: 'Bob Kerman', suit: 'blue', expression: 'grin' },
];

export const KEY_HELP = [
  ['WASD', 'Walk'],
  ['Shift', 'Sprint'],
  ['Space', 'Jump'],
  ['R', 'EVA jetpack'],
  ['Shift/Ctrl', 'Jetpack up/down'],
  ['F', 'Plant flag'],
  ['G', 'Wave'],
  ['E', 'Inspect'],
  ['B', 'Board'],
  ['Drag', 'Orbit camera'],
  ['Scroll', 'Zoom'],
  ['Esc', 'Exit walk'],
];

/**
 * Third-person walker with EVA jetpack, flag planting, boarding and an
 * orbit-style camera (pointer drag to orbit, wheel to zoom).
 */
export function createWalker({ scene, camera, domElement, spawn = new THREE.Vector3(0, 0, 6), groundHeight = 0, bounds = 40, suit = 'engineer', name = 'Gene Kerman', onBoard, onFlag }) {
  const kerbal = createKerbal({ suit, name, helmet: suit === 'eva' });
  kerbal.visible = false;
  scene.add(kerbal);

  const state = {
    enabled: false,
    pos: spawn.clone(),
    yaw: Math.PI,
    vy: 0,
    speed: 0,
    jumping: false,
    jetpack: false,
    waveTimer: 0,
    zoom: 5.2,
    orbitYaw: 0,
    orbitPitch: 0.28,
    groundHeight,
    bounds,
    flags: [],
  };

  const keys = new Set();
  const onKeyDown = (event) => {
    if (!state.enabled) return;
    const target = event.target;
    if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) return;
    const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
    keys.add(key);
    if (key === 'r') state.jetpack = !state.jetpack;
    if (key === 'f') plantFlag();
    if (key === 'b') onBoard?.();
    if ([' ', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(event.key)) event.preventDefault();
  };
  const onKeyUp = (event) => {
    const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
    keys.delete(key);
  };
  const onBlur = () => keys.clear();

  // orbit camera controls
  let dragging = false;
  let lastX = 0;
  let lastY = 0;
  const onPointerDown = (event) => {
    if (!state.enabled) return;
    dragging = true;
    lastX = event.clientX;
    lastY = event.clientY;
  };
  const onPointerMove = (event) => {
    if (!dragging || !state.enabled) return;
    state.orbitYaw -= (event.clientX - lastX) * 0.006;
    state.orbitPitch = THREE.MathUtils.clamp(state.orbitPitch + (event.clientY - lastY) * 0.004, -0.2, 1.1);
    lastX = event.clientX;
    lastY = event.clientY;
  };
  const onPointerUp = () => {
    dragging = false;
  };
  const onWheel = (event) => {
    if (!state.enabled) return;
    state.zoom = THREE.MathUtils.clamp(state.zoom + event.deltaY * 0.004, 2.2, 16);
  };

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', onBlur);
  const el = domElement || null;
  el?.addEventListener('pointerdown', onPointerDown);
  el?.addEventListener('pointermove', onPointerMove);
  window.addEventListener('pointerup', onPointerUp);
  el?.addEventListener('wheel', onWheel, { passive: true });

  const plantFlag = () => {
    if (!state.enabled) return;
    const pole = new THREE.Group();
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 1.1, 6), new THREE.MeshStandardMaterial({ color: '#c9d3d9', metalness: 0.6, roughness: 0.4 }));
    mast.position.y = 0.55;
    pole.add(mast);
    const cloth = new THREE.Mesh(
      new THREE.PlaneGeometry(0.52, 0.32, 4, 2),
      new THREE.MeshStandardMaterial({ color: '#e5b822', side: THREE.DoubleSide, roughness: 0.8 }),
    );
    cloth.position.set(0.28, 0.9, 0);
    pole.add(cloth);
    const forward = new THREE.Vector3(Math.sin(state.yaw), 0, Math.cos(state.yaw));
    pole.position.copy(state.pos).addScaledVector(forward, 0.9);
    pole.position.y = state.groundHeight;
    scene.add(pole);
    state.flags.push(pole);
    onFlag?.(pole.position.clone());
  };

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
    const targetSpeed = state.jetpack ? (sprint ? 12 : 7) : sprint ? 9.5 : 4.2;
    const dir = new THREE.Vector3(strafe, 0, -forward);
    if (dir.lengthSq() > 0) {
      dir.normalize().applyAxisAngle(new THREE.Vector3(0, 1, 0), state.yaw + state.orbitYaw);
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

    if (state.jetpack) {
      const lift = (keys.has('Shift') ? 1 : 0) - (keys.has('Control') || keys.has('ControlLeft') ? 1 : 0);
      state.vy += lift * 14 * dt;
      state.vy -= 6 * dt; // gentle RCS hover gravity
      state.vy = THREE.MathUtils.clamp(state.vy, -8, 8);
    } else if (keys.has(' ') && !state.jumping) {
      state.vy = 5.4;
      state.jumping = true;
    } else {
      state.vy -= 15 * dt;
    }
    state.pos.y += state.vy * dt;
    if (state.pos.y <= state.groundHeight) {
      state.pos.y = state.groundHeight;
      state.vy = 0;
      state.jumping = false;
    }

    if (state.waveTimer > 0) state.waveTimer = Math.max(0, state.waveTimer - dt);

    kerbal.position.copy(state.pos);
    kerbal.rotation.y = state.yaw;
    animateKerbal(kerbal, dt, state.speed, state.waveTimer > 0, performance.now() / 1000, { jetpack: state.jetpack });

    // orbit follow camera
    const orbit = new THREE.Vector3(
      Math.sin(state.yaw + state.orbitYaw + Math.PI) * Math.cos(state.orbitPitch),
      Math.sin(state.orbitPitch),
      Math.cos(state.yaw + state.orbitYaw + Math.PI) * Math.cos(state.orbitPitch),
    );
    const camTarget = state.pos
      .clone()
      .addScaledVector(orbit, state.zoom)
      .add(new THREE.Vector3(0, 1.5 + state.orbitPitch * 1.4, 0));
    camera.position.lerp(camTarget, Math.min(1, dt * 7));
    camera.lookAt(state.pos.x, state.pos.y + 1.25, state.pos.z);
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
    window.removeEventListener('pointerup', onPointerUp);
    el?.removeEventListener('pointerdown', onPointerDown);
    el?.removeEventListener('pointermove', onPointerMove);
    el?.removeEventListener('wheel', onWheel);
    scene.remove(kerbal);
    state.flags.forEach((flag) => scene.remove(flag));
  };

  return { kerbal, state, enable, disable, update, wave, zoom, keysDown, dispose, plantFlag };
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
  return new THREE.Mesh(
    geo,
    new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, depthWrite: false }),
  );
}
