/**
 * Deadly Reentry + Firefly — thermal and plasma model.
 *
 * Pure functions driven from Flight.jsx with real telemetry every frame:
 * shock heating, skin temperature, ablator consumption, heat-shield charring,
 * unshielded part destruction, peak-G tracking and G-LOC / structural failure.
 *
 * Difficulty comes from the Mod Manager (Settings → REENTRY DIFFICULTY):
 *   visuals — plasma and temperature readouts only, nothing is damaged
 *   normal  — ablator burns, unshielded parts can be destroyed
 *   deadly  — plus G-LOC, structural failure and heat-shield exhaustion
 */

export const AMBIENT_K = 293;
export const PLASMA_SPEED = 1200; // m/s — plasma onset
export const PLASMA_ALTITUDE = 55000; // m — plasma ceiling on Kerbin
export const G_WARN = 9;
export const G_LOC = 14;
export const G_STRUCTURAL = 20;

/** Equilibrium skin temperature (K) for a given density/speed pair. */
export function shockTemperature(density, speed) {
  if (!(density > 0) || !(speed > 0)) return AMBIENT_K;
  // Convective flux scales with rho * v^3 (Sutton-Graves); 2.2e-9 normalises it
  // so a 2.2 km/s entry at 40 km sits just under a heat shield's 3400 K limit.
  const flux = density * Math.pow(speed, 3) * 2.2e-9;
  return AMBIENT_K + flux * 90;
}

/** Plasma intensity 0..1 used by the Firefly shader and particle spawner. */
export function plasmaIntensity(altitude, speed, density) {
  if (speed < PLASMA_SPEED || altitude > PLASMA_ALTITUDE) return 0;
  const speedFactor = Math.min(1, (speed - PLASMA_SPEED) / 1800);
  const altFactor = Math.min(1, Math.max(0, (PLASMA_ALTITUDE - altitude) / 30000 + 0.25));
  const densityFactor = Math.min(1, density / 0.0008);
  return Math.max(0, Math.min(1, speedFactor * 0.65 + altFactor * 0.2 + densityFactor * 0.35));
}

/** Plasma colour ramp: blue-purple (thin air) → white-orange-gold (peak heating). */
export function plasmaColor(intensity) {
  const t = Math.max(0, Math.min(1, intensity));
  const lerp = (a, b) => Math.round(a + (b - a) * t);
  // #7c6cff → #fff2c0 → #ffb347
  if (t < 0.5) {
    const k = t / 0.5;
    return `rgb(${lerp(124, 255)},${lerp(108, 242)},${lerp(255, 192)})`;
  }
  const k = (t - 0.5) / 0.5;
  return `rgb(${lerp(255, 255)},${lerp(242, 179)},${lerp(192, 71)})`;
}

/**
 * Build the thermal state for a vessel.
 * `parts` is the craft's part list (`{ partId }`), `getPart` resolves definitions.
 */
export function createThermal(parts, getPart) {
  let ablatorMax = 0;
  let heatShield = false;
  let minMaxTemp = 1500;
  let shieldName = null;
  const vulnerable = [];

  for (const placed of parts || []) {
    const def = getPart(placed.partId);
    if (!def) continue;
    const scale = placed.scale || 1;
    if (def.ablator) {
      ablatorMax += def.ablator * scale * scale;
      heatShield = true;
      shieldName = def.short || def.name;
      minMaxTemp = Math.max(minMaxTemp, def.maxTemp || 3400);
    } else if (['parachutes', 'solar', 'utility'].includes(def.category) || def.shape === 'chute' || def.shape === 'wing') {
      vulnerable.push(def.short || def.name);
    }
  }
  if (!heatShield) minMaxTemp = 1400; // bare tanks and pods burn first

  return {
    skinTemp: AMBIENT_K,
    maxTemp: minMaxTemp,
    ablator: ablatorMax,
    ablatorMax,
    hasHeatShield: heatShield,
    shieldName,
    vulnerable: vulnerable.slice(0, 4),
    charred: 0,
    heating: 0,
    peakG: 0,
    gLoc: false,
    structuralFailure: false,
    destroyedParts: [],
    destroyed: false,
    events: [],
    active: false,
    plasma: 0,
  };
}

/**
 * Advance the thermal model by `dt` seconds.
 * `sample` = { altitude, speed, density, gForce, verticalSpeed }
 */
export function stepThermal(thermal, sample, dt, difficulty = 'normal') {
  const { altitude = 0, speed = 0, density = 0, gForce = 0 } = sample;
  const next = { ...thermal, events: [] };
  const lethal = difficulty !== 'visuals';
  const deadly = difficulty === 'deadly';

  const target = shockTemperature(density, speed);
  const heating = target > next.skinTemp + 5;
  // Approach equilibrium; radiative cooling pulls it back down when the air thins.
  const rate = heating ? 1.9 : 0.9;
  next.skinTemp += (target - next.skinTemp) * Math.min(1, dt * rate);
  next.skinTemp = Math.max(AMBIENT_K, next.skinTemp);
  next.heating = Math.max(0, Math.min(1, (next.skinTemp - AMBIENT_K) / Math.max(1, next.maxTemp - AMBIENT_K)));
  next.plasma = plasmaIntensity(altitude, speed, density);
  next.active = next.plasma > 0.02 || next.skinTemp > AMBIENT_K + 120;

  // Ablator burns off while the shock layer is hot.
  if (next.ablator > 0 && next.skinTemp > 900) {
    const burn = Math.min(next.ablator, density * Math.pow(speed, 3) * 4.5e-9 * dt * 100);
    next.ablator = Math.max(0, next.ablator - burn);
    next.charred = next.ablatorMax > 0 ? 1 - next.ablator / next.ablatorMax : 0;
    if (next.ablator <= 0 && next.ablatorMax > 0 && !next.events.includes('ablator_depleted')) {
      next.events.push('ablator_depleted');
    }
  }

  // Unshielded parts in the plasma stream burn off.
  if (lethal && !next.hasHeatShield && next.plasma > 0.55 && next.skinTemp > next.maxTemp * 0.95) {
    if (!next.destroyed) {
      next.destroyed = true;
      next.events.push('destroyed');
      next.destroyedParts = next.vulnerable.length ? next.vulnerable : ['hull'];
    }
  }
  // A shield that has burned through fails the same way.
  if (deadly && next.hasHeatShield && next.ablator <= 0 && next.skinTemp > next.maxTemp) {
    if (!next.destroyed) {
      next.destroyed = true;
      next.events.push('shield_failed');
    }
  }

  // G-loading: warn, black out, then break up.
  next.peakG = Math.max(next.peakG, gForce);
  if (lethal && gForce > G_WARN && !next.events.includes('g_warning')) next.events.push('g_warning');
  if (deadly && gForce > G_LOC && !next.gLoc) {
    next.gLoc = true;
    next.events.push('g_loc');
  }
  if (deadly && gForce > G_STRUCTURAL && !next.structuralFailure) {
    next.structuralFailure = true;
    next.events.push('structural_failure');
  }

  return next;
}

/** CAP COM line for the current thermal state. */
export function thermalMessage(thermal) {
  if (thermal.destroyed) return 'CAP COM: Vessel lost — unshielded part burned through the shock layer.';
  if (thermal.structuralFailure) return 'CAP COM: Structural failure — G-load exceeded limits!';
  if (thermal.gLoc) return 'CAP COM: Crew G-LOC — reduce descent angle.';
  if (thermal.events.includes('ablator_depleted')) return 'CAP COM: Ablator depleted — shield is charred through.';
  if (thermal.peakG > G_WARN) return `CAP COM: ${thermal.peakG.toFixed(1)}G — above the 9G crew limit.`;
  if (thermal.plasma > 0.35) return 'CAP COM: Plasma blackout — riding the shock layer.';
  if (thermal.skinTemp > 900) return 'CAP COM: Skin heating — keep the shield forward.';
  return null;
}

/** Ablator percentage for the HUD. */
export function ablatorPercent(thermal) {
  if (!thermal.ablatorMax) return null;
  return Math.round((thermal.ablator / thermal.ablatorMax) * 100);
}
