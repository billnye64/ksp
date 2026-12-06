/**
 * Docking Port Alignment Indicator (DPAI).
 *
 * A station in a slightly higher orbit acts as the rendezvous target. Once the
 * vessel's docking port is targeted and the station is inside 2.5 km, the
 * flight HUD shows relative range, closing rate, lateral velocity and the
 * roll/pitch/yaw alignment needles.
 */
import { KERBIN_RADIUS } from './physics.js';

export const DPAI_RANGE = 2500;

export const DOCKING_TARGET = {
  id: 'kerbin-station',
  name: 'Kerbin Station',
  port: 'Clamp-O-Tron Sr.',
  altitude: 86000,
  phase: 1.15,
  drift: 0.0025,
};

const wrapPi = (angle) => Math.atan2(Math.sin(angle), Math.cos(angle));

/** Position of the station in the vessel's local downrange/altitude frame. */
export function targetOffset(state, target = DOCKING_TARGET) {
  const vesselRadius = KERBIN_RADIUS + Math.max(0, state?.altitude || 0);
  const targetRadius = KERBIN_RADIUS + target.altitude;
  const vesselAngle = (state?.downrange || 0) / vesselRadius;
  const targetAngle = target.phase + (state?.missionTime || 0) * target.drift;
  const delta = wrapPi(targetAngle - vesselAngle);
  return {
    downrange: delta * targetRadius,
    altitude: target.altitude - Math.max(0, state?.altitude || 0),
    radius: targetRadius,
    angle: delta,
  };
}

/**
 * Live docking telemetry. `targeted` mirrors the player's port target state.
 */
export function dockingTelemetry(state, targeted = true, target = DOCKING_TARGET) {
  const offset = targetOffset(state, target);
  const range = Math.hypot(offset.downrange, offset.altitude);
  const closing = -(state?.horizontalSpeed || 0) * Math.sin(offset.angle || 0);
  // lateral drift across the docking axis plus any uncommanded roll/yaw
  const lateral = Math.abs(closing * 0.35 + (state?.yaw || 0) * 0.8);
  const pitchError = wrapPi(((state?.pitch || 0) * Math.PI) / 180 - Math.atan2(offset.altitude, offset.downrange || 0.001));
  const yawError = wrapPi((((state?.yaw || 0) - (offset.angle * 180) / Math.PI) * Math.PI) / 180);
  const rollError = (((state?.roll || 0) % 360) * Math.PI) / 180;
  const inRange = targeted && range <= DPAI_RANGE;
  const alignment = Math.max(
    0,
    1 - (Math.abs(pitchError) + Math.abs(yawError) + Math.abs(rollError) * 0.4) / 1.35,
  );
  return {
    target,
    inRange,
    range,
    closing,
    lateral,
    pitchError,
    yawError,
    rollError,
    alignment,
    aligned: alignment > 0.92 && Math.abs(lateral) < 0.4,
    offset,
  };
}

export const dpaiDegrees = (radians) => Math.round((radians * 180) / Math.PI);
