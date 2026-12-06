import { Cpu, Gauge, Navigation, Rocket, Target, X } from 'lucide-react';
import {
  MJ_TABS,
  SMARTASS_MODES,
  engageAscent,
  engageLanding,
  engageSmartass,
  disengage,
  planManeuver,
} from '../lib/mechjeb.js';

const num = (value) => (Number.isFinite(value) ? value : 0);

/**
 * MechJeb 2 autopilot drawer for the Flight HUD.
 *
 * Purely a controller: every button edits the `mj` model which Flight.jsx feeds
 * to `mechjebStep()` each frame. Nothing here simulates flight.
 */
export default function MechJebPanel({ mj, setMj, telemetry, onClose }) {
  const patch = (next) => setMj({ ...next, open: true });

  const setAscent = (key, value) =>
    patch({ ...mj, ascent: { ...mj.ascent, [key]: value } });

  const plan = (kind) => {
    const node = planManeuver(kind, telemetry || {}, {
      targetApoapsis: mj.ascent.targetApoapsis,
      inclination: mj.ascent.targetInclination || 15,
    });
    if (!node) return;
    patch({ ...mj, tab: 'maneuver', maneuver: { node, executing: false, burned: 0, message: `${node.label} — ${node.deltaV} m/s.` } });
  };

  const statusLine =
    mj.tab === 'ascent'
      ? mj.ascent.message
      : mj.tab === 'smartass'
        ? mj.smartass.message
        : mj.tab === 'maneuver'
          ? mj.maneuver.message
          : mj.landing.message;

  return (
    <aside className="mj-panel" aria-label="MechJeb 2 autopilot">
      <header className="mj-head">
        <span className="mj-title">
          <Cpu size={14} /> MECHJEB 2
        </span>
        <span className="mj-phase">{mj.status || 'IDLE'}</span>
        <button type="button" className="mj-close" onClick={onClose} aria-label="Close MechJeb">
          <X size={13} />
        </button>
      </header>

      <div className="mj-tabs">
        {MJ_TABS.map((tab) => (
          <button
            key={tab.id}
            type="button"
            className={`mj-tab ${mj.tab === tab.id ? 'active' : ''}`}
            onClick={() => patch({ ...mj, tab: tab.id })}
          >
            {tab.label.replace(' Guidance', '').replace(' Planner', '')}
          </button>
        ))}
      </div>

      {mj.tab === 'ascent' && (
        <div className="mj-body">
          <label className="mj-field">
            <span>Target apoapsis (km)</span>
            <input
              type="number"
              min="20"
              max="2000"
              value={Math.round(mj.ascent.targetApoapsis / 1000)}
              onChange={(event) => setAscent('targetApoapsis', num(Number(event.target.value)) * 1000)}
            />
          </label>
          <label className="mj-field">
            <span>Target inclination (°)</span>
            <input
              type="number"
              min="0"
              max="180"
              value={mj.ascent.targetInclination}
              onChange={(event) => setAscent('targetInclination', num(Number(event.target.value)))}
            />
          </label>
          <label className="mj-field">
            <span>Turn start altitude (m)</span>
            <input
              type="number"
              min="500"
              max="12000"
              step="100"
              value={mj.ascent.turnStart}
              onChange={(event) => setAscent('turnStart', num(Number(event.target.value)))}
            />
          </label>
          <button
            type="button"
            className="mj-engage"
            onClick={() => setMj({ ...engageAscent(mj), open: true })}
          >
            <Rocket size={13} /> ENGAGE AUTOPILOT
          </button>
        </div>
      )}

      {mj.tab === 'smartass' && (
        <div className="mj-body">
          <div className="mj-grid">
            {SMARTASS_MODES.map((mode) => (
              <button
                key={mode.id}
                type="button"
                className={`mj-mode ${mj.smartass.mode === mode.id ? 'active' : ''}`}
                onClick={() => setMj({ ...engageSmartass(mj, mode.id), open: true })}
              >
                {mode.label}
              </button>
            ))}
          </div>
          <button
            type="button"
            className="mj-ghost"
            onClick={() => patch({ ...mj, smartass: { mode: null, message: 'Off' } })}
          >
            RELEASE ATTITUDE HOLD
          </button>
        </div>
      )}

      {mj.tab === 'maneuver' && (
        <div className="mj-body">
          <div className="mj-row">
            <button type="button" className="mj-mode" onClick={() => plan('hohmann')}>
              HOHMANN
            </button>
            <button type="button" className="mj-mode" onClick={() => plan('circularize')}>
              CIRCULARIZE
            </button>
            <button type="button" className="mj-mode" onClick={() => plan('planechange')}>
              PLANE CHANGE
            </button>
          </div>
          {mj.maneuver.node ? (
            <div className="mj-node">
              <div>
                <span>NODE</span>
                <strong>{mj.maneuver.node.label}</strong>
              </div>
              <div>
                <span>ΔV</span>
                <strong>{Math.max(0, Math.round((mj.maneuver.node.deltaV || 0) - (mj.maneuver.burned || 0)))} m/s</strong>
              </div>
            </div>
          ) : (
            <p className="mj-hint">No node planned. Pick a transfer type above.</p>
          )}
          <button
            type="button"
            className="mj-engage"
            disabled={!mj.maneuver.node}
            onClick={() =>
              patch({ ...mj, maneuver: { ...mj.maneuver, executing: true, burned: 0, message: 'Executing node.' } })
            }
          >
            <Navigation size={13} /> EXECUTE NEXT NODE
          </button>
        </div>
      )}

      {mj.tab === 'landing' && (
        <div className="mj-body">
          <p className="mj-hint">
            De-orbit burn, retrograde braking, then a powered suicide burn with parachute backup.
          </p>
          <div className="mj-node">
            <div>
              <span>ALTITUDE</span>
              <strong>{(num(telemetry?.altitude) / 1000).toFixed(1)} km</strong>
            </div>
            <div>
              <span>V/S</span>
              <strong>{Math.round(num(telemetry?.verticalSpeed))} m/s</strong>
            </div>
          </div>
          <button
            type="button"
            className="mj-engage"
            onClick={() => setMj({ ...engageLanding(mj), open: true })}
          >
            <Target size={13} /> ENGAGE LANDING AUTOPILOT
          </button>
        </div>
      )}

      <footer className="mj-foot">
        <span className="mj-status">
          <Gauge size={12} /> {statusLine}
        </span>
        <button type="button" className="mj-ghost" onClick={() => setMj({ ...disengage(mj), open: true })}>
          DISENGAGE ALL
        </button>
      </footer>
    </aside>
  );
}
