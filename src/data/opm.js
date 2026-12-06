/**
 * Outer Planets Mod (OPM) bodies.
 *
 * Orbital periods and SOI radii are derived from each body's gravitational
 * parameter so the map, tracking station and transfer planner stay physically
 * consistent. Values are scaled to the stock Kerbol system.
 */
import { KERBOL_MU } from '../lib/solarSystem.js';

/** GM in m^3/s^2 for every OPM body. */
const MU = {
  sarnus: 1.7e14,
  urluм: 8.5e13,
  urluм_: 0,
  neidon: 6.2e13,
  plock: 2.6e10,
  hale: 8.5e5,
  ovok: 2.2e7,
  eeloo: 3.3113e9,
  slate: 1.2e10,
  tekto: 2.6e10,
  polta: 1.6e8,
  priax: 8.0e9,
  wal: 3.4e10,
  tal: 1.2e7,
  thatmo: 1.9e10,
  nissee: 2.4e10,
  karen: 2.1e10,
};

// (typo-safe alias)
MU.urlum = MU['urluм'];

const PARENT_MU = {
  kerbol: KERBOL_MU,
  sarnus: MU.sarnus,
  urlum: MU.urlum,
  neidon: MU.neidon,
  plock: MU.plock,
  wal: MU.wal,
};

const periodOf = (orbitRadius, mu) => 2 * Math.PI * Math.sqrt((orbitRadius ** 3) / mu);
const soiOf = (orbitRadius, mu, parentMu) => orbitRadius * (mu / parentMu) ** 0.4;

const body = (def) => {
  const parentMu = PARENT_MU[def.parent] ?? KERBOL_MU;
  const mu = MU[def.id] ?? 1e10;
  return {
    type: 'planet',
    rings: false,
    atmosphere: false,
    atmosphereHeight: 0,
    oxygen: false,
    science: {},
    biome: [],
    mod: 'opm',
    soi: Math.round(soiOf(def.orbitRadius, mu, parentMu)),
    period: Math.round(periodOf(def.orbitRadius, parentMu)),
    ...def,
  };
};

export const OPM_BODIES = [
  /* --------------------------------- Sarnus -------------------------------- */
  body({
    id: 'sarnus',
    name: 'Sarnus',
    type: 'planet',
    parent: 'kerbol',
    radius: 5300000,
    orbitRadius: 1.06e11,
    color: '#d9c18a',
    epochAngle: 1.1,
    rings: true,
    ringInner: 1.3,
    ringOuter: 2.4,
    description: 'Pale gold ringed gas giant. Its translucent rings are ice and dust sheared from a shattered moon.',
    science: { 'Sarnus orbit': 320, 'Sarnus atmosphere': 480, 'Sarnus rings': 260, 'High space': 90 },
    biome: ['Polar ring gap', 'Equatorial bands', 'Great white storm', 'Ring shadow zone'],
  }),
  body({
    id: 'hale',
    name: 'Hale',
    type: 'moon',
    parent: 'sarnus',
    radius: 6000,
    orbitRadius: 1.62e7,
    color: '#cfc6b8',
    epochAngle: 2.4,
    description: 'Tiny ring-shepherd moonlet clearing a lane through Sarnus\u2019s inner ring.',
    science: { 'Hale flyby': 60, 'Hale surface': 90 },
    biome: ['Ring-facing hemisphere'],
  }),
  body({
    id: 'ovok',
    name: 'Ovok',
    type: 'moon',
    parent: 'sarnus',
    radius: 13000,
    orbitRadius: 2.42e7,
    color: '#b9b2a6',
    epochAngle: 4.1,
    egg: true,
    description: 'Egg-shaped ice moonlet, visibly stretched by Sarnus\u2019s tides.',
    science: { 'Ovok flyby': 70, 'Ovok surface': 110 },
    biome: ['Tidal bulge', 'Impact basin'],
  }),
  body({
    id: 'eeloo',
    name: 'Eeloo',
    type: 'moon',
    parent: 'sarnus',
    radius: 210000,
    orbitRadius: 4.28e7,
    color: '#e6ecf2',
    epochAngle: 0.7,
    description: 'The icy world formerly at the edge of the stock system, captured into orbit around Sarnus by OPM.',
    science: { 'Eeloo orbit': 140, 'Eeloo surface': 260, 'Ice geysers': 320 },
    biome: ['Northern ice sheet', 'Cryovolcanic fissures', 'Equatorial ridges'],
  }),
  body({
    id: 'slate',
    name: 'Slate',
    type: 'moon',
    parent: 'sarnus',
    radius: 240000,
    orbitRadius: 6.35e7,
    color: '#8d7f74',
    epochAngle: 5.2,
    description: 'Dark, heavily cratered rock moon with a rusty equatorial dust belt.',
    science: { 'Slate orbit': 150, 'Slate surface': 280 },
    biome: ['Dust belt', 'Cratered highlands', 'Polar basins'],
  }),
  body({
    id: 'tekto',
    name: 'Tekto',
    type: 'moon',
    parent: 'sarnus',
    radius: 330000,
    orbitRadius: 8.9e7,
    color: '#7fae63',
    epochAngle: 2.9,
    atmosphere: true,
    atmosphereHeight: 55000,
    haze: '#9fd07a',
    description: 'Titan analogue shrouded in thick green haze, with lakes of liquid hydrocarbons and methane rain.',
    science: { 'Tekto orbit': 180, 'Tekto atmosphere': 340, 'Hydrocarbon lakes': 420 },
    biome: ['Haze ocean', 'Hydrocarbon lake', 'Green highlands', 'Methane rain plains'],
  }),

  /* --------------------------------- Urlum --------------------------------- */
  body({
    id: 'urlum',
    name: 'Urlum',
    type: 'planet',
    parent: 'kerbol',
    radius: 3150000,
    orbitRadius: 1.8e11,
    color: '#7fd4e0',
    epochAngle: 3.6,
    rings: true,
    ringInner: 1.6,
    ringOuter: 2.0,
    tilt: 1.71,
    description: 'Cyan-blue ice giant tipped almost onto its side, with faint dusty rings.',
    science: { 'Urlum orbit': 300, 'Urlum atmosphere': 460, 'Urlum rings': 240 },
    biome: ['Equatorial cloud deck', 'Polar day side', 'Ring plane'],
  }),
  body({
    id: 'polta',
    name: 'Polta',
    type: 'moon',
    parent: 'urlum',
    radius: 44000,
    orbitRadius: 3.42e7,
    color: '#c9c2b4',
    epochAngle: 1.8,
    description: 'Small cratered moonlet inside Urlum\u2019s ring plane.',
    science: { 'Polta flyby': 60 },
    biome: ['Cratered surface'],
  }),
  body({
    id: 'priax',
    name: 'Priax',
    type: 'moon',
    parent: 'urlum',
    radius: 130000,
    orbitRadius: 5.25e7,
    color: '#b0b8bd',
    epochAngle: 4.8,
    description: 'Grey ice moon with a bright southern polar cap.',
    science: { 'Priax orbit': 110, 'Priax surface': 190 },
    biome: ['Southern ice cap', 'Fractured plains'],
  }),
  body({
    id: 'wal',
    name: 'Wal',
    type: 'moon',
    parent: 'urlum',
    radius: 265000,
    orbitRadius: 8.05e7,
    color: '#9fb2c4',
    epochAngle: 0.4,
    description: 'Large ice moon of Urlum. Its tiny sub-satellite Tal orbits once every few hours.',
    science: { 'Wal orbit': 150, 'Wal surface': 260, 'Tal close approach': 200 },
    biome: ['Tal-facing hemisphere', 'Ice cliffs', 'Northern plains'],
  }),
  body({
    id: 'tal',
    name: 'Tal',
    type: 'moon',
    parent: 'wal',
    radius: 22000,
    orbitRadius: 1.4e6,
    color: '#cfd6dc',
    epochAngle: 2.2,
    description: 'Sub-satellite of Wal — one of the smallest natural moons in the Kerbol system.',
    science: { 'Tal flyby': 90, 'Tal surface': 140 },
    biome: ['Tidally locked face'],
  }),

  /* -------------------------------- Neidon --------------------------------- */
  body({
    id: 'neidon',
    name: 'Neidon',
    type: 'planet',
    parent: 'kerbol',
    radius: 2140000,
    orbitRadius: 3.02e11,
    color: '#6c63c9',
    epochAngle: 5.7,
    description: 'Deep violet-blue ice giant with fast windswept cloud bands and supersonic storms.',
    science: { 'Neidon orbit': 280, 'Neidon atmosphere': 440, 'Great dark spot': 380 },
    biome: ['Windswept bands', 'Dark storm', 'Polar haze'],
  }),
  body({
    id: 'thatmo',
    name: 'Thatmo',
    type: 'moon',
    parent: 'neidon',
    radius: 150000,
    orbitRadius: 3.4e7,
    color: '#c7c3d6',
    epochAngle: 3.3,
    description: 'Pale icy moon with nitrogen frost vents along its terminator.',
    science: { 'Thatmo orbit': 120, 'Thatmo surface': 210 },
    biome: ['Frost vents', 'Cratered equator'],
  }),
  body({
    id: 'nissee',
    name: 'Nissee',
    type: 'moon',
    parent: 'neidon',
    radius: 190000,
    orbitRadius: 7.45e7,
    color: '#a9a6bd',
    epochAngle: 1.5,
    description: 'Distant, dark moonlet in a steeply inclined orbit around Neidon.',
    science: { 'Nissee orbit': 130, 'Nissee surface': 220 },
    biome: ['Inclined-orbit plains'],
  }),

  /* --------------------------------- Plock --------------------------------- */
  body({
    id: 'plock',
    name: 'Plock',
    type: 'planet',
    parent: 'kerbol',
    radius: 380000,
    orbitRadius: 4.36e11,
    color: '#c8b7a6',
    epochAngle: 2.6,
    description: 'Distant icy dwarf planet locked in a binary dance with its large moon Karen.',
    science: { 'Plock flyby': 200, 'Plock surface': 320, 'Binary science': 260 },
    biome: ['Nitrogen ice plain', 'Tholin dark terrain', 'Karen-facing hemisphere'],
  }),
  body({
    id: 'karen',
    name: 'Karen',
    type: 'moon',
    parent: 'plock',
    radius: 260000,
    orbitRadius: 1.6e7,
    color: '#b4a99c',
    epochAngle: 4.4,
    description: 'Large binary companion of Plock — the pair orbit a shared barycentre.',
    science: { 'Karen flyby': 180, 'Karen surface': 300 },
    biome: ['Binary barycentre view', 'Fractured ice'],
  }),
];

/** Stock bodies that OPM replaces (Eeloo moves out to Sarnus). */
export const OPM_REPLACES = ['eeloo'];

export const OPM_BODY_MAP = Object.fromEntries(OPM_BODIES.map((entry) => [entry.id, entry]));

/** Ringed bodies rendered with concentric translucent ring geometry. */
export const OPM_RINGED = OPM_BODIES.filter((entry) => entry.rings).map((entry) => entry.id);
