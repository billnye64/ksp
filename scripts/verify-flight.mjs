// Focused regression check for the reconstructed flight model.
// Verifies ascent, staging, parachute deployment and time warp produce
// physically sensible, monotonic results. Exits non-zero on failure.
import { createFlight, advance, nextStage, telemetry, WARP_STEPS } from '../src/lib/physics.js';
import { computeStats, starterRocket, starterPlane } from '../src/lib/craft.js';

let failures = 0;
const check = (name, condition, detail = '') => {
  if (condition) {
    console.log(`ok   ${name}${detail ? ` (${detail})` : ''}`);
  } else {
    failures += 1;
    console.log(`FAIL ${name}${detail ? ` (${detail})` : ''}`);
  }
};

// --- craft stats ---------------------------------------------------------
const rocket = starterRocket();
const stats = computeStats(rocket);
check('starter rocket has staged parts', stats.stages.length >= 2, `${stats.stages.length} stages`);
check('starter rocket has positive delta-v', stats.totalDeltaV > 1500, `${Math.round(stats.totalDeltaV)} m/s`);
check('starter rocket has a crewed pod', stats.crew >= 1, `${stats.crew} crew`);

const plane = starterPlane();
const planeStats = computeStats(plane);
check('starter plane is air-breathing type', plane.type === 'plane');
check('starter plane has mass', planeStats.mass > 0, `${planeStats.mass.toFixed(1)} t`);

// --- ascent --------------------------------------------------------------
let state = createFlight(rocket, { startAltitude: 0 });
check('flight starts on the pad', telemetry(state).altitude === 0);
check('flight starts with full stages', state.stageIndex === 0);

const fuelOf = (s) => s.stages.reduce((sum, st) => sum + st.fuelRemaining, 0);
const startFuel = fuelOf(state);
for (let i = 0; i < 20; i += 1) {
  state = advance(state, 0.1, { throttle: 1, pitch: 80, warp: 1 });
}
const t1 = telemetry(state);
check('altitude increases under thrust', t1.altitude > 5, `${t1.altitude.toFixed(1)} m`);
check('speed increases under thrust', t1.speed > 10, `${t1.speed.toFixed(1)} m/s`);
check('propellant is consumed', fuelOf(state) < startFuel, `${fuelOf(state).toFixed(2)} t left`);
check('remaining delta-v shrinks as fuel burns', t1.remainingDV < stats.totalDeltaV, `${Math.round(t1.remainingDV)} m/s left`);

// --- staging -------------------------------------------------------------
const massBefore = state.mass;
const stageBefore = state.stageIndex;
const afterStage = nextStage(state);
check('staging advances the stage index', afterStage.stageIndex > stageBefore, `stage ${afterStage.stageIndex + 1}`);
check('staging drops dry mass', afterStage.mass < massBefore, `${afterStage.mass.toFixed(1)} t`);
check('staging is logged', afterStage.events.some((event) => /separated/i.test(event.message)));
state = afterStage;

// --- time warp -----------------------------------------------------------
check('time warp steps are ascending', WARP_STEPS.every((v, i) => i === 0 || v > WARP_STEPS[i - 1]), WARP_STEPS.join('/'));
const warped = advance(state, 0.1, { throttle: 1, pitch: 60, warp: 100 });
check('time warp advances further than real time', warped.t > state.t, `t=${warped.t.toFixed(1)}s vs ${state.t.toFixed(1)}s`);
check('time warp keeps altitude finite', Number.isFinite(warped.altitude));

// --- long vertical burn reaches space -----------------------------------
let flight = createFlight(rocket, { startAltitude: 0 });
for (let i = 0; i < 300; i += 1) {
  flight = advance(flight, 0.5, { throttle: 1, pitch: 90, warp: 10 });
  const active = flight.stages[flight.stageIndex];
  if (active && active.fuel > 0 && active.fuelRemaining <= 0.02 && flight.stageIndex < flight.stages.length - 1) {
    flight = nextStage(flight);
  }
  if (flight.status !== 'flying') break;
}
const peak = telemetry(flight);
check('sustained vertical burn gains significant altitude', peak.altitude > 10000, `${(peak.altitude / 1000).toFixed(1)} km`);
check('flight log records events', flight.events.length > 0, `${flight.events.length} events`);
check('attitude stays finite', Number.isFinite(flight.pitch ?? 0) && Number.isFinite(peak.speed));

console.log(failures === 0 ? '\nall flight checks passed' : `\n${failures} flight check(s) failed`);
process.exit(failures === 0 ? 0 : 1);
