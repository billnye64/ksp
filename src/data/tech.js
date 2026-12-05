/** Research & Development tech tree. Each node unlocks part categories. */

export const TECH_NODES = [
  {
    id: 'basicRocketry',
    name: 'Basic Rocketry',
    cost: 0,
    description: 'The first steps: small tanks, fins and the Swivel engine.',
    unlocks: ['mk1pod', 'flt100', 'flt200', 'flt400', 'flt800', 'lvt45', 'basicfin', 'nosecone', 'z100', 'clamp', 'strut', 'adapter', 'structural', 'td12', 'mk16'],
    requires: [],
  },
  {
    id: 'engineering101',
    name: 'Engineering 101',
    cost: 5,
    description: 'Solid boosters and tiny vacuum engines.',
    unlocks: ['rt10', 'lv1ant', 'bacc'],
    requires: ['basicRocketry'],
  },
  {
    id: 'generalRocketry',
    name: 'General Rocketry',
    cost: 8,
    description: '2.5 m tanks, the Skipper and heavier separators.',
    unlocks: ['x20016', 'x20032', 'skipper', 'td25'],
    requires: ['basicRocketry'],
  },
  {
    id: 'flightControl',
    name: 'Flight Control',
    cost: 10,
    description: 'RCS, radial parachutes and drogue chutes.',
    unlocks: ['mk2r', 'mk25', 'rv105', 'mk16xl'],
    requires: ['basicRocketry'],
  },
  {
    id: 'advRocketry',
    name: 'Advanced Rocketry',
    cost: 18,
    description: 'Big capsules, the Poodle and the orange tank.',
    unlocks: ['mk13pod', 'poodle', 'jumbo64'],
    requires: ['generalRocketry'],
  },
  {
    id: 'aerodynamics',
    name: 'Aerodynamics',
    cost: 12,
    description: 'Wings, intakes, jet engines and plane cockpits.',
    unlocks: ['avr8', 'mk1inline', 'mk1fuselage', 'mk1short', 'deltawing', 'strake', 'tailfin', 'ramintake', 'juno', 'smallgear'],
    requires: ['basicRocketry'],
  },
  {
    id: 'supersonic',
    name: 'Supersonic Flight',
    cost: 22,
    description: 'Swept wings, turbofans and Mk2 hardware.',
    unlocks: ['mk2cockpit', 'mk2fuselage', 'sweptwing', 'canard', 'shockcone', 'panther', 'whiplash', 'mediumgear'],
    requires: ['aerodynamics'],
  },
  {
    id: 'spaceExploration',
    name: 'Space Exploration',
    cost: 30,
    description: 'Lander cans, science instruments and RAPIER engines.',
    unlocks: ['mk2landercan', 'mk3fuselage', 'mk2spaceplane', 'rapier', 'goo', 'thermo', 'baro', 'scijr', 'lv1rspider'],
    requires: ['advRocketry', 'supersonic'],
  },
  {
    id: 'heavyRocketry',
    name: 'Heavy Rocketry',
    cost: 45,
    description: 'Mainsail cluster engines for super-heavy lifters.',
    unlocks: ['mainsail'],
    requires: ['advRocketry'],
  },
];

export const TECH_MAP = Object.fromEntries(TECH_NODES.map((node) => [node.id, node]));

/** All part ids unlocked by a set of researched node ids. */
export function unlockedParts(nodes = []) {
  const set = new Set();
  for (const nodeId of nodes) {
    const node = TECH_MAP[nodeId];
    if (!node) continue;
    node.unlocks.forEach((id) => set.add(id));
  }
  return set;
}

export function nodeState(node, researched = []) {
  if (researched.includes(node.id)) return 'researched';
  const ready = node.requires.every((req) => researched.includes(req));
  return ready ? 'available' : 'locked';
}
