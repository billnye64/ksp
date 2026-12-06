/**
 * Stock Crafts — ready-to-launch vehicles offered in the SPH Load menu.
 *
 * Every preset is assembled from the shared part catalog, so it loads into the
 * editor with real parts, wheels, wings and stats, and remembers the launch site
 * it belongs to (runway, KSC grounds or the race circuit grid).
 */
import { getPart, resourceMass } from './parts.js';
import { makePart, newUid } from '../lib/craft.js';

const G0 = 9.80665;

function build({ id, name, role, blurb, kind = 'plane', launchSite = 'runway', spec, stack, radial }) {
  const parts = [];
  for (const partId of stack) {
    if (getPart(partId)) parts.push(makePart(partId));
  }
  for (const entry of radial || []) {
    if (!getPart(entry.partId)) continue;
    const host = parts[entry.attach ?? 0] || parts[0];
    const symmetry = Math.max(1, entry.symmetry || 1);
    for (let i = 0; i < symmetry; i += 1) {
      parts.push(
        makePart(entry.partId, {
          attachUid: host ? host.uid : undefined,
          angle: (entry.angle || 0) + (Math.PI * 2 * i) / symmetry,
          side: entry.side || null,
          offsetY: entry.offsetY || 0,
          offsetX: entry.offsetX || 0,
        }),
      );
    }
  }

  let wetMass = 0;
  let dryMass = 0;
  let thrust = 0;
  for (const part of parts) {
    const def = getPart(part.partId);
    if (!def) continue;
    dryMass += def.dryMass || 0;
    wetMass += (def.dryMass || 0) + resourceMass(part);
    thrust += def.thrust || 0;
  }

  return {
    id: `stock-${id}`,
    name,
    role,
    blurb,
    spec: spec || '',
    kind,
    launchSite,
    stock: true,
    craft: {
      id: `stock-${id}`,
      name,
      type: kind === 'car' ? 'car' : kind === 'rover' ? 'rover' : 'plane',
      parts,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    },
    stats: {
      parts: parts.length,
      wetMass,
      dryMass,
      thrust,
      twr: wetMass > 0 ? thrust / (wetMass * G0) : 0,
    },
  };
}

export const STOCK_CRAFTS = [
  build({
    id: 'aeris3a',
    name: 'Aeris 3A',
    role: 'Jet Trainer Spaceplane',
    blurb: 'Sleek single-engine delta-wing jet: swept wings, tailfin, intake and retractable gear (G).',
    spec: '260 m/s · 9 km · runway',
    kind: 'plane',
    launchSite: 'runway',
    stack: ['mk2cockpit', 'mk1fuselage', 'juno'],
    radial: [
      { partId: 'deltawing', attach: 1, symmetry: 2 },
      { partId: 'tailfin', attach: 1 },
      { partId: 'smallgear', attach: 0, symmetry: 2, offsetY: -0.4 },
      { partId: 'smallgear', attach: 1, offsetY: -0.4 },
    ],
  }),
  build({
    id: 'ravenspear4',
    name: 'Ravenspear Mk4',
    role: 'SSTO Orbital Spaceplane',
    blurb: 'Twin-engine high-altitude spaceplane with RAPIER hybrid propulsion and delta wings.',
    spec: '1,450 m/s · 70 km · runway',
    kind: 'plane',
    launchSite: 'runway',
    stack: ['mk2cockpit', 'mk2fuselage', 'mk2fuselage', 'rapier'],
    radial: [
      { partId: 'sweptwing', attach: 2, symmetry: 2 },
      { partId: 'tailfin', attach: 2, symmetry: 2 },
      { partId: 'ramintake', attach: 1, symmetry: 2, offsetX: 0.8 },
      { partId: 'shockcone', attach: 3, symmetry: 2, offsetX: 0.9 },
      { partId: 'smallgear', attach: 0, symmetry: 2, offsetY: -0.45 },
      { partId: 'smallgear', attach: 2, symmetry: 2, offsetY: -0.45 },
    ],
  }),
  build({
    id: 'rovermk1',
    name: 'Kerbal Rover Mk1',
    role: 'Exploration Rover',
    blurb: 'Wide four-wheel rover with RoveMate core, battery bank, headlights and a parachute (P).',
    spec: '18 m/s · 4 wheels · KSC grounds',
    kind: 'rover',
    launchSite: 'grounds',
    stack: ['rovemate'],
    radial: [
      { partId: 'roverwheelS2', attach: 0, symmetry: 4 },
      { partId: 'z100', attach: 0, symmetry: 2, offsetY: 0.2 },
      { partId: 'mk16', attach: 0, offsetY: 0.5 },
    ],
  }),
  build({
    id: 'munbuggyxl',
    name: 'Mun Buggy XL',
    role: 'Six-Wheel Heavy Rover',
    blurb: 'Six-wheel articulated science rover with a low centre of gravity and high-torque motors.',
    spec: '14 m/s · 6 wheels · rough terrain',
    kind: 'rover',
    launchSite: 'grounds',
    stack: ['rovemate'],
    radial: [
      { partId: 'roverwheelXL3', attach: 0, symmetry: 6 },
      { partId: 'z100', attach: 0, symmetry: 2, offsetY: 0.2 },
      { partId: 'goo', attach: 0 },
      { partId: 'thermo', attach: 0 },
    ],
  }),
  build({
    id: 'formulak1',
    name: 'KSC Formula-K1',
    role: 'F1 Race Car',
    blurb: 'Low-slung open-wheel F1 car: monocoque, front wing, DRS rear wing, slicks, turbo V6.',
    spec: '330 km/h · 2.9 g · race grid',
    kind: 'car',
    launchSite: 'circuit',
    stack: ['f1monocoque'],
    radial: [
      { partId: 'slickfront', attach: 0, symmetry: 2, offsetX: 0.78 },
      { partId: 'slickrear', attach: 0, symmetry: 2, offsetX: 0.82 },
      { partId: 'f1frontwing', attach: 0, offsetY: 0.1 },
      { partId: 'f1rearwing', attach: 0, offsetY: 0.6 },
      { partId: 'sidepod', attach: 0, symmetry: 2 },
      { partId: 'turborace', attach: 0 },
    ],
  }),
  build({
    id: 'apexgtr',
    name: 'Apex GT-R',
    role: 'GT Endurance Race Car',
    blurb: 'Wide-body GT coupe with a balanced GT wing, endurance tank and forgiving cornering grip.',
    spec: '295 km/h · 2.4 g · race grid',
    kind: 'car',
    launchSite: 'circuit',
    stack: ['gtcabin'],
    radial: [
      { partId: 'slickfront', attach: 0, symmetry: 2, offsetX: 0.82 },
      { partId: 'slickrear', attach: 0, symmetry: 2, offsetX: 0.86 },
      { partId: 'gtsopiler', attach: 0, offsetY: 0.55 },
      { partId: 'sidepod', attach: 0, symmetry: 2 },
      { partId: 'turborace', attach: 0 },
      { partId: 'flt200', attach: 0, offsetY: -0.2 },
    ],
  }),
];

export const findStockCraft = (id) => STOCK_CRAFTS.find((entry) => entry.id === id) || null;

/** Cars are launched onto the race circuit, everything else by its own site. */
export const launchSiteForStock = (preset) => preset?.launchSite || 'runway';

export const stockCraftCopy = (preset) => ({
  ...preset.craft,
  id: newUid(),
  name: preset.name,
  createdAt: Date.now(),
  updatedAt: Date.now(),
});
