/**
 * SCANsat — progressive orbital mapping.
 *
 * Radar altimetry and multispectral scanners paint an equirectangular grid for
 * every body as the satellite sweeps over it. Cells persist in localStorage so
 * a long mapping campaign survives reloads, and the map view renders the
 * revealed elevation / slope / biome colours per cell.
 */
const STORAGE_KEY = 'ksc.v1.scansat';
export const SCAN_COLS = 48;
export const SCAN_ROWS = 24;

const BIOMES = [
  { id: 'ocean', label: 'Ocean', color: '#1f5f96' },
  { id: 'shores', label: 'Shores', color: '#c9b483' },
  { id: 'grassland', label: 'Grassland', color: '#4f8a3c' },
  { id: 'highland', label: 'Highland', color: '#8d7f5c' },
  { id: 'mountain', label: 'Mountains', color: '#b9bcc0' },
  { id: 'ice', label: 'Ice Caps', color: '#e8f4ff' },
];

const hash = (x, y, seed = 1) => {
  const value = Math.sin(x * 127.1 + y * 311.7 + seed * 74.7) * 43758.5453;
  return value - Math.floor(value);
};

/** Deterministic terrain sample for a grid cell — used by altimetry. */
function sampleTerrain(col, row) {
  const lon = (col / SCAN_COLS) * Math.PI * 2;
  const lat = (row / SCAN_ROWS) * Math.PI - Math.PI / 2;
  const continental =
    Math.sin(lon * 1.7 + 0.9) * Math.cos(lat * 1.3) +
    0.6 * Math.sin(lon * 3.1 - 1.2) * Math.cos(lat * 2.7 + 0.4) +
    0.35 * hash(col, row, 3);
  const polar = Math.abs(lat) > 1.24 ? 1 : 0;
  const elevation = Math.max(0, Math.min(1, 0.45 + continental * 0.35 + polar * 0.4));
  const slope = Math.min(1, Math.abs(Math.cos(lon * 2.2) * Math.sin(lat * 3.1)) * 1.4 + 0.08);
  let biome = 'grassland';
  if (polar) biome = 'ice';
  else if (elevation < 0.34) biome = 'ocean';
  else if (elevation < 0.42) biome = 'shores';
  else if (elevation > 0.78) biome = 'mountain';
  else if (elevation > 0.6) biome = 'highland';
  return { elevation, slope, biome };
}

export function biomeInfo(id) {
  return BIOMES.find((entry) => entry.id === id) || BIOMES[2];
}

function blankBody() {
  return {
    cells: new Array(SCAN_COLS * SCAN_ROWS).fill(0),
    altimetry: false,
    biome: false,
    slope: false,
    passes: 0,
  };
}

let store = null;

function load() {
  if (store) return store;
  const base = {};
  try {
    const raw = typeof window !== 'undefined' ? window.localStorage.getItem(STORAGE_KEY) : null;
    if (raw) Object.assign(base, JSON.parse(raw));
  } catch {
    /* corrupt scan data — start a fresh campaign */
  }
  store = base;
  return store;
}

function persist() {
  try {
    if (typeof window !== 'undefined') window.localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
  } catch {
    /* storage blocked — the current session keeps its revealed cells */
  }
}

export function scanData(bodyId = 'kerbin') {
  const data = load();
  if (!data[bodyId]) data[bodyId] = blankBody();
  const body = data[bodyId];
  if (!Array.isArray(body.cells) || body.cells.length !== SCAN_COLS * SCAN_ROWS) {
    body.cells = new Array(SCAN_COLS * SCAN_ROWS).fill(0);
  }
  return body;
}

/** True when the craft carries the matching scanner. */
export function hasScanner(craft, kind = 'altimetry') {
  if (!craft?.parts) return false;
  const ids = craft.parts.map((part) => part.partId);
  if (kind === 'biome') return ids.includes('ss_biome');
  return ids.includes('ss_altimetry') || ids.includes('ss_biome');
}

/**
 * Paint the swath under the satellite. Returns true when new cells were
 * revealed so the map can re-render.
 */
export function scanTick(state, craft, realDt = 0.1, bodyId = 'kerbin') {
  if (!craft || !hasScanner(craft)) return false;
  const altitude = Math.max(0, state?.altitude || 0);
  if (altitude < 8000) return false; // scanners need an orbital vantage
  const data = scanData(bodyId);
  const altimetry = hasScanner(craft, 'altimetry');
  const biome = hasScanner(craft, 'biome');
  data.altimetry = data.altimetry || altimetry;
  data.biome = data.biome || biome;

  const r = 600000 + altitude;
  const lon = ((state.downrange || 0) / r) % (Math.PI * 2);
  const col = Math.floor(((lon / (Math.PI * 2)) * SCAN_COLS + SCAN_COLS) % SCAN_COLS);
  // a scanning pass sweeps a latitude band; wider swath at higher altitude
  const swath = Math.max(1, Math.round((SCAN_ROWS * 0.18 * altitude) / 70000));
  const centre = SCAN_ROWS / 2;
  let changed = false;
  for (let d = -swath; d <= swath; d += 1) {
    const row = Math.max(0, Math.min(SCAN_ROWS - 1, Math.round(centre + d)));
    const index = row * SCAN_COLS + col;
    const previous = data.cells[index];
    const step = Math.min(1, previous + Math.max(0.18, realDt * 1.6));
    if (step > previous) {
      data.cells[index] = step;
      changed = true;
    }
  }
  if (changed) {
    data.passes += 1;
    persist();
  }
  return changed;
}

export function scanCoverage(bodyId = 'kerbin') {
  const data = scanData(bodyId);
  const painted = data.cells.filter((value) => value > 0.35).length;
  return Math.round((painted / data.cells.length) * 100);
}

/** Cells with their resolved terrain values, for map painting. */
export function scanCells(bodyId = 'kerbin') {
  const data = scanData(bodyId);
  const cells = [];
  for (let row = 0; row < SCAN_ROWS; row += 1) {
    for (let col = 0; col < SCAN_COLS; col += 1) {
      const revealed = data.cells[row * SCAN_COLS + col];
      if (revealed <= 0.05) continue;
      const terrain = sampleTerrain(col, row);
      cells.push({
        col,
        row,
        revealed,
        ...terrain,
        color: biomeInfo(terrain.biome).color,
      });
    }
  }
  return cells;
}

export function resetScans() {
  store = {};
  persist();
}

export { BIOMES };
