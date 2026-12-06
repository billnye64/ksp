import { useMemo, useRef, useState } from 'react';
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
import { openMods } from '../lib/mods.js';
import { MISSIONS } from '../data/missions.js';
import { STOCK_PLANES } from '../data/stockPlanes.js';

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
  onLaunch,
}) {
  const [selected, setSelected] = useState(selectedId || 'vab');
  const [listOpen, setListOpen] = useState(false);
  const [walkActive, setWalkActive] = useState(false);
  const [inspect, setInspect] = useState(null);
  const [igniteNote, setIgniteNote] = useState('');
  const [runwayOpen, setRunwayOpen] = useState(false);
  const sceneApi = useRef(null);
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

  const savedPlanes = useMemo(() => crafts.filter((craft) => craft.type === 'plane'), [crafts]);

  const launchFromRunway = (craft) => {
    setRunwayOpen(false);
    setIgniteNote('Runway cleared · rolling out on Runway 09');
    window.setTimeout(() => {
      setIgniteNote('');
      onLaunch?.(craft, 'runway');
    }, 450);
  };

  // Entering the Launchpad with a fuelled vessel scatters the ground crew.
  const handleEnter = () => {
    if (building.id === 'runway') {
      setRunwayOpen(true);
      return;
    }
    if (building.id === 'pad') {
      sceneApi.current?.scatterCrew?.();
      setIgniteNote('Pad ignition · ground crew scattering to the perimeter');
      window.setTimeout(() => {
        setIgniteNote('');
        navigate(building.route);
      }, 850);
      return;
    }
    navigate(building.route);
  };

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
        quality={settings.graphicsQuality || 'high'}
        walkMode={walkActive}
        onReady={(api) => {
          sceneApi.current = api;
        }}
        onWalkExit={() => setWalkActive(false)}
        onWalkEnter={() => setWalkActive(true)}
        onInspect={(target) => setInspect(target)}
        onBoard={(target) => {
          setInspect(target);
          setWalkActive(false);
          if (target?.route) navigate(target.route);
        }}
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
              className={`ksc-nav-btn ksc-walk-btn ${walkActive ? 'active' : ''}`}
              onClick={() => {
                setWalkActive((open) => !open);
                setInspect(null);
              }}
            >
              {walkActive ? 'EXIT WALK' : 'WALK AS KERBAL'}
            </button>
            <button
              type="button"
              className="ksc-nav-btn ksc-rover-btn"
              onClick={() => navigate('/rover')}
            >
              DRIVE ROVER
            </button>
            <button
              type="button"
              className="ksc-nav-btn ksc-mods-btn"
              onClick={openMods}
              title="KSP Mod Manager"
            >
              MODS
            </button>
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
          <button type="button" className="ksc-enter" onClick={handleEnter}>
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
        {inspect ? (
          <aside className="hud-panel ksc-inspect" aria-label="Inspection">
            <div className="ksc-select-head">
              <span className="ksc-panel-title">
                {inspect.kind === 'craft' ? 'VESSEL' : inspect.kind === 'kerbal' ? 'CREW' : 'FACILITY'}
              </span>
              <button type="button" className="ksc-link" onClick={() => setInspect(null)}>
                Close
              </button>
            </div>
            <h2>{inspect.name}</h2>
            <p className="ksc-facility-desc">{inspect.detail}</p>
            {inspect.route ? (
              <button type="button" className="ksc-enter" onClick={() => onBoard?.(inspect)}>
                Board <ArrowRight size={15} />
              </button>
            ) : null}
          </aside>
        ) : null}

        {runwayOpen ? (
          <div className="runway-modal-backdrop" role="dialog" aria-label="Runway launch selector">
            <div className="hud-panel runway-modal">
              <header className="runway-modal-head">
                <div>
                  <span className="ksc-panel-title">RUNWAY FACILITY MENU</span>
                  <h2>Runway 09 · Select a Spaceplane</h2>
                  <p className="ksc-facility-desc">
                    Stock craft roll out on the western end of the runway facing east. Press Z or Shift to
                    throttle up, S to pitch up at 60 m/s.
                  </p>
                </div>
                <button type="button" className="ksc-link" onClick={() => setRunwayOpen(false)}>
                  Close
                </button>
              </header>

              <div className="runway-grid">
                {STOCK_PLANES.map((plane) => (
                  <article key={plane.id} className="runway-card">
                    <div className="runway-preview" aria-hidden="true">
                      <span className="runway-preview-glyph">✈</span>
                      <span className="runway-preview-role">{plane.role}</span>
                    </div>
                    <h3>{plane.name}</h3>
                    <p>{plane.blurb}</p>
                    <dl className="runway-stats">
                      <div>
                        <dt>PARTS</dt>
                        <dd>{plane.stats.parts}</dd>
                      </div>
                      <div>
                        <dt>WET MASS</dt>
                        <dd>{plane.stats.wetMass.toFixed(1)} t</dd>
                      </div>
                      <div>
                        <dt>TWR</dt>
                        <dd>{plane.stats.twr.toFixed(2)}</dd>
                      </div>
                      <div>
                        <dt>MAX SPEED</dt>
                        <dd>{plane.maxSpeed}</dd>
                      </div>
                      <div>
                        <dt>MAX ALT</dt>
                        <dd>{plane.maxAlt}</dd>
                      </div>
                    </dl>
                    <button type="button" className="runway-launch" onClick={() => launchFromRunway(plane.craft)}>
                      LAUNCH FROM RUNWAY
                    </button>
                  </article>
                ))}
              </div>

              <div className="runway-saved">
                <span className="ksc-panel-title">YOUR SPH BUILDS</span>
                {savedPlanes.length ? (
                  <div className="runway-saved-list">
                    {savedPlanes.map((craft) => (
                      <button
                        key={craft.id}
                        type="button"
                        className="runway-saved-row"
                        onClick={() => launchFromRunway(craft)}
                      >
                        <span>{craft.name}</span>
                        <small>{craft.parts.length} parts · launch from runway</small>
                      </button>
                    ))}
                  </div>
                ) : (
                  <p className="ksc-facility-desc">
                    No saved spaceplanes yet — build one in the SPH and it appears here.
                  </p>
                )}
              </div>
            </div>
          </div>
        ) : null}

        {igniteNote ? <div className="ksc-ignite-note">{igniteNote}</div> : null}
      </div>
    </div>
  );
}
