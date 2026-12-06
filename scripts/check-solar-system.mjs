/**
 * Sanity check for the Kerbol system model and interplanetary transfer math.
 * Exits non-zero if a body is missing, a parent is unresolved, or a transfer
 * returns a non-finite phase angle / delta-v.
 */
import { BODIES, transferToBody } from '../src/lib/solarSystem.js';

const REQUIRED = [
  'kerbol', 'moho', 'eve', 'gilly', 'kerbin', 'mun', 'minmus',
  'duna', 'ike', 'dres', 'jool', 'laythe', 'vall', 'tylo', 'bop', 'pol', 'eeloo',
];

const ids = BODIES.map((body) => body.id);
const problems = [];

for (const id of REQUIRED) {
  if (!ids.includes(id)) problems.push(`missing body: ${id}`);
}

for (const body of BODIES) {
  if (body.parent && !ids.includes(body.parent)) problems.push(`unresolved parent for ${body.id}`);
  if (!(body.radius > 0)) problems.push(`bad radius for ${body.id}`);
  if (body.id !== 'kerbol' && !(body.orbitRadius > 0)) problems.push(`bad orbit radius for ${body.id}`);
}

for (const body of BODIES) {
  if (body.id === 'kerbin' || body.id === 'kerbol') continue;
  const transfer = transferToBody({ altitude: 100000, angle: 0, apoapsis: 100000 }, body);
  if (!transfer) {
    problems.push(`no transfer for ${body.id}`);
    continue;
  }
  if (!Number.isFinite(transfer.phaseRequired)) problems.push(`non-finite phase angle for ${body.id}`);
  if (!Number.isFinite(transfer.deltaV) || transfer.deltaV <= 0) problems.push(`bad delta-v for ${body.id}`);
  if (!Number.isFinite(transfer.tof) || transfer.tof <= 0) problems.push(`bad time of flight for ${body.id}`);
  if (typeof transfer.aligned !== 'boolean') problems.push(`missing alignment flag for ${body.id}`);
}

const byId = (id) => BODIES.find((body) => body.id === id);
const duna = transferToBody({ altitude: 100000, angle: 0, apoapsis: 100000 }, byId('duna'));
const mun = transferToBody({ altitude: 100000, angle: 0, apoapsis: 100000 }, byId('mun'));
if (duna && mun && !(duna.deltaV > mun.deltaV)) problems.push('Duna transfer should cost more delta-v than the Mun');
if (mun && !mun.local) problems.push('Mun transfer should be Kerbin-local');

if (problems.length) {
  console.error(`solar system check failed:\n- ${problems.join('\n- ')}`);
  process.exit(1);
}

console.log(`solar system check passed: ${BODIES.length} bodies, transfers finite for ${BODIES.length - 2} targets`);
