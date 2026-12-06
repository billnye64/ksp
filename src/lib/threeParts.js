import * as THREE from 'three';
import { layoutCraft } from './craft.js';

const COLORS = {
  pod: '#d7dcdf',
  tank: '#c7ced1',
  orangeTank: '#c4703a',
  engine: '#9aa0a3',
  nozzle: '#4a4f52',
  srb: '#b6bcbe',
  decoupler: '#59635f',
  chute: '#dde5e7',
  fin: '#9aa5a3',
  nose: '#d7dcdf',
  battery: '#39413f',
  rcs: '#78837f',
  clamp: '#c9a227',
  strut: '#8b918e',
  science: '#84938d',
  cockpit: '#c6ced2',
  fuselage: '#b7c0c4',
  wing: '#a6b0b2',
  tailfin: '#a6b0b2',
  jet: '#7d8588',
  intake: '#8d9698',
  gear: '#586163',
  adapter: '#b9c1c3',
  dark: '#2b3335',
};

const materialCache = new Map();

function material(color, options = {}) {
  const key = `${color}|${options.metalness ?? 0.35}|${options.roughness ?? 0.6}|${options.emissive || ''}`;
  if (materialCache.has(key)) return materialCache.get(key);
  const mat = new THREE.MeshStandardMaterial({
    color,
    metalness: options.metalness ?? 0.35,
    roughness: options.roughness ?? 0.6,
    emissive: options.emissive ? new THREE.Color(options.emissive) : new THREE.Color('#000000'),
    emissiveIntensity: options.emissiveIntensity ?? 0,
    side: options.side ?? THREE.FrontSide,
  });
  materialCache.set(key, mat);
  return mat;
}

const mesh = (geometry, color, options) => new THREE.Mesh(geometry, material(color, options));

function cylinderAlongX(radius, length, color, options, segments = 18) {
  const geo = new THREE.CylinderGeometry(radius, radius, length, segments);
  geo.rotateZ(-Math.PI / 2);
  return mesh(geo, color, options);
}

function ring(radius, height, color, y) {
  const m = mesh(new THREE.CylinderGeometry(radius, radius, height, 20), color, {
    metalness: 0.5,
    roughness: 0.45,
  });
  m.position.y = y;
  return m;
}

function wingGeometry(length, span, sweep = 0.3) {
  const shape = new THREE.Shape();
  const rootFront = -length * 0.5;
  const rootBack = length * 0.5;
  const tipFront = rootFront + length * sweep;
  const tipBack = rootBack - length * 0.32;
  shape.moveTo(rootFront, -span / 2);
  shape.lineTo(rootBack, -span / 2);
  shape.lineTo(tipBack, span / 2);
  shape.lineTo(tipFront, span / 2);
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.14, bevelEnabled: false });
  geo.translate(0, 0, -0.07);
  geo.rotateX(-Math.PI / 2);
  return geo;
}

/* ------------------------------ rocket parts ----------------------------- */

function rocketGeometry(def, group) {
  const r = def.radius || 0.6;
  const h = def.height || 1;
  switch (def.shape) {
    case 'pod': {
      group.add(mesh(new THREE.CylinderGeometry(r * 0.62, r, h * 0.92, 20), COLORS.pod));
      const window = mesh(new THREE.SphereGeometry(r * 0.24, 12, 8), COLORS.dark, {
        metalness: 0.1,
        roughness: 0.25,
        emissive: '#4a90a4',
        emissiveIntensity: 0.35,
      });
      window.position.set(0, h * 0.08, r * 0.86);
      group.add(window);
      // Second porthole, docking collar and RCS pod so the pod is not a plain cone.
      const window2 = mesh(new THREE.SphereGeometry(r * 0.2, 12, 8), COLORS.dark, {
        metalness: 0.1,
        roughness: 0.25,
        emissive: '#4a90a4',
        emissiveIntensity: 0.35,
      });
      window2.position.set(r * 0.58, h * 0.2, r * 0.62);
      group.add(window2);
      const collar = mesh(new THREE.CylinderGeometry(r * 0.34, r * 0.34, h * 0.09, 16), COLORS.dark, {
        metalness: 0.6,
        roughness: 0.4,
      });
      collar.position.y = h * 0.47;
      group.add(collar);
      group.add(ring(r * 1.01, 0.05, COLORS.dark, -h * 0.42));
      break;
    }
    case 'engine': {
      const body = mesh(new THREE.CylinderGeometry(r * 0.55, r * 0.7, h * 0.55, 16), COLORS.engine);
      body.position.y = h * 0.2;
      group.add(body);
      const nozzle = mesh(
        new THREE.CylinderGeometry(r * 0.95, r * 0.55, h * 0.45, 16, 1, true),
        COLORS.nozzle,
        { metalness: 0.75, roughness: 0.35, side: THREE.DoubleSide },
      );
      nozzle.position.y = -h * 0.3;
      group.add(nozzle);
      break;
    }
    case 'srb': {
      group.add(mesh(new THREE.CylinderGeometry(r, r, h * 0.88, 18), COLORS.srb));
      const nose = mesh(new THREE.ConeGeometry(r, h * 0.12, 18), COLORS.srb);
      nose.position.y = h * 0.5;
      group.add(nose);
      const nozzle = mesh(
        new THREE.CylinderGeometry(r * 0.7, r * 0.45, h * 0.1, 16, 1, true),
        COLORS.nozzle,
        { metalness: 0.7, roughness: 0.4, side: THREE.DoubleSide },
      );
      nozzle.position.y = -h * 0.46;
      group.add(nozzle);
      group.add(ring(r * 1.02, 0.05, COLORS.dark, h * 0.28));
      group.add(ring(r * 1.02, 0.05, COLORS.dark, -h * 0.3));
      // Black hazard bands and a flared skirt, like the S1 SRB-KD25k Kickback.
      group.add(ring(r * 1.025, 0.07, COLORS.dark, h * 0.08));
      group.add(ring(r * 1.025, 0.07, COLORS.dark, -h * 0.1));
      const skirt = mesh(
        new THREE.CylinderGeometry(r * 0.78, r * 0.98, h * 0.08, 18, 1, true),
        COLORS.nozzle,
        { metalness: 0.7, roughness: 0.4, side: THREE.DoubleSide },
      );
      skirt.position.y = -h * 0.5;
      group.add(skirt);
      break;
    }
    case 'decoupler':
      group.add(mesh(new THREE.CylinderGeometry(r * 0.98, r * 0.98, h, 18), COLORS.decoupler));
      break;
    case 'chute': {
      const canopy = mesh(new THREE.CylinderGeometry(r * 0.35, r * 0.95, h, 16), COLORS.chute, {
        roughness: 0.85,
      });
      group.add(canopy);
      const cap = mesh(new THREE.SphereGeometry(r * 0.36, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), COLORS.chute);
      cap.position.y = h * 0.5;
      group.add(cap);
      break;
    }
    case 'fin': {
      const span = def.span || 0.9;
      const fin = mesh(new THREE.BoxGeometry(0.09, h, span), COLORS.fin, {
        metalness: 0.25,
        roughness: 0.7,
      });
      fin.position.z = span / 2;
      group.add(fin);
      break;
    }
    case 'nose': {
      group.add(mesh(new THREE.ConeGeometry(r, h, 18), COLORS.nose));
      break;
    }
    case 'battery':
      group.add(mesh(new THREE.CylinderGeometry(r, r, h, 16), COLORS.battery, { metalness: 0.5 }));
      break;
    case 'rcs': {
      const block = mesh(new THREE.BoxGeometry(r * 1.6, h, r * 1.6), COLORS.rcs, { metalness: 0.6 });
      group.add(block);
      break;
    }
    case 'clamp': {
      const pole = mesh(new THREE.CylinderGeometry(r * 0.4, r * 0.4, h, 8), COLORS.clamp, { metalness: 0.6 });
      group.add(pole);
      const base = mesh(new THREE.BoxGeometry(r * 3, h * 0.12, r * 3), COLORS.dark);
      base.position.y = -h / 2;
      group.add(base);
      break;
    }
    case 'strut':
      group.add(mesh(new THREE.BoxGeometry(r, h, r), COLORS.strut, { metalness: 0.6 }));
      break;
    case 'science': {
      const body = mesh(new THREE.SphereGeometry(r * 0.9, 16, 12), COLORS.science, {
        roughness: 0.45,
        metalness: 0.55,
      });
      group.add(body);
      // Stayputnik-style antenna cluster.
      for (let i = 0; i < 4; i += 1) {
        const angle = (i / 4) * Math.PI * 2;
        const antenna = mesh(new THREE.CylinderGeometry(0.012, 0.012, r * 1.15, 6), COLORS.dark, {
          metalness: 0.7,
          roughness: 0.35,
        });
        antenna.position.set(Math.cos(angle) * r * 0.55, r * 0.55, Math.sin(angle) * r * 0.55);
        antenna.rotation.z = Math.cos(angle) * 0.6;
        antenna.rotation.x = -Math.sin(angle) * 0.6;
        group.add(antenna);
      }
      break;
    }
    case 'science-bay': {
      group.add(mesh(new THREE.CylinderGeometry(r, r, h, 16), COLORS.science));
      const door = mesh(new THREE.BoxGeometry(r * 1.2, h * 0.6, 0.08), COLORS.dark);
      door.position.z = r * 0.95;
      group.add(door);
      break;
    }
    case 'adapter': {
      group.add(mesh(new THREE.CylinderGeometry(r * 1.35, r * 0.75, h, 18), COLORS.adapter));
      break;
    }
    default: {
      group.add(mesh(new THREE.CylinderGeometry(r, r, h, 24), COLORS.tank));
      group.add(ring(r * 1.015, 0.045, COLORS.dark, h * 0.46));
      group.add(ring(r * 1.015, 0.045, COLORS.dark, -h * 0.46));
      // Ribbed skin, weld seams and an external fuel line instead of a bare cylinder.
      for (let i = 1; i <= 3; i += 1) {
        group.add(ring(r * 1.008, 0.022, COLORS.dark, h * (0.46 - i * 0.23)));
      }
      const fuelLine = mesh(new THREE.CylinderGeometry(r * 0.055, r * 0.055, h * 0.86, 8), COLORS.dark, {
        metalness: 0.65,
        roughness: 0.4,
      });
      fuelLine.position.set(r * 1.02, 0, 0);
      group.add(fuelLine);
    }
  }
}

/* ----------------------------- spaceplane parts --------------------------- */

function planeGeometry(def, group) {
  const r = def.radius || 0.6;
  const length = def.height || 1;
  switch (def.shape) {
    case 'cockpit': {
      group.add(cylinderAlongX(r * 0.92, length, COLORS.cockpit, { roughness: 0.45 }));
      const nose = mesh(new THREE.SphereGeometry(r * 0.9, 14, 10), COLORS.cockpit, { roughness: 0.45 });
      nose.scale.set(0.8, 0.85, 0.85);
      nose.position.x = -length * 0.5;
      group.add(nose);
      const canopy = mesh(new THREE.SphereGeometry(r * 0.55, 14, 10), '#20363d', {
        metalness: 0.2,
        roughness: 0.15,
        emissive: '#4a90a4',
        emissiveIntensity: 0.25,
      });
      canopy.scale.set(1.5, 0.6, 0.9);
      canopy.position.set(-length * 0.05, r * 0.62, 0);
      group.add(canopy);
      break;
    }
    case 'fuselage':
      group.add(cylinderAlongX(r, length, COLORS.fuselage, { roughness: 0.5 }));
      group.add(cylinderAlongX(r * 1.01, 0.06, COLORS.dark, { metalness: 0.6 }, 18));
      break;
    case 'wing': {
      const span = def.span || 2.5;
      const geo = wingGeometry(length, span);
      const wing = mesh(geo, COLORS.wing, { metalness: 0.2, roughness: 0.7, side: THREE.DoubleSide });
      group.add(wing);
      break;
    }
    case 'tailfin': {
      const span = def.span || 1.4;
      const fin = mesh(new THREE.BoxGeometry(length * 0.8, span, 0.1), COLORS.tailfin, {
        metalness: 0.2,
        roughness: 0.7,
        side: THREE.DoubleSide,
      });
      group.add(fin);
      break;
    }
    case 'intake': {
      group.add(cylinderAlongX(r, length, COLORS.intake, { metalness: 0.5 }));
      const lip = mesh(new THREE.TorusGeometry(r * 0.8, r * 0.12, 8, 18), COLORS.dark, {
        metalness: 0.7,
      });
      lip.rotation.y = Math.PI / 2;
      lip.position.x = -length * 0.5;
      group.add(lip);
      break;
    }
    case 'jet': {
      group.add(cylinderAlongX(r, length * 0.8, COLORS.jet, { metalness: 0.6, roughness: 0.4 }));
      const nozzle = mesh(
        new THREE.CylinderGeometry(r * 0.85, r * 0.6, length * 0.22, 16, 1, true),
        COLORS.nozzle,
        { metalness: 0.8, roughness: 0.3, side: THREE.DoubleSide },
      );
      nozzle.rotation.z = Math.PI / 2;
      nozzle.position.x = length * 0.45;
      group.add(nozzle);
      break;
    }
    case 'gear': {
      const leg = mesh(new THREE.CylinderGeometry(r * 0.28, r * 0.28, length * 0.8, 8), COLORS.gear, {
        metalness: 0.6,
      });
      leg.position.y = length * 0.1;
      group.add(leg);
      const wheel = mesh(new THREE.TorusGeometry(r * 0.75, r * 0.32, 8, 14), '#23292b', {
        roughness: 0.9,
      });
      wheel.rotation.y = Math.PI / 2;
      wheel.position.y = -length * 0.3;
      group.add(wheel);
      break;
    }
    default:
      rocketGeometry(def, group);
  }
}

export function buildPartMesh(entry, type = 'rocket') {
  const group = new THREE.Group();
  const def = entry.def;
  if (type === 'plane') planeGeometry(def, group);
  else rocketGeometry(def, group);
  group.userData.partId = def.id;
  group.userData.uid = entry.uid;
  return group;
}

export function buildCraftObject(craft) {
  const root = new THREE.Group();
  if (!craft) return root;
  const layout = layoutCraft(craft);
  for (const entry of layout) {
    const part = buildPartMesh(entry, craft.type);
    part.position.set(entry.x, entry.y, entry.z);
    if (entry.rotationY) part.rotation.y = entry.rotationY;
    if (craft.type === 'plane' && entry.instance?.side === 'left' && entry.def.shape === 'wing') {
      part.scale.z = -1;
    }
    root.add(part);
  }
  root.userData.layout = layout;
  return root;
}

export function craftBounds(craft) {
  const layout = layoutCraft(craft);
  if (layout.length === 0) return { width: 1, height: 1, depth: 1, centerY: 0, centerX: 0 };
  let minY = Infinity;
  let maxY = -Infinity;
  let minX = Infinity;
  let maxX = -Infinity;
  let maxZ = 0;
  for (const entry of layout) {
    const h = entry.height || entry.length || 1;
    minY = Math.min(minY, entry.y - h / 2);
    maxY = Math.max(maxY, entry.y + h / 2);
    minX = Math.min(minX, entry.x - h / 2);
    maxX = Math.max(maxX, entry.x + h / 2);
    maxZ = Math.max(maxZ, Math.abs(entry.z) + (entry.def.span || 0));
  }
  return {
    width: maxZ * 2,
    height: maxY - minY,
    depth: maxX - minX,
    centerY: (minY + maxY) / 2,
    centerX: (minX + maxX) / 2,
  };
}

/* -------------------------------- effects -------------------------------- */

export function createPlume(color = '#ffb15c') {
  const group = new THREE.Group();
  const outer = new THREE.Mesh(
    new THREE.ConeGeometry(0.55, 3.2, 16, 1, true),
    new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.55,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
  );
  outer.rotation.x = Math.PI;
  outer.position.y = -1.7;
  const inner = new THREE.Mesh(
    new THREE.ConeGeometry(0.28, 1.9, 12, 1, true),
    new THREE.MeshBasicMaterial({
      color: '#fff3d0',
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  inner.rotation.x = Math.PI;
  inner.position.y = -1.05;
  group.add(outer, inner);
  group.userData.outer = outer;
  group.userData.inner = inner;
  return group;
}

export function createParachute(color = '#e8792f') {
  const group = new THREE.Group();
  const radius = 4.2;
  // Top hemisphere (phiLength 0.55π) so the rounded dome faces UP, away from
  // the rocket, with the open skirt facing back down toward the nose cap.
  const canopy = new THREE.Mesh(
    new THREE.SphereGeometry(radius, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.55),
    new THREE.MeshStandardMaterial({
      color,
      side: THREE.DoubleSide,
      roughness: 0.85,
      metalness: 0.05,
      emissive: new THREE.Color(color).multiplyScalar(0.06),
    }),
  );
  canopy.position.y = 8;
  canopy.castShadow = true;
  group.add(canopy);

  // riser housing / cap sitting on the nose of the pod
  const cap = new THREE.Mesh(
    new THREE.CylinderGeometry(0.42, 0.62, 0.7, 12),
    new THREE.MeshStandardMaterial({ color: '#9aa7ad', roughness: 0.6, metalness: 0.35 }),
  );
  cap.position.y = 0.35;
  group.add(cap);

  const riser = new THREE.Mesh(
    new THREE.CylinderGeometry(0.07, 0.07, 7.4, 8),
    new THREE.MeshStandardMaterial({ color: '#d8e0e2', roughness: 0.7 }),
  );
  riser.position.y = 4.4;
  group.add(riser);

  // 12 suspension shroud lines from the skirt rim down to the cap
  const lineMaterial = new THREE.LineBasicMaterial({ color: '#eef4f6', transparent: true, opacity: 0.85 });
  const rimAngle = Math.PI * 0.55;
  const rimRadius = radius * Math.sin(rimAngle);
  const rimY = 8 + radius * Math.cos(rimAngle);
  const lineCount = 12;
  for (let i = 0; i < lineCount; i += 1) {
    const angle = (Math.PI * 2 * i) / lineCount;
    const points = [
      new THREE.Vector3(Math.cos(angle) * 0.3, 0.7, Math.sin(angle) * 0.3),
      new THREE.Vector3(Math.cos(angle) * rimRadius, rimY, Math.sin(angle) * rimRadius),
    ];
    group.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(points), lineMaterial));
  }

  group.userData.canopy = canopy;
  group.userData.riserHeight = 8;
  return group;
}

export function createFlagTexture(flag) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 160;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = flag?.color2 || '#0a1114';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = flag?.color1 || '#8fe36b';
  ctx.fillRect(0, 0, canvas.width, 26);
  ctx.fillRect(0, canvas.height - 26, canvas.width, 26);
  ctx.beginPath();
  ctx.arc(canvas.width / 2, canvas.height / 2, 48, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = flag?.color2 || '#0a1114';
  ctx.font = 'bold 58px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText((flag?.emblem || 'K').slice(0, 3), canvas.width / 2, canvas.height / 2 + 2);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}

export function disposeObject(object) {
  object.traverse((child) => {
    if (child.geometry) child.geometry.dispose();
    if (child.material && !materialCache.has(`${child.material.color?.getHexString()}`)) {
      /* shared materials are cached; only dispose non-shared ones */
      if (!child.material.__shared) child.material.dispose?.();
    }
  });
}
