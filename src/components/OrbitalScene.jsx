import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { createRenderer, disposeScene, resizeToDisplay } from '../lib/threeSetup.js';

/* ------------------------------------------------------------------ *
 * Procedural textures
 * ------------------------------------------------------------------ */

/** Seamless-in-longitude value noise (lattice wraps on x at `period`). */
function makeNoise(seed) {
  const hash = (x, y) => {
    let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(seed, 2246822519);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
  };
  return (x, y, period) => {
    const xi = Math.floor(x);
    const yi = Math.floor(y);
    const xf = x - xi;
    const yf = y - yi;
    const u = xf * xf * (3 - 2 * xf);
    const v = yf * yf * (3 - 2 * yf);
    const wrap = (ix) => (period ? ((ix % period) + period) % period : ix);
    const a = hash(wrap(xi), yi);
    const b = hash(wrap(xi + 1), yi);
    const c = hash(wrap(xi), yi + 1);
    const d = hash(wrap(xi + 1), yi + 1);
    return a * (1 - u) * (1 - v) + b * u * (1 - v) + c * (1 - u) * v + d * u * v;
  };
}

function makeFbm(seed, octaves = 5) {
  const noise = makeNoise(seed);
  return (u, v) => {
    let sum = 0;
    let amp = 1;
    let norm = 0;
    let freq = 3;
    for (let o = 0; o < octaves; o += 1) {
      sum += amp * noise(u * freq, v * freq, freq);
      norm += amp;
      amp *= 0.5;
      freq *= 2;
    }
    return sum / norm;
  };
}

const lerp = (a, b, t) => a + (b - a) * t;
const smoothstep = (edge0, edge1, x) => {
  const t = Math.min(1, Math.max(0, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
};
const mixColor = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];

function makeCanvas(w, h) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  return canvas;
}

/** Blue oceans, green/tan continents, polar caps. */
function kerbinTexture() {
  const W = 768;
  const H = 384;
  const canvas = makeCanvas(W, H);
  const ctx = canvas.getContext('2d');
  const image = ctx.createImageData(W, H);
  const land = makeFbm(1337, 5);
  const detail = makeFbm(90210, 4);
  const shallow = [26, 118, 168];
  const deep = [6, 38, 70];
  const grass = [46, 104, 52];
  const lush = [62, 128, 58];
  const tan = [176, 154, 104];
  const rock = [120, 104, 84];
  const ice = [226, 238, 244];

  for (let y = 0; y < H; y += 1) {
    const v = y / H;
    const lat = Math.abs(v * 2 - 1);
    for (let x = 0; x < W; x += 1) {
      const u = x / W;
      const base = land(u, v);
      const wobble = (detail(u * 1.7, v * 1.7) - 0.5) * 0.16;
      const h = base + wobble - smoothstep(0.55, 1, lat) * 0.14;
      let rgb;
      if (h > 0.5) {
        const elevation = smoothstep(0.5, 0.78, h);
        const tint = detail(u * 3.1 + 0.4, v * 3.1);
        const green = mixColor(lush, grass, tint);
        rgb = mixColor(green, tan, smoothstep(0.35, 0.75, elevation + tint * 0.35));
        rgb = mixColor(rgb, rock, smoothstep(0.72, 0.95, h));
      } else {
        rgb = mixColor(shallow, deep, smoothstep(0.5, 0.24, h));
        const glint = detail(u * 5.3, v * 5.3);
        if (glint > 0.72) rgb = mixColor(rgb, [40, 132, 178], 0.35);
      }
      const iceMask = smoothstep(0.86, 0.97, lat + (detail(u * 2.2, v * 2.2) - 0.5) * 0.08);
      if (iceMask > 0) rgb = mixColor(rgb, ice, iceMask);
      const idx = (y * W + x) * 4;
      image.data[idx] = rgb[0];
      image.data[idx + 1] = rgb[1];
      image.data[idx + 2] = rgb[2];
      image.data[idx + 3] = 255;
    }
  }
  ctx.putImageData(image, 0, 0);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.anisotropy = 4;
  return texture;
}

/** Soft drifting cloud sheet with zonal banding. */
function cloudTexture() {
  const W = 768;
  const H = 384;
  const canvas = makeCanvas(W, H);
  const ctx = canvas.getContext('2d');
  const image = ctx.createImageData(W, H);
  const sheet = makeFbm(4242, 5);
  const puff = makeFbm(777, 4);
  for (let y = 0; y < H; y += 1) {
    const v = y / H;
    const lat = Math.abs(v * 2 - 1);
    const band = 0.62 + 0.38 * Math.sin(lat * 9.2 + 1.1);
    for (let x = 0; x < W; x += 1) {
      const u = x / W;
      const n = sheet(u, v) * 0.72 + puff(u * 2.3, v * 2.3) * 0.28;
      const alpha = smoothstep(0.5, 0.74, n) * band * (1 - smoothstep(0.82, 1, lat) * 0.5);
      const idx = (y * W + x) * 4;
      image.data[idx] = 255;
      image.data[idx + 1] = 255;
      image.data[idx + 2] = 255;
      image.data[idx + 3] = Math.round(Math.min(1, alpha) * 255);
    }
  }
  ctx.putImageData(image, 0, 0);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  return texture;
}

/* ------------------------------------------------------------------ *
 * Scene objects
 * ------------------------------------------------------------------ */

const R = 600; // Kerbin radius in scene units
const PLANET_CENTER = new THREE.Vector3(0, -R, 0);

function starfield() {
  const count = 2600;
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const color = new THREE.Color();
  for (let i = 0; i < count; i += 1) {
    const theta = Math.random() * Math.PI * 2;
    const cosPhi = Math.random() * 2 - 1;
    const sinPhi = Math.sqrt(1 - cosPhi * cosPhi);
    const radius = 1500 + Math.random() * 900;
    positions[i * 3] = Math.cos(theta) * sinPhi * radius;
    positions[i * 3 + 1] = cosPhi * radius;
    positions[i * 3 + 2] = Math.sin(theta) * sinPhi * radius;
    const warmth = Math.random();
    color.setHSL(warmth > 0.8 ? 0.09 : 0.58, 0.35 * Math.random(), 0.72 + Math.random() * 0.28);
    colors[i * 3] = color.r;
    colors[i * 3 + 1] = color.g;
    colors[i * 3 + 2] = color.b;
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  const material = new THREE.PointsMaterial({
    size: 1.7,
    sizeAttenuation: false,
    vertexColors: true,
    transparent: true,
    opacity: 0.95,
    depthWrite: false,
  });
  return new THREE.Points(geometry, material);
}

function limbGlow(scale, color, power, intensity, side = THREE.BackSide) {
  const material = new THREE.ShaderMaterial({
    uniforms: {
      glowColor: { value: new THREE.Color(color) },
      uPower: { value: power },
      uIntensity: { value: intensity },
    },
    vertexShader: `
      varying vec3 vNormal;
      varying vec3 vView;
      void main() {
        vNormal = normalize(normalMatrix * normal);
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vView = normalize(-mv.xyz);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      uniform vec3 glowColor;
      uniform float uPower;
      uniform float uIntensity;
      varying vec3 vNormal;
      varying vec3 vView;
      void main() {
        float fres = pow(1.0 - abs(dot(normalize(vNormal), normalize(vView))), uPower);
        gl_FragColor = vec4(glowColor, fres * uIntensity);
      }
    `,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(R * scale, 64, 48), material);
  mesh.position.copy(PLANET_CENTER);
  return mesh;
}

function mun() {
  const group = new THREE.Group();
  const geometry = new THREE.IcosahedronGeometry(34, 3);
  const position = geometry.attributes.position;
  const noise = makeNoise(5150);
  for (let i = 0; i < position.count; i += 1) {
    const x = position.getX(i);
    const y = position.getY(i);
    const z = position.getZ(i);
    const n = noise(x * 0.35 + 40, y * 0.35 + z * 0.2 + 40, 0);
    const crater = noise(x * 1.6 + 9, y * 1.6 + z * 1.1 + 9, 0);
    const scale = 1 + (n - 0.5) * 0.06 - smoothstep(0.72, 0.9, crater) * 0.05;
    position.setXYZ(i, x * scale, y * scale, z * scale);
  }
  geometry.computeVertexNormals();
  const body = new THREE.Mesh(
    geometry,
    new THREE.MeshStandardMaterial({ color: '#b6b0a4', roughness: 0.95, metalness: 0.02, flatShading: true }),
  );
  group.add(body);
  group.position.set(820, 430, -1180);
  group.rotation.z = 0.3;
  return group;
}

function mk1Ship() {
  const ship = new THREE.Group();
  const white = new THREE.MeshStandardMaterial({ color: '#eef2f4', roughness: 0.45, metalness: 0.25 });
  const panel = new THREE.MeshStandardMaterial({ color: '#8b969c', roughness: 0.6, metalness: 0.45 });
  const dark = new THREE.MeshStandardMaterial({ color: '#2b3338', roughness: 0.7, metalness: 0.35 });
  const gold = new THREE.MeshStandardMaterial({ color: '#c9a04a', roughness: 0.35, metalness: 0.85 });
  const solar = new THREE.MeshStandardMaterial({
    color: '#16337a',
    roughness: 0.28,
    metalness: 0.6,
    emissive: '#2f6fd0',
    emissiveIntensity: 0.35,
  });
  const glass = new THREE.MeshStandardMaterial({
    color: '#1a3a52',
    roughness: 0.15,
    metalness: 0.8,
    emissive: '#3f7fa8',
    emissiveIntensity: 0.25,
  });

  // Upper stage tank + engine
  const tank = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.5, 3.4, 24), white);
  tank.position.y = -2.6;
  ship.add(tank);
  const tankBand = new THREE.Mesh(new THREE.CylinderGeometry(1.52, 1.52, 0.35, 24), panel);
  tankBand.position.y = -1.35;
  ship.add(tankBand);
  const bell = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 1.15, 1.5, 20, 1, true), dark);
  bell.position.y = -5;
  ship.add(bell);

  // Service module with gold foil
  const service = new THREE.Mesh(new THREE.CylinderGeometry(1.85, 1.85, 1.1, 24), gold);
  service.position.y = -0.55;
  ship.add(service);
  const serviceRim = new THREE.Mesh(new THREE.CylinderGeometry(1.9, 1.9, 0.16, 24), panel);
  serviceRim.position.y = 0.02;
  ship.add(serviceRim);

  // Mk1 command pod: tapered capsule + cone + heat shield
  const capsule = new THREE.Mesh(new THREE.CylinderGeometry(1.0, 1.75, 1.9, 24), white);
  capsule.position.y = 1.05;
  ship.add(capsule);
  const cone = new THREE.Mesh(new THREE.ConeGeometry(1.0, 1.1, 24), white);
  cone.position.y = 2.5;
  ship.add(cone);
  const chute = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.42, 0.3, 16), panel);
  chute.position.y = 3.15;
  ship.add(chute);
  const shield = new THREE.Mesh(new THREE.CylinderGeometry(1.76, 1.55, 0.3, 24), dark);
  shield.position.y = 0.0;
  ship.add(shield);

  // Window + hatch
  const window1 = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.5, 0.2), glass);
  window1.position.set(0, 1.5, 1.28);
  window1.rotation.x = 0.22;
  ship.add(window1);
  const hatch = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.85, 0.16), panel);
  hatch.position.set(-1.32, 1.1, 0.55);
  hatch.rotation.y = -1.1;
  ship.add(hatch);

  // Solar panels on arms
  [-1, 1].forEach((side) => {
    const arm = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.12, 0.12), panel);
    arm.position.set(side * 2.4, -0.7, 0);
    ship.add(arm);
    const wing = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.08, 1.7), solar);
    wing.position.set(side * 4.9, -0.7, 0);
    ship.add(wing);
    const frame = new THREE.Mesh(new THREE.BoxGeometry(3.7, 0.14, 0.1), panel);
    frame.position.set(side * 4.9, -0.7, 0.86);
    ship.add(frame);
    const frame2 = frame.clone();
    frame2.position.z = -0.86;
    ship.add(frame2);
  });

  // RCS blocks
  [[1.1, 1.2, 1.0], [-1.1, 1.2, 1.0], [1.1, 1.2, -1.0], [-1.1, 1.2, -1.0]].forEach(([x, y, z]) => {
    const block = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.3, 0.3), panel);
    block.position.set(x, y, z);
    ship.add(block);
  });

  return ship;
}

function kerbalAstronaut() {
  const kerbal = new THREE.Group();
  const suit = new THREE.MeshStandardMaterial({ color: '#f2f5f7', roughness: 0.55, metalness: 0.1 });
  const trim = new THREE.MeshStandardMaterial({ color: '#c9d2d6', roughness: 0.5, metalness: 0.3 });
  const visor = new THREE.MeshStandardMaterial({
    color: '#d8a83a',
    roughness: 0.12,
    metalness: 0.95,
    emissive: '#6b4d10',
    emissiveIntensity: 0.3,
  });

  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.42, 0.62, 6, 14), suit);
  kerbal.add(torso);

  const pack = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.86, 0.36), trim);
  pack.position.set(0, 0.02, -0.5);
  kerbal.add(pack);
  const packLight = new THREE.Mesh(
    new THREE.SphereGeometry(0.07, 8, 8),
    new THREE.MeshStandardMaterial({ color: '#7dff9a', emissive: '#4dff77', emissiveIntensity: 1.4 }),
  );
  packLight.position.set(0.22, 0.3, -0.68);
  kerbal.add(packLight);

  const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.4, 20, 16), suit);
  helmet.position.y = 0.86;
  kerbal.add(helmet);
  const visorMesh = new THREE.Mesh(new THREE.SphereGeometry(0.34, 20, 16, 0, Math.PI * 2, 0, Math.PI * 0.62), visor);
  visorMesh.position.set(0, 0.86, 0.12);
  visorMesh.rotation.x = Math.PI * 0.42;
  kerbal.add(visorMesh);

  [-1, 1].forEach((side) => {
    const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.13, 0.44, 5, 10), suit);
    arm.position.set(side * 0.52, 0.08, 0.04);
    arm.rotation.z = side * 0.5;
    kerbal.add(arm);
    const glove = new THREE.Mesh(new THREE.SphereGeometry(0.15, 10, 10), trim);
    glove.position.set(side * 0.78, -0.2, 0.06);
    kerbal.add(glove);
    const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.15, 0.46, 5, 10), suit);
    leg.position.set(side * 0.2, -0.78, 0);
    leg.rotation.z = side * 0.12;
    kerbal.add(leg);
    const boot = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.16, 0.34), trim);
    boot.position.set(side * 0.22, -1.12, 0.04);
    kerbal.add(boot);
  });

  return kerbal;
}

/* ------------------------------------------------------------------ *
 * Component
 * ------------------------------------------------------------------ */

export default function OrbitalScene({ className = '' }) {
  const canvasRef = useRef(null);
  const wrapRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const wrap = wrapRef.current;
    if (!canvas || !wrap) return undefined;

    const renderer = createRenderer(canvas, { alpha: false });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
    renderer.shadowMap.enabled = false;

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(55, 1, 0.5, 6000);

    // Deep space backdrop
    scene.background = new THREE.Color('#02040a');

    // Kerbin
    const kerbin = new THREE.Mesh(
      new THREE.SphereGeometry(R, 96, 64),
      new THREE.MeshStandardMaterial({
        map: kerbinTexture(),
        roughness: 0.82,
        metalness: 0.05,
      }),
    );
    kerbin.position.copy(PLANET_CENTER);
    kerbin.rotation.y = 2.1;
    scene.add(kerbin);

    // Drifting cloud layers
    const cloudMap = cloudTexture();
    const cloudsLow = new THREE.Mesh(
      new THREE.SphereGeometry(R * 1.006, 72, 48),
      new THREE.MeshStandardMaterial({
        map: cloudMap,
        transparent: true,
        opacity: 0.55,
        roughness: 1,
        metalness: 0,
        depthWrite: false,
      }),
    );
    cloudsLow.position.copy(PLANET_CENTER);
    cloudsLow.rotation.y = 0.6;
    scene.add(cloudsLow);

    const cloudsHigh = new THREE.Mesh(
      new THREE.SphereGeometry(R * 1.013, 72, 48),
      new THREE.MeshStandardMaterial({
        map: cloudMap,
        transparent: true,
        opacity: 0.3,
        roughness: 1,
        metalness: 0,
        depthWrite: false,
      }),
    );
    cloudsHigh.position.copy(PLANET_CENTER);
    cloudsHigh.rotation.y = 3.2;
    cloudsHigh.scale.setScalar(1.002);
    scene.add(cloudsHigh);

    // Glowing atmospheric limb
    scene.add(limbGlow(1.055, '#4fa8e8', 2.6, 0.85));
    scene.add(limbGlow(1.012, '#bfe6ff', 6.5, 0.9));

    // Starfield + Mun
    scene.add(starfield());
    scene.add(mun());

    // Foreground craft and EVA kerbal
    const ship = mk1Ship();
    ship.position.set(60, 20, -90);
    ship.rotation.set(0.18, -0.5, 0.12);
    ship.scale.setScalar(0.92);
    scene.add(ship);

    const astronaut = kerbalAstronaut();
    astronaut.position.set(-52, 6, -78);
    astronaut.rotation.set(0.1, 0.9, -0.12);
    astronaut.scale.setScalar(1.5);
    scene.add(astronaut);

    // Lighting: hard sun + cool earthshine fill
    const sun = new THREE.DirectionalLight('#fff6e8', 3.1);
    sun.position.set(760, 900, 520);
    scene.add(sun);
    const rim = new THREE.DirectionalLight('#5aa8e0', 0.85);
    rim.position.set(-700, 120, -400);
    scene.add(rim);
    scene.add(new THREE.AmbientLight('#2a4460', 0.7));

    // Camera framing: horizon across the lower third
    const baseTarget = new THREE.Vector3(0, -330, -380);
    const basePos = new THREE.Vector3(30, 108, 24);
    camera.position.copy(basePos);
    camera.lookAt(baseTarget);

    const pointer = { x: 0, y: 0 };
    const onPointer = (event) => {
      pointer.x = (event.clientX / window.innerWidth - 0.5) * 2;
      pointer.y = (event.clientY / window.innerHeight - 0.5) * 2;
    };
    window.addEventListener('pointermove', onPointer, { passive: true });

    let raf = 0;
    let last = performance.now();
    const clockStart = last;

    const animate = () => {
      raf = requestAnimationFrame(animate);
      const now = performance.now();
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const t = (now - clockStart) / 1000;

      resizeToDisplay(renderer, camera, canvas);

      kerbin.rotation.y += dt * 0.008;
      cloudsLow.rotation.y += dt * 0.016;
      cloudsHigh.rotation.y += dt * 0.023;

      ship.rotation.y += dt * 0.14;
      ship.position.y = 20 + Math.sin(t * 0.42) * 1.5;
      ship.rotation.z = 0.12 + Math.sin(t * 0.31) * 0.05;

      astronaut.position.y = 6 + Math.sin(t * 0.55 + 1.1) * 1.1;
      astronaut.position.x = -52 + Math.sin(t * 0.24) * 2.6;
      astronaut.rotation.y = 0.9 + Math.sin(t * 0.2) * 0.35;
      astronaut.rotation.z = -0.12 + Math.sin(t * 0.44) * 0.08;

      const ease = 1 - Math.pow(0.0025, dt);
      camera.position.x += (basePos.x + pointer.x * 16 - camera.position.x) * ease;
      camera.position.y += (basePos.y - pointer.y * 9 - camera.position.y) * ease;
      camera.position.z += (basePos.z + pointer.y * 6 - camera.position.z) * ease;
      camera.lookAt(baseTarget);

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

    return () => {
      cancelAnimationFrame(raf);
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pointermove', onPointer);
      disposeScene(scene);
      renderer.dispose();
    };
  }, []);

  return (
    <div ref={wrapRef} className={`orbital-wrap ${className}`.trim()}>
      <canvas ref={canvasRef} className="orbital-canvas" aria-label="Kerbin orbit" />
    </div>
  );
}
