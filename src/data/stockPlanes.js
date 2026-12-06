/**
 * Stock spaceplanes offered by the KSC Runway launch selector.
 *
 * Each design is assembled from the shared part catalog so the Flight scene can
 * build real meshes, mass and thrust from it. Unknown part ids are skipped, so a
 * catalog change can never crash the selector.
 */
import { getPart, resourceMass } from './parts.js';
import { makePart, newUid } from '../lib/craft.js';

const G0 = 9.80665;

function build({ id, name, role, blurb, maxSpeed, maxAlt, stack, radial }) {
  const parts = [];
  for (const partId of stack) {
    if (getPart(partId)) parts.push(makePart(partId));
  }
  for (const spec of radial || []) {
    if (!getPart(spec.partId)) continue;
    const host = parts[spec.attach ?? 0] || parts[0];
    const symmetry = Math.max(1, spec.symmetry || 1);
    for (let i = 0; i < symmetry; i += 1) {
      parts.push(
        makePart(spec.partId, {
          attachUid: host ? host.uid : undefined,
          angle: (spec.angle || 0) + (Math.PI * 2 * i) / symmetry,
          side: spec.side || null,
          offsetY: spec.offsetY || 0,
          offsetX: spec.offsetX || 0,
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
    maxSpeed,
    maxAlt,
    stock: true,
    craft: {
      id: `stock-${id}`,
      name,
      type: 'plane',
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

export const STOCK_PLANES = [
  build({
    id: 'aeris3a',
    name: 'Aeris 3A',
    role: 'Agile Trainer Jet',
    blurb: 'Delta-wing trainer that rotates at 60 m/s and turns on a coin.',
    maxSpeed: '260 m/s',
    maxAlt: '9 km',
    stack: ['mk2cockpit', 'mk1fuselage', 'juno'],
    radial: [
      { partId: 'deltawing', attach: 1, symmetry: 2 },
      { partId: 'tailfin', attach: 1 },
      { partId: 'smallgear', attach: 0, symmetry: 2, offsetY: -0.4 },
      { partId: 'smallgear', attach: 1, offsetY: -0.4 },
    ],
  }),
  build({
    id: 'aeris4a',
    name: 'Aeris 4A',
    role: 'Single-Stage-to-Orbit Spaceplane',
    blurb: 'Dual turbojets plus a central rocket engine; climbs to 20 km on air then lights the rocket.',
    maxSpeed: '1,250 m/s',
    maxAlt: '70 km',
    stack: ['mk2cockpit', 'mk2fuselage', 'mk2fuselage', 'rapier'],
    radial: [
      { partId: 'sweptwing', attach: 2, symmetry: 2 },
      { partId: 'tailfin', attach: 2 },
      { partId: 'shockcone', attach: 3, symmetry: 2, offsetX: 0.9 },
      { partId: 'smallgear', attach: 0, symmetry: 2, offsetY: -0.45 },
      { partId: 'smallgear', attach: 2, symmetry: 2, offsetY: -0.45 },
    ],
  }),
  build({
    id: 'ravenspear',
    name: 'Ravenspear Mk1',
    role: 'Supersonic Canard Jet',
    blurb: 'Triple-engine reconnaissance jet with forward canards and twin tail fins.',
    maxSpeed: '1,450 m/s',
    maxAlt: '26 km',
    stack: ['mk1inline', 'mk1fuselage', 'mk1short', 'whiplash'],
    radial: [
      { partId: 'canard', attach: 0, symmetry: 2 },
      { partId: 'deltawing', attach: 2, symmetry: 2 },
      { partId: 'tailfin', attach: 2, symmetry: 2 },
      { partId: 'panther', attach: 2, symmetry: 2, offsetX: 0.8 },
      { partId: 'smallgear', attach: 0, symmetry: 2, offsetY: -0.4 },
      { partId: 'smallgear', attach: 2, symmetry: 2, offsetY: -0.4 },
    ],
  }),
  build({
    id: 'stearwing',
    name: 'Stearwing D45',
    role: 'Heavy Cargo & Crew Spaceplane',
    blurb: 'Twin-fuselage lifting-body shuttle with a large cargo bay and high Δv.',
    maxSpeed: '1,050 m/s',
    maxAlt: '42 km',
    stack: ['mk2cockpit', 'mk3fuselage', 'mk3fuselage', 'mk3fuselage', 'whiplash'],
    radial: [
      { partId: 'sweptwing', attach: 2, symmetry: 2 },
      { partId: 'strake', attach: 1, symmetry: 2 },
      { partId: 'tailfin', attach: 3, symmetry: 2 },
      { partId: 'whiplash', attach: 3, symmetry: 2, offsetX: 1.1 },
      { partId: 'smallgear', attach: 1, symmetry: 2, offsetY: -0.5 },
      { partId: 'smallgear', attach: 3, symmetry: 2, offsetY: -0.5 },
    ],
  }),
];

export const findStockPlane = (id) => STOCK_PLANES.find((plane) => plane.id === id) || null;

export const stockPlaneId = () => newUid();
