import { useMemo } from 'react';
import { Users } from 'lucide-react';
import { KERBALS } from '../data/buildings.js';

export default function Astronauts({ flights, settings, navigate }) {
  const flightCount = useMemo(
    () => flights.filter((flight) => flight.outcome === 'recovered').length,
    [flights],
  );

  return (
    <div className="screen">
      <div className="screen-head">
        <div>
          <span className="eyebrow">Astronaut Complex</span>
          <h2>Crew roster</h2>
          <p className="sub">
            Kerbals are assigned to crewed vessels automatically. Courage and stupidity are kept for flavour —
            the physics does not care.
          </p>
        </div>
        <div className="program-strip">
          <div>
            <Users size={14} />
            <span>{KERBALS.length} kerbals</span>
          </div>
          <div>
            <span>{flightCount} recovered flights</span>
          </div>
        </div>
      </div>

      <div className="cols-3">
        {KERBALS.map((kerbal) => (
          <article className="panel crew-card" key={kerbal.id}>
            <div className="avatar">{kerbal.name.slice(0, 1)}</div>
            <h4>{kerbal.name}</h4>
            <span className="tag">{kerbal.role}</span>
            <div className="crew-bars">
              <div>
                <p>Courage</p>
                <div className="progress">
                  <i style={{ width: `${kerbal.courage * 100}%` }} />
                </div>
              </div>
              <div>
                <p>Stupidity</p>
                <div className="progress warn">
                  <i style={{ width: `${kerbal.stupidity * 100}%` }} />
                </div>
              </div>
            </div>
            <p className="empty small">
              {kerbal.missions} missions logged · {settings.mode} save
            </p>
          </article>
        ))}
      </div>

      <button className="btn ghost" onClick={() => navigate('/')}>
        Back to Space Center
      </button>
    </div>
  );
}
