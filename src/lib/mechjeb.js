/**
 * MechJeb 2 autopilot — pure model.
 *
 * Flight.jsx calls `mechjebStep(state, mj, dt)` every frame and merges the
 * returned controls into the physics step. Nothing here touches React or the
 * scene, so the same logic drives the HUD readouts and the actual flight.
 *
 * Coordinate convention follows physics.js: `pitch` is degrees above the
 * horizon (90 = straight up, 0 = horizontal), `verticalSpeed` and
 * `horizontalSpeed` are m/s.
 */

export const MJ_TABS = [
  { id: 'ascent', label: 'Ascent Guidance' },
  { id: 'smartass', label: 'Smart A.S.S.' },
  { id: 'maneuver', label: 'Maneuver Planner' },
  { id: 'landing', label: 'Landing Guidance' },
];

export const SMARTASS_MODES = [
  { id: 'prograde', label: 'PROGRADE', short: 'PRG' },
  { id: 'retrograde', label: 'RETROGRADE', short: 'RET' },
  { id: 'normal', label: 'NORMAL +', short: 'NRM+' },
  { id: 'antinormal', label: 'NORMAL −', short: 'NRM−' },
  { id: 'radialin', label: 'RADIAL IN', short: 'RAD−' },
  { id: 'radialout', label: 'RADIAL OUT', short: 'RAD+' },
  { id: 'target', label: 'TARGET +', short: 'TGT+' },
  { id: 'antitarget', label: 'TARGET −', short: 'TGT−' },
];

export function createMechjeb(overrides = {}) {
  return {
    open: false,
    tab: 'ascent',
    enabled: true,
    ascent: {
      targetApoapsis: 80000,
      targetInclination: 0,
      turnStart: 1500,
      phase: 'IDLE',
      message: 'Idle — set a target orbit and engage.',
    },
    smartass: { mode: null, message: 'Off' },
    maneuver: { node: null, executing: false, message: 'No node planned.' },
    landing: { active: false, phase: 'IDLE', message: 'Idle' },
    status: 'IDLE',
    lastStageAt: -1,
    ...overrides,
  };
}

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const deg = (rad) => (rad * 180) / Math.PI;

/** Orbital speed for a circular orbit at the given altitude (m/s). */
export function circularSpeed(altitude) {
  const mu = 3.5316e12;
  const r = 600000 + Math.max(0, altitude);
  return Math.sqrt(mu / r);
}

/** Gravity at the given altitude (m/s^2). */
export function gravityAt(altitude) {
  const mu = 3.5316e12;
  const r = 600000 + Math.max(0, altitude);
  return mu / (r * r);
}

function stageIsDry(state) {
  const stage = state.stages?.[state.stageIndex];
  if (!stage) return false;
  return stage.fuel > 0 && stage.fuelRemaining <= stage.fuel * 0.02;
}

/* -------------------------------------------------------------------------- */
/*                                 ASCENT                                     */
/* -------------------------------------------------------------------------- */
function ascentStep(state, mj) {
  const cfg = mj.ascent;
  const alt = state.altitude;
  const apo = state.apoapsis ?? 0;
  const target = cfg.targetApoapsis;
  const controls = { throttle: 0, pitch: state.pitch, stage: false, warp: 1 };
  let phase = cfg.phase === 'IDLE' ? 'LIFTOFF' : cfg.phase;
  let message = cfg.message;

  if (state.status !== 'flying' && state.status !== 'landed') {
    return { ...controls, phase: 'DONE', message: 'Vessel is not flying.', throttle: 0, pitch: state.pitch, stage: false, warp: 1 };
  }

  if (stageIsDry(state)) controls.stage = true;

  if (phase === 'LIFTOFF') {
    controls.throttle = 1;
    controls.pitch = 90;
    message = 'Liftoff — clearing the tower.';
    if (alt > cfg.turnStart) phase = 'GRAVITY_TURN';
  } else if (phase === 'GRAVITY_TURN') {
    controls.throttle = 1;
    const span = Math.max(1, target - cfg.turnStart);
    const progress = clamp((alt - cfg.turnStart) / span, 0, 1);
    controls.pitch = clamp(90 - 88 * Math.pow(progress, 0.72), 2, 90);
    message = `Gravity turn — pitch ${controls.pitch.toFixed(0)}°, apoapsis ${(apo / 1000).toFixed(1)} km.`;
    if (apo >= target) {
      phase = 'COAST';
      message = `Apoapsis ${(apo / 1000).toFixed(1)} km reached — coasting to apoapsis.`;
    }
  } else if (phase === 'COAST') {
    const nearApo = alt > target - 2500;
    controls.throttle = nearApo ? 0.001 : 0;
    controls.pitch = nearApo ? 0 : 20;
    message = 'Coasting to apoapsis.';
    if (alt >= target - 1500 && state.verticalSpeed >= -1) {
      phase = 'CIRCULARIZE';
      message = 'Circularising — burning prograde at apoapsis.';
    }
  } else if (phase === 'CIRCULARIZE') {
    const targetSpeed = circularSpeed(target);
    const done = state.horizontalSpeed >= targetSpeed * 0.995 || (state.periapsis ?? 0) > target * 0.9;
    controls.pitch = 0;
    controls.throttle = done ? 0 : 1;
    message = `Circularising — ${state.horizontalSpeed.toFixed(0)} / ${targetSpeed.toFixed(0)} m/s.`;
    if (done) {
      phase = 'DONE';
      message = `Orbit achieved: ${(state.periapsis ?? 0) / 1000 | 0} × ${(target / 1000) | 0} km.`;
    }
  } else if (phase === 'DONE') {
    controls.throttle = 0;
    controls.pitch = 0;
    message = `Orbit achieved: ${(((state.periapsis ?? 0) / 1000) | 0)} × ${((target / 1000) | 0)} km.`;
  }

  return { ...controls, phase, message };
}

/* -------------------------------------------------------------------------- */
/*                                SMART A.S.S.                                */
/* -------------------------------------------------------------------------- */
function attitudePitch(state, mode) {
  const vertical = state.verticalSpeed || 0;
  const horizontal = state.horizontalSpeed || 0;
  const flightPath = deg(Math.atan2(vertical, Math.max(1, Math.abs(horizontal))));
  switch (mode) {
    case 'prograde':
      return clamp(flightPath, -180, 180);
    case 'retrograde':
      return clamp(180 - Math.abs(flightPath), 0, 180);
    case 'radialout':
      return 90;
    case 'radialin':
      return 0;
    case 'normal':
    case 'antinormal':
      return clamp(flightPath, 0, 90);
    case 'target':
      return clamp(flightPath + 5, 0, 90);
    case 'antitarget':
      return clamp(flightPath - 5, 0, 90);
    default:
      return state.pitch;
  }
}

function smartassStep(state, mj, dt) {
  const mode = mj.smartass.mode;
  if (!mode) return { throttle: state.throttle, pitch: state.pitch, stage: false, warp: 1, message: 'Off' };
  const target = attitudePitch(state, mode);
  const maxRate = 30 * dt; // degrees per second
  const delta = clamp(target - state.pitch, -maxRate, maxRate);
  const label = SMARTASS_MODES.find((entry) => entry.id === mode)?.label || mode;
  return {
    throttle: state.throttle,
    pitch: clamp(state.pitch + delta, -90, 90),
    stage: false,
    warp: 1,
    message: `Holding ${label}`,
  };
}

/* -------------------------------------------------------------------------- */
/*                             MANEUVER PLANNER                               */
/* -------------------------------------------------------------------------- */
export function planManeuver(kind, state, options = {}) {
  const target = options.targetApoapsis ?? state.altitude + 40000;
  if (kind === 'circularize') {
    const need = Math.max(0, circularSpeed(state.altitude) - (state.horizontalSpeed || 0));
    return {
      kind,
      label: 'Circularisation',
      deltaV: Math.round(need),
      burnTime: Math.round(need / Math.max(1, (state.stageThrust || 0) / Math.max(1, state.mass || 1) / 1000)),
      description: `Raise periapsis to ${(state.altitude / 1000).toFixed(0)} km.`,
    };
  }
  if (kind === 'hohmann') {
    const r1 = 600000 + Math.max(state.altitude, 70000);
    const r2 = 600000 + target;
    const mu = 3.5316e12;
    const a = (r1 + r2) / 2;
    const v1 = Math.sqrt(mu / r1);
    const vp = Math.sqrt(mu * (2 / r1 - 1 / a));
    const va = Math.sqrt(mu * (2 / r2 - 1 / a));
    const v2 = Math.sqrt(mu / r2);
    const dv = Math.abs(vp - v1) + Math.abs(v2 - va);
    return {
      kind,
      label: `Hohmann to ${(target / 1000).toFixed(0)} km`,
      deltaV: Math.round(dv),
      burnTime: Math.round(5 + dv / 12),
      description: `Transfer apoapsis ${(target / 1000).toFixed(0)} km, then circularise.`,
    };
  }
  if (kind === 'planechange') {
    const dv = 2 * (state.horizontalSpeed || 0) * Math.sin(((options.inclination ?? 15) * Math.PI) / 180 / 2);
    return {
      kind,
      label: `Plane change ${options.inclination ?? 15}°`,
      deltaV: Math.round(dv),
      burnTime: Math.round(5 + dv / 12),
      description: `Rotate the orbital plane by ${options.inclination ?? 15}°.`,
    };
  }
  return null;
}

function maneuverStep(state, mj, dt) {
  const node = mj.maneuver.node;
  if (!node) return { throttle: state.throttle, pitch: state.pitch, stage: false, warp: 1, message: 'No node planned.' };
  const executing = mj.maneuver.executing;
  if (!executing) {
    return { throttle: 0, pitch: state.pitch, stage: false, warp: 1, message: `${node.label} planned — ${node.deltaV} m/s.` };
  }
  // Burn prograde until the node's Δv budget is spent.
  const burned = mj.maneuver.burned || 0;
  const remaining = Math.max(0, node.deltaV - burned);
  const dvThisFrame = ((state.stageThrust || 0) * 1000) / Math.max(1, (state.mass || 1) * 1000) * dt;
  if (remaining <= 0.5) {
    return { throttle: 0, pitch: 0, stage: false, warp: 1, message: 'Node complete — Δv 0.0 m/s.', done: true, burned, remaining: 0 };
  }
  return {
    throttle: 1,
    pitch: node.kind === 'planechange' ? 90 : 0,
    stage: stageIsDry(state),
    warp: 1,
    burned: burned + dvThisFrame,
    remaining,
    message: `${node.label} — ${remaining.toFixed(0)} m/s to go.`,
  };
}

/* -------------------------------------------------------------------------- */
/*                             LANDING GUIDANCE                               */
/* -------------------------------------------------------------------------- */
function landingStep(state, mj) {
  const alt = state.altitude;
  const vs = state.verticalSpeed || 0;
  const g = gravityAt(alt);
  const controls = { throttle: 0, pitch: state.pitch, stage: stageIsDry(state), warp: 1 };
  let phase = mj.landing.phase === 'IDLE' ? 'DEORBIT' : mj.landing.phase;
  let message = 'De-orbit burn.';

  if (phase === 'DEORBIT') {
    controls.pitch = 180 - Math.abs(state.pitch);
    controls.throttle = (state.periapsis ?? 1) > 0 ? 1 : 0;
    if ((state.periapsis ?? 0) < 0) phase = 'BRAKING';
    message = 'De-orbit burn — lowering periapsis.';
  } else if (phase === 'BRAKING') {
    controls.pitch = 180 - Math.abs(state.pitch);
    controls.throttle = 0;
    message = 'Retrograde — aerodynamic braking.';
    if (alt < 3000) phase = 'SUICIDE_BURN';
  } else if (phase === 'SUICIDE_BURN') {
    const stopDistance = (vs * vs) / (2 * g * 0.9);
    controls.pitch = 90;
    controls.throttle = alt < stopDistance * 1.25 && vs < 0 ? 1 : 0;
    message = `Suicide burn — ${Math.max(0, alt - stopDistance).toFixed(0)} m margin.`;
    if (vs > -12 && alt < 2000) phase = 'CHUTE';
  } else if (phase === 'CHUTE') {
    controls.throttle = 0;
    controls.pitch = 90;
    message = 'Deploying parachutes — touchdown.';
    return { ...controls, phase, message, chute: true };
  }
  return { ...controls, phase, message, chute: false };
}

/* -------------------------------------------------------------------------- */
/*                                  DRIVER                                    */
/* -------------------------------------------------------------------------- */
/**
 * One autopilot frame.
 * Returns `{ throttle, pitch, stage, chute, warp, status, message }` where every
 * field is either a control to apply or undefined when MechJeb is not driving it.
 */
export function mechjebStep(state, mj, dt) {
  if (!mj || !mj.open) return null;
  if (mj.tab === 'ascent' && mj.ascent.phase !== 'IDLE') {
    const out = ascentStep(state, mj);
    return { ...out, status: out.phase };
  }
  if (mj.tab === 'smartass' && mj.smartass.mode) {
    const out = smartassStep(state, mj, dt);
    return { ...out, status: 'SMARTASS' };
  }
  if (mj.tab === 'maneuver' && mj.maneuver.node) {
    const out = maneuverStep(state, mj, dt);
    return { ...out, status: out.done ? 'NODE_DONE' : 'NODE' };
  }
  if (mj.tab === 'landing' && mj.landing.active) {
    const out = landingStep(state, mj);
    return { ...out, status: out.phase };
  }
  return null;
}

export function engageAscent(mj) {
  return {
    ...mj,
    tab: 'ascent',
    ascent: { ...mj.ascent, phase: 'LIFTOFF', message: 'Liftoff — clearing the tower.' },
  };
}

export function engageSmartass(mj, mode) {
  return { ...mj, tab: 'smartass', smartass: { mode, message: `Holding ${mode}` } };
}

export function engageLanding(mj) {
  return { ...mj, tab: 'landing', landing: { active: true, phase: 'DEORBIT', message: 'De-orbit burn.' } };
}

export function disengage(mj) {
  return {
    ...mj,
    status: 'IDLE',
    ascent: { ...mj.ascent, phase: 'IDLE', message: 'Idle — set a target orbit and engage.' },
    smartass: { ...mj.smartass, mode: null, message: 'Off' },
    maneuver: { ...mj.maneuver, executing: false, message: mj.maneuver.node ? 'Node planned — press EXECUTE.' : 'No node planned.' },
    landing: { ...mj.landing, active: false, phase: 'IDLE', message: 'Idle' },
  };
}
