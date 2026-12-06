/**
 * Trajectories — atmospheric entry prediction.
 *
 * Integrates the vessel forward through Kerbin's exponential atmosphere with
 * the same drag model the flight simulation uses, plus wing lift for
 * spaceplanes, and returns the ground track down to the impact point so the
 * orbital map can draw a red/yellow entry line and an X landing marker.
 */
import { ATMOSPHERE_HEIGHT, KERBIN_RADIUS } from './physics.js';

const G = 9.81;

const density = (altitude) =>
  altitude < ATMOSPHERE_HEIGHT ? 1.225 * Math.exp(-Math.max(0, altitude) / 5600) : 0;

/** Wing area / lift coefficient of the active craft (defaults to a capsule). */
function liftOf(state) {
  if (state.type !== 'plane') return { wingArea: 0, cl: 0 };
  const aoa = Math.max(-5, Math.min(25, (state.pitch ?? 0) - 2));
  const cl = Math.max(0, Math.min(1.45, 0.18 + 0.075 * aoa));
  return { wingArea: Math.max(1, state.wingArea || 6), cl };
}

/**
 * Forward-simulate the entry. Returns the sampled path in the vessel's local
 * downrange/altitude frame plus the predicted touchdown.
 */
export function predictLanding(state, options = {}) {
  const maxSeconds = options.maxSeconds ?? 2400;
  let altitude = Math.max(0, state.altitude || 0);
  let verticalSpeed = state.verticalSpeed || 0;
  let horizontalSpeed = state.horizontalSpeed || 0;
  let downrange = 0;
  let t = 0;
  const dt = 1;
  const cdA = state.type === 'plane' ? 0.3 : 0.5;
  const massKg = Math.max(1, (state.mass || 1) * 1000);
  const { wingArea, cl } = liftOf(state);
  const points = [{ downrange: 0, altitude }];
  let impact = null;
  let peakHeat = 0;
  let entryQ = 0;

  while (t < maxSeconds) {
    const rho = density(altitude);
    const gravity = G * Math.pow(KERBIN_RADIUS / (KERBIN_RADIUS + Math.max(0, altitude)), 2);
    const speed = Math.hypot(verticalSpeed, horizontalSpeed);
    const dragAccel = (0.5 * rho * speed * speed * cdA) / massKg;
    const dirV = speed > 0.001 ? verticalSpeed / speed : 0;
    const dirH = speed > 0.001 ? horizontalSpeed / speed : 0;
    // lift = ½ ρ v² S Cl, acting against gravity for winged craft
    const liftAccel = (0.5 * rho * horizontalSpeed * horizontalSpeed * wingArea * cl) / massKg;

    verticalSpeed += (-gravity - dragAccel * dirV + liftAccel) * dt;
    horizontalSpeed += -dragAccel * dirH * dt;
    altitude += verticalSpeed * dt;
    downrange += horizontalSpeed * dt;
    t += dt;

    const q = 0.5 * rho * speed * speed;
    if (q > entryQ) entryQ = q;
    const heat = (rho * speed * speed * speed) / 4.5e7;
    if (heat > peakHeat) peakHeat = heat;

    points.push({ downrange, altitude: Math.max(0, altitude) });
    if (altitude <= 0) {
      impact = {
        downrange,
        t,
        speed: Math.hypot(verticalSpeed, horizontalSpeed),
        verticalSpeed,
        q: entryQ,
        heat: Math.min(1, peakHeat),
      };
      break;
    }
  }

  return {
    points,
    impact,
    duration: t,
    entryQ,
    peakHeat: Math.min(1, peakHeat),
    landed: Boolean(impact),
  };
}

/** Short label used by the map marker. */
export function impactLabel(impact) {
  if (!impact) return 'NO IMPACT PREDICTED';
  const km = impact.downrange / 1000;
  return `${km.toFixed(1)} km DOWNRANGE · ${Math.round(impact.speed)} m/s`;
}
