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
import MechJebPanel from './MechJebPanel.jsx';
import * as chatterer from '../lib/chatterer.js';
import * as partData from '../data/parts.js';
import { isModEnabled, reentryDifficulty } from '../lib/mods.js';
import { createMechjeb, mechjebStep } from '../lib/mechjeb.js';
import { createThermal, stepThermal } from '../lib/reentry.js';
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

/** Kerbin exponential atmosphere, used by the Deadly Reentry thermal model. */
const densityAt = (altitude) => (altitude > 70000 ? 0 : 1.225 * Math.exp(-Math.max(0, altitude) / 5600));

const getPart = (id) =>
  partData.PART_MAP?.[id] || partData.PARTS?.find((entry) => entry.id === id) || null;

function ThermalHud({ thermal }) {
  const ablator = thermal.ablatorMax > 0 ? Math.round((thermal.ablator / thermal.ablatorMax) * 100) : null;
  const heat = Math.min(100, Math.round((thermal.skinTemp / Math.max(1, thermal.maxTemp)) * 100));
  return (
    <div className="thermal-hud" aria-label="Deadly Reentry thermal telemetry">
      <div className="th-head">
        <span>DEADLY REENTRY</span>
        <strong>{Math.round(thermal.skinTemp)} K</strong>
      </div>
      <div className="th-bar">
        <span style={{ width: `${heat}%` }} className={heat > 85 ? 'hot' : ''} />
      </div>
      <div className="th-row">
        <span>LIMIT {thermal.maxTemp} K</span>
        <span>{thermal.hasHeatShield ? 'SHIELD' : 'NO SHIELD'}</span>
      </div>
      {ablator !== null && (
        <div className="th-row">
          <span>ABLATOR {ablator}%</span>
          <span className="th-char" style={{ width: `${Math.max(4, 100 - ablator)}%` }} />
        </div>
      )}
      <div className="th-row">
        <span>PLASMA {Math.round(thermal.plasma * 100)}%</span>
        <span>PEAK {thermal.peakG.toFixed(1)} G</span>
      </div>
    </div>
  );
}

import FlightCockpit from './FlightCockpit.jsx';

export default function Flight({ craft, onComplete, onSaveRecording, navigate }) {
  const initial = useMemo(() => createFlight(craft), [craft]);
  const stateRef = useRef(initial);
  const [state, setState] = useState(initial);
  const [warp, setWarp] = useState(1);
  const [view, setView] = useState('chase');
  const [mapOpen, setMapOpen] = useState(false);
  const [eva, setEva] = useState(false);
  const [targetId, setTargetId] = useState('mun');
  const [summary, setSummary] = useState(null);
  const [savedRecording, setSavedRecording] = useState(false);
  const [iva, setIva] = useState(false);
  const modsOn = useMemo(
    () => ({
      mechjeb: isModEnabled('mechjeb'),
      reentry: isModEnabled('reentry'),
      chatterer: isModEnabled('chatterer'),
      freeiva: isModEnabled('freeiva'),
      dpai: isModEnabled('dpai'),
      trajectories: isModEnabled('trajectories'),
    }),
    [],
  );
  const [mj, setMj] = useState(() => createMechjeb());
  const mjRef = useRef(mj);
  useEffect(() => {
    mjRef.current = mj;
  }, [mj]);
  const thermalRef = useRef(createThermal(craft?.parts, getPart));
  const [thermal, setThermal] = useState(thermalRef.current);
  const chatterRef = useRef(false);
  // Held flight-control keys: W/S pitch, A/D yaw, Q/E roll.
  const steerKeys = useRef({});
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

      let base = current;
      const held = steerKeys.current;
      const steerPitch = (held.KeyW ? 1 : 0) - (held.KeyS ? 1 : 0);
      const steerYaw = (held.KeyD ? 1 : 0) - (held.KeyA ? 1 : 0);
      const steerRoll = (held.KeyE ? 1 : 0) - (held.KeyQ ? 1 : 0);
      if (steerPitch || steerYaw || steerRoll) {
        // Any manual steering input drops the autopilot attitude hold.
        controlsNow.autoPitch = false;
      }
      controlsNow.steer = { pitch: steerPitch, yaw: steerYaw, roll: steerRoll };
      if (modsOn.mechjeb && mjRef.current.open) {
        const out = mechjebStep(base, mjRef.current, realDt);
        if (out) {
          if (out.stage) {
            base = nextStage(base);
            stateRef.current = base;
          }
          if (Number.isFinite(out.throttle)) controlsNow.throttle = out.throttle;
          if (Number.isFinite(out.pitch)) {
            controlsNow.pitch = Math.max(0, Math.min(180, out.pitch));
            controlsNow.autoPitch = false;
          }
          if (out.chute) controlsNow.chute = true;
          if (Number.isFinite(out.burned)) mjRef.current.maneuver.burned = out.burned;
          mjRef.current.status = out.status;
        }
      }

      const next = advance(base, realDt, controlsNow);
      stateRef.current = next;

      if (modsOn.reentry) {
        const updated = stepThermal(
          thermalRef.current,
          {
            altitude: next.altitude,
            speed: next.speed,
            density: densityAt(next.altitude),
            gForce: Number.isFinite(next.gForce) ? next.gForce : 1,
          },
          realDt,
          reentryDifficulty(),
        );
        thermalRef.current = updated;
        if (updated.destroyed && next.status === 'flying') {
          const lost = { ...next, status: 'crashed' };
          stateRef.current = lost;
          setState(lost);
          setThermal(updated);
          finish(lost);
          return;
        }
      }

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
        if (modsOn.reentry) setThermal(thermalRef.current);
        if (modsOn.chatterer && !chatterRef.current && next.status === 'flying' && next.altitude > 40) {
          chatterRef.current = true;
          chatterer.playChatter?.('launch');
        }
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
    if (modsOn.chatterer) chatterer.playChatter?.('staging');
  }, [modsOn.chatterer]);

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
      } else if (STEER_KEYS.includes(event.code)) {
        event.preventDefault();
        steerKeys.current[event.code] = true;
        controls.current.autoPitch = false;
      } else if (event.key === 'p' || event.key === 'P') {
        handleChute();
      } else if (event.key === 't' || event.key === 'T') {
        setWarp((prev) => WARP_STEPS[(WARP_STEPS.indexOf(prev) + 1) % WARP_STEPS.length]);
      } else if (event.key === 'j' || event.key === 'J') {
        if (modsOn.mechjeb) setMj((prev) => ({ ...prev, open: !prev.open }));
      } else if (event.key === 'v' || event.key === 'V') {
        setIva((prev) => !prev);
      } else if (event.key === 'm' || event.key === 'M') {
        // the simulation keeps running; only the camera view changes
        setMapOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKey);
    const onKeyUp = (event) => {
      if (STEER_KEYS.includes(event.code)) steerKeys.current[event.code] = false;
    };
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('keyup', onKeyUp);
    };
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
        <FlightScene
          craft={craft}
          state={state}
          view={iva ? 'iva' : view}
          eva={eva}
          crewName={craft?.crew?.[0]}
          onExitEva={() => setEva(false)}
          thermal={modsOn.reentry ? thermal : null}
        />

        <FlightCockpit
          onEva={() => setEva((value) => !value)}
          evaActive={eva}
          craft={craft}
          state={state}
          telemetry={telemetryNow}
          ended={ended}
          prelaunch={prelaunch}
          savedRecording={savedRecording}
          warp={warp}
          setWarp={setWarp}
          view={view}
          setView={setView}
          mapOpen={mapOpen}
          setMapOpen={setMapOpen}
          onStage={handleStage}
          onThrottle={handleThrottle}
          onPitch={handlePitch}
          onChute={handleChute}
          onRevert={revert}
          onSaveFlight={saveTelemetry}
          onEndMission={() => finish(stateRef.current)}
          navigate={navigate}
        />

        <div className="mod-hud-cluster">
          {modsOn.mechjeb && (
            <button
              type="button"
              className={`mod-hud-btn${mj.open ? ' active' : ''}`}
              onClick={() => setMj((prev) => ({ ...prev, open: !prev.open }))}
            >
              MECHJEB <span>{mj.status || 'IDLE'}</span>
            </button>
          )}
          {modsOn.freeiva && (
            <button
              type="button"
              className={`mod-hud-btn${iva ? ' active' : ''}`}
              onClick={() => setIva((prev) => !prev)}
            >
              IVA <span>{iva ? 'CABIN' : 'EXTERNAL'}</span>
            </button>
          )}
          {modsOn.chatterer && (
            <button
              type="button"
              className="mod-hud-btn"
              onClick={() => chatterer.playChatter?.('staging')}
            >
              CHATTERER <span>TEST</span>
            </button>
          )}
        </div>

        {modsOn.mechjeb && mj.open && (
          <MechJebPanel
            mj={mj}
            setMj={setMj}
            telemetry={telemetryNow}
            onClose={() => setMj((prev) => ({ ...prev, open: false }))}
          />
        )}

        {modsOn.reentry && thermal.active && <ThermalHud thermal={thermal} />}

        {modsOn.dpai && (
          <div className="dpai-reticle" aria-label="Docking Port Alignment Indicator">
            <svg viewBox="0 0 120 120" aria-hidden="true">
              <circle cx="60" cy="60" r="46" />
              <circle cx="60" cy="60" r="28" />
              <path d="M60 8v16M60 96v16M8 60h16M96 60h16" />
              <path d="M60 46v28M46 60h28" className="dpai-cross" />
            </svg>
            <div className="dpai-meta">
              <strong>DPAI</strong>
              <span>TGT {String(targetId || 'mun').toUpperCase()}</span>
              <span>RNG {format((telemetryNow?.altitude ?? 0) / 1000, 1)} km</span>
              <span>CLOSING {format(Math.abs(telemetryNow?.verticalSpeed ?? 0))} m/s</span>
            </div>
          </div>
        )}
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
