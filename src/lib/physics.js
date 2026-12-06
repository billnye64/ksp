import { G0, computeStats } from './craft.js';

export const KERBIN_RADIUS = 600000;
export const ATMOSPHERE_HEIGHT = 70000;
export const ORBITAL_SPEED = 2280;
export const WARP_STEPS = [1, 2, 5, 20, 100];

/** Clean stage separation: axial ejection, collision grace, debris fade. */
export const SEPARATION_AXIAL = 6.5;
export const SEPARATION_RADIAL = 2.4;
export const COLLISION_GRACE = 2;
export const DEBRIS_FADE_DISTANCE = 15000;

/** Kerbin system bodies used by the orbital map. */
export const KERBIN_MU = 3.5316e12;
export const MOONS = [
  {
    id: 'mun',
    name: 'Mun',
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
    radius: 60000,
    orbitRadius: 47000000,
    soi: 2247428,
    period: 1077311,
    color: '#9fe3c8',
    epochAngle: 2.6,
  },
];

const log = (state, message, kind = 'info') => {
  state.events = [...state.events, { t: state.t, message, kind }].slice(-24);
};

export function createFlight(craft, options = {}) {
  const stats = computeStats(craft);
  const startAltitude = options.startAltitude ?? 0;
  return {
    craftId: craft.id,
    craftName: craft.name,
    type: craft.type,
    stageCount: stats.stages.length,
    crew: stats.crew,
    hasScience: stats.hasScience,
    stages: stats.stages.map((stage) => ({
      ...stage,
      fuelRemaining: stage.fuel,
    })),
    stageIndex: 0,
    throttle: craft.type === 'plane' ? 0 : 1,
    pitch: craft.type === 'plane' ? 0 : 90,
    yaw: 0,
    roll: 0,
    // RUNWAY 09: nose east down the runway, exhaust toward the 09 threshold.
    runwayHeading: craft.type === 'plane' ? Math.PI : 0,
    wingArea: stats.wingArea || (craft.type === 'plane' ? 6 : 0),
    clampReleased: craft.type !== 'plane',
    t: 0,
    altitude: startAltitude,
    downrange: 0,
    verticalSpeed: 0,
    horizontalSpeed: 0,
    speed: 0,
    mach: 0,
    q: 0,
    gForce: 1,
    heat: 0,
    mass: stats.mass,
    dryRemaining: stats.dryMass,
    maxAltitude: startAltitude,
    maxSpeed: 0,
    chuteDeployed: false,
    chuteTimer: 0,
    status: 'prelaunch',
    outcome: null,
    reachedOrbit: false,
    warp: 1,
    events: [],
    runway: craft.type === 'plane',
    debris: [],
    lastSeparation: null,
    ...planeFuelDefaults(craft, stats),
  };
}

/**
 * Spaceplane fuselages report Liquid Fuel through their tank resources; when a
 * saved SPH craft carries jets but no measurable fuel volume, give the fuselage
 * its internal load so PROPELLANT, TWR and burn time are not zero.
 */
function planeFuelDefaults(craft, stats) {
  if (craft.type !== 'plane') return {};
  const built = stats.stages.map((stage) => ({ ...stage, fuelRemaining: stage.fuel }));
  const total = built.reduce((sum, stage) => sum + stage.fuel, 0);
  if (total > 0.01 || built.length === 0) return {};
  const litres = Math.max(160, Math.round((stats.dryMass || 2) * 170));
  const fuelTonnes = (litres * 0.8) / 1000;
  const fuelled = built.map((stage, index) =>
    index === 0 ? { ...stage, fuel: fuelTonnes, fuelRemaining: fuelTonnes } : stage,
  );
  return { stages: fuelled, mass: stats.mass + fuelTonnes };
}

/**
 * Wing lift: ½ ρ v² S Cl, with the lift coefficient growing with angle of attack
 * so a spaceplane rotates off the runway at roughly 65 m/s.
 */
export function wingLift(state, rho) {
  const aoa = Math.max(-6, Math.min(26, (state.pitch ?? 0) - 1));
  const cl = Math.max(0, Math.min(1.45, 0.16 + 0.16 * aoa));
  const area = Math.max(8, (state.wingArea || 6) * 4);
  const lift = 0.5 * rho * state.horizontalSpeed * state.horizontalSpeed * area * cl;
  return { lift, cl, area };
}

/** Advance the simulation. `controls` = { throttle, pitch, chute, warp }. */
export function advance(state, realDt, controls = {}) {
  if (state.status === 'landed' || state.status === 'crashed') return state;
  const warp = controls.warp ?? state.warp;
  const total = Math.min(realDt, 0.5) * warp;
  const steps = Math.min(240, Math.max(1, Math.ceil(total / 0.1)));
  const dt = total / steps;
  const next = {
    ...state,
    stages: state.stages.map((stage) => ({ ...stage })),
    events: state.events,
  };
  for (let i = 0; i < steps; i += 1) {
    integrate(next, dt, controls);
    updateDebris(next, dt);
    if (next.status === 'landed' || next.status === 'crashed') break;
  }
  next.warp = warp;
  return next;
}

const clampRate = (value, limit) => Math.max(-limit, Math.min(limit, value));

function integrate(state, dt, controls) {
  if (state.status === 'prelaunch') {
    if ((controls.throttle ?? state.throttle) > 0.01) {
      state.status = 'flying';
      state.throttle = controls.throttle ?? state.throttle;
      state.clampReleased = true;
      log(
        state,
        state.type === 'plane'
          ? 'Runway clamp released — throttle up and roll.'
          : 'Ignition. Liftoff!',
        'ok',
      );
    } else {
      return;
    }
  }

  state.t += dt;
  if (controls.throttle !== undefined) state.throttle = controls.throttle;

  /* ---- Attitude control: reaction wheels + engine gimbal ------------------
     No automatic prograde/vertical lock. W/S, A/D, Q/E (or the pitch slider)
     drive a damped angular rate so the craft turns crisply without spinning. */
  const pitchMin = state.type === 'plane' ? -15 : 0;
  const gimbalActive = Boolean(state.stages[state.stageIndex]?.thrust > 0) && state.throttle > 0.02;
  // Gimballed engines add authority on top of the reaction wheels.
  const authority = gimbalActive ? 1.4 : 1;
  const steer = controls.steer || {};
  const steerPitch = Number.isFinite(steer.pitch) ? steer.pitch : 0;
  const steerYaw = Number.isFinite(steer.yaw) ? steer.yaw : 0;
  const steerRoll = Number.isFinite(steer.roll) ? steer.roll : 0;

  if (steerPitch !== 0) {
    state.pitchRate = clampRate((state.pitchRate || 0) + steerPitch * 34 * authority * dt, 46);
  } else if (controls.pitch !== undefined) {
    // Pitch slider: slew the attitude toward the commanded angle at a finite rate.
    const target = Math.min(90, Math.max(pitchMin, controls.pitch));
    const delta = target - state.pitch;
    const rate = Math.sign(delta) * Math.min(Math.abs(delta) * 5.5, 30) * authority;
    state.pitchRate = clampRate((state.pitchRate || 0) * 0.35 + rate, 46);
  }

  // A/D yaw the heading, Q/E roll about the thrust axis.
  if (steerYaw !== 0) {
    state.yawRate = clampRate((state.yawRate || 0) + steerYaw * 42 * authority * dt, 60);
  }
  if (steerRoll !== 0) {
    state.rollRate = clampRate((state.rollRate || 0) + steerRoll * 72 * authority * dt, 110);
  }
  // Legacy analogue yaw/roll inputs from other flight controllers.
  if (Number.isFinite(controls.yaw) && controls.yaw !== 0) {
    state.yawRate = clampRate((state.yawRate || 0) + controls.yaw * 26 * authority * dt, 60);
  }
  if (Number.isFinite(controls.roll) && controls.roll !== 0) {
    state.rollRate = clampRate((state.rollRate || 0) + controls.roll * 55 * authority * dt, 110);
  }

  // Smooth damping so the vessel settles instead of oscillating forever.
  const damp = Math.max(0, 1 - dt * 3.2);
  state.pitchRate = (state.pitchRate || 0) * damp;
  state.yawRate = (state.yawRate || 0) * damp;
  state.rollRate = (state.rollRate || 0) * damp;

  state.pitch = Math.min(90, Math.max(pitchMin, state.pitch + (state.pitchRate || 0) * dt));
  state.yaw = (((state.yaw || 0) + (state.yawRate || 0) * dt + 540) % 360) - 180;
  state.roll = Math.max(-70, Math.min(70, (state.roll || 0) + (state.rollRate || 0) * dt));
  if (state.type === 'plane' && Math.abs(state.roll || 0) > 1) {
    // Banked wings curve the flight path.
    state.yaw = (((state.yaw || 0) + state.roll * 0.06 * dt + 540) % 360) - 180;
  }

  if (controls.chute && !state.chuteDeployed) {
    state.chuteDeployed = true;
    state.chuteTimer = 1.5;
    log(state, 'Parachute armed — inflating.', 'ok');
  }
  if (state.chuteTimer > 0) state.chuteTimer = Math.max(0, state.chuteTimer - dt);

  const altitude = Math.max(0, state.altitude);
  const inAir = altitude < ATMOSPHERE_HEIGHT;
  const rho = inAir ? 1.225 * Math.exp(-altitude / 5600) : 0;
  const gravity = 9.81 * Math.pow(KERBIN_RADIUS / (KERBIN_RADIUS + altitude), 2);

  const stage = state.stages[state.stageIndex];
  const throttle = state.throttle;
  let thrust = 0;
  if (stage && stage.fuelRemaining > 0 && stage.thrust > 0 && throttle > 0) {
    if (stage.isJet) {
      const airFactor = Math.max(0, 1 - altitude / 22000);
      const ramFactor = 0.35 + Math.min(0.65, state.horizontalSpeed / 260);
      thrust = stage.thrust * throttle * airFactor * ramFactor;
    } else {
      thrust = stage.thrust * throttle;
    }
  }

  if (thrust > 0 && stage.isp > 0) {
    const burned = Math.min(
      (thrust / (stage.isp * G0)) * dt,
      stage.fuelRemaining,
    );
    stage.fuelRemaining -= burned;
    state.mass = Math.max(0.001, state.mass - burned);
  }

  const speed = Math.hypot(state.verticalSpeed, state.horizontalSpeed);
  let cdA = state.type === 'plane' ? 0.3 : 0.5;
  if (state.chuteDeployed) cdA = state.chuteTimer > 0 ? 12 : 42;
  const massKg = Math.max(1, state.mass * 1000);
  const dragAccel = (0.5 * rho * speed * speed * cdA) / massKg;
  const dirV = speed > 0.001 ? state.verticalSpeed / speed : 0;
  const dirH = speed > 0.001 ? state.horizontalSpeed / speed : 0;

  const pitchRad = (state.pitch * Math.PI) / 180;
  const accel = thrust / state.mass;

  let verticalAccel = accel * Math.sin(pitchRad) - gravity;
  let horizontalAccel = accel * Math.cos(pitchRad);

  if (state.type === 'plane' && rho > 0) {
    const { lift, cl } = wingLift(state, rho);
    verticalAccel += lift / massKg;
    horizontalAccel -= (lift * cl * 0.12) / massKg;
  }

  verticalAccel -= dragAccel * dirV;
  horizontalAccel -= dragAccel * dirH;

  const onGround = state.altitude <= 0.05;
  if (onGround && state.status === 'flying') {
    if (state.type === 'plane') {
      const { lift } = wingLift(state, rho);
      const weight = massKg * gravity;
      const rotating =
        state.horizontalSpeed > 45 && state.pitch > 2 && lift > weight * 0.9;
      if (rotating) {
        // Wing lift has beaten weight: rotate and climb away from the runway.
        state.verticalSpeed = Math.max(state.verticalSpeed, 1.6);
      } else {
        state.verticalSpeed = Math.max(0, state.verticalSpeed);
        verticalAccel = Math.max(0, verticalAccel);
      }
      const rollingFriction = 0.22 + state.horizontalSpeed * 0.0025;
      state.horizontalSpeed = Math.max(0, state.horizontalSpeed - rollingFriction * dt);
    }
  }

  state.verticalSpeed += verticalAccel * dt;
  state.horizontalSpeed += horizontalAccel * dt;

  if (state.chuteDeployed && state.chuteTimer <= 0 && state.altitude < 2600) {
    const target = -6.5;
    state.verticalSpeed += (target - state.verticalSpeed) * Math.min(1, dt * 2.4);
    state.horizontalSpeed *= Math.max(0, 1 - dt * 0.8);
  }

  state.altitude += state.verticalSpeed * dt;
  state.downrange += state.horizontalSpeed * dt;
  state.speed = Math.hypot(state.verticalSpeed, state.horizontalSpeed);
  state.maxAltitude = Math.max(state.maxAltitude, state.altitude);
  state.maxSpeed = Math.max(state.maxSpeed, state.speed);
  state.mach = state.speed / 343;
  state.q = 0.5 * rho * state.speed * state.speed;
  state.heat = Math.min(1, (rho * state.speed * state.speed * state.speed) / 4.5e7);
  state.gForce = Math.hypot(verticalAccel + gravity, horizontalAccel) / G0;

  if (
    !state.reachedOrbit &&
    state.altitude >= ATMOSPHERE_HEIGHT &&
    state.horizontalSpeed >= ORBITAL_SPEED
  ) {
    state.reachedOrbit = true;
    log(state, 'Orbital velocity achieved — you are in space!', 'ok');
  }

  if (state.altitude <= 0) {
    state.altitude = 0;
    const impact = Math.abs(state.verticalSpeed);
    const touchdown = state.horizontalSpeed;
    if (impact < 9 && (state.type === 'plane' || state.chuteDeployed || state.dryRemaining < 2)) {
      state.status = 'landed';
      state.outcome = 'recovered';
      state.verticalSpeed = 0;
      state.horizontalSpeed = 0;
      state.speed = 0;
      log(state, 'Touchdown. Crew recovered safely.', 'ok');
    } else if (state.type === 'plane' && impact < 14 && touchdown < 140) {
      state.status = 'landed';
      state.outcome = 'recovered';
      state.verticalSpeed = 0;
      state.speed = 0;
      log(state, 'Runway landing complete. Crew recovered.', 'ok');
    } else {
      state.status = 'crashed';
      state.outcome = 'crashed';
      state.verticalSpeed = 0;
      state.horizontalSpeed = 0;
      state.speed = 0;
      log(state, `Impact at ${impact.toFixed(1)} m/s. Vehicle destroyed.`, 'bad');
    }
  }
}

/**
 * Fire a decoupler. The spent stage is ejected straight backwards along the
 * thrust axis (with a small outward kick for radial boosters), collision with
 * the active vessel is disabled for two seconds, and the piece is tracked as
 * debris until it fades out beyond 15 km.
 */
export function nextStage(state) {
  if (state.status !== 'flying') return state;
  const stage = state.stages[state.stageIndex];
  if (!stage) return state;
  const next = {
    ...state,
    stages: state.stages.map((s) => ({ ...s })),
    events: state.events,
    debris: [...(state.debris || [])],
  };
  const radial = Boolean(stage.radial);
  const pitchRad = (next.pitch * Math.PI) / 180;
  // thrust axis in the vertical / downrange plane
  const axisV = Math.sin(pitchRad);
  const axisH = Math.cos(pitchRad);
  const outward = radial ? (next.stageIndex % 2 === 0 ? 1 : -1) * SEPARATION_RADIAL : 0;
  const piece = {
    id: `debris-${next.stageIndex}-${Math.round(next.t * 1000)}`,
    stageIndex: next.stageIndex,
    mass: Math.max(0.01, stage.dry || 0),
    altitude: next.altitude,
    downrange: next.downrange,
    radial: 0,
    // clean axial ejection: straight backwards along the thrust axis
    verticalSpeed: next.verticalSpeed - axisV * SEPARATION_AXIAL,
    horizontalSpeed: next.horizontalSpeed - axisH * SEPARATION_AXIAL,
    radialSpeed: outward,
    separatedAt: next.t,
    ignoreVesselUntil: next.t + COLLISION_GRACE,
    collisionDisabled: true,
    distance: 0,
    opacity: 1,
    faded: false,
  };
  next.debris.push(piece);
  next.lastSeparation = { ...piece };

  next.dryRemaining = Math.max(0, next.dryRemaining - stage.dry);
  // Jettisoned boosters take their dry mass and remaining fuel with them.
  const jettisonedFuel = Math.max(0, stage.fuelRemaining || 0);
  stage.fuelRemaining = 0;
  next.mass = Math.max(0.001, next.mass - stage.dry - jettisonedFuel);
  next.stageIndex = Math.min(state.stageIndex + 1, state.stages.length - 1);
  const active = next.stages[next.stageIndex];
  next.ignitedStage = next.stageIndex;
  next.lastSeparation = {
    ...piece,
    jettisonedFuel,
    jettisonedMass: stage.dry + jettisonedFuel,
    nextStageIndex: next.stageIndex,
    nextEngines: active ? active.engineCount : 0,
    twr: active && next.mass > 0 ? active.thrust / (next.mass * G0) : 0,
    deltaV: active ? active.deltaV : 0,
  };
  log(
    next,
    `Stage ${state.stageIndex + 1} separated cleanly — ${active ? active.engineCount : 0} engine(s) ignited on stage ${next.stageIndex + 1}.`,
    'info',
  );
  return next;
}

/** Advance spent stages; they fade out once they fall more than 15 km away. */
function updateDebris(state, dt) {
  if (!state.debris || state.debris.length === 0) return;
  const alive = [];
  for (const piece of state.debris) {
    if (piece.faded) continue;
    const altitude = Math.max(0, piece.altitude);
    const g = 9.81 * Math.pow(KERBIN_RADIUS / (KERBIN_RADIUS + altitude), 2);
    const inAir = altitude < ATMOSPHERE_HEIGHT;
    const rho = inAir ? 1.225 * Math.exp(-altitude / 5600) : 0;
    const speed = Math.hypot(piece.verticalSpeed, piece.horizontalSpeed);
    const drag = (0.5 * rho * speed * speed * 1.2) / Math.max(1, piece.mass * 1000);
    piece.verticalSpeed -= g * dt;
    if (speed > 0.001) {
      piece.verticalSpeed -= (drag * piece.verticalSpeed) / speed * dt;
      piece.horizontalSpeed -= (drag * piece.horizontalSpeed) / speed * dt;
    }
    piece.altitude += piece.verticalSpeed * dt;
    piece.downrange += piece.horizontalSpeed * dt;
    piece.radial += (piece.radialSpeed || 0) * dt;
    if (piece.altitude <= 0) {
      piece.altitude = 0;
      piece.verticalSpeed = 0;
      piece.horizontalSpeed *= 0.35;
      piece.radialSpeed = 0;
    }
    piece.collisionDisabled = state.t < piece.ignoreVesselUntil;
    piece.distance = Math.hypot(
      piece.altitude - state.altitude,
      piece.downrange - state.downrange,
      piece.radial || 0,
    );
    if (piece.distance > DEBRIS_FADE_DISTANCE) {
      piece.faded = true;
      piece.opacity = 0;
      log(state, `Debris from stage ${piece.stageIndex + 1} faded past 15 km.`, 'info');
      continue;
    }
    const fadeStart = DEBRIS_FADE_DISTANCE * 0.75;
    piece.opacity = Math.max(
      0,
      Math.min(1, 1 - (piece.distance - fadeStart) / (DEBRIS_FADE_DISTANCE - fadeStart)),
    );
    alive.push(piece);
  }
  state.debris = alive;
}

export function telemetry(state) {
  const stage = state.stages[state.stageIndex];
  const fuelTotal = state.stages.reduce((sum, s) => sum + s.fuel, 0);
  const fuelRemaining = state.stages.reduce((sum, s) => sum + s.fuelRemaining, 0);
  const currentFraction = stage && stage.fuel > 0 ? stage.fuelRemaining / stage.fuel : 0;
  const remainingDV = state.stages.reduce((sum, s, index) => {
    if (index < state.stageIndex) return sum;
    if (index === state.stageIndex) return sum + s.deltaV * currentFraction;
    return sum + s.deltaV;
  }, 0);
  return {
    altitude: state.altitude,
    speed: state.speed,
    verticalSpeed: state.verticalSpeed,
    horizontalSpeed: state.horizontalSpeed,
    mach: state.mach,
    q: state.q,
    gForce: state.gForce,
    heat: state.heat,
    mass: state.mass,
    fuelFraction: fuelTotal > 0 ? fuelRemaining / fuelTotal : 0,
    stageFuelFraction: currentFraction,
    stageIndex: state.stageIndex,
    stageCount: state.stages.length,
    stageThrust: stage ? stage.thrust * state.throttle : 0,
    remainingDV,
    throttle: state.throttle,
    pitch: state.pitch,
    warp: state.warp,
    status: state.status,
    events: state.events,
    chuteDeployed: state.chuteDeployed,
    reachedOrbit: state.reachedOrbit,
    debris: state.debris || [],
    debrisActive: (state.debris || []).filter((piece) => !piece.faded).length,
    debrisCollisionDisabled: (state.debris || []).some((piece) => piece.collisionDisabled),
    lastSeparation: state.lastSeparation || null,
    inSpace: state.altitude >= ATMOSPHERE_HEIGHT,
  };
}

export function flightSummary(state) {
  return {
    id: `${Date.now()}`,
    craftId: state.craftId,
    craftName: state.craftName,
    type: state.type,
    maxAltitude: Math.round(state.maxAltitude),
    maxSpeed: Math.round(state.maxSpeed),
    duration: Math.round(state.t),
    crew: state.crew,
    hasScience: state.hasScience,
    parachutesUsed: state.chuteDeployed,
    reachedOrbit: state.reachedOrbit,
    outcome: state.outcome || (state.status === 'flying' ? 'in-flight' : 'recovered'),
    at: Date.now(),
    stages: state.stageCount,
    downrange: Math.round(state.downrange),
  };
}

export function atmosphereDensity(altitude) {
  return altitude < ATMOSPHERE_HEIGHT ? 1.225 * Math.exp(-altitude / 5600) : 0;
}

export function orbitalPeriod(altitude) {
  const r = KERBIN_RADIUS + Math.max(altitude, 0);
  const mu = 3.5316e12;
  return 2 * Math.PI * Math.sqrt((r * r * r) / mu);
}

/* ------------------------------------------------------------------ orbital map */

/** Conic elements for the vessel's current trajectory around Kerbin. */
export function orbitalState(state) {
  const r = KERBIN_RADIUS + Math.max(0, state.altitude);
  const v = Math.hypot(state.verticalSpeed, state.horizontalSpeed);
  const energy = (v * v) / 2 - KERBIN_MU / r;
  const h = r * state.horizontalSpeed;
  const e = Math.sqrt(Math.max(0, 1 + (2 * energy * h * h) / (KERBIN_MU * KERBIN_MU)));
  const a = energy < 0 ? -KERBIN_MU / (2 * energy) : Infinity;
  const period = Number.isFinite(a) ? 2 * Math.PI * Math.sqrt(Math.pow(a, 3) / KERBIN_MU) : Infinity;
  const apoapsis = Number.isFinite(a) ? a * (1 + e) - KERBIN_RADIUS : Infinity;
  const periapsis = Number.isFinite(a) ? a * (1 - e) - KERBIN_RADIUS : -KERBIN_RADIUS;
  const angle = ((state.downrange / r) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2);
  let trueAnomaly = 0;
  if (e > 1e-6 && Number.isFinite(a)) {
    const cos = Math.max(-1, Math.min(1, (a * (1 - e * e) / r - 1) / e));
    trueAnomaly = Math.acos(cos);
    if (state.verticalSpeed < 0) trueAnomaly = Math.PI * 2 - trueAnomaly;
  }
  return { r, v, energy, e, a, period, apoapsis, periapsis, angle, trueAnomaly };
}

const normalizeAngle = (value) => Math.atan2(Math.sin(value), Math.cos(value));

/** Moon position angle (radians) for the current mission time. */
export function moonAngle(state, moon) {
  return ((Math.PI * 2 * state.t) / moon.period + moon.epochAngle) % (Math.PI * 2);
}

/**
 * Hohmann transfer to a moon: Δv, phase angle and SOI capture check.
 * `phaseError` is how far the current phase angle is from the ideal one.
 */
export function transferPlan(state, moon) {
  const orbit = orbitalState(state);
  const r1 = orbit.r;
  const r2 = moon.orbitRadius;
  const aT = (r1 + r2) / 2;
  const tof = Math.PI * Math.sqrt(Math.pow(aT, 3) / KERBIN_MU);
  const vCirc = Math.sqrt(KERBIN_MU / r1);
  const vTransfer = Math.sqrt(KERBIN_MU * (2 / r1 - 1 / aT));
  const deltaV = Math.abs(vTransfer - vCirc);
  const vesselAngle = orbit.angle;
  const targetAngle = moonAngle(state, moon);
  const phase = normalizeAngle(targetAngle - vesselAngle);
  // the moon must lead the vessel by the angle it sweeps during the transfer
  const phaseRequired = normalizeAngle(Math.PI - (Math.PI * 2 * tof) / moon.period);
  const phaseError = normalizeAngle(phase - phaseRequired);
  const aligned = Math.abs(phaseError) <= (5 * Math.PI) / 180;
  const apoapsis = aT * (1 + (r2 - r1) / (r2 + r1));
  const capture = apoapsis >= r2 - moon.soi;
  return {
    orbit,
    moon,
    aT,
    tof,
    deltaV,
    vesselAngle,
    targetAngle,
    phase,
    phaseRequired,
    phaseError,
    aligned,
    capture,
    altitudeAtSoi: apoapsis - r2,
    intersectsSoi: capture,
  };
}
