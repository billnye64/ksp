import * as THREE from 'three';
import { buildCraftObject, craftBounds, disposeObject } from './threeParts.js';
import { createSkyDome, createWalker, createKerbal, animateKerbal } from './kerbal.js';
import { getPart } from '../data/parts.js';

/**
 * Full-screen 3D Vehicle Assembly Building / Spaceplane Hangar interior.
 * Owns its own renderer, camera, props, ground crew and walk mode.
 */

const PALETTE = {
  concrete: '#9fa5a6',
  concreteDark: '#7d8385',
  steel: '#4c5457',
  steelLight: '#6d7679',
  yellow: '#e8b81f',
  yellowDeep: '#c99a12',
  hazardDark: '#1c2124',
  red: '#b4362f',
  glass: '#bcd9e6',
};

function canvasTexture(size, draw) {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  draw(ctx, size);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

function floorTexture() {
  return canvasTexture(1024, (ctx, s) => {
    ctx.fillStyle = PALETTE.concrete;
    ctx.fillRect(0, 0, s, s);
    // concrete speckle
    for (let i = 0; i < 5200; i += 1) {
      const x = Math.random() * s;
      const y = Math.random() * s;
      const shade = 130 + Math.random() * 60;
      ctx.fillStyle = `rgba(${shade},${shade + 4},${shade + 5},0.35)`;
      ctx.fillRect(x, y, 2 + Math.random() * 3, 2 + Math.random() * 3);
    }
    // expansion joints
    ctx.strokeStyle = 'rgba(60,66,68,0.55)';
    ctx.lineWidth = 4;
    for (let i = 0; i <= 6; i += 1) {
      const p = (s / 6) * i;
      ctx.beginPath();
      ctx.moveTo(p, 0);
      ctx.lineTo(p, s);
      ctx.moveTo(0, p);
      ctx.lineTo(s, p);
      ctx.stroke();
    }
    // yellow floor grid markings
    ctx.strokeStyle = 'rgba(232,184,31,0.85)';
    ctx.lineWidth = 6;
    for (let i = 0; i <= 12; i += 1) {
      const p = (s / 12) * i;
      ctx.beginPath();
      ctx.moveTo(p, 0);
      ctx.lineTo(p, s);
      ctx.moveTo(0, p);
      ctx.lineTo(s, p);
      ctx.stroke();
    }
    // walkway centre dashes
    ctx.setLineDash([26, 22]);
    ctx.lineWidth = 10;
    ctx.strokeStyle = 'rgba(240,201,54,0.9)';
    ctx.beginPath();
    ctx.moveTo(0, s / 2);
    ctx.lineTo(s, s / 2);
    ctx.stroke();
    ctx.setLineDash([]);
  });
}

function hazardTexture() {
  return canvasTexture(512, (ctx, s) => {
    ctx.clearRect(0, 0, s, s);
    const cx = s / 2;
    const cy = s / 2;
    const outer = s * 0.48;
    const inner = s * 0.34;
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, outer, 0, Math.PI * 2);
    ctx.arc(cx, cy, inner, 0, Math.PI * 2, true);
    ctx.clip();
    ctx.fillStyle = '#e8b81f';
    ctx.fillRect(0, 0, s, s);
    ctx.fillStyle = '#1c2124';
    const bands = 26;
    for (let i = -bands; i < bands; i += 2) {
      const w = (s * 2) / bands;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(Math.PI / 4);
      ctx.fillRect(-s + i * w, -s, w, s * 2);
      ctx.restore();
    }
    ctx.restore();
    ctx.beginPath();
    ctx.arc(cx, cy, inner - 6, 0, Math.PI * 2);
    ctx.strokeStyle = '#f0c936';
    ctx.lineWidth = 10;
    ctx.stroke();
    ctx.fillStyle = 'rgba(232,184,31,0.18)';
    ctx.beginPath();
    ctx.arc(cx, cy, inner - 12, 0, Math.PI * 2);
    ctx.fill();
  });
}

function textTexture(text, { bg = '#11161a', fg = '#f0c936', size = 220, wide = 1024 } = {}) {
  const canvas = document.createElement('canvas');
  canvas.width = wide;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = fg;
  ctx.font = `bold ${size}px "Trebuchet MS", system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, canvas.width / 2, canvas.height / 2);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function corrugatedTexture() {
  return canvasTexture(256, (ctx, s) => {
    ctx.fillStyle = '#b9bfc1';
    ctx.fillRect(0, 0, s, s);
    for (let x = 0; x < s; x += 16) {
      const grad = ctx.createLinearGradient(x, 0, x + 16, 0);
      grad.addColorStop(0, 'rgba(120,128,130,0.85)');
      grad.addColorStop(0.5, 'rgba(226,232,233,0.9)');
      grad.addColorStop(1, 'rgba(120,128,130,0.85)');
      ctx.fillStyle = grad;
      ctx.fillRect(x, 0, 16, s);
    }
    ctx.strokeStyle = 'rgba(90,98,100,0.4)';
    for (let y = 0; y < s; y += 64) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(s, y);
      ctx.stroke();
    }
  });
}

const standard = (color, options = {}) =>
  new THREE.MeshStandardMaterial({
    color,
    metalness: options.metalness ?? 0.25,
    roughness: options.roughness ?? 0.7,
    emissive: options.emissive ? new THREE.Color(options.emissive) : new THREE.Color('#000000'),
    emissiveIntensity: options.emissiveIntensity ?? 0,
    map: options.map || null,
    transparent: options.transparent ?? false,
    opacity: options.opacity ?? 1,
    side: options.side ?? THREE.FrontSide,
  });

const box = (w, h, d, color, options) => new THREE.Mesh(new THREE.BoxGeometry(w, h, d), standard(color, options));

const CRAFT_ORIGIN = new THREE.Vector3(0, 0, 0);

export function createHangarScene({ container, onSelectPart, onNodeClick, onWalkExit, onInspect, quality = 'high' }) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#8fb8d4');
  scene.fog = new THREE.Fog('#a9c3d4', 70, 190);

  const camera = new THREE.PerspectiveCamera(46, 1, 0.1, 600);
  const lowQuality = quality === 'low';
  const renderer = new THREE.WebGLRenderer({ antialias: !lowQuality, alpha: false, powerPreference: 'high-performance' });
  renderer.setPixelRatio(lowQuality ? 1 : Math.min(window.devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = !lowQuality;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  // The hangar is static apart from the crew, so the shadow map is refreshed a
  // few times a second instead of being re-rendered on every frame.
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.needsUpdate = true;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.06;
  container.appendChild(renderer.domElement);
  renderer.domElement.style.display = 'block';
  renderer.domElement.style.width = '100%';
  renderer.domElement.style.height = '100%';
  renderer.domElement.style.touchAction = 'none';

  /* ------------------------------- lighting ------------------------------- */
  const hemi = new THREE.HemisphereLight('#dff0ff', '#6c7274', 1.15);
  scene.add(hemi);

  const sun = new THREE.DirectionalLight('#fff3d6', 2.5);
  sun.position.set(6, 26, 42);
  sun.castShadow = !lowQuality;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.near = 1;
  sun.shadow.camera.far = 120;
  sun.shadow.camera.left = -40;
  sun.shadow.camera.right = 40;
  sun.shadow.camera.top = 40;
  sun.shadow.camera.bottom = -40;
  sun.shadow.bias = -0.0008;
  scene.add(sun);

  const bayLight = new THREE.PointLight('#ffe9bf', 60, 70, 2);
  bayLight.position.set(0, 14, 4);
  scene.add(bayLight);
  const doorLight = new THREE.PointLight('#dcefff', 45, 60, 2);
  doorLight.position.set(0, 9, 20);
  scene.add(doorLight);

  /* ------------------------------ architecture ---------------------------- */
  const world = new THREE.Group();
  scene.add(world);

  const sky = createSkyDome(320);
  scene.add(sky);

  const HALL = { width: 58, depth: 46, height: 17 };

  // floor
  const floorMap = floorTexture();
  floorMap.wrapS = THREE.RepeatWrapping;
  floorMap.wrapT = THREE.RepeatWrapping;
  floorMap.repeat.set(1, 1);
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(HALL.width, HALL.depth),
    standard('#ffffff', { map: floorMap, roughness: 0.9, metalness: 0.05 }),
  );
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  world.add(floor);

  // exterior apron visible through the doors
  const apron = new THREE.Mesh(
    new THREE.PlaneGeometry(160, 120),
    standard('#8d9491', { roughness: 0.95 }),
  );
  apron.rotation.x = -Math.PI / 2;
  apron.position.set(0, -0.02, HALL.depth / 2 + 58);
  apron.receiveShadow = true;
  world.add(apron);

  // build pad + hazard ring
  const pad = new THREE.Mesh(
    new THREE.CylinderGeometry(6.4, 6.6, 0.3, 48),
    standard('#a9afb0', { roughness: 0.85 }),
  );
  pad.position.set(0, 0.15, 0);
  pad.receiveShadow = true;
  world.add(pad);
  const hazard = new THREE.Mesh(
    new THREE.CircleGeometry(6.35, 64),
    new THREE.MeshStandardMaterial({
      map: hazardTexture(),
      transparent: true,
      roughness: 0.8,
      metalness: 0.05,
    }),
  );
  hazard.rotation.x = -Math.PI / 2;
  hazard.position.set(0, 0.31, 0);
  world.add(hazard);

  const wallMat = standard('#c4cacc', { roughness: 0.9, metalness: 0.05 });
  const wallTrim = standard(PALETTE.steel, { roughness: 0.6, metalness: 0.5 });

  // back wall
  const backWall = box(HALL.width, HALL.height, 0.6, '#c4cacc', { roughness: 0.9 });
  backWall.position.set(0, HALL.height / 2, -HALL.depth / 2);
  backWall.receiveShadow = true;
  backWall.material = wallMat;
  world.add(backWall);

  // side walls
  for (const side of [-1, 1]) {
    const wall = box(0.6, HALL.height, HALL.depth, '#c4cacc', { roughness: 0.9 });
    wall.position.set((side * HALL.width) / 2, HALL.height / 2, 0);
    wall.material = wallMat;
    wall.receiveShadow = true;
    world.add(wall);
  }

  // front wall with the big door opening
  const doorW = 22;
  const doorH = 13;
  const sidePanelW = (HALL.width - doorW) / 2;
  for (const side of [-1, 1]) {
    const panel = box(sidePanelW, HALL.height, 0.6, '#c4cacc', { roughness: 0.9 });
    panel.position.set(side * (doorW / 2 + sidePanelW / 2), HALL.height / 2, HALL.depth / 2);
    panel.material = wallMat;
    world.add(panel);
  }
  const header = box(doorW, HALL.height - doorH, 0.6, '#c4cacc', { roughness: 0.9 });
  header.position.set(0, doorH + (HALL.height - doorH) / 2, HALL.depth / 2);
  header.material = wallMat;
  world.add(header);

  // sliding doors (partly open)
  const corrugation = corrugatedTexture();
  corrugation.wrapS = THREE.RepeatWrapping;
  corrugation.wrapT = THREE.RepeatWrapping;
  corrugation.repeat.set(3, 1);
  const doorMat = standard('#ffffff', { map: corrugation, metalness: 0.45, roughness: 0.5 });
  const doorPanels = [];
  for (const side of [-1, 1]) {
    const door = new THREE.Mesh(new THREE.BoxGeometry(doorW / 2, doorH, 0.34), doorMat);
    door.position.set(side * (doorW / 2 + doorW / 4 - 0.2) * 0.55, doorH / 2, HALL.depth / 2 + 0.5);
    door.castShadow = true;
    door.userData.side = side;
    doorPanels.push(door);
    world.add(door);
  }
  // door frame
  const frameMat = standard(PALETTE.yellowDeep, { metalness: 0.6, roughness: 0.45 });
  const doorFrameTop = new THREE.Mesh(new THREE.BoxGeometry(doorW + 1.2, 0.55, 1.1), frameMat);
  doorFrameTop.position.set(0, doorH + 0.3, HALL.depth / 2 + 0.2);
  world.add(doorFrameTop);
  for (const side of [-1, 1]) {
    const jamb = new THREE.Mesh(new THREE.BoxGeometry(0.55, doorH, 1.1), frameMat);
    jamb.position.set((side * doorW) / 2, doorH / 2, HALL.depth / 2 + 0.2);
    world.add(jamb);
  }

  // roof trusses
  const roofY = HALL.height;
  const trussMat = standard(PALETTE.steel, { metalness: 0.7, roughness: 0.4 });
  for (let z = -HALL.depth / 2 + 4; z < HALL.depth / 2; z += 8) {
    const beam = new THREE.Mesh(new THREE.BoxGeometry(HALL.width, 0.7, 0.7), trussMat);
    beam.position.set(0, roofY, z);
    beam.castShadow = true;
    world.add(beam);
    // diagonal web
    for (let i = -3; i <= 3; i += 1) {
      const web = new THREE.Mesh(new THREE.BoxGeometry(0.22, 1.8, 0.22), trussMat);
      web.position.set(i * 7, roofY - 1.0, z);
      web.rotation.z = i % 2 === 0 ? 0.5 : -0.5;
      world.add(web);
    }
  }
  for (const side of [-1, 1]) {
    const gutter = new THREE.Mesh(new THREE.BoxGeometry(0.5, 1.2, HALL.depth), trussMat);
    gutter.position.set((side * HALL.width) / 2 - side * 0.6, roofY - 0.4, 0);
    world.add(gutter);
  }
  // skylight strips
  for (const x of [-10, 0, 10]) {
    const light = new THREE.Mesh(
      new THREE.PlaneGeometry(4, HALL.depth - 6),
      new THREE.MeshStandardMaterial({
        color: '#eaf6ff',
        emissive: new THREE.Color('#dff1ff'),
        emissiveIntensity: 1.2,
        side: THREE.DoubleSide,
      }),
    );
    light.rotation.x = Math.PI / 2;
    light.position.set(x, roofY - 0.4, 0);
    world.add(light);
  }

  // hanging lamps
  const lampMat = new THREE.MeshStandardMaterial({
    color: '#f4f0e2',
    emissive: new THREE.Color('#ffe8b0'),
    emissiveIntensity: 1.6,
  });
  for (const x of [-14, 0, 14]) {
    for (const z of [-12, 0, 12]) {
      const housing = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.45, 0.5, 18), standard('#3c4447'));
      housing.position.set(x, 12.4, z);
      world.add(housing);
      const lamp = new THREE.Mesh(new THREE.CircleGeometry(1.15, 20), lampMat);
      lamp.rotation.x = Math.PI / 2;
      lamp.position.set(x, 12.1, z);
      world.add(lamp);
      const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 4, 6), standard('#2c3234'));
      cable.position.set(x, 14.5, z);
      world.add(cable);
    }
  }

  // catwalks along both walls (two levels)
  const catwalkMat = standard(PALETTE.yellow, { metalness: 0.45, roughness: 0.5 });
  const grateMat = standard('#8d9496', { metalness: 0.6, roughness: 0.55 });
  for (const side of [-1, 1]) {
    for (const level of [5.4, 9.2]) {
      const x = side * (HALL.width / 2 - 1.6);
      const deck = new THREE.Mesh(new THREE.BoxGeometry(3, 0.18, HALL.depth - 3), grateMat);
      deck.position.set(x, level, 0);
      deck.castShadow = true;
      deck.receiveShadow = true;
      world.add(deck);

      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, HALL.depth - 3), catwalkMat);
      rail.position.set(x - side * 1.4, level + 1.05, 0);
      world.add(rail);
      const midRail = rail.clone();
      midRail.position.y = level + 0.55;
      world.add(midRail);

      for (let z = -(HALL.depth - 3) / 2; z <= (HALL.depth - 3) / 2; z += 2.4) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.09, 1.15, 0.09), catwalkMat);
        post.position.set(x - side * 1.4, level + 0.55, z);
        world.add(post);
      }
      // support brackets
      for (let z = -(HALL.depth - 3) / 2; z <= (HALL.depth - 3) / 2; z += 4.8) {
        const bracket = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.14, 0.14), catwalkMat);
        bracket.position.set(x + side * 0.7, level - 0.4, z);
        bracket.rotation.z = side * 0.5;
        world.add(bracket);
      }
      // stair down at the far end
      const stairs = new THREE.Group();
      const steps = 12;
      for (let i = 0; i < steps; i += 1) {
        const step = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.1, 0.55), grateMat);
        step.position.set(0, -(i + 1) * (level / steps) + level, -i * 0.55);
        stairs.add(step);
      }
      stairs.position.set(x + side * 0.4, 0, (HALL.depth - 6) / 2);
      stairs.rotation.y = side > 0 ? Math.PI : 0;
      world.add(stairs);
    }
  }

  // ── bay door detailing: track, threshold stripes, bollards, toe-boards ──
  const doorZ = HALL.depth / 2;
  const hazardYellow = standard('#e0b23c', { metalness: 0.35, roughness: 0.6 });
  const hazardBlack = standard('#141a1c', { metalness: 0.3, roughness: 0.7 });

  // overhead door track and drive motor housing
  const track = new THREE.Mesh(
    new THREE.BoxGeometry(doorW + 2.4, 0.28, 0.9),
    standard('#6f787b', { metalness: 0.6, roughness: 0.45 }),
  );
  track.position.set(0, doorH + 0.95, doorZ + 0.55);
  world.add(track);
  const doorMotor = new THREE.Mesh(
    new THREE.BoxGeometry(1.5, 0.7, 0.7),
    standard('#39413f', { metalness: 0.5, roughness: 0.5 }),
  );
  doorMotor.position.set(doorW / 2 - 1.4, doorH + 1.45, doorZ + 0.55);
  world.add(doorMotor);

  // painted hazard threshold inside the doorway, and a matching apron band outside
  for (let i = 0; i < 14; i += 1) {
    const inner = new THREE.Mesh(
      new THREE.BoxGeometry(doorW / 14, 0.04, 1.5),
      i % 2 ? hazardBlack : hazardYellow,
    );
    inner.position.set(-doorW / 2 + (i + 0.5) * (doorW / 14), 0.06, doorZ - 0.7);
    world.add(inner);
    const outer = new THREE.Mesh(
      new THREE.BoxGeometry(doorW / 14, 0.04, 1.2),
      i % 2 ? hazardYellow : hazardBlack,
    );
    outer.position.set(-doorW / 2 + (i + 0.5) * (doorW / 14), 0.06, doorZ + 2.1);
    world.add(outer);
  }

  // safety bollards flanking the opening
  for (const side of [-1, 1]) {
    for (const offset of [1.6, 4.4]) {
      const bollard = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.26, 1.5, 12), hazardYellow);
      bollard.position.set(side * (doorW / 2 - offset), 0.75, doorZ + 1.4);
      bollard.castShadow = true;
      world.add(bollard);
      const band = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.28, 12), hazardBlack);
      band.position.set(side * (doorW / 2 - offset), 1.2, doorZ + 1.4);
      world.add(band);
    }
  }

  // yellow toe-boards along every catwalk edge
  for (const side of [-1, 1]) {
    for (const level of [5.4, 9.2]) {
      const toe = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.22, HALL.depth - 3), hazardYellow);
      toe.position.set(side * (HALL.width / 2 - 1.6) - side * 1.5, level + 0.15, 0);
      world.add(toe);
    }
  }

  // daylight spilling in through the open doors
  const daylight = new THREE.Mesh(
    new THREE.PlaneGeometry(doorW - 1, doorH - 1),
    new THREE.MeshBasicMaterial({
      color: '#dfeeff',
      transparent: true,
      opacity: 0.16,
      depthWrite: false,
    }),
  );
  daylight.position.set(0, doorH / 2, doorZ + 2.4);
  world.add(daylight);

  // wall signage
  const signMat = new THREE.MeshStandardMaterial({
    map: textTexture('VEHICLE ASSEMBLY BUILDING', { wide: 2048, size: 150 }),
    emissive: new THREE.Color('#ffffff'),
    emissiveIntensity: 0.12,
    roughness: 0.7,
  });
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(20, 2.6), signMat);
  sign.position.set(0, HALL.height - 2.2, -HALL.depth / 2 + 0.35);
  world.add(sign);

  // floor props: ground-support trucks, toolboxes, cones, crates
  const props = new THREE.Group();
  world.add(props);

  const truck = (x, z, rotY) => {
    const g = new THREE.Group();
    const chassis = box(5.4, 0.5, 2.3, '#3b4245', { metalness: 0.5 });
    chassis.position.y = 0.75;
    g.add(chassis);
    const cab = box(2.0, 1.9, 2.2, PALETTE.yellow, { roughness: 0.45, metalness: 0.35 });
    cab.position.set(1.6, 1.85, 0);
    g.add(cab);
    const windshield = box(0.12, 0.8, 1.8, '#20303a', { metalness: 0.7, roughness: 0.2 });
    windshield.position.set(2.62, 2.15, 0);
    g.add(windshield);
    const bed = box(3.0, 1.2, 2.2, '#d8a92a', { roughness: 0.5 });
    bed.position.set(-1.1, 1.6, 0);
    g.add(bed);
    const beacon = new THREE.Mesh(
      new THREE.CylinderGeometry(0.16, 0.16, 0.3, 10),
      new THREE.MeshStandardMaterial({ color: '#ff9f2e', emissive: new THREE.Color('#ff8c1a'), emissiveIntensity: 1.6 }),
    );
    beacon.position.set(1.6, 2.95, 0);
    g.add(beacon);
    for (const wx of [1.7, -1.4]) {
      for (const wz of [-1.15, 1.15]) {
        const wheel = new THREE.Mesh(
          new THREE.CylinderGeometry(0.62, 0.62, 0.42, 16),
          standard('#22282a', { roughness: 0.95 }),
        );
        wheel.rotation.x = Math.PI / 2;
        wheel.position.set(wx, 0.62, wz);
        wheel.castShadow = true;
        g.add(wheel);
      }
    }
    g.position.set(x, 0, z);
    g.rotation.y = rotY;
    g.traverse((child) => {
      if (child.isMesh) child.castShadow = true;
    });
    props.add(g);
    return g;
  };
  truck(-13, 9, Math.PI * 0.15);
  truck(12.5, -8, -Math.PI * 0.7);

  const toolbox = (x, z, rotY = 0) => {
    const g = new THREE.Group();
    const body = box(1.5, 0.85, 0.7, PALETTE.red, { metalness: 0.4, roughness: 0.45 });
    body.position.y = 0.45;
    g.add(body);
    const lid = box(1.54, 0.12, 0.74, '#8f2823', { metalness: 0.5 });
    lid.position.y = 0.92;
    g.add(lid);
    const handle = box(0.5, 0.08, 0.08, '#2b3134', { metalness: 0.8 });
    handle.position.y = 1.02;
    g.add(handle);
    g.position.set(x, 0, z);
    g.rotation.y = rotY;
    g.traverse((child) => {
      if (child.isMesh) child.castShadow = true;
    });
    props.add(g);
  };
  toolbox(-4.6, 6.6, 0.4);
  toolbox(5.4, 6.2, -0.3);
  toolbox(3.2, -6.4, 1.1);

  const cone = (x, z) => {
    const g = new THREE.Group();
    const base = box(0.5, 0.06, 0.5, '#23282b');
    g.add(base);
    const body = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.62, 12), standard('#e2541f', { roughness: 0.7 }));
    body.position.y = 0.34;
    g.add(body);
    const stripe = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.16, 0.12, 12), standard('#f2f4f5'));
    stripe.position.y = 0.36;
    g.add(stripe);
    g.position.set(x, 0, z);
    props.add(g);
  };
  for (let i = 0; i < 10; i += 1) {
    const a = (i / 10) * Math.PI * 2;
    cone(Math.cos(a) * 8.4, Math.sin(a) * 8.4);
  }

  const crates = new THREE.Group();
  for (let i = 0; i < 4; i += 1) {
    const c = box(1.2, 1.0, 1.2, '#9c7b3f', { roughness: 0.85 });
    c.position.set(-16 + (i % 2) * 1.35, 0.5 + Math.floor(i / 2) * 1.02, -14);
    c.castShadow = true;
    crates.add(c);
  }
  props.add(crates);

  // scaffolding tower beside the pad
  const scaffold = new THREE.Group();
  const scaffMat = standard('#b6bdbf', { metalness: 0.7, roughness: 0.4 });
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 7, 8), scaffMat);
      pole.position.set(sx * 1.1, 3.5, sz * 1.1);
      scaffold.add(pole);
    }
  }
  for (const y of [2.2, 4.4, 6.6]) {
    for (const sz of [-1, 1]) {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.09, 0.09), scaffMat);
      bar.position.set(0, y, sz * 1.1);
      scaffold.add(bar);
    }
    for (const sx of [-1, 1]) {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.09, 2.3), scaffMat);
      bar.position.set(sx * 1.1, y, 0);
      scaffold.add(bar);
    }
    const deck = box(2.2, 0.08, 2.2, '#8f9799', { metalness: 0.5 });
    deck.position.set(0, y, 0);
    scaffold.add(deck);
  }
  scaffold.position.set(9.4, 0, 3.6);
  props.add(scaffold);

  /* --------------------------------- crew --------------------------------- */
  const crew = [];
  const crewRoutes = [
    { suit: 'orange', points: [new THREE.Vector3(-9, 0, 7), new THREE.Vector3(-4, 0, 10), new THREE.Vector3(4, 0, 9), new THREE.Vector3(9, 0, 5)] },
    { suit: 'blue', points: [new THREE.Vector3(10, 0, -4), new THREE.Vector3(8, 0, 3), new THREE.Vector3(2, 0, 6), new THREE.Vector3(-6, 0, 4)] },
    { suit: 'engineer', points: [new THREE.Vector3(-11, 0, -6), new THREE.Vector3(-3, 0, -8), new THREE.Vector3(5, 0, -9), new THREE.Vector3(11, 0, -6)] },
    { suit: 'eva', points: [new THREE.Vector3(-7.6, 0, 2), new THREE.Vector3(-7.6, 0, -3), new THREE.Vector3(7.4, 0, -2), new THREE.Vector3(7.4, 0, 3)] },
  ];
  crewRoutes.forEach((route, index) => {
    const kerbal = createKerbal({ suit: route.suit, name: `Hangar Crew ${index + 1}` });
    const start = route.points[0].clone();
    kerbal.position.copy(start);
    kerbal.userData.route = route.points;
    kerbal.userData.target = 1;
    kerbal.userData.pause = Math.random() * 2;
    kerbal.userData.speed = 1.5 + Math.random() * 0.5;
    kerbal.userData.inspecting = false;
    kerbal.userData.idle = Math.random() * 6;
    scene.add(kerbal);
    crew.push(kerbal);
  });

  const updateCrew = (dt) => {
    for (const kerbal of crew) {
      const data = kerbal.userData;
      data.idle += dt;
      if (data.pause > 0) {
        data.pause -= dt;
        animateKerbal(kerbal, dt, 0, data.pause < 1.2 && data.pause > 0.2, data.idle);
        if (data.pause <= 0) data.inspecting = false;
        continue;
      }
      const target = data.route[data.target];
      const toTarget = target.clone().sub(kerbal.position);
      toTarget.y = 0;
      const distance = toTarget.length();
      if (distance < 0.35) {
        data.target = (data.target + 1) % data.route.length;
        data.pause = 1.4 + Math.random() * 3.2;
        data.inspecting = Math.random() > 0.45;
        continue;
      }
      toTarget.normalize();
      kerbal.position.addScaledVector(toTarget, data.speed * dt);
      kerbal.rotation.y = Math.atan2(toTarget.x, toTarget.z);
      animateKerbal(kerbal, dt, data.speed, data.inspecting && distance < 1.6, data.idle);
    }
  };

  /* --------------------------------- craft -------------------------------- */
  const craftRoot = new THREE.Group();
  scene.add(craftRoot);

  const nodeGroup = new THREE.Group();
  scene.add(nodeGroup);

  const overlayGroup = new THREE.Group();
  scene.add(overlayGroup);

  let craft = null;
  let mode = 'vab';
  let overlays = { com: false, cot: false, col: false };
  let selectedUid = null;
  let craftHeight = 4;
  let craftLength = 4;

  const cameraState = {
    target: new THREE.Vector3(0, 3, 0),
    radius: 16,
    theta: 0.42,
    phi: 1.16,
  };

  const applyCameraFraming = () => {
    if (mode === 'vab') {
      const h = Math.max(3, craftHeight);
      cameraState.target.set(0, Math.min(h * 0.52, 8), 0);
      cameraState.radius = Math.max(11, Math.min(30, h * 1.25 + 5));
      cameraState.theta = 0.5;
      cameraState.phi = 1.2;
    } else {
      cameraState.target.set(0, 2.1, 0);
      cameraState.radius = Math.max(15, Math.min(34, craftLength * 0.9 + 9));
      cameraState.theta = 0.72;
      cameraState.phi = 1.22;
    }
  };

  const placeCraft = () => {
    if (!craft) return;
    const bounds = craftBounds(craft);
    craftHeight = bounds.height || 4;
    craftLength = bounds.depth || 6;
    if (mode === 'vab') {
      const fit = Math.min(1, 12.5 / Math.max(craftHeight, 1));
      craftRoot.scale.setScalar(fit);
      craftRoot.rotation.set(0, 0.5, 0);
      craftRoot.position.set(0, 0.32, 0);
    } else {
      const fit = Math.min(1, 18 / Math.max(craftLength, 1));
      craftRoot.scale.setScalar(fit);
      craftRoot.rotation.set(0, -Math.PI / 2, 0);
      craftRoot.position.set(0, 1.15, 0.6);
    }
  };

  const buildNodes = () => {
    while (nodeGroup.children.length) {
      const child = nodeGroup.children.pop();
      nodeGroup.remove(child);
      child.geometry?.dispose();
      child.material?.dispose?.();
    }
    if (!craft) return;
    const stack = craft.parts.filter((part) => !part.attachUid);
    if (stack.length === 0) return;
    const layout = craftRoot.userData.layout || [];
    const stackEntries = layout.filter((entry) => !entry.instance?.attachUid);
    if (stackEntries.length === 0) return;
    const topY = Math.max(...stackEntries.map((e) => e.y + (e.height || 1) / 2));
    const bottomY = Math.min(...stackEntries.map((e) => e.y - (e.height || 1) / 2));
    const nodes = [
      new THREE.Vector3(0, topY + 0.35, 0),
      new THREE.Vector3(0, bottomY - 0.35, 0),
    ];
    for (const point of nodes) {
      const node = new THREE.Mesh(
        new THREE.SphereGeometry(0.26, 14, 12),
        new THREE.MeshStandardMaterial({
          color: '#5dff9b',
          emissive: new THREE.Color('#33ff88'),
          emissiveIntensity: 1.5,
          transparent: true,
          opacity: 0.9,
        }),
      );
      node.position.copy(point);
      node.userData.snapNode = true;
      nodeGroup.add(node);
      const halo = new THREE.Mesh(
        new THREE.SphereGeometry(0.44, 12, 10),
        new THREE.MeshBasicMaterial({ color: '#7dffb4', transparent: true, opacity: 0.18 }),
      );
      halo.position.copy(point);
      halo.userData.snapNode = true;
      nodeGroup.add(halo);
    }
  };

  const arrow = (color, origin, dir, length) => {
    const helper = new THREE.ArrowHelper(dir.clone().normalize(), origin, length, color, 0.9, 0.5);
    helper.line.material.linewidth = 2;
    return helper;
  };

  const buildOverlays = () => {
    while (overlayGroup.children.length) {
      const child = overlayGroup.children.pop();
      overlayGroup.remove(child);
    }
    if (!craft || craft.parts.length === 0) return;
    const layout = craftRoot.userData.layout || [];
    if (layout.length === 0) return;

    const totalMass = layout.reduce((sum, e) => sum + (e.def.dryMass || 0), 0) || 1;
    const com = new THREE.Vector3();
    for (const entry of layout) {
      com.addScaledVector(new THREE.Vector3(entry.x, entry.y, entry.z), (entry.def.dryMass || 0) / totalMass);
    }

    if (overlays.com) {
      const sphere = new THREE.Mesh(
        new THREE.SphereGeometry(0.55, 20, 16),
        new THREE.MeshStandardMaterial({
          color: '#ffd83d',
          emissive: new THREE.Color('#ffcc00'),
          emissiveIntensity: 0.7,
          transparent: true,
          opacity: 0.55,
        }),
      );
      sphere.position.copy(com);
      overlayGroup.add(sphere);
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(0.85, 0.03, 8, 32),
        new THREE.MeshBasicMaterial({ color: '#ffe27a' }),
      );
      ring.position.copy(com);
      ring.rotation.x = Math.PI / 2;
      overlayGroup.add(ring);
    }

    const engines = layout.filter((e) => e.def.thrust > 0 && e.def.category !== 'jetengines');
    if (overlays.cot && engines.length > 0) {
      const cot = new THREE.Vector3();
      for (const e of engines) cot.add(new THREE.Vector3(e.x, e.y, e.z));
      cot.multiplyScalar(1 / engines.length);
      const dir = mode === 'vab' ? new THREE.Vector3(0, -1, 0) : new THREE.Vector3(0, 0, 1);
      overlayGroup.add(arrow('#ff4fd8', cot, dir, Math.max(3, craftHeight * 0.5)));
    }

    const liftParts = layout.filter((e) => ['wing', 'fin', 'tailfin', 'canard'].includes(e.def.shape));
    if (overlays.col && liftParts.length > 0) {
      const col = new THREE.Vector3();
      for (const e of liftParts) col.add(new THREE.Vector3(e.x, e.y, e.z));
      col.multiplyScalar(1 / liftParts.length);
      const dir = mode === 'vab' ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(0, 1, 0);
      overlayGroup.add(arrow('#3fd8ff', col, dir, Math.max(2.5, craftHeight * 0.45)));
    }
  };

  const setCraft = (nextCraft) => {
    if (craftRoot.children.length) {
      while (craftRoot.children.length) {
        const child = craftRoot.children.pop();
        craftRoot.remove(child);
        disposeObject(child);
      }
    }
    craft = nextCraft;
    if (!craft) {
      buildNodes();
      buildOverlays();
      return;
    }
    const object = buildCraftObject(craft);
    object.traverse((child) => {
      if (child.isMesh) {
        child.castShadow = true;
        child.receiveShadow = true;
      }
    });
    craftRoot.add(object);
    craftRoot.userData.layout = object.userData.layout;
    placeCraft();
    buildNodes();
    buildOverlays();
    applyCameraFraming();
  };

  const setMode = (nextMode) => {
    mode = nextMode;
    sign.material.map = textTexture(
      mode === 'vab' ? 'VEHICLE ASSEMBLY BUILDING' : 'SPACEPLANE HANGAR',
      { wide: 2048, size: 150 },
    );
    sign.material.needsUpdate = true;
    placeCraft();
    buildNodes();
    buildOverlays();
    applyCameraFraming();
  };

  const setOverlays = (next) => {
    overlays = { ...overlays, ...next };
    buildOverlays();
  };

  const setSelectedUid = (uid) => {
    selectedUid = uid;
    craftRoot.traverse((child) => {
      if (!child.isMesh) return;
      const uid2 = child.parent?.userData?.uid;
      if (child.material?.emissive) {
        const isSel = uid2 === selectedUid;
        child.material.emissiveIntensity = isSel ? 0.55 : 0;
        if (isSel) child.material.emissive = new THREE.Color('#4ea3ff');
      }
    });
  };

  /* --------------------------------- walker -------------------------------- */
  const walker = createWalker({
    scene,
    camera,
    spawn: new THREE.Vector3(0, 0, 11),
    groundHeight: 0,
    bounds: 26,
  });

  let walking = false;
  const startWalk = () => {
    walking = true;
    walker.enable(new THREE.Vector3(0, 0, 11));
  };
  const stopWalk = () => {
    walking = false;
    walker.disable();
    applyCameraFraming();
    onWalkExit?.();
  };

  /* -------------------------------- picking ------------------------------- */
  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  let dragging = false;
  let dragMoved = 0;
  let lastPointer = { x: 0, y: 0 };

  const onPointerDown = (event) => {
    if (walking) return;
    dragging = true;
    dragMoved = 0;
    lastPointer = { x: event.clientX, y: event.clientY };
  };
  const onPointerMove = (event) => {
    if (walking) return;
    if (!dragging) return;
    const dx = event.clientX - lastPointer.x;
    const dy = event.clientY - lastPointer.y;
    dragMoved += Math.abs(dx) + Math.abs(dy);
    lastPointer = { x: event.clientX, y: event.clientY };
    cameraState.theta -= dx * 0.006;
    cameraState.phi = THREE.MathUtils.clamp(cameraState.phi - dy * 0.004, 0.55, 1.52);
  };
  const onPointerUp = (event) => {
    if (walking) return;
    const wasDragging = dragging;
    dragging = false;
    if (!wasDragging || dragMoved > 6) return;
    const rect = renderer.domElement.getBoundingClientRect();
    pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(pointer, camera);
    const nodeHits = raycaster.intersectObjects(nodeGroup.children, false);
    if (nodeHits.length > 0) {
      onNodeClick?.();
      return;
    }
    const hits = raycaster.intersectObjects(craftRoot.children, true);
    if (hits.length > 0) {
      let object = hits[0].object;
      while (object && !object.userData.uid && object.parent) object = object.parent;
      if (object?.userData.uid) onSelectPart?.(object.userData.uid);
    }
  };
  const onWheel = (event) => {
    if (walking) {
      walker.zoom(event.deltaY);
      return;
    }
    cameraState.radius = THREE.MathUtils.clamp(cameraState.radius + event.deltaY * 0.012, 6, 55);
  };
  const onKeyDown = (event) => {
    if (!walking) return;
    if (event.key === 'Escape') {
      stopWalk();
    }
    if (event.key.toLowerCase() === 'g') walker.wave();
    if (event.key.toLowerCase() === 'e') onInspect?.(walker.state.pos);
  };

  const canvas = renderer.domElement;
  canvas.addEventListener('pointerdown', onPointerDown);
  canvas.addEventListener('pointermove', onPointerMove);
  canvas.addEventListener('pointerup', onPointerUp);
  canvas.addEventListener('wheel', onWheel, { passive: true });
  window.addEventListener('keydown', onKeyDown);

  /* --------------------------------- resize ------------------------------- */
  const resize = () => {
    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
  };
  resize();
  const observer = new ResizeObserver(resize);
  observer.observe(container);

  /* ---------------------------------- loop -------------------------------- */
  let raf = 0;
  let last = performance.now();
  let lastShadow = 0;
  let frameAvg = 16;
  let frameSamples = 0;
  let degradeStep = 0;
  const tick = () => {
    raf = requestAnimationFrame(tick);
    const now = performance.now();
    const dt = Math.min(0.05, (now - last) / 1000);

    // Adaptive quality: on software rasterisation or a low-end GPU drop
    // resolution first and then shadows, so UI clicks stay responsive.
    frameAvg = frameAvg * 0.85 + Math.min(400, now - last) * 0.15;
    if (frameSamples < 1000) frameSamples += 1;
    if (frameSamples > 20 && degradeStep === 0 && frameAvg > 60) {
      degradeStep = 1;
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1) * 0.75);
    } else if (degradeStep === 1 && frameAvg > 70) {
      degradeStep = 2;
      renderer.shadowMap.enabled = false;
    }

    last = now;

    updateCrew(dt);
    if (walking) {
      walker.update(dt);
    } else {
      const targetPos = new THREE.Vector3(
        cameraState.target.x + cameraState.radius * Math.sin(cameraState.phi) * Math.sin(cameraState.theta),
        cameraState.target.y + cameraState.radius * Math.cos(cameraState.phi),
        cameraState.target.z + cameraState.radius * Math.sin(cameraState.phi) * Math.cos(cameraState.theta),
      );
      camera.position.lerp(targetPos, Math.min(1, dt * 6));
      camera.lookAt(cameraState.target);
    }
    if (renderer.shadowMap.enabled && now - lastShadow > 200) {
      lastShadow = now;
      renderer.shadowMap.needsUpdate = true;
    }
    renderer.render(scene, camera);
  };
  tick();

  const dispose = () => {
    cancelAnimationFrame(raf);
    observer.disconnect();
    canvas.removeEventListener('pointerdown', onPointerDown);
    canvas.removeEventListener('pointermove', onPointerMove);
    canvas.removeEventListener('pointerup', onPointerUp);
    canvas.removeEventListener('wheel', onWheel);
    window.removeEventListener('keydown', onKeyDown);
    walker.dispose();
    scene.traverse((child) => {
      if (child.isMesh) {
        child.geometry?.dispose();
        if (Array.isArray(child.material)) child.material.forEach((m) => m.dispose?.());
        else child.material?.dispose?.();
      }
    });
    renderer.dispose();
    if (canvas.parentNode) canvas.parentNode.removeChild(canvas);
  };

  applyCameraFraming();

  return {
    setCraft,
    setMode,
    setOverlays,
    setSelectedUid,
    startWalk,
    stopWalk,
    isWalking: () => walking,
    dispose,
  };
}
