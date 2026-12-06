import * as THREE from 'three';

/**
 * Procedural Kerbin.
 *
 * The albedo is built from layered 3D value-noise fBm (fractal Brownian
 * motion) sampled on the sphere, so coastlines are jagged and continents have
 * real relief instead of painted circles. The height field is generated at
 * 1024x512 and upscaled to a 2048x1024 equirectangular canvas.
 */

function hash3(x, y, z, seed) {
  let h =
    Math.imul(x, 374761393) ^
    Math.imul(y, 668265263) ^
    Math.imul(z, 1442695041) ^
    Math.imul(seed, 2246822519);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967295;
}

function noise3(x, y, z, seed) {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const zi = Math.floor(z);
  const xf = x - xi;
  const yf = y - yi;
  const zf = z - zi;
  const u = xf * xf * (3 - 2 * xf);
  const v = yf * yf * (3 - 2 * yf);
  const w = zf * zf * (3 - 2 * zf);

  const c000 = hash3(xi, yi, zi, seed);
  const c100 = hash3(xi + 1, yi, zi, seed);
  const c010 = hash3(xi, yi + 1, zi, seed);
  const c110 = hash3(xi + 1, yi + 1, zi, seed);
  const c001 = hash3(xi, yi, zi + 1, seed);
  const c101 = hash3(xi + 1, yi, zi + 1, seed);
  const c011 = hash3(xi, yi + 1, zi + 1, seed);
  const c111 = hash3(xi + 1, yi + 1, zi + 1, seed);

  const x00 = c000 + (c100 - c000) * u;
  const x10 = c010 + (c110 - c010) * u;
  const x01 = c001 + (c101 - c001) * u;
  const x11 = c011 + (c111 - c011) * u;
  const y0 = x00 + (x10 - x00) * v;
  const y1 = x01 + (x11 - x01) * v;
  return y0 + (y1 - y0) * w;
}

/** Fractal sum of value noise. */
export function fbm(x, y, z, octaves = 5, seed = 1, gain = 0.52, lacunarity = 2.07) {
  let amplitude = 1;
  let frequency = 1;
  let sum = 0;
  let norm = 0;
  for (let i = 0; i < octaves; i += 1) {
    sum += noise3(x * frequency, y * frequency, z * frequency, seed + i * 131) * amplitude;
    norm += amplitude;
    amplitude *= gain;
    frequency *= lacunarity;
  }
  return sum / norm;
}

const lerp = (a, b, t) => a + (b - a) * t;
const smoothstep = (edge0, edge1, x) => {
  const t = Math.min(1, Math.max(0, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
};

function rgb(r, g, b) {
  return [Math.round(r), Math.round(g), Math.round(b)];
}

/** Height + moisture driven albedo for one surface point. */
function surfaceColour(height, moisture, latitude, detail) {
  const seaLevel = 0.5;
  const absLat = Math.abs(latitude);

  if (height < seaLevel) {
    // Deep navy in the trenches, cobalt on the shelves.
    const depth = smoothstep(seaLevel - 0.16, seaLevel, height);
    const r = lerp(11, 21, depth);
    const g = lerp(61, 101, depth);
    const b = lerp(145, 192, depth);
    return rgb(r + detail * 6, g + detail * 8, b + detail * 6);
  }

  // Beach ring right at the waterline.
  if (height < seaLevel + 0.018) {
    const t = (height - seaLevel) / 0.018;
    return rgb(lerp(226, 198, t), lerp(214, 182, t), lerp(168, 132, t));
  }

  const land = smoothstep(seaLevel + 0.02, 0.86, height);
  // Lush lowlands -> tan highlands -> snow-capped ridges.
  let r = lerp(58, 158, land);
  let g = lerp(122, 138, land);
  let b = lerp(58, 92, land);

  // Moisture darkens the greens into rainforest, dry belts turn khaki.
  r = lerp(r, 132, (1 - moisture) * 0.55);
  g = lerp(g, 118, (1 - moisture) * 0.45);

  if (height > 0.78) {
    const snow = smoothstep(0.78, 0.9, height);
    r = lerp(r, 244, snow);
    g = lerp(g, 249, snow);
    b = lerp(b, 253, snow);
  }

  // Polar ice caps with a ragged fractal edge.
  const ice = smoothstep(1.06, 1.34, absLat + (detail - 0.5) * 0.22);
  if (ice > 0) {
    r = lerp(r, 238, ice);
    g = lerp(g, 247, ice);
    b = lerp(b, 255, ice);
  }

  const shade = 0.9 + detail * 0.2;
  return rgb(r * shade, g * shade, b * shade);
}

export function createKerbinTexture() {
  const W = 1024;
  const H = 512;
  const data = new Uint8ClampedArray(W * H * 4);

  for (let y = 0; y < H; y += 1) {
    const latitude = (y / H) * Math.PI - Math.PI / 2;
    const cl = Math.cos(latitude);
    const sl = Math.sin(latitude);
    for (let x = 0; x < W; x += 1) {
      const longitude = (x / W) * Math.PI * 2;
      const px = Math.cos(longitude) * cl;
      const py = Math.sin(longitude) * cl;
      const pz = sl;

      const continent = fbm(px * 1.65 + 12.3, py * 1.65 + 4.7, pz * 1.65 + 8.1, 5, 17);
      const ridge = fbm(px * 3.9 - 6.2, py * 3.9 + 9.4, pz * 3.9 - 2.5, 4, 53);
      const detail = fbm(px * 11 + 3, py * 11 - 7, pz * 11 + 5, 3, 91);
      const moisture = fbm(px * 2.4 - 21, py * 2.4 + 13, pz * 2.4 + 17, 4, 137);

      // Continent mask with mountain ridges folded into the height.
      const height = continent * 0.82 + Math.pow(ridge, 2.2) * 0.34 + detail * 0.05;
      const [r, g, b] = surfaceColour(height, moisture, latitude, detail);
      const index = (y * W + x) * 4;
      data[index] = r;
      data[index + 1] = g;
      data[index + 2] = b;
      data[index + 3] = 255;
    }
  }

  const small = document.createElement('canvas');
  small.width = W;
  small.height = H;
  small.getContext('2d').putImageData(new ImageData(data, W, H), 0, 0);

  // Upscale to the 2048x1024 equirectangular map used by the sphere.
  const out = document.createElement('canvas');
  out.width = 2048;
  out.height = 1024;
  const ctx = out.getContext('2d');
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(small, 0, 0, 2048, 1024);

  const tex = new THREE.CanvasTexture(out);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.anisotropy = 8;
  return tex;
}

/** Wispy fractal cloud alpha, transparent between the swirling fronts. */
export function createCityLightsTexture(baseTexture) {
  const W = 1024;
  const H = 512;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, W, H);

  const src = baseTexture?.image;
  if (src && ctx) {
    // Sample the day texture so lights only appear on continents, never oceans.
    const probe = document.createElement('canvas');
    probe.width = W;
    probe.height = H;
    const pctx = probe.getContext('2d');
    pctx.drawImage(src, 0, 0, W, H);
    const data = pctx.getImageData(0, 0, W, H).data;
    for (let y = 0; y < H; y += 2) {
      const lat = Math.abs(y / H - 0.5) * 2;
      if (lat > 0.84) continue; // no cities on the ice caps
      for (let x = 0; x < W; x += 2) {
        const i = (y * W + x) * 4;
        const land = data[i + 1] >= data[i + 2] - 18;
        if (!land) continue;
        // Cluster population into coastal plains and river valleys.
        const cluster =
          Math.sin(x * 0.055) * Math.cos(y * 0.12) + Math.sin(x * 0.017 + y * 0.041) * 0.8;
        if (cluster < 0.55 || Math.random() > 0.24) continue;
        const size = 0.5 + Math.random() * 1.5;
        ctx.fillStyle = `rgba(255,${190 + Math.floor(Math.random() * 55)},${130 + Math.floor(Math.random() * 70)},${(
          0.5 + Math.random() * 0.5
        ).toFixed(2)})`;
        ctx.beginPath();
        ctx.arc(x, y, size, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/** EVE city-lights material: additive dots that only show on the night side. */
export function createCityLightsMaterial(texture) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uMap: { value: texture },
      uSun: { value: new THREE.Vector3(-0.62, 0.42, 0.66).normalize() },
      uIntensity: { value: 1 },
    },
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vNormal;
      void main() {
        vUv = uv;
        vNormal = normalize(normalMatrix * normal);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform sampler2D uMap;
      uniform vec3 uSun;
      uniform float uIntensity;
      varying vec2 vUv;
      varying vec3 vNormal;
      void main() {
        vec4 tex = texture2D(uMap, vUv);
        float night = smoothstep(0.22, -0.28, dot(normalize(vNormal), normalize(uSun)));
        float alpha = tex.a * night * uIntensity;
        if (alpha < 0.01) discard;
        gl_FragColor = vec4(tex.rgb * (0.9 + night * 0.6), alpha);
      }
    `,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
}

export function createCloudTexture() {
  const W = 1024;
  const H = 512;
  const data = new Uint8ClampedArray(W * H * 4);

  for (let y = 0; y < H; y += 1) {
    const latitude = (y / H) * Math.PI - Math.PI / 2;
    const cl = Math.cos(latitude);
    const sl = Math.sin(latitude);
    // Latitude banding: heavy tropics and mid-latitude storm tracks.
    const band =
      0.55 +
      Math.cos(latitude * 4.4) * 0.18 +
      Math.sin(latitude * 9.1) * 0.07;
    for (let x = 0; x < W; x += 1) {
      const longitude = (x / W) * Math.PI * 2;
      const px = Math.cos(longitude) * cl;
      const py = Math.sin(longitude) * cl;
      const pz = sl;
      const swirl = fbm(px * 2.6 + 31, py * 2.6 - 12, pz * 2.6 + 7, 5, 211);
      const wisp = fbm(px * 7.4 - 4, py * 7.4 + 19, pz * 7.4 - 9, 3, 307);
      const density = swirl * 0.72 + wisp * 0.28;
      const alpha = smoothstep(band - 0.1, band + 0.22, density);
      const index = (y * W + x) * 4;
      data[index] = 255;
      data[index + 1] = 255;
      data[index + 2] = 255;
      data[index + 3] = Math.round(alpha * 232);
    }
  }

  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  canvas.getContext('2d').putImageData(new ImageData(data, W, H), 0, 0);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  return tex;
}

/**
 * Soft Fresnel rim glow: bright sky-blue exactly at the limb, fading to zero
 * outward, so there is no hard plastic shell around the planet.
 */
export function createAtmosphereMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: {
      glow: { value: new THREE.Color('#4FC3F7') },
      power: { value: 2.35 },
      strength: { value: 1.15 },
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
      uniform float strength;
      varying vec3 vNormal;
      varying vec3 vView;
      void main() {
        float fres = pow(1.0 - max(dot(vNormal, vView), 0.0), power);
        float alpha = smoothstep(0.0, 1.0, fres) * strength;
        gl_FragColor = vec4(glow, alpha);
      }
    `,
    transparent: true,
    blending: THREE.AdditiveBlending,
    side: THREE.BackSide,
    depthWrite: false,
  });
}
