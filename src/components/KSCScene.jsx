import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitCamera, createRenderer, disposeScene, resizeToDisplay } from '../lib/threeSetup.js';
import { buildCraftObject, createFlagTexture } from '../lib/threeParts.js';
import { starterRocket } from '../lib/craft.js';
import { BUILDINGS } from '../data/buildings.js';

const WARP_CHOICES = [1, 10, 100];

const standard = (color, options = {}) =>
  new THREE.MeshStandardMaterial({
    color,
    metalness: options.metalness ?? 0.2,
    roughness: options.roughness ?? 0.75,
    emissive: new THREE.Color('#000000'),
  });

const box = (w, h, d, color, options) => new THREE.Mesh(new THREE.BoxGeometry(w, h, d), standard(color, options));

function addBox(group, w, h, d, color, x, y, z, options) {
  const mesh = box(w, h, d, color, options);
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  group.add(mesh);
  return mesh;
}

function makeVab(def) {
  const [w, h, d] = def.size;
  const g = new THREE.Group();
  addBox(g, w, h, d, '#3d4d49');
  addBox(g, w + 0.6, 1.6, d + 0.6, '#2b3733', 0, h / 2, 0);
  for (let i = 0; i < 6; i += 1) {
    addBox(g, 0.5, h * 0.86, 0.4, '#8fe36b', -w / 2 + 2 + i * ((w - 4) / 5), h * 0.06, d / 2 + 0.2);
  }
  addBox(g, 7.5, 12, 0.6, '#161d1c', 0, -h / 2 + 6, d / 2 + 0.45);
  addBox(g, w * 0.7, 2.2, 0.5, '#8fe36b', 0, h / 2 - 2.4, d / 2 + 0.3);
  addBox(g, w * 0.4, 1.2, 0.5, '#d7dcdf', 0, h / 2 - 5.6, d / 2 + 0.3);
  return g;
}

function makeSph(def) {
  const [w, h, d] = def.size;
  const g = new THREE.Group();
  addBox(g, w, h * 0.7, d, '#455450');
  const roof = new THREE.Mesh(
    new THREE.CylinderGeometry(d / 2, d / 2, w, 20, 1, false, 0, Math.PI),
    standard('#5a6a66', { metalness: 0.3 }),
  );
  roof.rotation.z = Math.PI / 2;
  roof.rotation.y = Math.PI / 2;
  roof.scale.y = 1;
  roof.position.y = h * 0.35;
  roof.castShadow = true;
  g.add(roof);
  addBox(g, 8, h * 0.5, 0.6, '#161d1c', 0, -h * 0.2, d / 2 + 0.35);
  addBox(g, w * 0.6, 1.1, 0.4, '#8fe36b', 0, h * 0.2, d / 2 + 0.3);
  return g;
}

function makePad(def) {
  const g = new THREE.Group();
  const base = new THREE.Mesh(new THREE.CylinderGeometry(9, 10, 1.4, 28), standard('#4a5254', { roughness: 0.9 }));
  base.position.y = -def.size[1] / 2 + 0.7;
  base.receiveShadow = true;
  g.add(base);
  const deck = new THREE.Mesh(new THREE.CylinderGeometry(6.5, 6.5, 0.5, 28), standard('#5c6567'));
  deck.position.y = -def.size[1] / 2 + 1.6;
  deck.receiveShadow = true;
  g.add(deck);
  for (let i = 0; i < 3; i += 1) {
    addBox(g, 0.7, 26, 0.7, '#8d9497', 5 + i * 1.4, 12, -4, { metalness: 0.5 });
  }
  for (let i = 0; i < 7; i += 1) {
    addBox(g, 6.2, 0.35, 0.35, '#7c8487', 3, 3 + i * 3.4, -4, { metalness: 0.4 });
  }
  addBox(g, 4, 0.6, 1.6, '#8fe36b', 1.4, 16, -4, { emissive: '#8fe36b', emissiveIntensity: 0.15 });
  addBox(g, 2.4, 1.1, 1.6, '#c9a227', 2, 10, -3.4);
  return g;
}

function makeRunway(def) {
  const [w, h, d] = def.size;
  const g = new THREE.Group();
  const strip = box(w, h, d, '#2a2f31', { roughness: 0.95 });
  strip.receiveShadow = true;
  g.add(strip);
  for (let i = 0; i < 12; i += 1) {
    addBox(g, w * 0.035, h + 0.02, 3.2, '#d7dcdf', 0, 0, -d / 2 + 6 + i * (d / 12));
  }
  for (let i = 0; i < 6; i += 1) {
    addBox(g, 1.6, 0.9, 1.6, '#8fe36b', -w / 2 + 2, h / 2 + 0.4, -d / 2 + 4 + i * (d / 6), {
      emissive: '#8fe36b',
      emissiveIntensity: 0.5,
    });
    addBox(g, 1.6, 0.9, 1.6, '#8fe36b', w / 2 - 2, h / 2 + 0.4, -d / 2 + 4 + i * (d / 6), {
      emissive: '#8fe36b',
      emissiveIntensity: 0.5,
    });
  }
  return g;
}

function makeTracking(def) {
  const g = new THREE.Group();
  const [w, h, d] = def.size;
  addBox(g, w, h * 0.45, d, '#4b5a57');
  addBox(g, w * 0.5, h * 0.35, d * 0.5, '#566661', 0, h * 0.3, 0);
  const dish = new THREE.Mesh(
    new THREE.SphereGeometry(w * 0.42, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2.6),
    standard('#c3ccd0', { metalness: 0.55, roughness: 0.4, side: THREE.DoubleSide }),
  );
  dish.rotation.x = -Math.PI / 2.4;
  dish.position.y = h * 0.62;
  dish.castShadow = true;
  g.add(dish);
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, h * 0.4, 8), standard('#7f8a8c'));
  mast.position.y = h * 0.2;
  g.add(mast);
  return g;
}

function makeMission(def) {
  const g = new THREE.Group();
  const [w, h, d] = def.size;
  addBox(g, w, h, d, '#465450');
  addBox(g, w * 0.9, 2.4, 0.4, '#7fd4f5', 0, h * 0.22, d / 2 + 0.3, {
    emissive: '#3aa6cc',
    emissiveIntensity: 0.55,
    roughness: 0.25,
  });
  addBox(g, w * 0.9, 1.2, 0.4, '#d7dcdf', 0, h * 0.22 - 2.6, d / 2 + 0.3);
  addBox(g, 1.4, 4, 1.4, '#8fe36b', 0, h / 2 + 2, 0, { emissive: '#8fe36b', emissiveIntensity: 0.2 });
  return g;
}

function makeRnd(def) {
  const g = new THREE.Group();
  const [w, h, d] = def.size;
  addBox(g, w, h * 0.8, d, '#4d5a55');
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(w * 0.34, 18, 12, 0, Math.PI * 2, 0, Math.PI / 2),
    standard('#9fd8f0', { metalness: 0.3, roughness: 0.2 }),
  );
  dome.position.y = h * 0.4;
  g.add(dome);
  for (let i = 0; i < 3; i += 1) {
    const antenna = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 6, 6), standard('#8d9497'));
    antenna.position.set(-w * 0.3 + i * 3, h * 0.55 + 3, -d * 0.2);
    g.add(antenna);
  }
  return g;
}

function makeAstronaut(def) {
  const g = new THREE.Group();
  const [w, h, d] = def.size;
  addBox(g, w, h * 0.75, d, '#53615d');
  addBox(g, w * 0.55, h * 0.3, d * 0.7, '#5f6e69', 0, h * 0.45, 0);
  for (let i = 0; i < 4; i += 1) {
    addBox(g, 1.8, 1.4, 0.3, '#7fd4f5', -w * 0.3 + i * (w * 0.2), h * 0.1, d / 2 + 0.2, {
      emissive: '#3aa6cc',
      emissiveIntensity: 0.4,
      roughness: 0.3,
    });
  }
  return g;
}

function makeAdmin(def, flagTexture) {
  const g = new THREE.Group();
  const [w, h, d] = def.size;
  addBox(g, w, h, d, '#47554f');
  addBox(g, w * 0.8, 1.6, d * 0.8, '#39463f', 0, h / 2, 0);
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 9, 8), standard('#c3ccd0', { metalness: 0.6 }));
  pole.position.set(w / 2 + 2, h / 2 + 2.5, d / 2);
  g.add(pole);
  const flag = new THREE.Mesh(
    new THREE.PlaneGeometry(4.2, 2.6),
    new THREE.MeshStandardMaterial({ map: flagTexture, side: THREE.DoubleSide, roughness: 0.9 }),
  );
  flag.position.set(w / 2 + 4.2, h / 2 + 5.2, d / 2);
  g.add(flag);
  return g;
}

function makeFlagPole(def, flagTexture) {
  const g = new THREE.Group();
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 12, 8), standard('#c3ccd0', { metalness: 0.7 }));
  pole.position.y = 6;
  pole.castShadow = true;
  g.add(pole);
  const flag = new THREE.Mesh(
    new THREE.PlaneGeometry(5, 3),
    new THREE.MeshStandardMaterial({ map: flagTexture, side: THREE.DoubleSide, roughness: 0.9 }),
  );
  flag.position.set(2.7, 9.6, 0);
  g.add(flag);
  return g;
}

function makeCrawlerway(def) {
  const [w, h, d] = def.size;
  const road = box(w, h, d, '#3a3f41', { roughness: 0.95 });
  road.receiveShadow = true;
  return road;
}

function makeBuilding(def, flagTexture) {
  let group;
  switch (def.kind) {
    case 'vab':
      group = makeVab(def);
      break;
    case 'sph':
      group = makeSph(def);
      break;
    case 'pad':
      group = makePad(def);
      break;
    case 'runway':
      group = makeRunway(def);
      break;
    case 'tracking':
      group = makeTracking(def);
      break;
    case 'mission':
      group = makeMission(def);
      break;
    case 'rnd':
      group = makeRnd(def);
      break;
    case 'astronaut':
      group = makeAstronaut(def);
      break;
    case 'admin':
      group = makeAdmin(def, flagTexture);
      break;
    case 'flag':
      group = makeFlagPole(def, flagTexture);
      break;
    case 'crawlerway':
      group = makeCrawlerway(def);
      break;
    default:
      group = new THREE.Group();
      addBox(group, ...def.size, def.color);
  }
  group.position.set(def.position[0], def.size[1] / 2, def.position[1]);
  group.userData.buildingId = def.id;
  group.traverse((child) => {
    if (child.isMesh) child.userData.buildingId = def.id;
  });
  return group;
}

function road(from, to, width = 6) {
  const dx = to[0] - from[0];
  const dz = to[1] - from[1];
  const length = Math.hypot(dx, dz);
  const mesh = box(length, 0.25, width, '#33393a', { roughness: 0.95 });
  mesh.position.set((from[0] + to[0]) / 2, 0.12, (from[1] + to[1]) / 2);
  mesh.rotation.y = -Math.atan2(dz, dx);
  mesh.receiveShadow = true;
  return mesh;
}

function pseudoRandom(seed) {
  let value = seed;
  return () => {
    value = (value * 9301 + 49297) % 233280;
    return value / 233280;
  };
}

export default function KSCScene({ onSelect, selectedId, warp, onWarpChange, flag }) {
  const canvasRef = useRef(null);
  const containerRef = useRef(null);
  const labelRefs = useRef(new Map());
  const hoverRef = useRef(null);
  const warpRef = useRef(warp || 1);
  const [hovered, setHovered] = useState(null);
  const [clock, setClock] = useState(0);
  const flagKey = `${flag?.name}|${flag?.color1}|${flag?.color2}|${flag?.emblem}`;

  useEffect(() => {
    warpRef.current = warp || 1;
  }, [warp]);

  useEffect(() => {
    hoverRef.current = hovered;
  }, [hovered]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return undefined;

    const renderer = createRenderer(canvas);
    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#0d171a');
    scene.fog = new THREE.Fog('#0d171a', 220, 420);

    const camera = new THREE.PerspectiveCamera(48, 1, 0.5, 2000);
    const orbit = new OrbitCamera(camera, canvas, {
      distance: 150,
      minDistance: 55,
      maxDistance: 300,
      theta: 0.7,
      phi: 0.98,
      target: new THREE.Vector3(0, 8, 0),
      maxPhi: 1.32,
    });

    scene.add(new THREE.HemisphereLight('#9fd8f0', '#20302a', 1.05));
    const sun = new THREE.DirectionalLight('#fff4d6', 1.7);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.camera.left = -120;
    sun.shadow.camera.right = 120;
    sun.shadow.camera.top = 120;
    sun.shadow.camera.bottom = -120;
    sun.position.set(70, 90, 50);
    scene.add(sun);

    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(420, 420),
      new THREE.MeshStandardMaterial({ color: '#1c2b25', roughness: 1 }),
    );
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    scene.add(ground);

    const grid = new THREE.GridHelper(420, 42, '#2c3d38', '#243430');
    grid.position.y = 0.02;
    scene.add(grid);

    const flagTexture = createFlagTexture(flag);
    const buildingGroups = new Map();
    for (const def of BUILDINGS) {
      const group = makeBuilding(def, flagTexture);
      scene.add(group);
      buildingGroups.set(def.id, group);
    }

    const pad = BUILDINGS.find((b) => b.id === 'pad') || { position: [-14, 12] };
    scene.add(
      road([-46, -26], [-46, 12], 8),
      road([-46, 12], [pad.position[0], pad.position[1] - 12], 8),
      road([pad.position[0], pad.position[1] + 8], [64, 6], 7),
      road([-46, 12], [40, 24], 6),
    );

    const rocket = buildCraftObject(starterRocket());
    rocket.scale.setScalar(0.55);
    rocket.position.set(pad.position[0], 2.4, pad.position[1]);
    scene.add(rocket);

    const rng = pseudoRandom(1337);
    for (let i = 0; i < 46; i += 1) {
      const x = (rng() - 0.5) * 380;
      const z = (rng() - 0.5) * 380;
      if (Math.hypot(x + 10, z - 10) < 110) continue;
      const height = 4 + rng() * 8;
      const tree = new THREE.Mesh(
        new THREE.ConeGeometry(1.8 + rng() * 1.2, height, 7),
        standard(rng() > 0.5 ? '#27463a' : '#2e5344', { roughness: 1 }),
      );
      tree.position.set(x, height / 2, z);
      tree.castShadow = true;
      scene.add(tree);
    }

    let raf = 0;
    let last = performance.now();
    let sunAngle = 0.6;
    let ut = 0;
    let clockAccum = 0;

    const resizeObserver = new ResizeObserver(() => {
      resizeToDisplay(renderer, camera, canvas);
    });
    resizeObserver.observe(container);
    resizeToDisplay(renderer, camera, canvas);

    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let downPoint = null;

    const onPointerDown = (event) => {
      downPoint = { x: event.clientX, y: event.clientY };
    };
    const onPointerUp = (event) => {
      if (!downPoint) return;
      const moved = Math.hypot(event.clientX - downPoint.x, event.clientY - downPoint.y);
      downPoint = null;
      if (moved > 6) return;
      const rect = canvas.getBoundingClientRect();
      pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects([...buildingGroups.values()], true);
      const hit = hits.find((entry) => entry.object.userData.buildingId);
      if (hit) {
        const def = BUILDINGS.find((b) => b.id === hit.object.userData.buildingId);
        if (def) onSelect?.(def);
      }
    };
    canvas.addEventListener('pointerdown', onPointerDown);
    canvas.addEventListener('pointerup', onPointerUp);

    const project = new THREE.Vector3();
    const tick = () => {
      const now = performance.now();
      const dt = Math.min((now - last) / 1000, 0.1);
      last = now;
      sunAngle += dt * 0.02 * warpRef.current;
      ut += dt * warpRef.current;
      clockAccum += dt;
      if (clockAccum > 0.5) {
        clockAccum = 0;
        setClock(ut);
      }
      sun.position.set(Math.cos(sunAngle) * 90, 80, Math.sin(sunAngle) * 90);

      buildingGroups.forEach((group, id) => {
        const active = hoverRef.current === id || selectedId === id;
        group.traverse((child) => {
          if (child.isMesh && child.material && child.material.emissive) {
            child.material.emissive.set(active ? '#8fe36b' : '#000000');
            child.material.emissiveIntensity = active ? 0.32 : 0;
          }
        });
      });

      const rect = canvas.getBoundingClientRect();
      for (const def of BUILDINGS) {
        const el = labelRefs.current.get(def.id);
        if (!el) continue;
        project.set(def.position[0], def.size[1] + 4, def.position[1]).project(camera);
        const x = (project.x * 0.5 + 0.5) * rect.width;
        const y = (-project.y * 0.5 + 0.5) * rect.height;
        const visible = project.z < 1 && x > -60 && x < rect.width + 60 && y > 0 && y < rect.height + 20;
        el.style.opacity = visible ? '1' : '0';
        el.style.pointerEvents = visible ? 'auto' : 'none';
        el.style.transform = `translate(-50%, -100%) translate(${x}px, ${y}px)`;
      }

      renderer.render(scene, camera);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(raf);
      resizeObserver.disconnect();
      canvas.removeEventListener('pointerdown', onPointerDown);
      canvas.removeEventListener('pointerup', onPointerUp);
      orbit.dispose();
      disposeScene(scene);
      renderer.dispose();
    };
  }, [flagKey, onSelect, selectedId]);

  const clockLabel = (() => {
    const total = Math.floor(clock);
    const h = String(Math.floor(total / 3600) % 24).padStart(2, '0');
    const m = String(Math.floor(total / 60) % 60).padStart(2, '0');
    const s = String(total % 60).padStart(2, '0');
    return `${h}:${m}:${s}`;
  })();

  return (
    <div className="ksc-scene" ref={containerRef}>
      <canvas ref={canvasRef} className="ksc-canvas" />
      <div className="ksc-labels">
        {BUILDINGS.map((def) => (
          <button
            key={def.id}
            ref={(el) => {
              if (el) labelRefs.current.set(def.id, el);
              else labelRefs.current.delete(def.id);
            }}
            className={`ksc-label ${selectedId === def.id ? 'selected' : ''} ${hovered === def.id ? 'hovered' : ''}`}
            onMouseEnter={() => setHovered(def.id)}
            onMouseLeave={() => setHovered((prev) => (prev === def.id ? null : prev))}
            onClick={() => onSelect?.(def)}
            type="button"
          >
            <span className="ksc-label-dot" />
            {def.short}
          </button>
        ))}
      </div>
      <div className="ksc-hud">
        <div className="ksc-clock">
          <span className="ksc-clock-label">Mission time</span>
          <strong>T+{clockLabel}</strong>
        </div>
        <div className="warp-group">
          <span className="ksc-clock-label">Time warp</span>
          {WARP_CHOICES.map((step) => (
            <button
              key={step}
              className={`warp-btn ${warp === step ? 'active' : ''}`}
              onClick={() => onWarpChange?.(step)}
              type="button"
            >
              {step}×
            </button>
          ))}
        </div>
      </div>
      <div className="ksc-hint">Drag to orbit · scroll to zoom · click a facility</div>
    </div>
  );
}
