import { useMemo, useState } from 'react';
import { ArrowRight, Coins, FlaskConical, Gauge, Rocket, Star } from 'lucide-react';
import KSCScene from './KSCScene.jsx';
import { BUILDINGS, KERBALS } from '../data/buildings.js';
import { MISSIONS, missionStatus } from '../data/missions.js';

const formatFunds = (value) => `₡${Math.round(value).toLocaleString('en-US')}`;

export default function SpaceCenter({
  settings,
  crafts,
  flights,
  onSelectBuilding,
  selectedId,
  warp,
  onWarpChange,
  navigate,
  onUpdateSettings,
}) {
  const [selected, setSelected] = useState(selectedId || 'vab');
  const building = BUILDINGS.find((b) => b.id === selected) || BUILDINGS[0];

  const activeContracts = useMemo(
    () =>
      MISSIONS.filter((mission) => !settings.completedMissions.includes(mission.id))
        .map((mission) => ({ mission, ...missionStatus(mission, flights) }))
        .slice(0, 3),
    [settings.completedMissions, flights],
  );

  const recent = flights.slice(-4).reverse();
  const completed = settings.completedMissions.length;

  const handleSelect = (def) => {
    setSelected(def.id);
    onSelectBuilding?.(def.id);
  };

  return (
    <div className="screen space-center">
      <section className="program-strip">
        <div className="program-head">
          <h1>Kerbal Space Center</h1>
          <p>
            {settings.mode === 'sandbox'
              ? 'Sandbox program — unlimited parts, no contract pressure.'
              : 'Career program — earn funds and science, then unlock the parts tree.'}
          </p>
        </div>
        <div className="program-metrics">
          <div className="metric">
            <Coins size={16} />
            <span>Funds</span>
            <strong>{formatFunds(settings.funds)}</strong>
          </div>
          <div className="metric">
            <FlaskConical size={16} />
            <span>Science</span>
            <strong>{settings.science}</strong>
          </div>
          <div className="metric">
            <Star size={16} />
            <span>Reputation</span>
            <strong>{settings.reputation}</strong>
          </div>
          <div className="metric">
            <Rocket size={16} />
            <span>Vessels</span>
            <strong>{crafts.length}</strong>
          </div>
          <div className="metric">
            <Gauge size={16} />
            <span>Contracts</span>
            <strong>
              {completed}/{MISSIONS.length}
            </strong>
          </div>
        </div>
      </section>

      <div className="campus-grid">
        <KSCScene
          onSelect={handleSelect}
          selectedId={selected}
          warp={warp}
          onWarpChange={(value) => {
            onWarpChange?.(value);
            onUpdateSettings?.({ warp: value });
          }}
          flag={settings.flag}
        />

        <aside className="facility-panel">
          <div className="panel-head">
            <span className="eyebrow">{building.short}</span>
            <h2>{building.name}</h2>
          </div>
          <p className="facility-desc">{building.description}</p>
          <div className="facility-meta">
            <span>{building.staff || 'Crew on site'}</span>
            <span>{building.status || 'Operational'}</span>
          </div>
          <button className="btn primary wide" onClick={() => navigate(building.route)}>
            Enter facility <ArrowRight size={15} />
          </button>

          <div className="facility-list">
            {BUILDINGS.filter((b) => b.id !== 'crawlerway').map((item) => (
              <button
                key={item.id}
                className={`facility-row ${item.id === selected ? 'active' : ''}`}
                onClick={() => handleSelect(item)}
              >
                <span>{item.short}</span>
                <small>{item.name}</small>
              </button>
            ))}
          </div>
        </aside>
      </div>

      <div className="home-grid">
        <section className="panel">
          <div className="panel-head row">
            <h2>Active contracts</h2>
            <button className="btn ghost small" onClick={() => navigate('/missions')}>
              All contracts
            </button>
          </div>
          <ul className="contract-list">
            {activeContracts.map(({ mission, status, progress }) => (
              <li key={mission.id}>
                <div className="contract-top">
                  <strong>{mission.title}</strong>
                  <span className={`pill ${status}`}>{status}</span>
                </div>
                <p>{mission.objective}</p>
                <div className="progress">
                  <span style={{ width: `${Math.round((progress || 0) * 100)}%` }} />
                </div>
                <div className="contract-rewards">
                  <span>₡{mission.funds.toLocaleString('en-US')}</span>
                  <span>{mission.science} sci</span>
                  <span>{mission.reputation} rep</span>
                </div>
              </li>
            ))}
          </ul>
        </section>

        <section className="panel">
          <div className="panel-head row">
            <h2>Recent flights</h2>
            <button className="btn ghost small" onClick={() => navigate('/tracking')}>
              Tracking
            </button>
          </div>
          {recent.length === 0 ? (
            <p className="empty">
              No flights logged yet. Build a craft in the VAB and launch it from the pad.
            </p>
          ) : (
            <ul className="flight-list">
              {recent.map((flight) => (
                <li key={flight.id}>
                  <div>
                    <strong>{flight.craftName}</strong>
                    <small>{new Date(flight.endedAt).toLocaleString()}</small>
                  </div>
                  <div className="flight-figures">
                    <span>{(flight.maxAltitude / 1000).toFixed(1)} km</span>
                    <span>{Math.round(flight.maxSpeed)} m/s</span>
                    <span className={`pill ${flight.outcome}`}>{flight.outcome}</span>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="panel">
          <div className="panel-head row">
            <h2>Flight crew</h2>
            <button className="btn ghost small" onClick={() => navigate('/astronauts')}>
              Roster
            </button>
          </div>
          <ul className="crew-list">
            {KERBALS.slice(0, 4).map((kerbal) => (
              <li key={kerbal.id}>
                <span className="avatar">{kerbal.name[0]}</span>
                <div>
                  <strong>{kerbal.name}</strong>
                  <small>{kerbal.role}</small>
                </div>
                <span className="crew-missions">{kerbal.missions} flights</span>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}
