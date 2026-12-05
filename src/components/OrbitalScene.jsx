import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { createRenderer, disposeScene, resizeToDisplay } from '../lib/threeSetup.js';

/* ------------------------------------------------------------------ textures */

function canvas2d(w, h) {
  const el = document.createElement('canvas');
  el.width = w;
  el.height = h;
  return { el, ctx: el.getContext('2d') };
}

function hashNoise(seed) {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
}

/** Deep blue oceans, green/tan continents, polar ice. */
function kerbinTexture() {
  const { el, ctx } = canvas2d(1024, 512);
  const grad = ctx.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0, '#1d4f86');
  grad.addColorStop(0.5, '#1b5fa3');
  grad.addColorStop(1, '#173f72');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 1024, 512);

  // ocean depth variation
  const rand = hashNoise(7);
  for (let i = 0; i < 220; i += 1) {
    const x = rand() * 1024;
    const y = rand() * 512;
    const r = 24 + rand() * 90;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, 'rgba(46,128,190,0.22)');
    g.addColorStop(1, 'rgba(46,128,190,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // continent blobs
  const land = [
    [210, 150, 92], [300, 205, 74], [430, 130, 66], [520, 235, 88],
    [690, 165, 78], [770, 250, 70], [880, 145, 62], [120, 300, 60],
    [610, 330, 66], [340, 340, 54], [960, 320, 46], [70, 190, 40],
  ];
  const greens = ['#5f8f45', '#6f9c4a', '#7f9e56', '#8b9a54'];
  for (const [cx, cy, r] of land) {
    for (let k = 0; k < 26; k += 1) {
      const a = rand() * Math.PI * 2;
      const d = rand() * r;
      const x = cx + Math.cos(a) * d;
      const y = cy + Math.sin(a) * d * 0.62;
      const rr = 14 + rand() * 34;
      ctx.fillStyle = greens[Math.floor(rand() * greens.length)];
      ctx.globalAlpha = 0.55 + rand() * 0.4;
      ctx.beginPath();
      ctx.arc(x, y, rr, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.globalAlpha = 1;

  // tan deserts / highlands
  for (let i = 0; i < 90; i += 1) {
    const x = rand() * 1024;
    const y = 60 + rand() * 392;
    const r = 8 + rand() * 26;
    ctx.fillStyle = rand() > 0.5 ? 'rgba(196,178,120,0.5)' : 'rgba(150,140,92,0.42)';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // polar ice caps
  const north = ctx.createLinearGradient(0, 0, 0, 70);
  north.addColorStop(0, 'rgba(238,248,255,0.95)');
  north.addColorStop(1, 'rgba(238,248,255,0)');
  ctx.fillStyle = north;
  ctx.fillRect(0, 0, 1024, 70);
  const south = ctx.createLinearGradient(0, 512, 0, 442);
  south.addColorStop(0, 'rgba(238,248,255,0.95)');
  south.addColorStop(1, 'rgba(238,248,255,0)');
  ctx.fillStyle = south;
  ctx.fillRect(0, 442, 1024, 70);

  const tex = new THREE.CanvasTexture(el);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  return tex;
}

/** Soft swirled cloud bands with transparent gaps. */
function cloudTexture() {
  const { el, ctx } = canvas2d(1024, 512);
  ctx.clearRect(0, 0, 1024, 512);
  const rand = hashNoise(19);
  for (let band = 0; band < 9; band += 1) {
    const y = 60 + band * 44 + rand() * 18;
    for (let i = 0; i < 26; i += 1) {
      const x = rand() * 1024;
      const w = 40 + rand() * 120;
      const h = 6 + rand() * 16;
      const g = ctx.createRadialGradient(x, y, 0, x, y, w);
      g.addColorStop(0, `rgba(255,255,255,${0.5 + rand() * 0.4})`);
      g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.ellipse(x, y, w, h, rand() * 0.4 - 0.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  const tex = new THREE.CanvasTexture(el);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  return tex;
}

/** Diagonal Milky Way band: soft nebula dust plus dense star specks. */
function milkyWayTexture() {
  const { el, ctx } = canvas2d(1024, 512);
  ctx.clearRect(0, 0, 1024, 512);
  const rand = hashNoise(31);

  const band = ctx.createLinearGradient(0, 0, 1024, 512);
  band.addColorStop(0, 'rgba(120,150,220,0)');
  band.addColorStop(0.34, 'rgba(150,170,235,0.32)');
  band.addColorStop(0.5, 'rgba(225,225,245,0.46)');
  band.addColorStop(0.66, 'rgba(150,170,235,0.3)');
  band.addColorStop(1, 'rgba(120,150,220,0)');
  ctx.save();
  ctx.translate(512, 256);
  ctx.rotate(-0.42);
  ctx.translate(-512, -256);
  ctx.fillStyle = band;
  ctx.fillRect(-200, 150, 1424, 220);
  // dust lanes
  for (let i = 0; i < 90; i += 1) {
    const x = rand() * 1024;
    const y = 230 + rand() * 60;
    const r = 20 + rand() * 70;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, `rgba(20,24,48,${0.12 + rand() * 0.2})`);
    g.addColorStop(1, 'rgba(20,24,48,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // star specks concentrated in the band
  for (let i = 0; i < 2600; i += 1) {
    const x = rand() * 1024;
    const t = (x / 1024 - 0.5) * 512;
    const y = 256 + t * 0.62 + (rand() - 0.5) * 150;
    const a = 0.15 + rand() * 0.75;
    const r = rand() * 1.3 + 0.2;
    ctx.fillStyle = `rgba(255,255,255,${a})`;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(el);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function starfield() {
  const count = 2600;
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const palette = [
    new THREE.Color('#ffffff'),
    new THREE.Color('#cfe4ff'),
    new THREE.Color('#ffe9c9'),
    new THREE.Color('#9fc4ff'),
  ];
  for (let i = 0; i < count; i += 1) {
    const r = 150 + Math.random() * 420;
    const theta = Math.random() * Math.PI * 2;
    const phi = Math.acos(2 * Math.random() - 1);
    positions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
    positions[i * 3 + 1] = r * Math.cos(phi);
    positions[i * 3 + 2] = -Math.abs(r * Math.sin(phi) * Math.sin(theta)) - 30;
    const c = palette[Math.floor(Math.random() * palette.length)];
    colors[i * 3] = c.r;
    colors[i * 3 + 1] = c.g;
    colors[i * 3 + 2] = c.b;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return new THREE.Points(
    geo,
    new THREE.PointsMaterial({
      size: 1.5,
      vertexColors: true,
      transparent: true,
      opacity: 0.9,
      sizeAttenuation: true,
      depthWrite: false,
    }),
  );
}

/* ------------------------------------------------------------- orbital craft */

/** Dark metallic multi-stage booster with side drop-tanks, docking nose and RCS. */
function orbitalCraft() {
  const group = new THREE.Group();
  const hull = new THREE.MeshStandardMaterial({ color: '#3a4148', metalness: 0.85, roughness: 0.34 });
  const dark = new THREE.MeshStandardMaterial({ color: '#22272c', metalness: 0.7, roughness: 0.45 });
  const light = new THREE.MeshStandardMaterial({ color: '#c9d3da', metalness: 0.5, roughness: 0.4 });
  const gold = new THREE.MeshStandardMaterial({ color: '#c9a227', metalness: 0.9, roughness: 0.28 });

  const fuselage = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.68, 5.4, 22), hull);
  fuselage.rotation.z = Math.PI / 2;
  group.add(fuselage);

  const belly = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.5, 1.0), dark);
  belly.position.set(0, -0.5, 0);
  group.add(belly);

  // docking nose cone on the leading end
  const nose = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.62, 1.5, 20), light);
  nose.rotation.z = -Math.PI / 2;
  nose.position.x = 3.4;
  group.add(nose);
  const dockRing = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.05, 8, 18), gold);
  dockRing.rotation.y = Math.PI / 2;
  dockRing.position.x = 4.18;
  group.add(dockRing);

  // side drop-tanks
  for (const side of [-1, 1]) {
    const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.44, 0.44, 3.4, 18), hull);
    tank.rotation.z = Math.PI / 2;
    tank.position.set(-0.2, side * 1.02, 0);
    group.add(tank);
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.44, 16, 12, 0, Math.PI * 2, 0, Math.PI / 2), dark);
    cap.rotation.z = Math.PI / 2;
    cap.position.set(-1.9, side * 1.02, 0);
    group.add(cap);
    const strut = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.5, 0.16), dark);
    strut.position.set(0.4, side * 0.72, 0);
    group.add(strut);
  }

  // rear engine bell + solar panels
  const bell = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.62, 0.9, 18, 1, true), dark);
  bell.rotation.z = -Math.PI / 2;
  bell.position.x = -3.1;
  group.add(bell);
  for (const side of [-1, 1]) {
    const panel = new THREE.Mesh(
      new THREE.BoxGeometry(1.5, 0.04, 0.72),
      new THREE.MeshStandardMaterial({ color: '#1d3f6b', metalness: 0.6, roughness: 0.3 }),
    );
    panel.position.set(-1.1, side * 0.62, 0.9);
    panel.rotation.x = side * 0.2;
    group.add(panel);
  }

  // RCS thruster pods
  for (const [x, y] of [[2.2, 0.7], [2.2, -0.7], [-2.2, 0.7], [-2.2, -0.7]]) {
    const pod = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.22, 0.3), light);
    pod.position.set(x, y, 0.42);
    group.add(pod);
  }

  return group;
}

/* --------------------------------------------------------------------- scene */

export default function OrbitalScene() {
  const canvasRef = useRef(null);
  const containerRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return undefined;

    const renderer = createRenderer(canvas);
    renderer.setClearColor('#04060c', 1);
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(46, 1, 0.1, 900);
    camera.position.set(0, 0, 26);
    camera.lookAt(0, 0, 0);

    scene.add(new THREE.AmbientLight('#8fb3d9', 0.35));
    const sun = new THREE.DirectionalLight('#fff4e0', 2.6);
    sun.position.set(-30, 22, 18);
    scene.add(sun);
    const rim = new THREE.DirectionalLight('#6fa8ff', 0.8);
    rim.position.set(30, -14, 12);
    scene.add(rim);

    // deep starfield + diagonal Milky Way band on the left
    scene.add(starfield());
    const galaxy = new THREE.Mesh(
      new THREE.PlaneGeometry(120, 62),
      new THREE.MeshBasicMaterial({
        map: milkyWayTexture(),
        transparent: true,
        opacity: 0.62,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    );
    galaxy.position.set(-22, 9, -58);
    galaxy.rotation.z = -0.5;
    galaxy.rotation.x = 0.16;
    scene.add(galaxy);

    // Kerbin filling the right half of the frame
    const kerbin = new THREE.Mesh(
      new THREE.SphereGeometry(11.4, 96, 64),
      new THREE.MeshStandardMaterial({ map: kerbinTexture(), roughness: 0.92, metalness: 0.02 }),
    );
    kerbin.position.set(12.4, -2.2, -9);
    kerbin.rotation.z = 0.28;
    scene.add(kerbin);

    const clouds = new THREE.Mesh(
      new THREE.SphereGeometry(11.55, 96, 64),
      new THREE.MeshStandardMaterial({
        map: cloudTexture(),
        transparent: true,
        opacity: 0.72,
        depthWrite: false,
        roughness: 1,
      }),
    );
    clouds.position.copy(kerbin.position);
    clouds.rotation.z = 0.28;
    scene.add(clouds);

    // bright atmospheric limb along the curved horizon
    const limb = new THREE.Mesh(
      new THREE.SphereGeometry(11.9, 96, 64),
      new THREE.ShaderMaterial({
        uniforms: {
          glow: { value: new THREE.Color('#5fb7ff') },
          power: { value: 2.6 },
        },
        vertexShader: `
          varying vec3 vNormal;
          varying vec3 vView;
          void main() {
            vec4 mv = modelViewMatrix * vec4(position, 1.0);
            vNormal = normalize(normalMatrix * normal);
            vView = normalize(-mv.xyz);
            gl_Position = projectionMatrix * mv;
          }
        `,
        fragmentShader: `
          uniform vec3 glow;
          uniform float power;
          varying vec3 vNormal;
          varying vec3 vView;
          void main() {
            float fres = pow(1.0 - max(dot(vNormal, vView), 0.0), power);
            gl_FragColor = vec4(glow, fres * 0.95);
          }
        `,
        transparent: true,
        blending: THREE.AdditiveBlending,
        side: THREE.BackSide,
        depthWrite: false,
      }),
    );
    limb.position.copy(kerbin.position);
    scene.add(limb);

    // distant Mun
    const mun = new THREE.Mesh(
      new THREE.SphereGeometry(1.5, 32, 24),
      new THREE.MeshStandardMaterial({ color: '#b8bcc4', roughness: 1 }),
    );
    mun.position.set(-27, 12, -70);
    scene.add(mun);

    // foreground orbital booster drifting low over Kerbin, lower-right
    const craft = orbitalCraft();
    craft.position.set(11.6, -9.4, 7.4);
    craft.rotation.set(0.1, -0.45, 0.16);
    craft.scale.setScalar(1.15);
    scene.add(craft);

    const craftGlow = new THREE.PointLight('#9fd0ff', 6, 18);
    craftGlow.position.set(9.5, -7.6, 8);
    scene.add(craftGlow);

    let raf = 0;
    let last = performance.now();
    const observer = new ResizeObserver(() => resizeToDisplay(renderer, camera, canvas));
    observer.observe(container);
    resizeToDisplay(renderer, camera, canvas);

    const tick = (now) => {
      const dt = Math.min((now - last) / 1000, 0.06);
      last = now;
      kerbin.rotation.y += dt * 0.028;
      clouds.rotation.y += dt * 0.037;
      craft.position.y = -9.4 + Math.sin(now * 0.00042) * 0.22;
      craft.position.x = 11.6 + Math.cos(now * 0.00031) * 0.14;
      craft.rotation.z = 0.16 + Math.sin(now * 0.0005) * 0.03;
      craft.rotation.y = -0.45 + Math.sin(now * 0.00024) * 0.05;
      camera.position.x = Math.sin(now * 0.00008) * 0.5;
      camera.lookAt(0, 0, 0);
      renderer.render(scene, camera);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(raf);
      observer.disconnect();
      disposeScene(scene);
      renderer.dispose();
    };
  }, []);

  return (
    <div className="mn-scene" ref={containerRef}>
      <canvas ref={canvasRef} />
    </div>
  );
}
