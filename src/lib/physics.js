import { G0, computeStats } from './craft.js';

export const KERBIN_RADIUS = 600000;
export const ATMOSPHERE_HEIGHT = 70000;
export const ORBITAL_SPEED = 2280;
export const WARP_STEPS = [1, 2, 5, 20, 100];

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
  };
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
    if (next.status === 'landed' || next.status === 'crashed') break;
  }
  next.warp = warp;
  return next;
}

function integrate(state, dt, controls) {
  if (state.status === 'prelaunch') {
    if ((controls.throttle ?? state.throttle) > 0.01) {
      state.status = 'flying';
      state.throttle = controls.throttle ?? state.throttle;
      log(state, 'Ignition. Liftoff!', 'ok');
    } else {
      return;
    }
  }

  state.t += dt;
  if (controls.throttle !== undefined) state.throttle = controls.throttle;
  if (controls.pitch !== undefined) state.pitch = Math.max(0, Math.min(90, controls.pitch));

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
    const liftAccel = (0.5 * rho * state.horizontalSpeed * state.horizontalSpeed * 1.2) / massKg;
    verticalAccel += liftAccel;
  }

  verticalAccel -= dragAccel * dirV;
  horizontalAccel -= dragAccel * dirH;

  const onGround = state.altitude <= 0.05;
  if (onGround && state.status === 'flying') {
    if (state.type === 'plane') {
      if (state.horizontalSpeed > 68 && state.pitch > 4) {
        state.verticalSpeed = Math.max(state.verticalSpeed, 4);
      } else {
        state.verticalSpeed = 0;
        verticalAccel = Math.max(0, verticalAccel);
      }
      const friction = 0.5 + state.horizontalSpeed * 0.003;
      state.horizontalSpeed = Math.max(0, state.horizontalSpeed - friction * dt);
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

export function nextStage(state) {
  if (state.status !== 'flying') return state;
  const stage = state.stages[state.stageIndex];
  if (!stage) return state;
  const next = {
    ...state,
    stages: state.stages.map((s) => ({ ...s })),
    events: state.events,
  };
  next.dryRemaining = Math.max(0, next.dryRemaining - stage.dry);
  next.mass = Math.max(0.001, next.mass - stage.dry);
  next.stageIndex = Math.min(state.stageIndex + 1, state.stages.length - 1);
  log(next, `Stage ${state.stageIndex + 1} separated.`, 'info');
  return next;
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
