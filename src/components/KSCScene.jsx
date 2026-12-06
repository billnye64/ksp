import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitCamera, createRenderer, disposeScene, resizeToDisplay } from '../lib/threeSetup.js';
import { buildCraftObject, createFlagTexture } from '../lib/threeParts.js';
import { starterRocket } from '../lib/craft.js';
import { BUILDINGS, CORE_GROUND, ROADS, coastX } from '../data/buildings.js';
import { createCampusCrew } from '../lib/campus.js';
import { createWalker } from '../lib/kerbal.js';

const WARP_CHOICES = [1, 10, 100];

/* ------------------------------------------------------------------ *
 * materials + primitives
 * ------------------------------------------------------------------ */

const PALETTE = {
  white: '#e9edef',
  offWhite: '#dde3e6',
  gray: '#a7b0b4',
  dark: '#39434a',
  blue: '#2f6fb0',
  yellow: '#e6b53c',
  red: '#bb3a2c',
  concrete: '#b9b7ae',
  asphalt: '#33383c',
  steel: '#8d959a',
  gravel: '#8d8578',
};

const material = (color, options = {}) =>
  new THREE.MeshStandardMaterial({
    color,
    roughness: options.roughness ?? 0.78,
    metalness: options.metalness ?? 0.14,
    ...options,
  });

const MAT = {
  white: material(PALETTE.white),
  offWhite: material(PALETTE.offWhite),
  gray: material(PALETTE.gray),
  dark: material(PALETTE.dark),
  blue: material(PALETTE.blue),
  yellow: material(PALETTE.yellow),
  red: material(PALETTE.red),
  concrete: material(PALETTE.concrete, { roughness: 0.92 }),
  asphalt: material(PALETTE.asphalt, { roughness: 0.95 }),
  steel: material(PALETTE.steel, { metalness: 0.55, roughness: 0.45 }),
  gravel: material(PALETTE.gravel, { roughness: 0.98 }),
  glass: material('#7fd0f0', {
    emissive: '#2f6fb0',
    emissiveIntensity: 0.55,
    roughness: 0.2,
    metalness: 0.6,
  }),
  marking: material('#eef2f4', { roughness: 0.8 }),
  lightYellow: material('#ffd24a', { emissive: '#ffb703', emissiveIntensity: 1.4 }),
  water: material('#0d3b5c', { metalness: 0.55, roughness: 0.14 }),
};

const box = (w, h, d, mat) => new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
const cyl = (rt, rb, h, seg, mat) => new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat);
const sphere = (r, mat, seg = 16) => new THREE.Mesh(new THREE.SphereGeometry(r, seg, Math.max(8, seg / 2)), mat);

/* ------------------------------------------------------------------ *
 * terrain profile
 * ------------------------------------------------------------------ */

const smoothstep = (edge0, edge1, x) => {
  const t = Math.min(1, Math.max(0, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
};

/** Soft rectangle mask that flattens the facility plain. */
function coreMask(x, z) {
  const mx = 1 - smoothstep(0.74, 1, Math.abs(x - 10) / 250);
  const mz = 1 - smoothstep(0.74, 1, Math.abs(z + 30) / 190);
  return Math.min(mx, mz);
}

export function groundHeight(x, z) {
  const coast = coastX(z);
  if (x > coast) {
    // sea bed sloping away eastwards
    return CORE_GROUND - 2 - (x - coast) * 0.5;
  }
  const mask = coreMask(x, z);
  let h = CORE_GROUND;
  // rolling coastal plain
  h += (Math.sin(x * 0.021 + 0.6) * 0.7 + Math.sin(z * 0.018) * 0.5 + Math.sin((x + z) * 0.011) * 0.4) * (1 - mask);
  // beach shelf down to the waterline
  const toCoast = coast - x;
  if (toCoast < 30) {
    const t = 1 - toCoast / 30;
    h = h * (1 - t) + (CORE_GROUND - 2.4) * t;
  }
  // mountain range to the west
  if (x < -215) {
    const t = Math.min(1, (-215 - x) / 210);
    const ridge =
      Math.sin(x * 0.028 + z * 0.009) * 0.5 + Math.sin(z * 0.041 - x * 0.013) * 0.5;
    const roughness = Math.sin(x * 0.11) * Math.cos(z * 0.09) * 0.5 + Math.sin(z * 0.19) * 0.25;
    h += Math.pow(t, 1.45) * (86 + ridge * 38) + Math.pow(t, 2.1) * roughness * 16;
  }
  return h;
}

function terrainColor(h, x, z) {
  const noise = Math.sin(x * 0.31 + z * 0.17) * 0.5 + Math.sin(z * 0.23 - x * 0.11) * 0.5;
  if (h < 0.4) return new THREE.Color('#7d7460');
  if (h < 1.25) return new THREE.Color('#cdbb8f').offsetHSL(0, 0, noise * 0.03);
  if (h < 3.4) return new THREE.Color('#5a8a48').offsetHSL(0, 0, noise * 0.035);
  if (h < 26) return new THREE.Color('#3f6f3c').offsetHSL(0.01, 0, noise * 0.04);
  if (h < 48) return new THREE.Color('#5c6b45').offsetHSL(0, 0, noise * 0.04);
  if (h < 74) return new THREE.Color('#77705f').offsetHSL(0, 0, noise * 0.05);
  if (h < 96) return new THREE.Color('#8d8578').offsetHSL(0, 0, noise * 0.06);
  return new THREE.Color('#c6c2b6');
}

function buildTerrain() {
  const width = 1180;
  const depth = 1080;
  const segX = 190;
  const segZ = 172;
  const geometry = new THREE.PlaneGeometry(width, depth, segX, segZ);
  geometry.rotateX(-Math.PI / 2);
  geometry.translate(30, 0, -20);

  const position = geometry.attributes.position;
  const colors = new Float32Array(position.count * 3);
  for (let i = 0; i < position.count; i += 1) {
    const x = position.getX(i);
    const z = position.getZ(i);
    const h = groundHeight(x, z);
    position.setY(i, h);
    const color = terrainColor(h, x, z);
    colors[i * 3] = color.r;
    colors[i * 3 + 1] = color.g;
    colors[i * 3 + 2] = color.b;
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geometry.computeVertexNormals();

  const mesh = new THREE.Mesh(
    geometry,
    new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.96, metalness: 0.02 }),
  );
  mesh.receiveShadow = true;
  return mesh;
}

function buildOcean() {
  const geometry = new THREE.PlaneGeometry(1500, 1900, 1, 1);
  geometry.rotateX(-Math.PI / 2);
  const mesh = new THREE.Mesh(geometry, MAT.water);
  mesh.position.set(520, 0.06, -20);
  mesh.receiveShadow = false;
  return mesh;
}

/** Foam ribbon that follows the shoreline. */
function buildFoam() {
  const points = [];
  const positions = [];
  const indices = [];
  let index = 0;
  for (let z = -520; z <= 520; z += 12) {
    const x = coastX(z) - 1.5;
    points.push([x, z]);
  }
  points.forEach(([x, z]) => {
    positions.push(x - 3.5, 0.14, z);
    positions.push(x + 3.5, 0.14, z);
    if (index > 0) {
      const a = (index - 1) * 2;
      indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
    index += 1;
  });
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  const mesh = new THREE.Mesh(
    geometry,
    new THREE.MeshBasicMaterial({
      color: '#dff1f8',
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
  );
  return mesh;
}

/* ------------------------------------------------------------------ *
 * facilities
 * ------------------------------------------------------------------ */

function buildVab(def) {
  const g = new THREE.Group();
  const [w, h, d] = def.size;
  const hall = box(w, h, d, MAT.white);
  hall.position.y = h / 2;
  g.add(hall);

  for (let i = 0; i < 7; i += 1) {
    const pilaster = box(2.4, h * 0.95, 1, MAT.offWhite);
    pilaster.position.set(-w / 2 + 3 + (i * (w - 6)) / 6, h * 0.48, d / 2 + 0.3);
    g.add(pilaster);
  }

  const blueTrim = box(w + 1.2, 2.6, d + 1.2, MAT.blue);
  blueTrim.position.y = h - 4.5;
  g.add(blueTrim);
  const yellowTrim = box(w + 1.4, 1.5, d + 1.4, MAT.yellow);
  yellowTrim.position.y = h * 0.34;
  g.add(yellowTrim);

  const door = box(w * 0.5, h * 0.66, 1.4, MAT.dark);
  door.position.set(0, h * 0.33, d / 2 + 0.9);
  g.add(door);
  for (let i = 1; i < 5; i += 1) {
    const seam = box(0.4, h * 0.66, 0.5, MAT.gray);
    seam.position.set(-w * 0.25 + (i * w * 0.5) / 5, h * 0.33, d / 2 + 1.7);
    g.add(seam);
  }

  [-w * 0.22, w * 0.22].forEach((x) => {
    const helipad = cyl(6.6, 6.6, 0.7, 22, MAT.concrete);
    helipad.position.set(x, h + 0.45, 0);
    g.add(helipad);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(5.7, 0.34, 8, 26), MAT.yellow);
    ring.rotation.x = Math.PI / 2;
    ring.position.set(x, h + 0.85, 0);
    g.add(ring);
  });

  const bay = box(18, 26, 30, MAT.offWhite);
  bay.position.set(-w / 2 - 9, 13, 0);
  g.add(bay);
  const bayRoof = box(19, 1.2, 31, MAT.gray);
  bayRoof.position.set(-w / 2 - 9, 26.6, 0);
  g.add(bayRoof);
  const bayDoor = box(1.2, 18, 14, MAT.dark);
  bayDoor.position.set(-w / 2 - 18.2, 9, 0);
  g.add(bayDoor);

  [
    [-w * 0.3, 0, 8],
    [0, 0, -10],
    [w * 0.28, 0, 12],
  ].forEach(([x, , z]) => {
    const unit = box(6, 2.4, 6, MAT.gray);
    unit.position.set(x, h + 1.4, z);
    g.add(unit);
  });

  return g;
}

function buildPad(def) {
  const g = new THREE.Group();
  const base = cyl(20, 22, 3.4, 8, MAT.concrete);
  base.position.y = 1.7;
  g.add(base);
  const deck = cyl(15.6, 15.6, 1, 8, material('#d2cec4', { roughness: 0.9 }));
  deck.position.y = 3.9;
  g.add(deck);

  const trench = box(7, 1.2, 30, MAT.dark);
  trench.position.set(0, 4.5, 0);
  g.add(trench);

  const wedge = box(6, 9, 15, material('#9c9a92', { roughness: 0.9 }));
  wedge.rotation.z = 0.52;
  wedge.position.set(-11.5, 6.4, 0);
  g.add(wedge);
  const wedge2 = wedge.clone();
  wedge2.rotation.z = -0.52;
  wedge2.position.x = 11.5;
  g.add(wedge2);

  [
    [-4.5, -4.5],
    [4.5, -4.5],
    [-4.5, 4.5],
    [4.5, 4.5],
  ].forEach(([x, z]) => {
    const leg = box(1.7, 6.4, 1.7, material('#7c7a72'));
    leg.position.set(x, 7.6, z);
    g.add(leg);
  });
  const mount = box(11, 1, 11, material('#8b8981'));
  mount.position.y = 11;
  g.add(mount);

  // Red steel launch gantry
  const tower = new THREE.Group();
  const towerHeight = 42;
  [
    [-3, -3],
    [3, -3],
    [-3, 3],
    [3, 3],
  ].forEach(([x, z]) => {
    const column = box(1.1, towerHeight, 1.1, MAT.red);
    column.position.set(x, towerHeight / 2, z);
    tower.add(column);
  });
  for (let i = 1; i < 11; i += 1) {
    const y = (i * towerHeight) / 11;
    const beamA = box(7, 0.5, 0.5, MAT.red);
    beamA.position.set(0, y, -3);
    tower.add(beamA);
    const beamB = beamA.clone();
    beamB.position.z = 3;
    tower.add(beamB);
    const beamC = box(0.5, 0.5, 7, MAT.red);
    beamC.position.set(-3, y, 0);
    tower.add(beamC);
    const beamD = beamC.clone();
    beamD.position.x = 3;
    tower.add(beamD);
  }
  const crane = box(15, 1.1, 1.4, MAT.red);
  crane.position.set(5, towerHeight, 0);
  tower.add(crane);
  const craneTip = box(1.2, 3, 1.2, MAT.yellow);
  craneTip.position.set(12, towerHeight - 1.6, 0);
  tower.add(craneTip);
  const swingArm = box(9, 1, 1.6, MAT.red);
  swingArm.position.set(-6.5, towerHeight * 0.62, 0);
  tower.add(swingArm);
  tower.position.set(13.5, 4, 0);
  g.add(tower);

  // White water deluge tower + pipework
  const deluge = cyl(1.9, 2.4, 30, 14, MAT.white);
  deluge.position.set(-16, 19, -15);
  g.add(deluge);
  const delugeTop = sphere(2.7, MAT.white, 16);
  delugeTop.position.set(-16, 34.6, -15);
  g.add(delugeTop);
  const pipe = cyl(0.55, 0.55, 16, 8, MAT.steel);
  pipe.rotation.z = Math.PI / 2;
  pipe.position.set(-8, 27, -15);
  g.add(pipe);
  const downPipe = cyl(0.4, 0.4, 12, 8, MAT.steel);
  downPipe.position.set(-6, 21, -15);
  g.add(downPipe);

  [
    [-19, -19],
    [19, -19],
    [0, 21],
  ].forEach(([x, z]) => {
    const mast = cyl(0.3, 0.55, 48, 8, MAT.steel);
    mast.position.set(x, 27, z);
    g.add(mast);
    const tip = sphere(0.8, MAT.gray, 8);
    tip.position.set(x, 51, z);
    g.add(tip);
  });

  return g;
}

function buildSph(def) {
  const g = new THREE.Group();
  const [w, h, d] = def.size;
  const body = box(w, h * 0.62, d, MAT.offWhite);
  body.position.y = (h * 0.62) / 2;
  g.add(body);

  const roof = cyl(d / 2, d / 2, w, 26, material('#cfd6d9', { roughness: 0.7 }));
  roof.rotation.z = Math.PI / 2;
  roof.position.y = h * 0.62;
  g.add(roof);

  const stripe = box(w + 0.8, 1.8, d + 0.8, MAT.blue);
  stripe.position.y = h * 0.22;
  g.add(stripe);

  const door = box(1.2, h * 0.44, d * 0.5, MAT.dark);
  door.position.set(w / 2 + 0.5, h * 0.26, 0);
  g.add(door);

  const tower = box(9, 17, 9, MAT.white);
  tower.position.set(w * 0.26, 8.5, -d / 2 - 3);
  g.add(tower);
  const cab = box(9.6, 3.2, 9.6, MAT.glass);
  cab.position.set(w * 0.26, 14, -d / 2 - 3);
  g.add(cab);
  const cap = box(10.4, 1, 10.4, MAT.gray);
  cap.position.set(w * 0.26, 17.4, -d / 2 - 3);
  g.add(cap);

  return g;
}

function buildRunway(def) {
  const g = new THREE.Group();
  const [len, , wid] = def.size;
  const shoulder = box(len, 0.34, wid + 6, material('#4a4f52', { roughness: 0.95 }));
  shoulder.position.y = 0.17;
  g.add(shoulder);
  const surface = box(len, 0.42, wid, MAT.asphalt);
  surface.position.y = 0.4;
  g.add(surface);

  [-1, 1].forEach((side) => {
    for (let i = 0; i < 8; i += 1) {
      const bar = box(2.6, 0.08, 1.9, MAT.marking);
      bar.position.set(side * (len / 2 - 7), 0.63, -wid / 2 + 2.8 + i * 3.3);
      g.add(bar);
    }
  });

  for (let x = -len / 2 + 18; x < len / 2 - 18; x += 12) {
    const dash = box(5.5, 0.08, 1.2, MAT.marking);
    dash.position.set(x, 0.63, 0);
    g.add(dash);
  }

  [-1, 1].forEach((side) => {
    const line = box(len - 10, 0.08, 0.9, MAT.marking);
    line.position.set(0, 0.63, side * (wid / 2 - 1.7));
    g.add(line);
  });

  // Yellow approach lights continuing east over the coast
  for (let i = 0; i < 8; i += 1) {
    const x = len / 2 + 9 + i * 8;
    const pylon = box(0.5, 1.7, 0.5, MAT.steel);
    pylon.position.set(x, 0.6, 0);
    g.add(pylon);
    const lamp = box(1.3, 0.5, 1.3, MAT.lightYellow);
    lamp.position.set(x, 1.7, 0);
    g.add(lamp);
  }

  return g;
}

function buildAstronaut(def) {
  const g = new THREE.Group();
  const radius = 17;
  const height = 12;
  const shell = new THREE.Mesh(
    new THREE.CylinderGeometry(radius, radius, height, 40, 1, true, Math.PI * 0.12, Math.PI * 0.9),
    material(PALETTE.white, { side: THREE.DoubleSide, roughness: 0.55 }),
  );
  shell.position.y = height / 2;
  g.add(shell);

  const glass = new THREE.Mesh(
    new THREE.CylinderGeometry(radius * 0.99, radius * 0.99, height * 0.5, 40, 1, true, Math.PI * 0.18, Math.PI * 0.78),
    material('#7fd0f0', {
      side: THREE.DoubleSide,
      emissive: '#2f6fb0',
      emissiveIntensity: 0.6,
      roughness: 0.2,
      metalness: 0.5,
    }),
  );
  glass.position.y = height * 0.36;
  g.add(glass);

  const roofRing = new THREE.Mesh(
    new THREE.TorusGeometry(radius, 0.85, 8, 40, Math.PI * 0.9),
    material('#cfd6d9'),
  );
  roofRing.rotation.x = Math.PI / 2;
  roofRing.rotation.z = Math.PI * 0.12;
  roofRing.position.y = height;
  g.add(roofRing);

  const atrium = box(13, 9, 9, material('#cfe9f5', {
    emissive: '#3f8fc0',
    emissiveIntensity: 0.4,
    roughness: 0.25,
    metalness: 0.4,
  }));
  atrium.position.set(0, 4.5, radius * 0.55);
  g.add(atrium);

  const plaza = cyl(21, 21, 0.45, 30, material('#c9c4b4', { roughness: 0.9 }));
  plaza.position.y = 0.22;
  g.add(plaza);

  [
    [-8, radius * 0.9],
    [0, radius * 1.1],
    [8, radius * 0.9],
  ].forEach(([x, z], i) => {
    const pole = cyl(0.16, 0.16, 9 + i, 6, MAT.steel);
    pole.position.set(x, (9 + i) / 2, z);
    g.add(pole);
  });

  return g;
}

function buildRnd(def) {
  const g = new THREE.Group();
  const lab = box(20, 9, 16, MAT.white);
  lab.position.y = 4.5;
  g.add(lab);
  const labRoof = box(21, 0.8, 17, MAT.gray);
  labRoof.position.y = 9.4;
  g.add(labRoof);

  [
    [-13, 2, 8],
    [7, 3, 9.5],
    [15, -9, 6.5],
  ].forEach(([x, z, r]) => {
    const base = cyl(r, r, 1.8, 18, MAT.gray);
    base.position.set(x, 0.9, z);
    g.add(base);
    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(r, 16, 9, 0, Math.PI * 2, 0, Math.PI / 2),
      material(PALETTE.white, { flatShading: true, roughness: 0.6, metalness: 0.2 }),
    );
    dome.position.set(x, 1.8, z);
    dome.castShadow = true;
    g.add(dome);
  });

  // Elevated walkway between domes and lab
  const walk = box(24, 0.8, 3.2, MAT.offWhite);
  walk.position.set(-2, 8.2, -11);
  g.add(walk);
  [-10, 0, 10].forEach((x) => {
    const pillar = cyl(0.5, 0.5, 8, 8, MAT.steel);
    pillar.position.set(x, 4, -11);
    g.add(pillar);
  });
  [-11, 11].forEach((x) => {
    const rail = box(0.2, 1.2, 3.2, MAT.gray);
    rail.position.set(x, 9.2, -11);
    g.add(rail);
  });

  // Wind tunnel
  const tunnel = new THREE.Mesh(
    new THREE.CylinderGeometry(3.8, 3.8, 24, 20, 1, true),
    material('#b9c2c6', { side: THREE.DoubleSide, metalness: 0.45, roughness: 0.4 }),
  );
  tunnel.rotation.z = Math.PI / 2;
  tunnel.position.set(-4, 13, 13);
  g.add(tunnel);
  [-10, 2].forEach((x) => {
    const support = box(1, 13, 2, MAT.gray);
    support.position.set(x, 6.5, 13);
    g.add(support);
  });

  // Bridge structure
  const bridge = box(1.4, 6, 16, MAT.offWhite);
  bridge.position.set(15, 6, -2);
  g.add(bridge);

  return g;
}

function buildTracking(def) {
  const g = new THREE.Group();
  const bunker = box(20, 6, 14, material('#cfd6d9'));
  bunker.position.y = 3;
  g.add(bunker);
  const bunkerRoof = box(21, 0.8, 15, MAT.gray);
  bunkerRoof.position.y = 6.4;
  g.add(bunkerRoof);

  const pivots = [];
  [
    [-11, 7, 9.2],
    [5, -9, 7.6],
    [13, 8, 6.2],
  ].forEach(([x, z, r], i) => {
    const pedestal = cyl(2.2, 2.8, 6, 12, MAT.gray);
    pedestal.position.set(x, 3, z);
    g.add(pedestal);

    const pivot = new THREE.Group();
    pivot.position.set(x, 7.2, z);
    const yoke = box(1.1, 4.4, 1.1, MAT.steel);
    yoke.position.y = 1.4;
    pivot.add(yoke);

    const dish = new THREE.Mesh(
      new THREE.SphereGeometry(r, 24, 14, 0, Math.PI * 2, 0, Math.PI * 0.42),
      material(PALETTE.white, { side: THREE.DoubleSide, roughness: 0.45, metalness: 0.35 }),
    );
    dish.position.set(0, 3.6, 0);
    dish.rotation.x = -0.9;
    dish.castShadow = true;
    pivot.add(dish);

    const feed = cyl(0.22, 0.22, r * 0.95, 6, MAT.steel);
    feed.position.set(0, 3.6 + r * 0.42, r * 0.18);
    feed.rotation.x = -0.9;
    pivot.add(feed);

    pivot.userData.spin = i % 2 === 0 ? 0.18 : -0.13;
    pivots.push(pivot);
    g.add(pivot);
  });

  g.userData.pivots = pivots;
  return g;
}

function buildAdmin(def) {
  const g = new THREE.Group();
  const main = box(30, 12, 20, MAT.white);
  main.position.y = 6;
  g.add(main);

  for (let i = 0; i < 6; i += 1) {
    const column = cyl(0.95, 0.95, 11, 12, material('#f2f5f6'));
    column.position.set(-12 + i * 4.8, 5.5, 10.8);
    g.add(column);
  }
  const pediment = box(32, 2.6, 22, MAT.offWhite);
  pediment.position.y = 12.7;
  g.add(pediment);
  const roof = box(31, 1, 21, MAT.gray);
  roof.position.y = 14.3;
  g.add(roof);

  for (let i = 0; i < 4; i += 1) {
    const step = box(30 - i * 0.7, 0.5, 2.4 + i * 1.1, material('#cfcbc2', { roughness: 0.9 }));
    step.position.set(0, 0.25 + i * 0.5, 12 + i * 0.6);
    g.add(step);
  }

  const poolRim = box(21, 0.9, 10, material('#cfcbc2', { roughness: 0.9 }));
  poolRim.position.set(0, 0.45, 25);
  g.add(poolRim);
  const pool = box(19.4, 0.7, 8.4, material('#3f8fc0', { metalness: 0.65, roughness: 0.12 }));
  pool.position.set(0, 0.7, 25);
  g.add(pool);

  return g;
}

function buildMission(def) {
  const g = new THREE.Group();
  const body = box(26, 10, 20, MAT.offWhite);
  body.position.y = 5;
  g.add(body);
  const glass = box(21, 5.4, 0.7, MAT.glass);
  glass.position.set(0, 5, 10.3);
  g.add(glass);
  const roof = box(27, 1, 21, MAT.gray);
  roof.position.y = 10.4;
  g.add(roof);

  const dish = new THREE.Mesh(
    new THREE.SphereGeometry(3.4, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.45),
    material(PALETTE.white, { side: THREE.DoubleSide, metalness: 0.3, roughness: 0.5 }),
  );
  dish.position.set(8, 12.4, -4);
  dish.rotation.x = -1;
  g.add(dish);
  const mast = cyl(0.22, 0.22, 9, 6, MAT.steel);
  mast.position.set(-9, 15, 4);
  g.add(mast);

  return g;
}

function buildFlag(def) {
  const g = new THREE.Group();
  const pole = cyl(0.22, 0.3, def.size[1], 10, MAT.steel);
  pole.position.y = def.size[1] / 2;
  g.add(pole);
  const base = cyl(1.6, 2, 0.6, 12, MAT.concrete);
  base.position.y = 0.3;
  g.add(base);
  const flagMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(6, 3.6, 8, 1),
    new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.9 }),
  );
  flagMesh.position.set(3.1, def.size[1] - 2.6, 0);
  flagMesh.name = 'flag-cloth';
  g.add(flagMesh);
  return g;
}

/**
 * Aerodynamics Wind Tunnel: a steel test chamber with a glass viewing band, a
 * turbine intake ring at the front, a diffuser duct at the back and a small
 * control cabin. Clicking it opens the /windtunnel aero screen.
 */
function buildWindTunnel(def) {
  const g = new THREE.Group();
  const [w, h, d] = def.size;
  const steel = new THREE.MeshStandardMaterial({ color: '#c9d6e4', metalness: 0.45, roughness: 0.4 });
  const darkSteel = new THREE.MeshStandardMaterial({ color: '#3d4757', metalness: 0.6, roughness: 0.45 });
  const glass = new THREE.MeshStandardMaterial({
    color: '#7fd4ff',
    metalness: 0.1,
    roughness: 0.12,
    transparent: true,
    opacity: 0.42,
    emissive: '#2b6f96',
    emissiveIntensity: 0.5,
  });
  const accent = new THREE.MeshStandardMaterial({
    color: def.accent || '#62c9f5',
    emissive: def.accent || '#62c9f5',
    emissiveIntensity: 0.7,
    metalness: 0.3,
    roughness: 0.5,
  });

  // concrete apron
  const apron = new THREE.Mesh(new THREE.BoxGeometry(w + 6, 0.5, d + 5), new THREE.MeshStandardMaterial({ color: '#8d949c', roughness: 0.9 }));
  apron.position.y = 0.25;
  apron.receiveShadow = true;
  g.add(apron);

  const radius = h * 0.4;
  const tubeLen = w * 0.68;

  // main chamber barrel, lying along x
  const chamber = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, tubeLen, 26, 1, false), steel);
  chamber.rotation.z = Math.PI / 2;
  chamber.position.set(0, h * 0.46, 0);
  chamber.castShadow = true;
  g.add(chamber);

  // glass viewing band on both sides
  const band = new THREE.Mesh(new THREE.CylinderGeometry(radius * 1.03, radius * 1.03, tubeLen * 0.62, 26, 1, true), glass);
  band.rotation.z = Math.PI / 2;
  band.position.copy(chamber.position);
  g.add(band);

  // turbine intake ring + blades at the front (-x, facing the airflow)
  const ring = new THREE.Mesh(new THREE.TorusGeometry(radius * 1.02, radius * 0.11, 10, 28), darkSteel);
  ring.rotation.y = Math.PI / 2;
  ring.position.set(-tubeLen / 2, h * 0.46, 0);
  g.add(ring);
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.16, radius * 0.16, 0.7, 12), accent);
  hub.rotation.z = Math.PI / 2;
  hub.position.copy(ring.position);
  g.add(hub);
  for (let i = 0; i < 8; i += 1) {
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.18, radius * 1.5, radius * 0.3), steel);
    blade.position.copy(ring.position);
    blade.rotation.x = (i / 8) * Math.PI * 2;
    g.add(blade);
  }

  // rear diffuser duct
  const diffuser = new THREE.Mesh(new THREE.CylinderGeometry(radius * 1.18, radius * 0.9, tubeLen * 0.3, 24), darkSteel);
  diffuser.rotation.z = Math.PI / 2;
  diffuser.position.set(tubeLen * 0.56, h * 0.46, 0);
  g.add(diffuser);

  // support saddles
  [-0.28, 0.28].forEach((f) => {
    const saddle = new THREE.Mesh(new THREE.BoxGeometry(1.4, h * 0.42, d * 0.42), darkSteel);
    saddle.position.set(tubeLen * f, h * 0.2, 0);
    saddle.castShadow = true;
    g.add(saddle);
  });

  // control cabin alongside the chamber
  const cabin = new THREE.Mesh(new THREE.BoxGeometry(w * 0.22, h * 0.5, d * 0.34), steel);
  cabin.position.set(w * 0.14, h * 0.25, d * 0.34);
  cabin.castShadow = true;
  g.add(cabin);
  const cabinGlass = new THREE.Mesh(new THREE.BoxGeometry(w * 0.19, h * 0.16, 0.2), glass);
  cabinGlass.position.set(w * 0.14, h * 0.32, d * 0.34 + d * 0.17);
  g.add(cabinGlass);

  // roof signage strip
  const sign = new THREE.Mesh(new THREE.BoxGeometry(w * 0.5, 0.9, 0.5), accent);
  sign.position.set(0, h * 0.92, -d * 0.18);
  g.add(sign);

  return g;
}

const BUILDERS = {
  vab: buildVab,
  pad: buildPad,
  sph: buildSph,
  runway: buildRunway,
  astronaut: buildAstronaut,
  rnd: buildRnd,
  tracking: buildTracking,
  admin: buildAdmin,
  mission: buildMission,
  flag: buildFlag,
  windtunnel: buildWindTunnel,
};

/* ------------------------------------------------------------------ *
 * roads
 * ------------------------------------------------------------------ */

function buildRoads() {
  const group = new THREE.Group();
  ROADS.forEach((road) => {
    const [x1, z1] = road.from;
    const [x2, z2] = road.to;
    const dx = x2 - x1;
    const dz = z2 - z1;
    const length = Math.hypot(dx, dz);
    const angle = Math.atan2(dx, dz);

    const surfaceMat =
      road.kind === 'gravel'
        ? MAT.gravel
        : road.kind === 'taxiway'
          ? material('#33383c', { roughness: 0.95 })
          : MAT.asphalt;

    const surface = box(road.width, 0.3, length, surfaceMat);
    surface.position.set((x1 + x2) / 2, CORE_GROUND + 0.16, (z1 + z2) / 2);
    surface.rotation.y = angle;
    surface.receiveShadow = true;
    group.add(surface);

    if (road.kind === 'gravel') {
      [-0.28, 0.28].forEach((offset) => {
        const track = box(road.width * 0.22, 0.06, length, material('#736c60', { roughness: 1 }));
        track.position.set(
          (x1 + x2) / 2 + Math.cos(angle) * offset * road.width,
          CORE_GROUND + 0.33,
          (z1 + z2) / 2 - Math.sin(angle) * offset * road.width,
        );
        track.rotation.y = angle;
        group.add(track);
      });
    } else {
      const dashes = Math.max(1, Math.floor(length / 14));
      for (let i = 0; i < dashes; i += 1) {
        const t = (i + 0.5) / dashes;
        const dash = box(0.35, 0.05, 4.5, MAT.marking);
        dash.position.set(x1 + dx * t, CORE_GROUND + 0.33, z1 + dz * t);
        dash.rotation.y = angle;
        group.add(dash);
      }
    }
  });
  return group;
}

/* ------------------------------------------------------------------ *
 * scatter: trees + rocks
 * ------------------------------------------------------------------ */

function scatterNature() {
  const group = new THREE.Group();
  const treeCount = 190;
  const trunkGeo = new THREE.CylinderGeometry(0.35, 0.5, 3.2, 6);
  const canopyGeo = new THREE.ConeGeometry(2.6, 7, 7);
  const trunks = new THREE.InstancedMesh(trunkGeo, material('#4a3a2a', { roughness: 1 }), treeCount);
  const canopies = new THREE.InstancedMesh(
    canopyGeo,
    material('#2f5a2f', { roughness: 1, flatShading: true }),
    treeCount,
  );
  const dummy = new THREE.Object3D();
  let placed = 0;
  let attempts = 0;
  while (placed < treeCount && attempts < treeCount * 14) {
    attempts += 1;
    const x = -430 + Math.random() * 700;
    const z = -430 + Math.random() * 720;
    const h = groundHeight(x, z);
    if (h < 1.4 || h > 30) continue;
    const nearBuilding = BUILDINGS.some((b) => {
      const dx = x - b.position[0];
      const dz = z - b.position[1];
      return Math.hypot(dx, dz) < Math.max(b.size[0], b.size[2]) * 0.9 + 16;
    });
    if (nearBuilding) continue;
    // keep the runway clear
    if (Math.abs(z - 112) < 34 && x > -30 && x < 260) continue;
    const scale = 0.7 + Math.random() * 0.9;
    dummy.position.set(x, h + 1.6 * scale, z);
    dummy.rotation.y = Math.random() * Math.PI;
    dummy.scale.setScalar(scale);
    dummy.updateMatrix();
    trunks.setMatrixAt(placed, dummy.matrix);
    dummy.position.y = h + 5 * scale;
    dummy.updateMatrix();
    canopies.setMatrixAt(placed, dummy.matrix);
    placed += 1;
  }
  trunks.count = placed;
  canopies.count = placed;
  trunks.castShadow = true;
  canopies.castShadow = true;
  group.add(trunks, canopies);

  const rockCount = 70;
  const rocks = new THREE.InstancedMesh(
    new THREE.IcosahedronGeometry(1.6, 0),
    material('#7d766a', { flatShading: true, roughness: 1 }),
    rockCount,
  );
  let rocksPlaced = 0;
  let rockAttempts = 0;
  while (rocksPlaced < rockCount && rockAttempts < rockCount * 12) {
    rockAttempts += 1;
    const x = -480 + Math.random() * 320;
    const z = -420 + Math.random() * 780;
    const h = groundHeight(x, z);
    if (h < 2) continue;
    dummy.position.set(x, h + 0.6, z);
    dummy.rotation.set(Math.random(), Math.random() * Math.PI, Math.random() * 0.4);
    dummy.scale.setScalar(0.6 + Math.random() * 1.8);
    dummy.updateMatrix();
    rocks.setMatrixAt(rocksPlaced, dummy.matrix);
    rocksPlaced += 1;
  }
  rocks.count = rocksPlaced;
  rocks.castShadow = true;
  group.add(rocks);

  return group;
}

/* ------------------------------------------------------------------ *
 * sky
 * ------------------------------------------------------------------ */

function buildSky() {
  const geometry = new THREE.SphereGeometry(1400, 32, 20);
  const mesh = new THREE.Mesh(
    geometry,
    new THREE.ShaderMaterial({
      uniforms: {
        topColor: { value: new THREE.Color('#1f5f96') },
        horizonColor: { value: new THREE.Color('#bcd8e4') },
      },
      vertexShader: `
        varying vec3 vWorld;
        void main() {
          vWorld = (modelMatrix * vec4(position, 1.0)).xyz;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform vec3 topColor;
        uniform vec3 horizonColor;
        varying vec3 vWorld;
        void main() {
          vec3 dir = normalize(vWorld - cameraPosition);
          float t = smoothstep(-0.02, 0.55, dir.y);
          gl_FragColor = vec4(mix(horizonColor, topColor, t), 1.0);
        }
      `,
      side: THREE.BackSide,
      depthWrite: false,
    }),
  );
  mesh.name = 'sky';
  return mesh;
}

/* ------------------------------------------------------------------ *
 * component
 * ------------------------------------------------------------------ */

/**
 * Compose the complete daylight Kerbal Space Center peninsula as one group.
 * Used by the flight scene so launches happen on the real campus (terrain,
 * ocean, roads, nature, sky and every facility) instead of an empty grid.
 */
export function buildCampusWorld() {
  const world = new THREE.Group();
  world.name = 'ksc-campus';
  world.add(buildTerrain());
  world.add(buildOcean());
  world.add(buildFoam());
  world.add(buildRoads());
  world.add(scatterNature());
  world.add(buildSky());
  BUILDINGS.forEach((def) => {
    const builder = BUILDERS[def.kind];
    if (!builder) return;
    const group = builder(def);
    group.position.set(def.position[0], CORE_GROUND, def.position[1]);
    group.userData.buildingId = def.id;
    world.add(group);
  });
  return world;
}

export default function KSCScene({
  onSelect,
  selectedId,
  warp = 1,
  onWarpChange,
  flag,
  agencyName,
  quality = 'high',
  walkMode = false,
  onWalkExit,
  onWalkEnter,
  onInspect,
  onBoard,
  onReady,
}) {
  const canvasRef = useRef(null);
  const wrapRef = useRef(null);
  const labelRefs = useRef(new Map());
  const apiRef = useRef(null);
  const [hover, setHover] = useState(null);
  const [walkActive, setWalkActive] = useState(false);

  // Keep the latest callbacks/selection in refs so the heavy scene setup below
  // runs once instead of rebuilding the whole peninsula on every selection.
  const propsRef = useRef({ onSelect, selectedId, warp });
  propsRef.current = { onSelect, selectedId, warp, onWalkExit, onWalkEnter, onInspect, onBoard };

  useEffect(() => {
    const canvas = canvasRef.current;
    const wrap = wrapRef.current;
    if (!canvas || !wrap) return undefined;

    const lowQuality = quality === 'low';
    const renderer = createRenderer(canvas, {
      antialias: !lowQuality,
      shadows: !lowQuality,
      pixelRatio: lowQuality ? 1 : Math.min(window.devicePixelRatio || 1, 2),
    });
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    // The campus is almost entirely static, so the shadow map is refreshed a few
    // times a second instead of every frame. Re-rendering the whole peninsula
    // into a shadow map on every frame is what starved the main thread.
    renderer.shadowMap.autoUpdate = false;
    renderer.shadowMap.needsUpdate = true;

    const scene = new THREE.Scene();
    scene.fog = new THREE.Fog('#bcd8e4', 520, 1500);

    const camera = new THREE.PerspectiveCamera(48, 1, 1, 3000);
    const orbit = new OrbitCamera(camera, canvas, {
      target: new THREE.Vector3(0, 6, -40),
      distance: 330,
      theta: 0.2,
      phi: 1.02,
      minDistance: 70,
      maxDistance: 760,
      maxPhi: Math.PI / 2 - 0.12,
      onMove: (moved) => {
        if (moved > 6) apiRef.current.dragged = true;
      },
    });

    // Sky + light
    const sky = buildSky();
    scene.add(sky);

    const hemi = new THREE.HemisphereLight('#cfe8f5', '#3d5a3a', 1.05);
    scene.add(hemi);
    const sun = new THREE.DirectionalLight('#fff3dc', 2.5);
    sun.castShadow = !lowQuality;
    sun.shadow.mapSize.set(lowQuality ? 512 : 2048, lowQuality ? 512 : 2048);
    sun.shadow.camera.near = 10;
    sun.shadow.camera.far = 900;
    sun.shadow.camera.left = -250;
    sun.shadow.camera.right = 250;
    sun.shadow.camera.top = 250;
    sun.shadow.camera.bottom = -250;
    sun.shadow.bias = -0.0006;
    scene.add(sun);
    scene.add(sun.target);
    sun.target.position.set(0, 0, -20);

    // Terrain, ocean, shoreline
    scene.add(buildTerrain());
    scene.add(buildOcean());
    scene.add(buildFoam());

    // Facilities
    const facilityGroups = new Map();
    BUILDINGS.forEach((def) => {
      const builder = BUILDERS[def.kind];
      if (!builder) return;
      const group = builder(def);
      group.position.set(def.position[0], CORE_GROUND, def.position[1]);
      group.userData.buildingId = def.id;
      group.traverse((child) => {
        if (child.isMesh) {
          child.castShadow = true;
          child.receiveShadow = true;
          child.userData.buildingId = def.id;
        }
      });
      scene.add(group);
      facilityGroups.set(def.id, group);
    });

    // Roads, nature
    scene.add(buildRoads());
    const nature = scatterNature();
    // Trees and rocks only receive light: keeping hundreds of them out of the
    // shadow pass removes most of its draw calls.
    nature.traverse((child) => {
      if (child.isMesh) child.castShadow = false;
    });
    scene.add(nature);

    // Rocket on the pad
    let padRocket = null;
    try {
      padRocket = buildCraftObject(starterRocket());
      padRocket.scale.setScalar(0.72);
      const pad = BUILDINGS.find((b) => b.id === 'pad');
      padRocket.position.set(pad.position[0] - 1.5, CORE_GROUND + 11.6, pad.position[1] + 1);
      padRocket.traverse((child) => {
        if (child.isMesh) child.castShadow = true;
      });
      scene.add(padRocket);
    } catch {
      padRocket = null;
    }

    // Ambient ground crew walking the campus roads, plaza and Crawlerway
    const crew = createCampusCrew({ scene });

    // Third-person walk controller (same one the hangar uses)
    const walker = createWalker({
      scene,
      camera,
      spawn: new THREE.Vector3(-92, CORE_GROUND, -44),
      groundHeight: CORE_GROUND,
      bounds: 460,
    });
    const walkState = { active: false };
    const orbitApply = orbit.apply.bind(orbit);
    orbit.apply = () => {
      if (!walkState.active) orbitApply();
    };

    const padDef = BUILDINGS.find((b) => b.id === 'pad');

    const inspectables = () => {
      const list = BUILDINGS.map((def) => ({
        id: def.id,
        name: def.name,
        kind: 'facility',
        route: def.route,
        position: new THREE.Vector3(def.position[0], CORE_GROUND, def.position[1]),
        detail: `${def.status || 'Operational'} · ${def.staff || 'Crew on site'}`,
      }));
      if (padRocket) {
        list.push({
          id: 'pad-craft',
          name: 'Vessel on the Launchpad',
          kind: 'craft',
          route: '/pad',
          position: padRocket.position.clone(),
          detail: 'Fuelled and vertical · Board to climb in',
        });
      }
      return list.concat(crew.inspectTargets());
    };

    const nearestInspectable = () => {
      const here = walker.state.pos;
      let best = null;
      let bestDist = 28;
      inspectables().forEach((entry) => {
        const dist = entry.position.distanceTo(here);
        if (dist < bestDist) {
          best = entry;
          bestDist = dist;
        }
      });
      return best;
    };

    const setWalk = (active, position) => {
      walkState.active = !!active;
      setWalkActive(!!active);
      if (active) {
        walker.enable(position || new THREE.Vector3(-92, CORE_GROUND, -44));
        walker.kerbal.visible = true;
      } else {
        walker.disable();
        orbitApply();
      }
      canvas.style.cursor = active ? 'crosshair' : 'grab';
    };

    const onWalkKey = (event) => {
      if (!walkState.active) return;
      const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
      if (key === 'Escape') {
        setWalk(false);
        propsRef.current.onWalkExit?.();
        return;
      }
      if (key === 'g') {
        if (typeof walker.wave === 'function') walker.wave();
        else walker.state.waveTimer = 1.6;
        return;
      }
      if (key === 'e') {
        const target = nearestInspectable();
        propsRef.current.onInspect?.(
          target || {
            id: 'nothing-nearby',
            name: 'Nothing nearby',
            kind: 'empty',
            detail: 'Walk closer to a facility, dish or vessel to inspect it.',
          },
        );
        return;
      }
      if (key === 'b') {
        const target = nearestInspectable();
        if (target && target.route) propsRef.current.onBoard?.(target);
        else
          propsRef.current.onInspect?.({
            id: 'no-door',
            name: 'No doorway in range',
            kind: 'empty',
            detail: 'Walk up to a facility door or vessel before boarding.',
          });
      }
    };
    window.addEventListener('keydown', onWalkKey);

    const onWalkWheel = (event) => {
      if (!walkState.active) return;
      event.preventDefault();
      walker.state.zoom = Math.min(16, Math.max(2.2, walker.state.zoom + event.deltaY * 0.004));
    };
    canvas.addEventListener('wheel', onWalkWheel, { passive: false });

    if (!apiRef.current) apiRef.current = {};
    apiRef.current.setWalk = setWalk;
    apiRef.current.scatterCrew = () =>
      crew.scatter(
        padDef ? new THREE.Vector3(padDef.position[0], CORE_GROUND, padDef.position[1]) : null,
      );

    // Selection ring
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(1, 1.12, 48),
      new THREE.MeshBasicMaterial({
        color: '#8fe36b',
        transparent: true,
        opacity: 0.9,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    ring.rotation.x = -Math.PI / 2;
    ring.visible = false;
    scene.add(ring);

    // Flag cloth texture
    const applyFlag = (nextFlag) => {
      const flagGroup = facilityGroups.get('flag');
      if (!flagGroup) return;
      const cloth = flagGroup.getObjectByName('flag-cloth');
      if (!cloth) return;
      const texture = createFlagTexture(nextFlag);
      texture.colorSpace = THREE.SRGBColorSpace;
      cloth.material.map = texture;
      cloth.material.needsUpdate = true;
    };
    applyFlag(flag);

    // Interaction
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let pointerInside = false;
    let hoverDirty = false;
    let hoverChecked = 0;
    apiRef.current = { ...(apiRef.current || {}), dragged: false, hoverId: null };

    const pick = () => {
      if (!pointerInside) return null;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(scene.children, true);
      for (const hit of hits) {
        let node = hit.object;
        while (node && !node.userData?.buildingId) node = node.parent;
        if (node?.userData?.buildingId) return node.userData.buildingId;
        break;
      }
      return null;
    };

    const onPointerMove = (event) => {
      const rect = canvas.getBoundingClientRect();
      pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
      pointerInside = true;
      hoverDirty = true;
    };
    const onPointerLeave = () => {
      pointerInside = false;
    };
    const onClick = (event) => {
      if (apiRef.current.dragged) {
        apiRef.current.dragged = false;
        return;
      }
      if (walkState.active) {
        const target = nearestInspectable();
        if (target) propsRef.current.onInspect?.(target);
        return;
      }
      // Clicking a walking Kerbal takes control of them
      const rect = canvas.getBoundingClientRect();
      const ndc = new THREE.Vector2(
        ((event.clientX - rect.left) / rect.width) * 2 - 1,
        -((event.clientY - rect.top) / rect.height) * 2 + 1,
      );
      const hitCrew = crew.pick(ndc, camera);
      if (hitCrew) {
        setWalk(true, hitCrew.mesh.position.clone());
        propsRef.current.onWalkEnter?.(hitCrew.index);
        return;
      }
      const id = pick();
      if (id) propsRef.current.onSelect?.(id);
    };
    canvas.addEventListener('pointermove', onPointerMove);
    canvas.addEventListener('pointerleave', onPointerLeave);
    canvas.addEventListener('click', onClick);

    // Animation
    let raf = 0;
    let last = performance.now();
    let lastPaint = 0;
    let lastShadow = 0;
    let frameAvg = 16;
    let frameSamples = 0;
    let degradeStep = 0;
    let sunAngle = 0.72;
    const clock = { t: 0 };
    const labelWorld = new THREE.Vector3();
    const dayTop = new THREE.Color('#1f5f96');
    const duskTop = new THREE.Color('#16243a');
    const dayHorizon = new THREE.Color('#bcd8e4');
    const duskHorizon = new THREE.Color('#6a5a68');
    const FRAME_INTERVAL = 1000 / 30;

    const animate = () => {
      raf = requestAnimationFrame(animate);
      const now = performance.now();

      // Frame pacing: render at ~30 fps and do no work at all while the tab is
      // hidden. Without this the scene saturates the main thread and UI clicks
      // take seconds to acknowledge.
      if (document.hidden) {
        last = now;
        return;
      }
      if (now - lastPaint < (frameAvg > 80 ? 1000 / 15 : FRAME_INTERVAL)) return;
      lastPaint = now;

      // Adaptive quality: when frames stay expensive (software rasterisation or
      // a low-end GPU) drop resolution first, then shadows, so the UI stays
      // responsive instead of the main thread being saturated by rendering.
      frameAvg = frameAvg * 0.85 + Math.min(400, now - last) * 0.15;
      if (frameSamples < 1000) frameSamples += 1;
      // Step down aggressively: software rasterisers and weak integrated GPUs
      // need a small drawing buffer before the main thread can acknowledge UI.
      if (frameSamples > 6 && degradeStep === 0 && frameAvg > 45) {
        degradeStep = 1;
        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1) * 0.7);
      } else if (degradeStep === 1 && frameAvg > 55) {
        degradeStep = 2;
        renderer.shadowMap.enabled = false;
        sun.castShadow = false;
      } else if (degradeStep === 2 && frameAvg > 90) {
        degradeStep = 3;
        renderer.setPixelRatio(0.5);
      } else if (degradeStep === 3 && frameAvg > 160) {
        degradeStep = 4;
        renderer.setPixelRatio(0.35);
      }

      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      clock.t += dt;
      const warpNow = Math.max(1, propsRef.current.warp);

      resizeToDisplay(renderer, camera, canvas);

      // Day cycle accelerated by time warp
      sunAngle += dt * 0.012 * warpNow;
      const elevation = Math.sin(sunAngle);
      sun.position.set(Math.cos(sunAngle) * 520, Math.max(20, elevation * 620), 260);
      sun.intensity = 0.5 + Math.max(0, elevation) * 2.2;
      hemi.intensity = 0.35 + Math.max(0, elevation) * 0.85;

      const blend = Math.min(1, Math.max(0, elevation * 1.6 + 0.35));
      sky.material.uniforms.topColor.value.copy(duskTop).lerp(dayTop, blend);
      sky.material.uniforms.horizonColor.value.copy(duskHorizon).lerp(dayHorizon, blend);
      scene.fog.color.copy(sky.material.uniforms.horizonColor.value);

      // Tracking dishes rotate slowly
      const tracking = facilityGroups.get('tracking');
      tracking?.userData.pivots?.forEach((pivot) => {
        pivot.rotation.y += dt * pivot.userData.spin * warpNow;
      });

      // Flag gently waves
      const flagGroup = facilityGroups.get('flag');
      const cloth = flagGroup?.getObjectByName('flag-cloth');
      if (cloth) cloth.rotation.y = Math.sin(clock.t * 1.1) * 0.12;

      if (padRocket) padRocket.rotation.y = Math.sin(clock.t * 0.1) * 0.03;

      // Living ground crew + walk controller
      crew.update(dt);
      if (walkState.active) walker.update(dt);

      // Selection ring follows the selected facility
      const selected = BUILDINGS.find((b) => b.id === propsRef.current.selectedId);
      if (selected) {
        const radius = Math.max(selected.size[0], selected.size[2]) * 0.62 + 6;
        ring.visible = true;
        ring.scale.setScalar(radius);
        ring.position.set(selected.position[0], CORE_GROUND + 0.55, selected.position[1]);
        ring.rotation.z = clock.t * 0.35;
        ring.material.opacity = 0.55 + Math.sin(clock.t * 2.2) * 0.25;
      } else {
        ring.visible = false;
      }

      // Hover feedback: re-pick only after a pointer move (raycasting the
      // terrain every frame is far too expensive to run at 60 fps).
      if (hoverDirty && now - hoverChecked > 110) {
        hoverDirty = false;
        hoverChecked = now;
        const hovered = pick();
        if (hovered !== apiRef.current.hoverId) {
          apiRef.current.hoverId = hovered;
          setHover(hovered);
          canvas.style.cursor = hovered ? 'pointer' : 'grab';
        }
      }

      // Project labels for DOM overlay
      const width = canvas.clientWidth;
      const height = canvas.clientHeight;
      BUILDINGS.forEach((def) => {
        const element = labelRefs.current.get(def.id);
        if (!element) return;
        const top = CORE_GROUND + def.size[1] + 6;
        labelWorld.set(def.position[0], top, def.position[1]);
        labelWorld.project(camera);
        const onScreen =
          labelWorld.z < 1 && Math.abs(labelWorld.x) < 1.1 && Math.abs(labelWorld.y) < 1.1;
        if (!onScreen) {
          element.style.opacity = '0';
          element.style.pointerEvents = 'none';
          return;
        }
        const px = (labelWorld.x * 0.5 + 0.5) * width;
        const py = (-labelWorld.y * 0.5 + 0.5) * height;
        element.style.opacity = '1';
        element.style.pointerEvents = 'auto';
        element.style.transform = `translate(-50%, -50%) translate(${px}px, ${py}px)`;
      });

      if (renderer.shadowMap.enabled && now - lastShadow > 200) {
        lastShadow = now;
        renderer.shadowMap.needsUpdate = true;
      }

      renderer.render(scene, camera);
    };
    animate();

    const onVisibility = () => {
      if (document.hidden) {
        cancelAnimationFrame(raf);
        raf = 0;
      } else if (!raf) {
        last = performance.now();
        animate();
      }
    };
    document.addEventListener('visibilitychange', onVisibility);

    apiRef.current.applyFlag = applyFlag;

    return () => {
      cancelAnimationFrame(raf);
      document.removeEventListener('visibilitychange', onVisibility);
      canvas.removeEventListener('pointermove', onPointerMove);
      canvas.removeEventListener('pointerleave', onPointerLeave);
      canvas.removeEventListener('click', onClick);
      window.removeEventListener('keydown', onWalkKey);
      canvas.removeEventListener('wheel', onWalkWheel);
      crew.dispose();
      if (typeof walker.dispose === 'function') walker.dispose();
      orbit.dispose();
      disposeScene(scene);
      renderer.dispose();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    apiRef.current?.applyFlag?.(flag);
  }, [flag]);

  useEffect(() => {
    apiRef.current?.setWalk?.(walkMode);
  }, [walkMode]);

  useEffect(() => {
    propsRef.current.onReady?.(apiRef.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div ref={wrapRef} className="ksc-scene ksc-scene-full">
      <canvas ref={canvasRef} className="ksc-canvas" aria-label="Kerbal Space Center" />

      <div className="ksc-labels">
        {BUILDINGS.map((def) => (
          <button
            key={def.id}
            type="button"
            ref={(element) => {
              if (element) labelRefs.current.set(def.id, element);
              else labelRefs.current.delete(def.id);
            }}
            className={`ksc-label ${selectedId === def.id ? 'active' : ''} ${
              hover === def.id ? 'hovered' : ''
            }`}
            onClick={(event) => {
              event.stopPropagation();
              onSelect?.(def.id);
            }}
          >
            {def.short}
          </button>
        ))}
      </div>

      <div className="ksc-warp">
        <span className="ksc-warp-label">Time warp</span>
        {WARP_CHOICES.map((choice) => (
          <button
            key={choice}
            type="button"
            className={`ksc-warp-btn ${warp === choice ? 'active' : ''}`}
            onClick={() => onWarpChange?.(choice)}
          >
            {choice}×
          </button>
        ))}
      </div>

      {walkActive ? (
        <div className="ksc-walkhud">
          <div className="ksc-walkhud-head">
            <strong>CONTROLLING GENE KERMAN</strong>
            <button type="button" onClick={() => onWalkExit?.()}>
              EXIT WALK
            </button>
          </div>
          <div className="ksc-walkhud-keys">
            <span>
              <kbd>W</kbd>
              <kbd>A</kbd>
              <kbd>S</kbd>
              <kbd>D</kbd> Walk
            </span>
            <span>
              <kbd>Shift</kbd> Sprint
            </span>
            <span>
              <kbd>Space</kbd> Jump
            </span>
            <span>
              <kbd>G</kbd> Wave
            </span>
            <span>
              <kbd>E</kbd> Inspect
            </span>
            <span>
              <kbd>B</kbd> Board
            </span>
            <span>
              <kbd>Scroll</kbd> Zoom
            </span>
            <span>
              <kbd>Esc</kbd> Exit walk
            </span>
          </div>
        </div>
      ) : null}

      <p className="ksc-hint">
        {walkActive
          ? 'WASD walk · Shift sprint · Space jump · G wave · E inspect · B board · Esc exit'
          : `Drag to orbit · scroll to zoom · click a facility or crew member${
              agencyName ? ` · ${agencyName}` : ''
            }`}
      </p>
    </div>
  );
}
