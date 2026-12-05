import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Camera,
  ChevronUp,
  Flag,
  Gauge,
  LifeBuoy,
  Plane,
  Rocket,
  RotateCcw,
  Save,
  Zap,
} from 'lucide-react';
import FlightScene from './FlightScene.jsx';
import MapView from './MapView.jsx';
import {
  WARP_STEPS,
  advance,
  createFlight,
  flightSummary,
  nextStage,
  telemetry,
} from '../lib/physics.js';

const format = (value, digits = 0) =>
  Number.isFinite(value) ? value.toLocaleString('en-US', { maximumFractionDigits: digits }) : '0';

const altitudeLabel = (metres) =>
  metres >= 1000 ? `${(metres / 1000).toFixed(metres >= 10000 ? 0 : 2)} km` : `${format(metres)} m`;

export default function Flight({ craft, onComplete, onSaveRecording, navigate }) {
  const initial = useMemo(() => createFlight(craft), [craft]);
  const stateRef = useRef(initial);
  const [state, setState] = useState(initial);
  const [warp, setWarp] = useState(1);
  const [view, setView] = useState('chase');
  const [mapOpen, setMapOpen] = useState(false);
  const [targetId, setTargetId] = useState('mun');
  const [summary, setSummary] = useState(null);
  const [savedRecording, setSavedRecording] = useState(false);
  const reportedRef = useRef(false);
  const samplesRef = useRef([]);
  const lastSampleRef = useRef(0);

  const controls = useRef({
    throttle: craft.type === 'plane' ? 0 : 1,
    pitch: craft.type === 'plane' ? 0 : 90,
    chute: false,
    warp: 1,
    autoPitch: craft.type === 'rocket',
  });

  useEffect(() => {
    controls.current.warp = warp;
  }, [warp]);

  const finish = useCallback(
    (finalState) => {
      if (reportedRef.current) return;
      reportedRef.current = true;
      const result = flightSummary(finalState);
      setSummary(result);
      onComplete(result);
    },
    [onComplete],
  );

  useEffect(() => {
    let raf = 0;
    let last = performance.now();
    let hudClock = 0;

    const tick = (now) => {
      const realDt = Math.min((now - last) / 1000, 0.2);
      last = now;
      const current = stateRef.current;
      const controlsNow = controls.current;

      if (
        controlsNow.autoPitch &&
        current.type === 'rocket' &&
        current.status === 'flying' &&
        current.altitude > 900
      ) {
        const target = Math.max(4, 90 - ((current.altitude - 900) / 46000) * 90);
        controlsNow.pitch = Math.min(controlsNow.pitch, target);
      }

      const next = advance(current, realDt, controlsNow);
      stateRef.current = next;

      if (next.t - lastSampleRef.current > 0.4) {
        lastSampleRef.current = next.t;
        samplesRef.current = [
          ...samplesRef.current,
          {
            t: Number(next.t.toFixed(1)),
            altitude: Math.round(next.altitude),
            speed: Math.round(next.speed),
            verticalSpeed: Math.round(next.verticalSpeed),
            q: Math.round(next.q),
            mass: Number(next.mass.toFixed(2)),
            stageIndex: next.stageIndex,
            throttle: Number(next.throttle.toFixed(2)),
            pitch: Math.round(next.pitch),
          },
        ].slice(-600);
      }

      hudClock += realDt;
      if (hudClock > 0.07) {
        hudClock = 0;
        setState(next);
      }

      if (next.status === 'landed' || next.status === 'crashed') {
        setState(next);
        finish(next);
        return;
      }
      raf = requestAnimationFrame(tick);
    };

    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [finish]);

  const telemetryNow = telemetry(state);

  const handleStage = useCallback(() => {
    stateRef.current = nextStage(stateRef.current);
    setState(stateRef.current);
  }, []);

  const handleThrottle = (value) => {
    controls.current.throttle = value;
    setState((prev) => ({ ...prev, throttle: value }));
  };

  const handlePitch = (value) => {
    controls.current.pitch = value;
    controls.current.autoPitch = false;
    setState((prev) => ({ ...prev, pitch: value }));
  };

  const handleChute = () => {
    controls.current.chute = true;
    setState((prev) => ({ ...prev, chuteDeployed: true }));
  };

  useEffect(() => {
    const onKey = (event) => {
      if (event.target instanceof HTMLInputElement) return;
      if (event.code === 'Space') {
        event.preventDefault();
        handleStage();
      } else if (event.key === 'z' || event.key === 'Z') {
        handleThrottle(Math.min(1, controls.current.throttle + 0.1));
      } else if (event.key === 'x' || event.key === 'X') {
        handleThrottle(Math.max(0, controls.current.throttle - 0.1));
      } else if (event.key === 'q' || event.key === 'Q') {
        handlePitch(Math.min(90, controls.current.pitch + 5));
      } else if (event.key === 'e' || event.key === 'E') {
        handlePitch(Math.max(0, controls.current.pitch - 5));
      } else if (event.key === 'p' || event.key === 'P') {
        handleChute();
      } else if (event.key === 't' || event.key === 'T') {
        setWarp((prev) => WARP_STEPS[(WARP_STEPS.indexOf(prev) + 1) % WARP_STEPS.length]);
      } else if (event.key === 'm' || event.key === 'M') {
        // the simulation keeps running; only the camera view changes
        setMapOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [handleStage]);

  const revert = () => {
    const fresh = createFlight(craft);
    stateRef.current = fresh;
    samplesRef.current = [];
    lastSampleRef.current = 0;
    reportedRef.current = false;
    controls.current = {
      throttle: craft.type === 'plane' ? 0 : 1,
      pitch: craft.type === 'plane' ? 0 : 90,
      chute: false,
      warp,
      autoPitch: craft.type === 'rocket',
    };
    setState(fresh);
    setSummary(null);
    setSavedRecording(false);
  };

  const saveTelemetry = () => {
    if (!summary) return;
    onSaveRecording({
      id: `rec-${summary.id}`,
      name: `${craft.name} · ${new Date(summary.at).toLocaleString('en-US')}`,
      craftName: craft.name,
      type: craft.type,
      summary,
      samples: samplesRef.current,
      at: Date.now(),
    });
    setSavedRecording(true);
  };

  const ended = state.status === 'landed' || state.status === 'crashed';
  const prelaunch = state.status === 'prelaunch';

  return (
    <div className="flight-wrap">
      <div className="flight-main">
        <FlightScene craft={craft} state={state} view={view} />

        <div className="hud hud-left">
          <div className="hud-card">
            <div className="hud-title">
              <span>{craft.name}</span>
              <span className={`status-dot ${state.status}`}>{state.status}</span>
            </div>
            <div className="hud-readouts">
              <div className="readout">
                <p>Altitude</p>
                <strong>{altitudeLabel(state.altitude)}</strong>
              </div>
              <div className="readout">
                <p>Speed</p>
                <strong>
                  {format(state.speed)} <small>m/s</small>
                </strong>
              </div>
              <div className="readout">
                <p>Vertical</p>
                <strong className={state.verticalSpeed < 0 ? 'warn' : ''}>
                  {format(state.verticalSpeed, 1)} <small>m/s</small>
                </strong>
              </div>
              <div className="readout">
                <p>Downrange</p>
                <strong>{altitudeLabel(state.downrange)}</strong>
              </div>
              <div className="readout">
                <p>Mach</p>
                <strong>{state.mach.toFixed(2)}</strong>
              </div>
              <div className="readout">
                <p>Dyn. press</p>
                <strong>
                  {(telemetryNow.q / 1000).toFixed(1)} <small>kPa</small>
                </strong>
              </div>
              <div className="readout">
                <p>G-force</p>
                <strong className={telemetryNow.gForce > 6 ? 'warn' : ''}>
                  {telemetryNow.gForce.toFixed(1)}
                </strong>
              </div>
              <div className="readout">
                <p>Δv left</p>
                <strong className="accent">{format(telemetryNow.remainingDV)}</strong>
              </div>
            </div>
            <div className="fuel-block">
              <div className="fuel-head">
                <span>Stage {Math.min(state.stageIndex + 1, state.stageCount || 1)} fuel</span>
                <span>{Math.round(telemetryNow.stageFuelFraction * 100)}%</span>
              </div>
              <div className="fuel-bar">
                <i style={{ width: `${telemetryNow.stageFuelFraction * 100}%` }} />
              </div>
              <div className="fuel-head">
                <span>Total propellant</span>
                <span>{Math.round(telemetryNow.fuelFraction * 100)}%</span>
              </div>
              <div className="fuel-bar">
                <i style={{ width: `${telemetryNow.fuelFraction * 100}%` }} />
              </div>
            </div>
            <div className="mission-clock">
              <span>T+ {Math.floor(state.t / 60)}:{String(Math.floor(state.t % 60)).padStart(2, '0')}</span>
              <span>Mass {state.mass.toFixed(1)} t</span>
            </div>
          </div>
        </div>

        <div className="hud hud-right">
          <div className="hud-card">
            <div className="hud-title">
              <span>Flight controls</span>
              <Zap size={13} />
            </div>

            <div className="control-row">
              <label htmlFor="throttle">Throttle</label>
              <input
                id="throttle"
                type="range"
                min="0"
                max="1"
                step="0.01"
                value={state.throttle}
                onChange={(e) => handleThrottle(Number(e.target.value))}
              />
              <span className="control-value">{Math.round(state.throttle * 100)}%</span>
            </div>

            <div className="control-row">
              <label htmlFor="pitch">Pitch</label>
              <input
                id="pitch"
                type="range"
                min="0"
                max="90"
                step="1"
                value={Math.round(state.pitch)}
                onChange={(e) => handlePitch(Number(e.target.value))}
              />
              <span className="control-value">{Math.round(state.pitch)}°</span>
            </div>

            <label className="toggle-row">
              <input
                type="checkbox"
                checked={controls.current.autoPitch}
                onChange={(e) => {
                  controls.current.autoPitch = e.target.checked;
                  setState((prev) => ({ ...prev }));
                }}
              />
              Auto gravity turn
            </label>

            <div className="control-buttons">
              <button className="btn accent" onClick={handleStage} disabled={ended}>
                <ChevronUp size={15} /> Stage
              </button>
              <button
                className="btn"
                onClick={handleChute}
                disabled={state.chuteDeployed || ended}
              >
                <Flag size={15} /> {state.chuteDeployed ? 'Chute out' : 'Deploy chute'}
              </button>
            </div>

            <div className="warp-row">
              <span className="field-label">
                <Gauge size={12} /> Time warp
              </span>
              <div className="chip-row">
                {WARP_STEPS.map((step) => (
                  <button
                    key={step}
                    className={`chip ${warp === step ? 'active' : ''}`}
                    onClick={() => setWarp(step)}
                  >
                    {step}×
                  </button>
                ))}
              </div>
            </div>

            <div className="warp-row">
              <span className="field-label">
                <Camera size={12} /> Camera
              </span>
              <div className="chip-row">
                <button
                  className={`chip ${view === 'chase' ? 'active' : ''}`}
                  onClick={() => setView('chase')}
                >
                  Chase
                </button>
                <button
                  className={`chip ${view === 'orbit' ? 'active' : ''}`}
                  onClick={() => setView('orbit')}
                >
                  Orbit
                </button>
                <button
                  className={`chip ${mapOpen ? 'active' : ''}`}
                  onClick={() => setMapOpen((prev) => !prev)}
                >
                  Map (M)
                </button>
              </div>
            </div>

            <div className="hud-actions">
              <button className="btn ghost sm" onClick={() => navigate('/ksc')}>
                <ArrowLeft size={13} /> Space Center
              </button>
              <button className="btn ghost sm" onClick={revert}>
                <RotateCcw size={13} /> Revert
              </button>
            </div>
          </div>

          <div className="hud-card log-card">
            <div className="hud-title">
              <span>Flight log</span>
              <span className="tag">{state.events.length}</span>
            </div>
            <ul className="log-list">
              {[...state.events].reverse().map((event, index) => (
                <li key={`${event.t}-${index}`} className={`log-item ${event.kind}`}>
                  <span className="log-time">T+{Math.round(event.t)}</span>
                  {event.message}
                </li>
              ))}
              {state.events.length === 0 && <li className="empty small">Awaiting ignition…</li>}
            </ul>
          </div>
        </div>

        {prelaunch && (
          <div className="hud-bottom">
            <div className="hint-strip">
              <strong>Ready on the pad.</strong>
              {craft.type === 'plane'
                ? ' Raise the throttle to roll down the runway and pitch up past 68 m/s for rotation.'
                : ' Throttle is up — the vehicle lifts off immediately. Use pitch or auto gravity turn to arc east.'}
            </div>
          </div>
        )}

        <div className="flight-topbar" role="navigation" aria-label="Flight navigation">
          <button type="button" className="flight-topbtn" onClick={() => navigate('/ksc')}>
            <ArrowLeft size={13} /> Space Center
          </button>
          <button
            type="button"
            className="flight-topbtn"
            onClick={() => navigate(craft.type === 'plane' ? '/sph' : '/vab')}
          >
            <Plane size={13} /> Revert to {craft.type === 'plane' ? 'SPH' : 'VAB'}
          </button>
          <button type="button" className="flight-topbtn" onClick={revert}>
            <Rocket size={13} /> Revert to Launch
          </button>
          <button
            type="button"
            className="flight-topbtn"
            onClick={() => navigate('/ksc')}
            disabled={!ended}
            title={ended ? 'Recover the crew and vessel' : 'Available once the vessel has landed or been lost'}
          >
            <LifeBuoy size={13} /> Recover Vessel
          </button>
        </div>

        <div className="pitch-dial" aria-hidden="true">
          <div className="dial-ring" />
          <div className="dial-needle" style={{ transform: `rotate(${90 - state.pitch}deg)` }} />
          <span>{Math.round(state.pitch)}°</span>
        </div>
      </div>

      {summary && (
        <div className="modal">
          <div className="modal-card summary-card">
            <span className="eyebrow">{summary.outcome === 'crashed' ? 'Vehicle lost' : 'Flight complete'}</span>
            <h2>{craft.name}</h2>
            <div className="summary-grid">
              <div>
                <p>Max altitude</p>
                <strong>{altitudeLabel(summary.maxAltitude)}</strong>
              </div>
              <div>
                <p>Max speed</p>
                <strong>{format(summary.maxSpeed)} m/s</strong>
              </div>
              <div>
                <p>Downrange</p>
                <strong>{altitudeLabel(summary.downrange)}</strong>
              </div>
              <div>
                <p>Duration</p>
                <strong>
                  {Math.floor(summary.duration / 60)}:{String(summary.duration % 60).padStart(2, '0')}
                </strong>
              </div>
              <div>
                <p>Stages flown</p>
                <strong>{summary.stages}</strong>
              </div>
              <div>
                <p>Orbit</p>
                <strong className={summary.reachedOrbit ? 'accent' : ''}>
                  {summary.reachedOrbit ? 'Achieved' : 'Not reached'}
                </strong>
              </div>
            </div>
            <p className="sub">
              {summary.outcome === 'crashed'
                ? 'The vehicle was destroyed on impact. Revert or design a gentler descent with parachutes.'
                : 'Crew and telemetry recovered. Contract progress has been saved to this browser.'}
            </p>
            <div className="modal-actions">
              <button className="btn ghost" onClick={saveTelemetry} disabled={savedRecording}>
                <Save size={14} /> {savedRecording ? 'Telemetry saved' : 'Save telemetry'}
              </button>
              <button className="btn" onClick={revert}>
                <RotateCcw size={14} /> Fly again
              </button>
              <button className="btn accent" onClick={() => navigate('/ksc')}>
                Back to KSC
              </button>
            </div>
          </div>
        </div>
      )}

      {mapOpen && (
        <MapView
          state={state}
          targetId={targetId}
          onTarget={setTargetId}
          onBack={() => setMapOpen(false)}
        />
      )}
    </div>
  );
}
