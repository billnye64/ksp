import { useMemo, useState } from 'react';
import { CheckCircle2, Coins, FlaskConical, Star } from 'lucide-react';
import { MISSIONS, missionStatus } from '../data/missions.js';

const TABS = [
  { id: 'available', label: 'Available' },
  { id: 'active', label: 'In progress' },
  { id: 'complete', label: 'Complete' },
];

export default function Missions({ flights, settings, navigate }) {
  const [tab, setTab] = useState('available');

  const entries = useMemo(
    () =>
      MISSIONS.map((mission) => ({
        mission,
        ...missionStatus(mission, flights),
        done: settings.completedMissions.includes(mission.id),
      })),
    [flights, settings.completedMissions],
  );

  const counts = {
    available: entries.filter((e) => !e.done && e.status === 'available').length,
    active: entries.filter((e) => !e.done && e.status === 'active').length,
    complete: entries.filter((e) => e.done || e.status === 'complete').length,
  };

  const visible = entries.filter((entry) => {
    if (tab === 'complete') return entry.done || entry.status === 'complete';
    if (tab === 'active') return !entry.done && entry.status === 'active';
    return !entry.done && entry.status === 'available';
  });

  return (
    <div className="screen">
      <div className="screen-head">
        <div>
          <span className="eyebrow">Mission Control</span>
          <h2>Contracts</h2>
          <p className="sub">
            World-firsts offered by the Kerbin agencies. Progress is evaluated from the flight log kept in
            this browser.
          </p>
        </div>
        <div className="program-strip">
          <div>
            <Coins size={14} />
            <span>₡{Math.round(settings.funds).toLocaleString('en-US')}</span>
          </div>
          <div>
            <FlaskConical size={14} />
            <span>{settings.science} science</span>
          </div>
          <div>
            <Star size={14} />
            <span>{settings.reputation} rep</span>
          </div>
        </div>
      </div>

      <div className="tabs">
        {TABS.map((item) => (
          <button
            key={item.id}
            className={tab === item.id ? 'active' : ''}
            onClick={() => setTab(item.id)}
          >
            {item.label} ({counts[item.id]})
          </button>
        ))}
      </div>

      <div className="cols-2">
        {visible.map(({ mission, status, progress, done, flight }) => (
          <article className={`contract ${done ? 'done' : ''}`} key={mission.id}>
            <div className="contract-top">
              <div>
                <span className="eyebrow">{mission.agency}</span>
                <h4>{mission.title}</h4>
              </div>
              {done ? <CheckCircle2 className="accent-text" size={18} /> : <span className="pill">{status}</span>}
            </div>
            <p>{mission.description}</p>
            <p className="contract-objective">
              <strong>Objective:</strong> {mission.objective}
            </p>
            <div className="progress">
              <i style={{ width: `${Math.round((done ? 1 : progress || 0) * 100)}%` }} />
            </div>
            <div className="contract-rewards">
              <span>₡{mission.funds.toLocaleString('en-US')}</span>
              <span>{mission.science} sci</span>
              <span>{mission.reputation} rep</span>
            </div>
            {flight && (
              <p className="empty small">
                Best flight: {flight.craftName} · {Math.round(flight.maxAltitude).toLocaleString('en-US')} m
              </p>
            )}
            {!done && (
              <button className="btn ghost sm" onClick={() => navigate('/tracking')}>
                Launch a vessel
              </button>
            )}
          </article>
        ))}
        {visible.length === 0 && (
          <div className="empty-state">
            <h3>Nothing here yet</h3>
            <p>Fly more missions to unlock progress on this contract tier.</p>
          </div>
        )}
      </div>
    </div>
  );
}
