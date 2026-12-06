/**
 * Full Kerbol solar system model for the Orbital Map and Transfer planner.
 * Distances in metres, radii in metres, periods in seconds.
 */

export const KERBOL_MU = 1.1723328e18;
export const KERBIN_ORBIT_RADIUS = 13599840000;
export const KERBIN_MU = 3.5316e12;

export const BODIES = [
  {
    id: 'kerbol',
    name: 'Kerbol',
    type: 'star',
    parent: null,
    radius: 261600000,
    orbitRadius: 0,
    soi: Infinity,
    period: 0,
    color: '#ffd964',
    epochAngle: 0,
  },
  {
    id: 'moho',
    name: 'Moho',
    type: 'planet',
    parent: 'kerbol',
    radius: 250000,
    orbitRadius: 5263138000,
    soi: 9646663,
    period: 2215754,
    color: '#b06a4a',
    epochAngle: 1.1,
  },
  {
    id: 'eve',
    name: 'Eve',
    type: 'planet',
    parent: 'kerbol',
    radius: 700000,
    orbitRadius: 9832684000,
    soi: 85109365,
    period: 5657995,
    color: '#9b59b6',
    epochAngle: 2.4,
  },
  {
    id: 'gilly',
    name: 'Gilly',
    type: 'moon',
    parent: 'eve',
    radius: 13000,
    orbitRadius: 31500000,
    soi: 126123,
    period: 82825,
    color: '#8d7b6a',
    epochAngle: 0.4,
  },
  {
    id: 'kerbin',
    name: 'Kerbin',
    type: 'planet',
    parent: 'kerbol',
    radius: 600000,
    orbitRadius: KERBIN_ORBIT_RADIUS,
    soi: 84159286,
    period: 9203545,
    color: '#3f8fd0',
    epochAngle: 0,
  },
  {
    id: 'mun',
    name: 'Mun',
    type: 'moon',
    parent: 'kerbin',
    radius: 200000,
    orbitRadius: 12000000,
    soi: 2429559,
    period: 138984,
    color: '#c8ccd4',
    epochAngle: 0.9,
  },
  {
    id: 'minmus',
    name: 'Minmus',
    type: 'moon',
    parent: 'kerbin',
    radius: 60000,
    orbitRadius: 47000000,
    soi: 2247428,
    period: 1077311,
    color: '#9fe3c8',
    epochAngle: 2.6,
  },
  {
    id: 'duna',
    name: 'Duna',
    type: 'planet',
    parent: 'kerbol',
    radius: 320000,
    orbitRadius: 20726155000,
    soi: 47921949,
    period: 17315370,
    color: '#c1553a',
    epochAngle: 3.4,
  },
  {
    id: 'ike',
    name: 'Ike',
    type: 'moon',
    parent: 'duna',
    radius: 130000,
    orbitRadius: 3200000,
    soi: 1049598,
    period: 65517,
    color: '#9a9a9a',
    epochAngle: 1.7,
  },
  {
    id: 'dres',
    name: 'Dres',
    type: 'planet',
    parent: 'kerbol',
    radius: 138000,
    orbitRadius: 40839348000,
    soi: 32832840,
    period: 47893063,
    color: '#8f8a7e',
    epochAngle: 5.1,
  },
  {
    id: 'jool',
    name: 'Jool',
    type: 'planet',
    parent: 'kerbol',
    radius: 6000000,
    orbitRadius: 68773560000,
    soi: 2455985000,
    period: 104661254,
    color: '#6aa84f',
    epochAngle: 0.6,
  },
  {
    id: 'laythe',
    name: 'Laythe',
    type: 'moon',
    parent: 'jool',
    radius: 500000,
    orbitRadius: 27184000,
    soi: 3723645,
    period: 52980,
    color: '#4f9ec4',
    epochAngle: 2.2,
  },
  {
    id: 'vall',
    name: 'Vall',
    type: 'moon',
    parent: 'jool',
    radius: 300000,
    orbitRadius: 43152000,
    soi: 2406401,
    period: 105962,
    color: '#a8c6d4',
    epochAngle: 4.4,
  },
  {
    id: 'tylo',
    name: 'Tylo',
    type: 'moon',
    parent: 'jool',
    radius: 600000,
    orbitRadius: 68500000,
    soi: 10856518,
    period: 211926,
    color: '#b8b2a4',
    epochAngle: 1.2,
  },
  {
    id: 'bop',
    name: 'Bop',
    type: 'moon',
    parent: 'jool',
    radius: 65000,
    orbitRadius: 128500000,
    soi: 1221069,
    period: 544507,
    color: '#7d6f5f',
    epochAngle: 3.9,
  },
  {
    id: 'pol',
    name: 'Pol',
    type: 'moon',
    parent: 'jool',
    radius: 44000,
    orbitRadius: 179890000,
    soi: 1042138,
    period: 901902,
    color: '#c8b98a',
    epochAngle: 5.6,
  },
  {
    id: 'eeloo',
    name: 'Eeloo',
    type: 'planet',
    parent: 'kerbol',
    radius: 210000,
    orbitRadius: 90118820000,
    soi: 119082940,
    period: 156992048,
    color: '#d7e2ea',
    epochAngle: 3.0,
  },
];

/** Stock bodies before any mod expansion is applied. */
export const BASE_BODIES = BODIES.slice();

/** Data-driven target groups so OPM systems appear automatically. */
export function buildTargetGroups() {
  const group = (label, bodies) => ({ label, bodies: bodies.filter(Boolean) });
  const kids = (id) => BODIES.filter((body) => body.parent === id);
  const groups = [
    group('Kerbin system', [BODIES.find((b) => b.id === 'kerbin'), ...kids('kerbin')]),
    group('Inner planets', ['moho', 'eve', 'gilly'].map((id) => BODIES.find((b) => b.id === id))),
    group('Outer planets', ['duna', 'ike', 'dres', 'jool', 'eeloo'].map((id) => BODIES.find((b) => b.id === id))),
  ];
  const jool = BODIES.find((b) => b.id === 'jool');
  if (jool) groups.push(group('Jool system', [jool, ...kids('jool')]));
  for (const planet of BODIES.filter((body) => body.type === 'planet' && !['kerbin', 'jool'].includes(body.id))) {
    const moons = kids(planet.id);
    if (moons.length) groups.push(group(`${planet.name} system`, [planet, ...moons]));
  }
  for (const moon of BODIES.filter((body) => body.type === 'moon')) {
    const subs = kids(moon.id);
    if (subs.length) groups.push(group(`${moon.name} sub-system`, [moon, ...subs]));
  }
  return groups;
}

/**
 * Replace the live body list (stock + enabled mod expansion).
 * `removeIds` lets OPM move stock bodies elsewhere (Eeloo → Sarnus).
 */
export function rebuildBodies(extraBodies = [], removeIds = []) {
  const removed = new Set(removeIds);
  const next = [...BASE_BODIES.filter((body) => !removed.has(body.id)), ...extraBodies];
  BODIES.length = 0;
  BODIES.push(...next);

  for (const key of Object.keys(BODY_MAP)) delete BODY_MAP[key];
  for (const body of BODIES) BODY_MAP[body.id] = body;

  PLANETS.length = 0;
  PLANETS.push(...BODIES.filter((body) => body.type === 'planet'));
  MOONS.length = 0;
  MOONS.push(...BODIES.filter((body) => body.type === 'moon'));
  KERBIN_MOONS.length = 0;
  KERBIN_MOONS.push(...MOONS.filter((body) => body.parent === 'kerbin'));

  TARGET_GROUPS.length = 0;
  TARGET_GROUPS.push(...buildTargetGroups());
  return BODIES;
}

export const BODY_MAP = Object.fromEntries(BODIES.map((body) => [body.id, body]));
export const PLANETS = BODIES.filter((body) => body.type === 'planet');
export const MOONS = BODIES.filter((body) => body.type === 'moon');
export const KERBIN_MOONS = MOONS.filter((body) => body.parent === 'kerbin');

export const moonAngle = (state, body) => {
  const t = state?.t || 0;
  return body.epochAngle + (t / body.period) * Math.PI * 2;
};

export const bodyAngle = (state, body) => {
  if (body.type === 'star') return 0;
  if (body.type === 'moon') {
    const parent = BODY_MAP[body.parent];
    return moonAngle(state, body) + bodyAngle(state, parent);
  }
  return moonAngle(state, body);
};

/** Absolute position (metres, map plane) of a body at the given flight time. */
export function bodyPosition(state, body) {
  if (body.type === 'star') return { x: 0, y: 0 };
  if (body.type === 'moon') {
    const parent = bodyPosition(state, BODY_MAP[body.parent]);
    const angle = moonAngle(state, body);
    return {
      x: parent.x + body.orbitRadius * Math.cos(angle),
      y: parent.y + body.orbitRadius * Math.sin(angle),
    };
  }
  const angle = bodyAngle(state, body);
  return { x: body.orbitRadius * Math.cos(angle), y: body.orbitRadius * Math.sin(angle) };
}

const deg = (radians) => ((radians * 180) / Math.PI + 540) % 360 - 180;

/**
 * Hohmann-style transfer plan from the vessel's current Kerbin orbit to any
 * body in the Kerbol system. Returns phase angle, required phase, Δv, TOF and
 * whether the current phase is close enough to burn.
 */
export function transferToBody(state, body) {
  const orbit = {
    r: Math.max(KERBIN_MOONS.length ? 700000 : 700000, (state?.altitude || 0) + 600000),
  };

  // Kerbin-local moons: classic Kerbin-centred Hohmann.
  if (body.parent === 'kerbin') {
    const r1 = orbit.r;
    const r2 = body.orbitRadius;
    const aT = (r1 + r2) / 2;
    const v1 = Math.sqrt(KERBIN_MU / r1);
    const vPeri = Math.sqrt(KERBIN_MU * (2 / r1 - 1 / aT));
    const deltaV = Math.abs(vPeri - v1);
    const tof = Math.PI * Math.sqrt((aT * aT * aT) / KERBIN_MU);
    const phase = bodyAngle(state, body) - (state?.angle || 0);
    const phaseRequired = Math.PI - (tof / body.period) * Math.PI * 2;
    const capture = (state?.apoapsis || 0) + 600000 >= r2 - body.soi;
    return {
      body,
      aT,
      deltaV,
      deltaVCapture: 0,
      tof,
      phase,
      phaseRequired,
      aligned: Math.abs(deg(phase) - deg(phaseRequired)) < 12,
      capture,
      soi: body.soi,
      local: true,
    };
  }

  // Interplanetary: heliocentric Hohmann from Kerbin's orbit.
  const r1 = KERBIN_ORBIT_RADIUS;
  const r2 = body.orbitRadius;
  const aT = (r1 + r2) / 2;
  const v1 = Math.sqrt(KERBOL_MU / r1);
  const vPeri = Math.sqrt(KERBOL_MU * (2 / r1 - 1 / aT));
  const vApo = Math.sqrt(KERBOL_MU * (2 / r2 - 1 / aT));
  const escape = Math.sqrt((2 * KERBIN_MU) / orbit.r) - Math.sqrt(KERBIN_MU / orbit.r);
  const deltaV = Math.abs(vPeri - v1) + escape * 0.55;
  const vTarget = Math.sqrt(KERBOL_MU / r2);
  const deltaVCapture = Math.abs(vTarget - vApo) * 0.62;
  const tof = Math.PI * Math.sqrt((aT * aT * aT) / KERBOL_MU);
  const kerbinAngle = bodyAngle(state, BODY_MAP.kerbin);
  const targetAngle = bodyAngle(state, body);
  const phase = targetAngle - kerbinAngle;
  const phaseRequired = Math.PI - (tof / body.period) * Math.PI * 2;
  const aligned = Math.abs(deg(phase) - deg(phaseRequired)) < 15;
  return {
    body,
    aT,
    deltaV,
    deltaVCapture,
    tof,
    phase,
    phaseRequired,
    aligned,
    capture: aligned,
    soi: body.soi,
    local: false,
  };
}

/** Bodies grouped for the map target picker. */
export const TARGET_GROUPS = [
  {
    label: 'Kerbin system',
    bodies: BODIES.filter((body) => body.id === 'kerbin' || body.parent === 'kerbin'),
  },
  {
    label: 'Inner planets',
    bodies: BODIES.filter((body) => ['moho', 'eve', 'gilly'].includes(body.id)),
  },
  {
    label: 'Outer planets',
    bodies: BODIES.filter((body) => ['duna', 'ike', 'dres', 'jool', 'eeloo'].includes(body.id)),
  },
  {
    label: 'Jool system',
    bodies: BODIES.filter((body) => ['laythe', 'vall', 'tylo', 'bop', 'pol'].includes(body.id)),
  },
];
