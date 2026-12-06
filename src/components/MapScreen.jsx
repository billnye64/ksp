import { useMemo } from 'react';
import { Globe2 } from 'lucide-react';

const ORBIT_RINGS = [
  { name: 'Kerbin', radius: 34, color: '#4e8fb5' },
  { name: 'Atmosphere', radius: 40, color: '#7fb6d6' },
];

export default function MapScreen({ flights, settings, navigate }) {
  const orbital = useMemo(() => flights.filter((flight) => flight.reachedOrbit), [flights]);
  const best = useMemo(
    () => flights.reduce((acc, flight) => Math.max(acc, flight.maxAltitude || 0), 0),
    [flights],
  );

  return (
    <div className="screen">
      <div className="screen-head">
        <div>
          <span className="eyebrow">Tracking Network</span>
          <h2>Orbit map</h2>
          <p className="sub">
            A schematic of the Kerbin system built from local flight records. Orbits appear once a vessel
            reaches 70 km at orbital velocity.
          </p>
        </div>
        <div className="program-strip">
          <div>
            <Globe2 size={14} />
            <span>{orbital.length} orbital flights</span>
          </div>
          <div>
            <span>Best altitude {Math.round(best / 1000)} km</span>
          </div>
        </div>
      </div>

      <div className="map-wrap">
        <svg viewBox="-120 -120 240 240" className="orbit-map" role="img" aria-label="Kerbin system map">
          <defs>
            <radialGradient id="kerbin" cx="35%" cy="30%">
              <stop offset="0%" stopColor="#6fb7c9" />
              <stop offset="60%" stopColor="#2f6f86" />
              <stop offset="100%" stopColor="#123646" />
            </radialGradient>
          </defs>
          <circle r="112" fill="none" stroke="#1f3a3a" strokeDasharray="2 4" />
          {ORBIT_RINGS.map((ring) => (
            <circle
              key={ring.name}
              r={ring.radius}
              fill="none"
              stroke={ring.color}
              strokeWidth="0.6"
              opacity="0.7"
            />
          ))}
          <circle r="26" fill="url(#kerbin)" stroke="#8fe36b" strokeWidth="0.8" />
          <text x="0" y="1" textAnchor="middle" fontSize="6" fill="#dbe6e2">
            Kerbin
          </text>
          <circle r="64" fill="none" stroke="#9aa7a3" strokeWidth="0.5" strokeDasharray="3 5" />
          <text x="0" y="-68" textAnchor="middle" fontSize="5" fill="#8fa5a0">
            Mun transfer
          </text>
          <circle r="92" fill="none" stroke="#c9a227" strokeWidth="0.5" strokeDasharray="2 6" />
          <text x="0" y="-96" textAnchor="middle" fontSize="5" fill="#8fa5a0">
            Minmus transfer
          </text>
          {orbital.slice(-6).map((flight, index) => (
            <ellipse
              key={`${flight.id}-${flight.at}`}
              rx={30 + (index + 1) * 9}
              ry={22 + (index + 1) * 7}
              fill="none"
              stroke="#8fe36b"
              strokeWidth="0.5"
              opacity={0.35 + index * 0.1}
              transform={`rotate(${index * 24})`}
            />
          ))}
          <circle r="1.6" fill="#ff7361">
            <animate attributeName="opacity" values="1;0.25;1" dur="2.4s" repeatCount="indefinite" />
          </circle>
        </svg>
        <div className="map-legend">
          <p>
            <span className="legend-dot accent" /> Orbital tracks from {orbital.length} flights
          </p>
          <p>
            <span className="legend-dot" /> Kerbin radius 600 km · atmosphere 70 km
          </p>
          <p className="empty small">Career save: {settings.mode}</p>
        </div>
      </div>

      <button className="btn ghost" onClick={() => navigate('/tracking')}>
        Open vessel registry
      </button>
    </div>
  );
}
