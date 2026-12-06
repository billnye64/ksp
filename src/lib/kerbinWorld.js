/**
 * Spherical Kerbin world for the flight scene.
 *
 * R = 600,000 m with its centre at (0, -R, 0) so the equatorial surface sits at
 * y = 0 directly beneath the KSC launchpad and runway. The globe, cloud decks,
 * Rayleigh halo and the altitude-driven sky dome all follow the vessel so the
 * horizon curves away naturally as the craft climbs.
 */
import * as THREE from 'three';
import * as kerbinTex from './kerbin.js';

export const KERBIN_R = 600000;
export const HALO_R = KERBIN_R * 1.02;

function canvasTexture(draw, width = 512, height = 256) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  draw(ctx, width, height);
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  return texture;
}

function fallbackPlanetTexture() {
  return canvasTexture((ctx, w, h) => {
    const ocean = ctx.createLinearGradient(0, 0, 0, h);
    ocean.addColorStop(0, '#dff1ff');
    ocean.addColorStop(0.16, '#0b3d91');
    ocean.addColorStop(0.5, '#1565c0');
    ocean.addColorStop(0.84, '#0b3d91');
    ocean.addColorStop(1, '#dff1ff');
    ctx.fillStyle = ocean;
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 90; i += 1) {
      const x = (i * 97.3) % w;
      const y = h * 0.22 + ((i * 53.7) % (h * 0.56));
      const rx = 10 + ((i * 17) % 40);
      ctx.fillStyle = i % 3 === 0 ? '#8d7f5c' : '#3f7a34';
      ctx.beginPath();
      ctx.ellipse(x, y, rx, rx * 0.55, i, 0, Math.PI * 2);
      ctx.fill();
    }
  }, 1024, 512);
}

function fallbackCloudTexture() {
  return canvasTexture((ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    for (let i = 0; i < 240; i += 1) {
      const x = (i * 61.7) % w;
      const y = (i * 37.3) % h;
      const r = 8 + ((i * 13) % 34);
      const alpha = 0.1 + ((i % 7) * 0.06);
      const gradient = ctx.createRadialGradient(x, y, 0, x, y, r);
      gradient.addColorStop(0, `rgba(255,255,255,${alpha})`);
      gradient.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = gradient;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }, 1024, 512);
}

const texture = (name, fallback) =>
  typeof kerbinTex[name] === 'function' ? kerbinTex[name]() : fallback();

const SKY_VERTEX = /* glsl */ `
  varying vec3 vDir;
  void main() {
    vDir = normalize(position);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const SKY_FRAGMENT = /* glsl */ `
  uniform float uAltitude;
  varying vec3 vDir;
  void main() {
    float h = clamp(vDir.y * 0.5 + 0.5, 0.0, 1.0);
    float to5 = smoothstep(0.0, 5000.0, uAltitude);
    float to20 = smoothstep(5000.0, 20000.0, uAltitude);
    float to45 = smoothstep(20000.0, 45000.0, uAltitude);
    vec3 horizon = mix(vec3(0.80, 0.90, 0.96), vec3(0.30, 0.62, 0.84), to5);
    vec3 zenith = mix(vec3(0.36, 0.64, 0.87), vec3(0.13, 0.23, 0.46), to20);
    zenith = mix(zenith, vec3(0.012, 0.02, 0.055), to45);
    vec3 colour = mix(horizon, zenith, pow(h, 0.62));
    colour = mix(colour, vec3(0.0), smoothstep(0.55, 1.0, to45) * 0.35);
    gl_FragColor = vec4(colour, 1.0);
  }
`;

export function createSkyDome() {
  const material = new THREE.ShaderMaterial({
    uniforms: { uAltitude: { value: 0 } },
    vertexShader: SKY_VERTEX,
    fragmentShader: SKY_FRAGMENT,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(1200000, 32, 20), material);
  mesh.renderOrder = -10;
  mesh.frustumCulled = false;
  return mesh;
}

export function createAtmosphereHalo() {
  const material = new THREE.ShaderMaterial({
    uniforms: { uSun: { value: new THREE.Vector3(0.5, 0.35, 0.8).normalize() } },
    vertexShader: /* glsl */ `
      varying vec3 vNormalW;
      varying vec3 vWorld;
      void main() {
        vNormalW = normalize(mat3(modelMatrix) * normal);
        vec4 world = modelMatrix * vec4(position, 1.0);
        vWorld = world.xyz;
        gl_Position = projectionMatrix * viewMatrix * world;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uSun;
      varying vec3 vNormalW;
      varying vec3 vWorld;
      void main() {
        vec3 viewDir = normalize(cameraPosition - vWorld);
        float fresnel = pow(1.0 - abs(dot(viewDir, normalize(vNormalW))), 3.0);
        float lit = clamp(dot(normalize(vNormalW), uSun) * 0.75 + 0.45, 0.0, 1.0);
        vec3 colour = mix(vec3(0.18, 0.45, 0.95), vec3(0.55, 0.82, 1.0), fresnel);
        gl_FragColor = vec4(colour, fresnel * 0.85 * lit);
      }
    `,
    transparent: true,
    blending: THREE.AdditiveBlending,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
  });
  return new THREE.Mesh(new THREE.SphereGeometry(HALO_R, 64, 40), material);
}

export function createKerbinGlobe() {
  const group = new THREE.Group();
  const planet = new THREE.Mesh(
    new THREE.SphereGeometry(KERBIN_R, 192, 96),
    new THREE.MeshStandardMaterial({
      map: texture('createKerbinTexture', fallbackPlanetTexture),
      roughness: 0.42,
      metalness: 0.08,
    }),
  );
  group.add(planet);

  const clouds = new THREE.Mesh(
    new THREE.SphereGeometry(KERBIN_R * 1.012, 128, 64),
    new THREE.MeshBasicMaterial({
      map: texture('createCloudTexture', fallbackCloudTexture),
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
    }),
  );
  group.add(clouds);
  group.add(createAtmosphereHalo());
  group.userData = { planet, clouds };
  return group;
}

/** Drifting 3D cloud deck (2.5–4 km) that gives altitude a visual reference. */
export function createCloudDeck() {
  const map = texture('createCloudTexture', fallbackCloudTexture);
  map.repeat.set(6, 6);
  const material = new THREE.MeshBasicMaterial({
    map,
    transparent: true,
    opacity: 0.55,
    depthWrite: false,
    side: THREE.DoubleSide,
    fog: false,
  });
  const deck = new THREE.Group();
  [2500, 3200, 3900].forEach((height, index) => {
    const layerMap = map.clone();
    layerMap.needsUpdate = true;
    layerMap.repeat.set(5 + index, 5 + index);
    const plane = new THREE.Mesh(
      new THREE.PlaneGeometry(90000, 90000, 1, 1),
      material.clone(),
    );
    plane.material.map = layerMap;
    plane.rotation.x = -Math.PI / 2;
    plane.position.y = height;
    plane.userData.drift = 6 + index * 4;
    deck.add(plane);
  });
  return deck;
}

/** Speed streaks around the camera for a sense of velocity. */
export function createWindStreaks() {
  const count = 90;
  const positions = new Float32Array(count * 6);
  for (let i = 0; i < count; i += 1) {
    const x = (Math.random() - 0.5) * 220;
    const y = (Math.random() - 0.5) * 140;
    const z = (Math.random() - 0.5) * 220;
    const length = 6 + Math.random() * 16;
    positions.set([x, y, z, x, y, z + length], i * 6);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const material = new THREE.LineBasicMaterial({
    color: 0xdff2ff,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    fog: false,
  });
  const streaks = new THREE.LineSegments(geometry, material);
  streaks.frustumCulled = false;
  return streaks;
}
