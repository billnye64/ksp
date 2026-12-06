/**
 * Motorsport parts — F1 and GT racing hardware.
 *
 * These live in the same catalog as the rocket and spaceplane parts so a car can
 * be assembled in the VAB/SPH like any other craft. Extra fields used by the race
 * physics and the wind tunnel:
 *
 *   grip       lateral grip coefficient contributed by the tyre
 *   steer      true for a front (steering) wheel
 *   drive      true for a driven wheel
 *   downforce  speed-dependent downforce coefficient (per wing)
 *   drs        the wing has a drag-reduction flap
 *   drag       drag coefficient contributed by the part
 */

const RADIAL = { top: false, bottom: false, radial: true };
const STACK_TOP = { top: true, bottom: false, radial: false };

const base = {
  dryMass: 0.1,
  resources: {},
  cost: 200,
  height: 0.6,
  radius: 0.5,
  shape: 'tank',
  nodes: RADIAL,
  crew: 0,
  thrust: 0,
  isp: 0,
  fuelType: null,
  span: 0,
  grip: 0,
  downforce: 0,
  drag: 0,
  steer: false,
  drive: false,
  drs: false,
  tech: 'aerodynamics',
};

const m = (part) => ({ ...base, ...part, category: 'motorsport' });

export const MOTORSPORT_PARTS = [
  m({
    id: 'f1monocoque',
    name: 'F1 Monocoque Cockpit',
    short: 'F1 Monocoque',
    description: 'Carbon-fibre survival cell with a halo, open cockpit and ballast floor.',
    dryMass: 0.42,
    cost: 1450,
    height: 0.62,
    radius: 0.52,
    shape: 'cockpit',
    nodes: { ...STACK_TOP },
    crew: 1,
    grip: 0.18,
    drag: 0.31,
    carType: 'f1',
    torque: 2,
  }),
  m({
    id: 'gtcabin',
    name: 'GT Racing Cabin',
    short: 'GT Cabin',
    description: 'Closed wide-body GT cockpit with roll cage, endurance seat and headlights.',
    dryMass: 0.78,
    cost: 1650,
    height: 0.95,
    radius: 0.72,
    shape: 'cockpit',
    nodes: { ...STACK_TOP },
    crew: 2,
    grip: 0.16,
    drag: 0.34,
    carType: 'gt',
    torque: 2.4,
  }),
  m({
    id: 'slickfront',
    name: 'Slick Racing Tire — Front',
    short: 'Slick F',
    description: 'Wide low-profile steering slick. Sticky compound, sharp turn-in.',
    dryMass: 0.024,
    cost: 240,
    height: 0.34,
    radius: 0.34,
    span: 0.34,
    shape: 'gear',
    grip: 0.46,
    drag: 0.04,
    steer: true,
    tech: 'aerodynamics',
  }),
  m({
    id: 'slickrear',
    name: 'Slick Racing Tire — Rear Drive',
    short: 'Slick R',
    description: 'Extra-wide driven slick built for high torque out of the hairpin.',
    dryMass: 0.032,
    cost: 280,
    height: 0.4,
    radius: 0.4,
    span: 0.42,
    shape: 'gear',
    grip: 0.52,
    drag: 0.05,
    drive: true,
    tech: 'aerodynamics',
  }),
  m({
    id: 'f1frontwing',
    name: 'F1 Front Wing',
    short: 'Front Wing',
    description: 'Multi-element front wing. Downforce rises with the square of speed.',
    dryMass: 0.055,
    cost: 520,
    height: 0.16,
    radius: 0.9,
    span: 1.9,
    shape: 'wing',
    downforce: 1.35,
    drag: 0.09,
    wingSlot: 'front',
  }),
  m({
    id: 'f1rearwing',
    name: 'F1 Rear Wing / DRS',
    short: 'Rear DRS Wing',
    description: 'High-downforce rear wing with a drag-reduction flap on the boost key.',
    dryMass: 0.062,
    cost: 610,
    height: 0.42,
    radius: 0.55,
    span: 1.15,
    shape: 'wing',
    downforce: 1.85,
    drag: 0.16,
    drs: true,
    wingSlot: 'rear',
  }),
  m({
    id: 'gtsopiler',
    name: 'GT Endurance Spoiler',
    short: 'GT Wing',
    description: 'Balanced GT rear wing: less peak downforce, far less drag.',
    dryMass: 0.048,
    cost: 430,
    height: 0.28,
    radius: 0.5,
    span: 1.5,
    shape: 'wing',
    downforce: 1.2,
    drag: 0.08,
    wingSlot: 'rear',
  }),
  m({
    id: 'sidepod',
    name: 'Sidepod Air Intake',
    short: 'Sidepod',
    description: 'Cooling sidepod that feeds the turbo and smooths airflow along the floor.',
    dryMass: 0.09,
    cost: 260,
    height: 0.42,
    radius: 0.32,
    shape: 'intake',
    drag: 0.03,
    downforce: 0.22,
  }),
  m({
    id: 'turborace',
    name: 'High-RPM Turbo Racing Engine',
    short: 'Turbo V6',
    description: '1.6 L turbo-hybrid screamer: 1,000 hp through a seamless shift gearbox.',
    dryMass: 0.19,
    cost: 1980,
    height: 0.5,
    radius: 0.34,
    shape: 'engine',
    thrust: 12,
    isp: 4200,
    drag: 0.02,
    tech: 'aerodynamics',
  }),
];

/** Race-car craft detection: a monocoque/cabin plus at least two wheels. */
export function raceProfileOf(parts = []) {
  const defs = parts.map((part) => MOTORSPORT_MAP[part.partId]).filter(Boolean);
  const chassis = defs.find((def) => def.id === 'f1monocoque' || def.id === 'gtcabin');
  if (!chassis) return null;
  const wheels = defs.filter((def) => def.id === 'slickfront' || def.id === 'slickrear');
  const wings = defs.filter((def) => def.wingSlot);
  const engine = defs.find((def) => def.id === 'turborace');
  const downforce = defs.reduce((sum, def) => sum + (def.downforce || 0), 0);
  const drag = defs.reduce((sum, def) => sum + (def.drag || 0), 0.28);
  const grip = defs.reduce((sum, def) => sum + (def.grip || 0), 0.3);
  return {
    type: chassis.carType || 'f1',
    wheels: wheels.length,
    frontWheels: defs.filter((def) => def.steer).length,
    rearWheels: defs.filter((def) => def.drive).length,
    wings: wings.length,
    drs: defs.some((def) => def.drs),
    engine: !!engine,
    downforce,
    drag,
    grip,
    power: engine ? engine.thrust : 0,
    mass: defs.reduce((sum, def) => sum + (def.dryMass || 0), 0),
  };
}

const MOTORSPORT_MAP = MOTORSPORT_PARTS.reduce((map, part) => {
  map[part.id] = part;
  return map;
}, {});

export const isMotorsportPart = (partId) => !!MOTORSPORT_MAP[partId];
export const getMotorsportPart = (partId) => MOTORSPORT_MAP[partId] || null;
