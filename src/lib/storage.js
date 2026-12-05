import { starterPlane, starterRocket, newUid } from './craft.js';
import { MISSIONS } from '../data/missions.js';

const NS = 'ksc.v1';
const KEYS = {
  crafts: 'crafts',
  settings: 'settings',
  flights: 'flights',
  recordings: 'recordings',
  plan: 'plan',
  tutorial: 'tutorial',
  flag: 'flag',
};

export const DEFAULT_FLAG = {
  name: 'Kerbal Space Program',
  color1: '#8fe36b',
  color2: '#0a1114',
  emblem: 'K',
};

export const DEFAULT_SETTINGS = {
  mode: 'career',
  graphicsQuality: 'high',
  audio: true,
  volume: 0.7,
  crowdDensity: 'medium',
  funds: 125000,
  science: 8,
  reputation: 12,
  researched: ['basicRocketry'],
  completedMissions: [],
  flag: DEFAULT_FLAG,
  warp: 1,
  autoStage: true,
  sound: true,
};

function read(key, fallback) {
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(`${NS}.${key}`);
    if (raw === null) return fallback;
    const parsed = JSON.parse(raw);
    return parsed === null || parsed === undefined ? fallback : parsed;
  } catch {
    return fallback;
  }
}

function write(key, value) {
  if (typeof window === 'undefined') return false;
  try {
    window.localStorage.setItem(`${NS}.${key}`, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

/* --------------------------------- crafts -------------------------------- */

export function loadCrafts() {
  const stored = read(KEYS.crafts, null);
  if (Array.isArray(stored) && stored.length > 0) return stored;
  const seeded = [starterRocket(), starterPlane()];
  write(KEYS.crafts, seeded);
  return seeded;
}

export function saveCrafts(crafts) {
  write(KEYS.crafts, crafts);
}

export function upsertCraft(craft) {
  const crafts = loadCrafts();
  const index = crafts.findIndex((c) => c.id === craft.id);
  const record = { ...craft, updatedAt: Date.now() };
  const next = index >= 0 ? crafts.map((c) => (c.id === craft.id ? record : c)) : [...crafts, record];
  saveCrafts(next);
  return record;
}

export function deleteCraft(id) {
  const next = loadCrafts().filter((craft) => craft.id !== id);
  saveCrafts(next);
  return next;
}

export function duplicateCraftRecord(craft) {
  const copy = {
    ...craft,
    id: newUid(),
    name: `${craft.name} (copy)`,
    createdAt: Date.now(),
    updatedAt: Date.now(),
  };
  return upsertCraft(copy);
}

/* -------------------------------- settings ------------------------------- */

export function loadSettings() {
  const stored = read(KEYS.settings, {});
  return {
    ...DEFAULT_SETTINGS,
    ...stored,
    flag: { ...DEFAULT_FLAG, ...(stored.flag || {}) },
    researched: Array.isArray(stored.researched) && stored.researched.length
      ? stored.researched
      : DEFAULT_SETTINGS.researched,
    completedMissions: Array.isArray(stored.completedMissions) ? stored.completedMissions : [],
  };
}

export function saveSettings(settings) {
  write(KEYS.settings, settings);
  return settings;
}

/* --------------------------------- flights ------------------------------- */

export function loadFlights() {
  const flights = read(KEYS.flights, []);
  return Array.isArray(flights) ? flights : [];
}

/**
 * Persists a flight log and grants rewards for contracts completed by it.
 * Returns the updated settings and the newly completed mission ids.
 */
export function recordFlight(flight) {
  const flights = [...loadFlights(), flight].slice(-80);
  write(KEYS.flights, flights);

  const settings = loadSettings();
  const completed = new Set(settings.completedMissions);
  const newlyCompleted = [];

  for (const mission of MISSIONS) {
    if (completed.has(mission.id)) continue;
    let passed = false;
    try {
      passed = mission.check(flight);
    } catch {
      passed = false;
    }
    if (passed) {
      completed.add(mission.id);
      newlyCompleted.push(mission.id);
    }
  }

  const nextSettings = newlyCompleted.length
    ? saveSettings({
        ...settings,
        funds: settings.funds + newlyCompleted.reduce((sum, id) => {
          const mission = MISSIONS.find((m) => m.id === id);
          return sum + (mission?.funds || 0);
        }, 0),
        science: settings.science + newlyCompleted.reduce((sum, id) => {
          const mission = MISSIONS.find((m) => m.id === id);
          return sum + (mission?.science || 0);
        }, 0),
        reputation: settings.reputation + newlyCompleted.reduce((sum, id) => {
          const mission = MISSIONS.find((m) => m.id === id);
          return sum + (mission?.reputation || 0);
        }, 0),
        completedMissions: [...completed],
      })
    : settings;

  return { flight, flights, settings: nextSettings, newlyCompleted };
}

/* ------------------------------- recordings ------------------------------ */

export function loadRecordings() {
  const list = read(KEYS.recordings, []);
  return Array.isArray(list) ? list : [];
}

export function saveRecording(recording) {
  const list = [recording, ...loadRecordings()].slice(0, 24);
  write(KEYS.recordings, list);
  return list;
}

export function deleteRecording(id) {
  const list = loadRecordings().filter((r) => r.id !== id);
  write(KEYS.recordings, list);
  return list;
}

/* -------------------------------- planning ------------------------------- */

export function loadPlan() {
  return read(KEYS.plan, {
    body: 'Kerbin',
    targetAltitude: 80000,
    stages: [
      { name: 'Ascent', deltaV: 3400 },
      { name: 'Circularisation', deltaV: 900 },
      { name: 'Transfer', deltaV: 950 },
    ],
  });
}

export function savePlan(plan) {
  write(KEYS.plan, plan);
  return plan;
}

/* -------------------------------- tutorial ------------------------------- */

export function loadTutorial() {
  return read(KEYS.tutorial, { step: 0, dismissed: false });
}

export function saveTutorial(state) {
  write(KEYS.tutorial, state);
  return state;
}

/* --------------------------------- reset --------------------------------- */

export function resetProgram() {
  if (typeof window === 'undefined') return;
  Object.values(KEYS).forEach((key) => {
    try {
      window.localStorage.removeItem(`${NS}.${key}`);
    } catch {
      /* ignore */
    }
  });
}
