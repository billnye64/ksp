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
  const transfer = transferToBody(body.id);
  if (!transfer) {
    problems.push(`no transfer for ${body.id}`);
    continue;
  }
  if (!Number.isFinite(transfer.phaseAngle)) problems.push(`non-finite phase angle for ${body.id}`);
  if (!Number.isFinite(transfer.deltaV) || transfer.deltaV <= 0) problems.push(`bad delta-v for ${body.id}`);
}

const duna = transferToBody('duna');
const mun = transferToBody('mun');
if (duna && mun && !(duna.deltaV > mun.deltaV)) problems.push('Duna transfer should cost more delta-v than the Mun');

if (problems.length) {
  console.error(`solar system check failed:\n- ${problems.join('\n- ')}`);
  process.exit(1);
}

console.log(`solar system check passed: ${BODIES.length} bodies, transfers finite for ${BODIES.length - 2} targets`);
