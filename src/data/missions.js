/** Contracts offered by Mission Control. Progress is evaluated against flight logs. */

export const MISSIONS = [
  {
    id: 'first-flight',
    title: 'First Flight',
    agency: 'Kerbin World-Firsts',
    description: 'Launch any vehicle and clear the launch tower.',
    objective: 'Reach 2,000 m above the launch pad.',
    funds: 12000,
    science: 3,
    reputation: 4,
    check: (flight) => flight.maxAltitude >= 2000,
    progress: (flight) => Math.min(1, flight.maxAltitude / 2000),
  },
  {
    id: 'edge-of-space',
    title: 'Edge of Space',
    agency: 'Kerbin World-Firsts',
    description: 'Carry a crew above the sensible atmosphere.',
    objective: 'Reach 70,000 m.',
    funds: 28000,
    science: 6,
    reputation: 8,
    check: (flight) => flight.maxAltitude >= 70000,
    progress: (flight) => Math.min(1, flight.maxAltitude / 70000),
  },
  {
    id: 'reach-orbit',
    title: 'Reach Orbit',
    agency: 'Kerbin World-Firsts',
    description: 'Accelerate to orbital velocity and stay there.',
    objective: 'Achieve a stable orbit.',
    funds: 65000,
    science: 12,
    reputation: 15,
    check: (flight) => flight.reachedOrbit,
    progress: (flight) => (flight.reachedOrbit ? 1 : Math.min(0.95, flight.speed / 2280)),
  },
  {
    id: 'safe-return',
    title: 'Safe Return',
    agency: 'Kerbin Recovery',
    description: 'Bring a crew home under parachutes.',
    objective: 'Land intact with a parachute deployed.',
    funds: 18000,
    science: 5,
    reputation: 6,
    check: (flight) => flight.outcome === 'recovered' && flight.parachutesUsed,
    progress: (flight) => (flight.outcome === 'recovered' ? 1 : 0),
  },
  {
    id: 'supersonic',
    title: 'Faster Than Sound',
    agency: 'Kerbin Aeronautics',
    description: 'Push a spaceplane past the sound barrier.',
    objective: 'Fly a plane above Mach 1.',
    funds: 22000,
    science: 5,
    reputation: 6,
    check: (flight) => flight.type === 'plane' && flight.maxSpeed >= 343,
    progress: (flight) =>
      flight.type === 'plane' ? Math.min(1, flight.maxSpeed / 343) : 0,
  },
  {
    id: 'runway-hop',
    title: 'Runway Hop',
    agency: 'Kerbin Aeronautics',
    description: 'Take off from the runway and land again.',
    objective: 'Complete a runway takeoff and landing.',
    funds: 9000,
    science: 2,
    reputation: 3,
    check: (flight) => flight.type === 'plane' && flight.maxAltitude >= 300,
    progress: (flight) =>
      flight.type === 'plane' ? Math.min(1, flight.maxAltitude / 300) : 0,
  },
  {
    id: 'high-altitude',
    title: 'Stratospheric Survey',
    agency: 'Kerbin Science',
    description: 'Loft science instruments above 25 km.',
    objective: 'Reach 25,000 m with a science part.',
    funds: 15000,
    science: 8,
    reputation: 4,
    check: (flight) => flight.maxAltitude >= 25000 && flight.hasScience,
    progress: (flight) => Math.min(1, flight.maxAltitude / 25000),
  },
  {
    id: 'crew-of-three',
    title: 'Crew of Three',
    agency: 'Kerbin Space Program',
    description: 'Fly a three-seat capsule to space.',
    objective: 'Reach 70,000 m with three Kerbals aboard.',
    funds: 40000,
    science: 10,
    reputation: 12,
    check: (flight) => flight.maxAltitude >= 70000 && flight.crew >= 3,
    progress: (flight) => Math.min(1, flight.maxAltitude / 70000),
  },
];

export const MISSION_MAP = Object.fromEntries(MISSIONS.map((m) => [m.id, m]));

export function missionStatus(mission, flights) {
  const qualifying = flights.filter((flight) => {
    try {
      return mission.check(flight);
    } catch {
      return false;
    }
  });
  if (qualifying.length > 0) {
    return { status: 'complete', flight: qualifying[qualifying.length - 1] };
  }
  const best = flights.reduce(
    (acc, flight) => Math.max(acc, safeProgress(mission, flight)),
    0,
  );
  return { status: best > 0 ? 'active' : 'available', progress: best };
}

function safeProgress(mission, flight) {
  try {
    return mission.progress(flight) || 0;
  } catch {
    return 0;
  }
}
