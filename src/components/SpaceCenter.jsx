import { useMemo, useState } from 'react';
import {
  ArrowRight,
  Coins,
  FlaskConical,
  Gauge,
  Rocket,
  Settings as SettingsIcon,
  Star,
} from 'lucide-react';
import KSCScene from './KSCScene.jsx';
import { BUILDINGS, NAV_ITEMS } from '../data/buildings.js';
import { MISSIONS, missionStatus } from '../data/missions.js';

const formatFunds = (value) => `₡${Math.round(value).toLocaleString('en-US')}`;

export default function SpaceCenter({
  settings,
  crafts,
  flights,
  agencyName,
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

  const recent = flights.slice(-3).reverse();
  const completed = settings.completedMissions.length;

  const handleSelect = (id) => {
    setSelected(id);
    onSelectBuilding?.(id);
  };

  const navItems = NAV_ITEMS.filter((item) => item.route !== '/ksc');

  return (
    <div className="ksc-shell">
      <KSCScene
        onSelect={handleSelect}
        selectedId={selected}
        warp={warp}
        onWarpChange={(value) => {
          onWarpChange?.(value);
          onUpdateSettings?.({ warp: value });
        }}
        flag={settings.flag}
        agencyName={agencyName}
      />

      <div className="ksc-overlay">
        <header className="hud-panel ksc-top">
          <div className="ksc-brand">
            <span className="ksc-brand-mark" aria-hidden="true">
              KSC
            </span>
            <div className="ksc-brand-text">
              <strong>{agencyName || 'Kerbal Space Center'}</strong>
              <small>
                {settings.mode === 'sandbox'
                  ? 'Sandbox program · Kerbin coastal peninsula'
                  : 'Career program · Kerbin coastal peninsula'}
              </small>
            </div>
          </div>
          <nav className="ksc-nav" aria-label="Facility navigation">
            {navItems.map((item) => (
              <button
                key={item.route}
                type="button"
                className="ksc-nav-btn"
                onClick={() => navigate(item.route)}
              >
                {item.label}
              </button>
            ))}
            <button
              type="button"
              className="ksc-nav-btn ksc-nav-icon"
              onClick={() => navigate('/settings')}
              aria-label="Settings"
            >
              <SettingsIcon size={15} />
            </button>
          </nav>
        </header>

        <section className="hud-panel ksc-program" aria-label="Program status">
          <span className="ksc-panel-title">Program status</span>
          <div className="ksc-metrics">
            <div className="ksc-metric">
              <Coins size={14} />
              <span>Funds</span>
              <strong>{formatFunds(settings.funds)}</strong>
            </div>
            <div className="ksc-metric">
              <FlaskConical size={14} />
              <span>Science</span>
              <strong>{settings.science}</strong>
            </div>
            <div className="ksc-metric">
              <Star size={14} />
              <span>Reputation</span>
              <strong>{settings.reputation}</strong>
            </div>
            <div className="ksc-metric">
              <Rocket size={14} />
              <span>Vessels</span>
              <strong>{crafts.length}</strong>
            </div>
            <div className="ksc-metric">
              <Gauge size={14} />
              <span>Contracts</span>
              <strong>
                {completed}/{MISSIONS.length}
              </strong>
            </div>
          </div>
        </section>

        <aside className="hud-panel ksc-facility" aria-label="Selected facility">
          <div className="ksc-facility-head">
            <span className="ksc-panel-title">{building.short}</span>
            <h2>{building.name}</h2>
          </div>
          <p className="ksc-facility-desc">{building.description}</p>
          <div className="ksc-facility-meta">
            <span>{building.staff || 'Crew on site'}</span>
            <span className="ksc-status">{building.status || 'Operational'}</span>
          </div>
          <button type="button" className="ksc-enter" onClick={() => navigate(building.route)}>
            Enter facility <ArrowRight size={15} />
          </button>
          <div className="ksc-facility-list">
            {BUILDINGS.map((item) => (
              <button
                key={item.id}
                type="button"
                className={`ksc-facility-row ${item.id === selected ? 'active' : ''}`}
                onClick={() => handleSelect(item.id)}
              >
                <span>{item.short}</span>
                <small>{item.name}</small>
              </button>
            ))}
          </div>
        </aside>

        <section className="hud-panel ksc-feed" aria-label="Contracts and flights">
          <div className="ksc-feed-head">
            <span className="ksc-panel-title">Active contracts</span>
            <button type="button" className="ksc-link" onClick={() => navigate('/missions')}>
              All
            </button>
          </div>
          <ul className="ksc-contract-list">
            {activeContracts.length === 0 ? (
              <li className="ksc-empty">Every contract is complete. R&D is waiting on your science.</li>
            ) : (
              activeContracts.map(({ mission, status, progress }) => (
                <li key={mission.id}>
                  <div className="ksc-contract-top">
                    <strong>{mission.title}</strong>
                    <span className={`pill ${status}`}>{status}</span>
                  </div>
                  <div className="ksc-progress">
                    <span style={{ width: `${Math.round((progress || 0) * 100)}%` }} />
                  </div>
                  <div className="ksc-contract-rewards">
                    <span>₡{mission.funds.toLocaleString('en-US')}</span>
                    <span>{mission.science} sci</span>
                    <span>{mission.reputation} rep</span>
                  </div>
                </li>
              ))
            )}
          </ul>

          <div className="ksc-feed-head">
            <span className="ksc-panel-title">Recent flights</span>
            <button type="button" className="ksc-link" onClick={() => navigate('/tracking')}>
              Tracking
            </button>
          </div>
          {recent.length === 0 ? (
            <p className="ksc-empty">No flights logged yet. Build a craft in the VAB and launch it.</p>
          ) : (
            <ul className="ksc-flight-list">
              {recent.map((flight) => (
                <li key={flight.id}>
                  <div>
                    <strong>{flight.craftName}</strong>
                    <small>{new Date(flight.endedAt).toLocaleString()}</small>
                  </div>
                  <div className="ksc-flight-figures">
                    <span>{(flight.maxAltitude / 1000).toFixed(1)} km</span>
                    <span>{Math.round(flight.maxSpeed)} m/s</span>
                    <span className={`pill ${flight.outcome}`}>{flight.outcome}</span>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
