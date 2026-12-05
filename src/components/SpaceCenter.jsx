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
import { MISSIONS } from '../data/missions.js';

const formatFunds = (value) => `₡${Math.round(value).toLocaleString('en-US')}`;

const MODE_LABEL = {
  sandbox: 'Sandbox',
  science: 'Science',
  career: 'Career',
};

export default function SpaceCenter({
  settings,
  crafts,
  agencyName,
  onSelectBuilding,
  selectedId,
  warp,
  onWarpChange,
  navigate,
  onUpdateSettings,
}) {
  const [selected, setSelected] = useState(selectedId || 'vab');
  const [listOpen, setListOpen] = useState(false);
  const building = BUILDINGS.find((b) => b.id === selected) || BUILDINGS[0];

  const completed = settings.completedMissions.length;
  const activeContracts = useMemo(
    () => MISSIONS.filter((mission) => !settings.completedMissions.includes(mission.id)).length,
    [settings.completedMissions],
  );

  const handleSelect = (id) => {
    setSelected(id);
    setListOpen(false);
    onSelectBuilding?.(id);
  };

  const navItems = NAV_ITEMS.filter((item) => item.route !== '/ksc');

  return (
    <div className="ksc-shell ksc-shell-full">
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
        {/* slim top bar */}
        <header className="hud-panel ksc-bar">
          <div className="ksc-brand">
            <span className="ksc-brand-mark" aria-hidden="true">
              KSC
            </span>
            <div className="ksc-brand-text">
              <strong>{agencyName || 'Kerbal Space Center'}</strong>
              <small>{MODE_LABEL[settings.mode] || 'Career'} · Kerbin coastal peninsula</small>
            </div>
          </div>

          <div className="ksc-chips" aria-label="Program status">
            <span className="ksc-chip">
              <Coins size={13} /> {formatFunds(settings.funds)}
            </span>
            <span className="ksc-chip">
              <FlaskConical size={13} /> {settings.science}
            </span>
            <span className="ksc-chip">
              <Star size={13} /> {settings.reputation}
            </span>
            <span className="ksc-chip">
              <Rocket size={13} /> {crafts.length}
            </span>
            <span className="ksc-chip">
              <Gauge size={13} /> {completed}/{MISSIONS.length}
            </span>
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

        {/* compact selected-facility card (not a dashboard grid) */}
        <aside className="hud-panel ksc-select" aria-label="Selected facility">
          <div className="ksc-select-head">
            <span className="ksc-panel-title">{building.short}</span>
            <button
              type="button"
              className="ksc-link"
              onClick={() => setListOpen((open) => !open)}
              aria-expanded={listOpen}
            >
              {listOpen ? 'Hide list' : `All ${BUILDINGS.length}`}
            </button>
          </div>
          <h2>{building.name}</h2>
          <p className="ksc-facility-desc">{building.description}</p>
          <div className="ksc-select-meta">
            <span>{building.staff || 'Crew on site'}</span>
            <span className="ksc-status">{building.status || 'Operational'}</span>
            <span className="ksc-contracts-chip">{activeContracts} open contracts</span>
          </div>
          <button type="button" className="ksc-enter" onClick={() => navigate(building.route)}>
            Enter facility <ArrowRight size={15} />
          </button>

          {listOpen ? (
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
          ) : null}
        </aside>
      </div>
    </div>
  );
}
