import { useMemo } from 'react';
import { MOONS, KERBIN_RADIUS, moonAngle, orbitalState, transferPlan } from '../lib/physics.js';

const CX = 320;
const CY = 268;
const MAX_R = 246;
const MAX_ORBIT = 47000000;

const scale = (metres) => MAX_R * Math.sqrt(Math.max(0, metres) / MAX_ORBIT);
const project = (radius, angle) => [
  CX + scale(radius) * Math.cos(-angle),
  CY + scale(radius) * Math.sin(-angle),
];

const km = (metres) =>
  Number.isFinite(metres) ? `${Math.round(metres / 1000).toLocaleString('en-US')} km` : '∞';

const deg = (radians) => `${(((radians * 180) / Math.PI + 540) % 360 - 180).toFixed(1)}°`;

/** Sample a conic (radius vs angle) into an SVG path. */
function conicPath(a, e, rotation, from = 0, to = Math.PI * 2, steps = 160) {
  if (!Number.isFinite(a) || a <= 0) return '';
  const points = [];
  for (let i = 0; i <= steps; i += 1) {
    const theta = from + ((to - from) * i) / steps;
    const r = (a * (1 - e * e)) / (1 + e * Math.cos(theta));
    if (!Number.isFinite(r) || r <= 0) continue;
    const [x, y] = project(r, rotation + theta);
    points.push(`${x.toFixed(1)},${y.toFixed(1)}`);
  }
  return points.length > 1 ? `M${points.join('L')}` : '';
}

export default function MapView({ state, targetId, onTarget, onBack }) {
  const target = MOONS.find((moon) => moon.id === targetId) || MOONS[0];
  const orbit = useMemo(() => orbitalState(state), [state]);
  const plan = useMemo(() => transferPlan(state, target), [state, target]);
  const debris = (state.debris || []).filter((piece) => !piece.faded);

  const vesselPos = project(orbit.r, orbit.angle);
  const moons = MOONS.map((moon) => ({
    moon,
    pos: project(moon.orbitRadius, moonAngle(state, moon)),
  }));
  const targetPos = moons.find((entry) => entry.moon.id === target.id).pos;

  const vesselOrbitPath = conicPath(orbit.a, orbit.e, orbit.angle - orbit.trueAnomaly);
  const transferE = (target.orbitRadius - orbit.r) / (target.orbitRadius + orbit.r);
  const transferPath = conicPath(
    plan.aT,
    Math.abs(transferE),
    orbit.angle,
    0,
    Math.PI,
    90,
  );
  const soiRadius = scale(target.soi);

  return (
    <div className="map-screen">
      <svg
        className="map-canvas"
        viewBox="0 0 640 540"
        role="img"
        aria-label="Orbital map around Kerbin"
      >
        <defs>
          <radialGradient id="mapBg" cx="50%" cy="46%" r="62%">
            <stop offset="0%" stopColor="#0b1724" />
            <stop offset="100%" stopColor="#04070c" />
          </radialGradient>
          <radialGradient id="kerbinFill" cx="38%" cy="34%" r="72%">
            <stop offset="0%" stopColor="#3f8fd0" />
            <stop offset="60%" stopColor="#1f5f96" />
            <stop offset="100%" stopColor="#0d3355" />
          </radialGradient>
          <radialGradient id="soiFill" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="rgba(229,184,34,0.22)" />
            <stop offset="100%" stopColor="rgba(229,184,34,0.02)" />
          </radialGradient>
        </defs>

        <rect width="640" height="540" fill="url(#mapBg)" />
        {Array.from({ length: 70 }).map((_, index) => {
          const x = (index * 97) % 640;
          const y = (index * 53) % 540;
          const r = index % 7 === 0 ? 1.3 : 0.8;
          return <circle key={index} cx={x} cy={y} r={r} fill="#8fa8c0" opacity="0.35" />;
        })}

        {moons.map(({ moon, pos }) => (
          <circle
            key={`orbit-${moon.id}`}
            cx={CX}
            cy={CY}
            r={scale(moon.orbitRadius)}
            fill="none"
            stroke={moon.id === target.id ? 'rgba(229,184,34,0.45)' : 'rgba(120,150,180,0.22)'}
            strokeWidth="1"
            strokeDasharray="3 5"
          />
        ))}

        <circle cx={CX} cy={CY} r={scale(KERBIN_RADIUS) + 5} fill="none" stroke="#7fd7ff" strokeWidth="2" opacity="0.35" />
        <circle cx={CX} cy={CY} r={scale(KERBIN_RADIUS)} fill="url(#kerbinFill)" stroke="#9fd8ff" strokeWidth="1.2" />
        <text x={CX} y={CY + 3} textAnchor="middle" className="map-planet-label">
          KERBIN
        </text>

        <circle cx={targetPos[0]} cy={targetPos[1]} r={soiRadius} fill="url(#soiFill)" stroke="rgba(229,184,34,0.55)" strokeWidth="1" strokeDasharray="4 4" />

        {vesselOrbitPath && (
          <path d={vesselOrbitPath} fill="none" stroke="#8fe36b" strokeWidth="1.6" opacity="0.85" />
        )}
        {transferPath && (
          <path
            d={transferPath}
            fill="none"
            stroke="#e5b822"
            strokeWidth="1.8"
            strokeDasharray="7 5"
            opacity={plan.capture ? 0.95 : 0.55}
          />
        )}

        <line
          x1={CX}
          y1={CY}
          x2={targetPos[0]}
          y2={targetPos[1]}
          stroke="rgba(229,184,34,0.35)"
          strokeWidth="1"
          strokeDasharray="2 6"
        />

        {moons.map(({ moon, pos }) => (
          <g
            key={moon.id}
            className={`map-moon ${moon.id === target.id ? 'target' : ''}`}
            onClick={() => onTarget(moon.id)}
            role="button"
            tabIndex={0}
            onKeyDown={(event) => {
              if (event.key === 'Enter' || event.key === ' ') onTarget(moon.id);
            }}
          >
            <circle cx={pos[0]} cy={pos[1]} r="13" fill="transparent" />
            <circle cx={pos[0]} cy={pos[1]} r={moon.id === target.id ? 6.5 : 5} fill={moon.color} stroke="#0b1724" strokeWidth="1.2" />
            <text x={pos[0]} y={pos[1] - 12} textAnchor="middle" className="map-moon-label">
              {moon.name.toUpperCase()}
            </text>
          </g>
        ))}

        <g className="map-vessel" transform={`translate(${vesselPos[0]} ${vesselPos[1]})`}>
          <circle r="11" fill="none" stroke="#8fe36b" strokeWidth="1" opacity="0.5" />
          <circle r="4" fill="#8fe36b" stroke="#04121a" strokeWidth="1" />
          <path d="M0 -16 L4 -8 L-4 -8 Z" fill="#8fe36b" opacity="0.9" />
          <text y="24" textAnchor="middle" className="map-vessel-label">
            VESSEL
          </text>
        </g>

        {plan.aligned && (
          <g className="map-node" transform={`translate(${vesselPos[0]} ${vesselPos[1]})`}>
            <rect x="-7" y="-7" width="14" height="14" transform="rotate(45)" fill="none" stroke="#ffd964" strokeWidth="2" />
            <text x="14" y="-10" className="map-node-label">
              BURN FOR TRANSFER
            </text>
          </g>
        )}
      </svg>

      <div className="map-top">
        <button className="map-back" onClick={onBack}>
          ← Back to Flight <kbd>M</kbd>
        </button>
        <div className="map-title">
          <strong>ORBITAL MAP</strong>
          <span>Kerbin system · flight running in background</span>
        </div>
        <label className="map-target-select">
          <span>Target</span>
          <select value={target.id} onChange={(event) => onTarget(event.target.value)}>
            {MOONS.map((moon) => (
              <option key={moon.id} value={moon.id}>
                {moon.name}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="map-panel map-info hud-panel">
        <h3>{target.name.toUpperCase()} TRANSFER GUIDANCE</h3>
        <dl>
          <div>
            <dt>Orbit apoapsis</dt>
            <dd>{km(orbit.apoapsis)}</dd>
          </div>
          <div>
            <dt>Orbit periapsis</dt>
            <dd>{km(orbit.periapsis)}</dd>
          </div>
          <div>
            <dt>Phase angle</dt>
            <dd className={plan.aligned ? 'good' : 'warn'}>
              {deg(plan.phase)} / {deg(plan.phaseRequired)} ideal
            </dd>
          </div>
          <div>
            <dt>Transfer Δv</dt>
            <dd>{Math.round(plan.deltaV)} m/s</dd>
          </div>
          <div>
            <dt>Time of flight</dt>
            <dd>{Math.round(plan.tof / 60)} min</dd>
          </div>
          <div>
            <dt>Debris tracked</dt>
            <dd>{debris.length}</dd>
          </div>
        </dl>
        <div className={`map-soi ${plan.capture ? 'capture' : ''}`}>
          <strong>{plan.capture ? 'SOI INTERSECT · CAPTURE / LANDING READY' : 'NO SOI INTERSECTION'}</strong>
          <span>
            {plan.capture
              ? `Trajectory enters the ${target.name} sphere of influence (${km(target.soi)}).`
              : `Raise apoapsis to ${km(target.orbitRadius - target.soi)} to reach the ${target.name} SOI.`}
          </span>
        </div>
        <p className={`map-burn ${plan.aligned ? 'ready' : ''}`}>
          {plan.aligned
            ? `Aligned — burn ${Math.round(plan.deltaV)} m/s prograde at the node.`
            : `Warp until the phase angle reaches ${deg(plan.phaseRequired)} to open the transfer window.`}
        </p>
      </div>

      <div className="map-navball hud-panel" aria-label="NavBall">
        <div className={`navball-face ${plan.aligned ? 'aligned' : ''}`}>
          <span className="navball-horizon" />
          <span className="navball-prograde" title="Prograde">▲</span>
          <span className="navball-retro" title="Retrograde">▼</span>
          <span className="navball-label">NAVBALL</span>
        </div>
        <div className="map-navball-meta">
          <span>Target {target.name}</span>
          <span>{plan.aligned ? 'ALIGNED' : 'ACQUIRING'}</span>
        </div>
      </div>
    </div>
  );
}
