import { useState } from 'react';
import { Trash2, Video } from 'lucide-react';

const sparkline = (samples) => {
  if (!samples || samples.length < 2) return '';
  const maxAlt = Math.max(...samples.map((s) => s.altitude), 1);
  return samples
    .map((sample, index) => {
      const x = (index / (samples.length - 1)) * 100;
      const y = 30 - (sample.altitude / maxAlt) * 28;
      return `${index === 0 ? 'M' : 'L'}${x.toFixed(2)},${y.toFixed(2)}`;
    })
    .join(' ');
};

export default function Recordings({ recordings, onDelete, navigate }) {
  const [selectedId, setSelectedId] = useState(recordings[0]?.id || null);
  const selected = recordings.find((recording) => recording.id === selectedId) || recordings[0];

  return (
    <div className="screen">
      <div className="screen-head">
        <div>
          <span className="eyebrow">Flight Recorder</span>
          <h2>Telemetry recordings</h2>
          <p className="sub">
            Every saved flight sample set stays in this browser. Review altitude profiles, then delete what
            you no longer need.
          </p>
        </div>
        <div className="program-strip">
          <div>
            <Video size={14} />
            <span>{recordings.length} recordings</span>
          </div>
        </div>
      </div>

      {recordings.length === 0 ? (
        <div className="empty-state">
          <h3>No recordings yet</h3>
          <p>Fly a vessel and choose “Save telemetry” on the flight summary.</p>
          <button className="btn accent" onClick={() => navigate('/tracking')}>
            Go to the registry
          </button>
        </div>
      ) : (
        <div className="recordings-grid">
          <div className="panel">
            <div className="part-list scroll">
              {recordings.map((recording) => (
                <button
                  key={recording.id}
                  className={`part-row ${selected?.id === recording.id ? 'selected' : ''}`}
                  onClick={() => setSelectedId(recording.id)}
                >
                  <span className="label">
                    {recording.craftName}
                    <em>{new Date(recording.at).toLocaleString('en-US')}</em>
                  </span>
                  <span className="tag">{recording.samples?.length || 0} samples</span>
                </button>
              ))}
            </div>
          </div>

          <div className="panel">
            {selected && (
              <>
                <div className="panel-head row">
                  <h3>{selected.name}</h3>
                  <button className="btn danger sm" onClick={() => onDelete(selected.id)}>
                    <Trash2 size={13} /> Delete
                  </button>
                </div>
                <div className="chart">
                  <svg viewBox="0 0 100 32" preserveAspectRatio="none">
                    <path d={sparkline(selected.samples)} fill="none" stroke="#8fe36b" strokeWidth="0.8" />
                  </svg>
                  <p className="empty small">Altitude profile (0 → max {selected.summary.maxAltitude} m)</p>
                </div>
                <div className="stat-grid">
                  <div>
                    <p>Max altitude</p>
                    <strong>{selected.summary.maxAltitude.toLocaleString('en-US')} m</strong>
                  </div>
                  <div>
                    <p>Max speed</p>
                    <strong>{selected.summary.maxSpeed.toLocaleString('en-US')} m/s</strong>
                  </div>
                  <div>
                    <p>Downrange</p>
                    <strong>{selected.summary.downrange.toLocaleString('en-US')} m</strong>
                  </div>
                  <div>
                    <p>Outcome</p>
                    <strong className={`pill ${selected.summary.outcome}`}>{selected.summary.outcome}</strong>
                  </div>
                </div>
                <div className="table">
                  <div className="table-row head">
                    <span>T+</span>
                    <span>Altitude</span>
                    <span>Speed</span>
                    <span>V/S</span>
                    <span>Stage</span>
                  </div>
                  {selected.samples.slice(-12).map((sample) => (
                    <div className="table-row" key={`${selected.id}-${sample.t}`}>
                      <span>{sample.t}s</span>
                      <span>{sample.altitude.toLocaleString('en-US')} m</span>
                      <span>{sample.speed} m/s</span>
                      <span>{sample.verticalSpeed} m/s</span>
                      <span>{sample.stageIndex + 1}</span>
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
