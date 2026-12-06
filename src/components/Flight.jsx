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
        <FlightScene
          craft={craft}
          state={state}
          view={view}
          eva={eva}
          crewName={craft?.crew?.[0]}
          onExitEva={() => setEva(false)}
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
