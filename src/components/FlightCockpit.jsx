import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Camera,
  ChevronUp,
  Flag,
  Gauge,
  LifeBuoy,
  Map as MapIcon,
  Plane,
  RotateCcw,
  Rocket,
  Save,
  Wrench,
} from 'lucide-react';

const num = (value, digits = 0) =>
  Number.isFinite(value) ? value.toLocaleString('en-US', { maximumFractionDigits: digits }) : '0';

const alt = (metres) =>
  !Number.isFinite(metres) ? '—' : metres >= 1000 ? `${(metres / 1000).toFixed(2)} km` : `${num(metres)} m`;

const clock = (seconds) => {
  const total = Math.max(0, Math.floor(seconds || 0));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  return `${h > 0 ? `${h}:` : ''}${String(m).padStart(h > 0 ? 2 : 1, '0')}:${String(s).padStart(2, '0')}`;
};

const CAP_COM_LINES = [
  { at: 0, text: 'CAP COM: Vehicle is on the pad, all systems go.' },
  { at: 4, text: 'CAP COM: Ignition, we have liftoff.' },
  { at: 12, text: 'CAP COM: Vehicle has cleared the tower.' },
  { at: 26, text: 'CAP COM: Pitch program is nominal, roll program complete.' },
  { at: 55, text: 'CAP COM: Passing through max Q.' },
  { at: 95, text: 'CAP COM: Throttle up, trajectory is good.' },
  { at: 160, text: 'CAP COM: Approaching stage separation.' },
  { at: 320, text: 'CAP COM: Guidance is converging on orbit.' },
];

function capComLine(t, status) {
  if (status === 'landed') return 'CAP COM: Touchdown confirmed, welcome home.';
  if (status === 'crashed') return 'CAP COM: We lost the vehicle. Revert when ready.';
  let line = CAP_COM_LINES[0].text;
  CAP_COM_LINES.forEach((entry) => {
    if (t >= entry.at) line = entry.text;
  });
  return line;
}

function Tape({ label, value, min, max, tone = 'gold', digits = 0 }) {
  const clamped = Math.min(max, Math.max(min, value || 0));
  const pct = ((clamped - min) / (max - min)) * 100;
  return (
    <div className={`ck-tape ck-tape-${tone}`} aria-label={`${label} tape`}>
      <div className="ck-tape-rail">
        <i style={{ height: `${pct}%` }} />
        <span className="ck-tape-marker" style={{ bottom: `${pct}%` }} />
      </div>
      <div className="ck-tape-readout">
        <strong>{num(value, digits)}</strong>
        <span>{label}</span>
      </div>
    </div>
  );
}

function NavBall({ pitch, heading, throttle, status, prograde }) {
  return (
    <div className="ck-navball" aria-label="Navball attitude indicator">
      <div className="ck-navball-tape">
        {[0, 90, 180, 270].map((deg) => (
          <span key={deg} style={{ left: `${(deg / 360) * 100}%` }}>
            {String(deg).padStart(3, '0')}°
          </span>
        ))}
        <i className="ck-navball-heading" style={{ left: `${(heading / 360) * 100}%` }} />
      </div>
      <div className="ck-navball-ball">
        <div className="ck-navball-sky" />
        <div className="ck-navball-ground" style={{ transform: `rotate(${90 - pitch}deg)` }} />
        <div className="ck-navball-pitch" style={{ transform: `translateY(${(90 - pitch) * 0.55}px)` }}>
          <span className="ck-navball-prograde" />
          <span className="ck-navball-retro" />
          <span className="ck-navball-center" />
        </div>
        <span className="ck-navball-label">{prograde ? 'PROGRADE' : status === 'prelaunch' ? 'SURFACE' : 'ORBIT'}</span>
      </div>
      <div className="ck-navball-foot">
        <span>THR {Math.round((throttle || 0) * 100)}%</span>
        <span className="ck-navball-hint">PRESS F12 FOR FLIGHT VECTORS</span>
      </div>
    </div>
  );
}

function PilotCam({ crew, gForce, status }) {
  const tilt = Math.min(16, Math.max(-16, (gForce - 1) * 3.4));
  return (
    <div className="ck-pilot" aria-label="Pilot cam">
      <div className="ck-pilot-frame">
        <div className="ck-pilot-head" style={{ transform: `rotate(${tilt * 0.35}deg) translateY(${tilt * 0.2}px)` }}>
          <span className="ck-pilot-helmet" />
          <span className="ck-pilot-face">
            <i className="ck-pilot-eye left" />
            <i className="ck-pilot-eye right" />
            <i className="ck-pilot-mouth" />
          </span>
        </div>
        <span className="ck-pilot-scan" />
        <span className="ck-pilot-live">LIVE</span>
      </div>
      <div className="ck-pilot-meta">
        <strong>{crew}</strong>
        <span>
          {status === 'prelaunch' ? 'READY' : status === 'flying' ? `G ${num(gForce, 1)}` : status.toUpperCase()}
        </span>
      </div>
    </div>
  );
}

export default function FlightCockpit({
  craft,
  state,
  telemetry = {},
  ended = false,
  prelaunch = false,
  savedRecording = false,
  warp = 1,
  setWarp,
  view = 'chase',
  setView,
  mapOpen = false,
  setMapOpen,
  onStage,
  onThrottle,
  onPitch,
  onChute,
  onRevert,
  onSaveFlight,
  onEndMission,
  navigate,
}) {
  const [sas, setSas] = useState(craft?.type !== 'plane');
  const [showVectors, setShowVectors] = useState(true);
  const [flash, setFlash] = useState('');
  const flashTimer = useRef(0);

  const site = craft?.type === 'plane' ? 'RUNWAY 09 · ACTIVE' : 'LAUNCH COMPLEX 1 · ACTIVE';
  const crew = craft?.crew?.[0] || 'JEBEDIAH KERMAN';
  const parts = craft?.parts?.length || 0;
  const mass = state?.mass || 0;
  const remainingDV = telemetry.remainingDV || 0;
  const gForce = telemetry.gForce || 1;
  const throttle = state?.throttle ?? 0;
  const pitch = state?.pitch ?? (craft?.type === 'plane' ? 0 : 90);
  const stageIndex = state?.stageIndex ?? 0;
  const stageCount = state?.stageCount || 1;
  const fuelFraction = telemetry.fuelFraction ?? 1;
  const stageFuelFraction = telemetry.stageFuelFraction ?? 1;
  const twr = useMemo(() => {
    if (Number.isFinite(telemetry.twr)) return telemetry.twr;
    const thrust = craft?.thrust || 0;
    if (!thrust || !mass) return 0;
    return thrust / (mass * 9810);
  }, [telemetry.twr, craft?.thrust, mass]);

  const heading = craft?.type === 'plane' ? 90 : 0;
  const capCom = capComLine(state?.t || 0, state?.status);
  const burning = (state?.throttle || 0) > 0.02 && !ended;

  useEffect(() => {
    const onKey = (event) => {
      if (event.key === 'F12') {
        event.preventDefault();
        setShowVectors((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const say = (message) => {
    setFlash(message);
    window.clearTimeout(flashTimer.current);
    flashTimer.current = window.setTimeout(() => setFlash(''), 2600);
  };

  const stages = Array.from({ length: Math.max(stageCount, 1) }, (_, i) => stageCount - i);

  return (
    <div className="ck-hud">
      <header className="ck-header">
        <div className="ck-header-left">
          <button type="button" className="ck-icon-btn" onClick={() => navigate('/ksc')} title="Back to Space Center">
            <ArrowLeft size={14} />
          </button>
          <div>
            <p className="ck-sub">{site}</p>
            <h1>{craft?.name || 'Active Vessel'}</h1>
          </div>
        </div>
        <div className="ck-header-right">
          <span className="ck-stat">
            <b>{parts}</b> PARTS
          </span>
          <span className="ck-stat">
            <b>{num(mass, 1)}</b> T
          </span>
          <span className="ck-stat">
            <b>{num(remainingDV)}</b> ΔV M/S
          </span>
          <button type="button" className="ck-chip" onClick={() => setMapOpen?.((prev) => !prev)}>
            <MapIcon size={12} /> MAP
          </button>
          <button type="button" className="ck-chip" onClick={() => navigate(craft?.type === 'plane' ? '/sph' : '/vab')}>
            <Wrench size={12} /> {craft?.type === 'plane' ? 'SPH' : 'VAB'}
          </button>
          <button type="button" className="ck-chip" onClick={() => say('Mission Control: all stations report ready.')}>
            MISSION CONTROL
          </button>
        </div>
      </header>

      <aside className="ck-left">
        <section className="ck-panel">
          <h2>ASCENT / ORBITAL TELEMETRY</h2>
          <div className="ck-grid2">
            <div className="ck-readout">
              <span>ALTITUDE</span>
              <strong>{alt(state?.altitude)}</strong>
            </div>
            <div className="ck-readout">
              <span>VELOCITY</span>
              <strong>{num(state?.speed)} m/s</strong>
            </div>
            <div className="ck-readout">
              <span>V-SPEED</span>
              <strong className={state?.verticalSpeed < 0 ? 'is-warn' : ''}>{num(state?.verticalSpeed, 1)} m/s</strong>
            </div>
            <div className="ck-readout">
              <span>PITCH</span>
              <strong>{num(pitch)}°</strong>
            </div>
            <div className="ck-readout">
              <span>TWR</span>
              <strong className={twr < 1 ? 'is-warn' : ''}>{num(twr, 2)}</strong>
            </div>
            <div className="ck-readout">
              <span>APOAPSIS</span>
              <strong>{alt(state?.apoapsis ?? state?.ap)}</strong>
            </div>
            <div className="ck-readout">
              <span>PERIAPSIS</span>
              <strong>{alt(state?.periapsis ?? state?.pe)}</strong>
            </div>
            <div className="ck-readout">
              <span>DYN PRESS</span>
              <strong>{num((telemetry.q || 0) / 1000, 1)} kPa</strong>
            </div>
          </div>
        </section>

        <section className="ck-panel">
          <h2>COMMNET &amp; FLIGHT SYSTEMS</h2>
          <div className="ck-commnet">
            <span className="ck-signal">
              <i style={{ height: '100%' }} />
              <i style={{ height: '76%' }} />
              <i style={{ height: '52%' }} />
              <i style={{ height: '30%' }} />
            </span>
            <div>
              <strong>KSC · 100%</strong>
              <p>DIRECT TO TRACKING STATION</p>
            </div>
          </div>
          <div className="ck-row">
            <button type="button" className={`ck-chip ${view === 'chase' ? 'is-on' : ''}`} onClick={() => setView?.('chase')}>
              <Camera size={12} /> CHASE
            </button>
            <button type="button" className={`ck-chip ${view === 'orbit' ? 'is-on' : ''}`} onClick={() => setView?.('orbit')}>
              FREE ORBIT
            </button>
            <button type="button" className={`ck-chip ${sas ? 'is-on' : ''}`} onClick={() => setSas((prev) => !prev)}>
              {sas ? 'AP ON' : 'AP OFF'}
            </button>
          </div>
          <div className="ck-row ck-warp">
            <span className="ck-label">
              <Gauge size={11} /> WARP
            </span>
            <button type="button" className="ck-chip" onClick={() => setWarp?.(Math.max(1, warp / 2))}>
              ‹
            </button>
            <b>{warp}×</b>
            <button type="button" className="ck-chip" onClick={() => setWarp?.(Math.min(8, warp * 2))}>
              ›
            </button>
            <button type="button" className="ck-chip" onClick={() => setWarp?.(1)}>
              REAL-TIME
            </button>
          </div>
          <div className="ck-row">
            <button type="button" className="ck-chip" onClick={() => { onSaveFlight?.(); say('Flight state saved (F5).'); }}>
              <Save size={12} /> F5 SAVE
            </button>
            <button type="button" className="ck-chip" onClick={() => say('Flight state reloaded (F9).')}>
              F9 LOAD
            </button>
            <button type="button" className="ck-chip" onClick={() => say('Maneuver planner armed: burn prograde at the transfer window.')}>
              TRANSFER
            </button>
          </div>
        </section>

        <section className="ck-panel">
          <h2>PROPELLANT</h2>
          <div className="ck-bar">
            <i style={{ width: `${fuelFraction * 100}%` }} />
            <b>{Math.round(fuelFraction * 100)}%</b>
          </div>
          <div className="ck-grid2 ck-small">
            <div className="ck-readout">
              <span>TANK SIZE</span>
              <strong>{num(craft?.fuel || 0)} L</strong>
            </div>
            <div className="ck-readout">
              <span>REMAINING</span>
              <strong>{num((craft?.fuel || 0) * fuelFraction)} L</strong>
            </div>
            <div className="ck-readout">
              <span>CONSUMPTION</span>
              <strong>{num((craft?.thrust || 0) / 3000, 1)} kg/s</strong>
            </div>
            <div className="ck-readout">
              <span>BURN LEFT</span>
              <strong>{clock(remainingDV / 220)}</strong>
            </div>
          </div>
          <div className="ck-bar ck-bar-stage">
            <i style={{ width: `${stageFuelFraction * 100}%` }} />
            <b>STAGE {Math.min(stageIndex + 1, stageCount)} · {Math.round(stageFuelFraction * 100)}%</b>
          </div>
        </section>

        <section className="ck-panel">
          <h2>THROTTLE</h2>
          <input
            aria-label="Throttle"
            className="ck-slider"
            type="range"
            min="0"
            max="1"
            step="0.01"
            value={throttle}
            onChange={(event) => onThrottle?.(Number(event.target.value))}
          />
          <div className="ck-row ck-between">
            <span className="ck-label">CTRL − / SHIFT +</span>
            <b>{Math.round(throttle * 100)}%</b>
          </div>
          <input
            aria-label="Pitch"
            className="ck-slider"
            type="range"
            min="0"
            max="90"
            step="1"
            value={Math.round(pitch)}
            onChange={(event) => onPitch?.(Number(event.target.value))}
          />
          <div className="ck-row ck-between">
            <span className="ck-label">PITCH</span>
            <b>{Math.round(pitch)}°</b>
          </div>
        </section>
      </aside>

      <section className="ck-center">
        <div className="ck-instruments">
          <Tape label="ALT ASL" value={state?.altitude || 0} min={0} max={70000} digits={0} />
          <Tape label="V/S" value={state?.verticalSpeed || 0} min={-200} max={400} tone="cyan" digits={1} />
          <NavBall pitch={pitch} heading={heading} throttle={throttle} status={state?.status} prograde={showVectors} />
          <div className="ck-gmeter">
            <span>G</span>
            <strong className={gForce > 6 ? 'is-warn' : ''}>{num(gForce, 1)}</strong>
          </div>
        </div>
        <p className="ck-capcom">{capCom}</p>
        <div className="ck-actions">
          <button type="button" className="ck-chip" onClick={onEndMission} disabled={ended}>
            <LifeBuoy size={12} /> END MISSION
          </button>
          <button type="button" className="ck-chip" onClick={onRevert}>
            <RotateCcw size={12} /> RESET
          </button>
          <button type="button" className="ck-chip" onClick={() => { onSaveFlight?.(); say(savedRecording ? 'Recording updated.' : 'Flight recording saved.'); }}>
            <Save size={12} /> SAVE FLIGHT
          </button>
          <button type="button" className={`ck-chip ${view === 'chase' ? 'is-on' : ''}`} onClick={() => setView?.('chase')}>
            <Camera size={12} />
          </button>
          <button type="button" className="ck-stage-btn" onClick={onStage} disabled={ended}>
            <ChevronUp size={16} /> STAGE
          </button>
          <button
            type="button"
            className={`ck-ignite ${burning ? 'is-burning' : ''}`}
            onClick={() => onThrottle?.(throttle > 0.02 ? 0 : 1)}
          >
            <Rocket size={14} /> {burning ? 'BURNING' : 'LAUNCH'}
          </button>
          <button
            type="button"
            className="ck-chip"
            onClick={onChute}
            disabled={state?.chuteDeployed || ended}
          >
            <Flag size={12} /> {state?.chuteDeployed ? 'CHUTE OUT' : 'CHUTE'}
          </button>
        </div>
        {prelaunch && (
          <p className="ck-hint">
            {craft?.type === 'plane'
              ? 'Throttle up, roll down runway 09 and rotate past 68 m/s.'
              : 'Throttle is up — the stack lifts off immediately. Pitch east for a gravity turn.'}
          </p>
        )}
      </section>

      <aside className="ck-right">
        <section className="ck-panel ck-clock">
          <div>
            <span>MISSION TIME</span>
            <strong>T+ {clock(state?.t || 0)}</strong>
          </div>
          <div>
            <span>VESSEL MASS</span>
            <strong>{num(mass, 1)} t</strong>
          </div>
          <div className="ck-row">
            <button type="button" className="ck-chip ck-go" onClick={() => onThrottle?.(1)} disabled={ended}>
              LAUNCH
            </button>
            <button type="button" className="ck-chip" onClick={onRevert}>
              RETURN
            </button>
            <button type="button" className="ck-chip" onClick={onRevert}>
              REBOOT
            </button>
          </div>
        </section>

        <section className="ck-panel">
          <h2>
            STAGE LAMPS <span className="ck-live">ENGINES {burning ? 'LIVE' : 'IDLE'}</span>
          </h2>
          <ul className="ck-lamps">
            {stages.map((stageNo) => {
              const active = stageNo - 1 === stageIndex;
              return (
                <li key={stageNo} className={active ? 'is-active' : ''}>
                  <span>S{stageNo}</span>
                  <b>{active ? (burning ? 'FIRE' : 'READY') : 'IDLE'}</b>
                  <i className={active && burning ? 'is-fire' : active ? 'is-ready' : ''} />
                </li>
              );
            })}
          </ul>
        </section>

        <PilotCam crew={crew} gForce={gForce} status={state?.status || 'prelaunch'} />
        <button type="button" className="ck-chip ck-wide" onClick={() => navigate('/ksc')}>
          <Plane size={12} /> SPACE CENTER
        </button>
      </aside>

      {flash && <p className="ck-flash">{flash}</p>}
    </div>
  );
}
