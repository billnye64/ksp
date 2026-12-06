import { useMemo, useState } from 'react';
import { Play, Route } from 'lucide-react';
import CraftPreview from './CraftPreview.jsx';
import { computeStats, computeStages } from '../lib/craft.js';

const DESTINATIONS = [
  { id: 'leo', name: 'Low Kerbin orbit', dv: 3400, note: '70 km circular' },
  { id: 'mun', name: 'Mun transfer + orbit', dv: 5000, note: '860 m/s transfer' },
  { id: 'minmus', name: 'Minmus transfer + orbit', dv: 5200, note: 'cheapest to land' },
  { id: 'duna', name: 'Duna transfer', dv: 6400, note: 'needs transfer window' },
];

export default function Planner({ crafts, settings, navigate }) {
  const [craftId, setCraftId] = useState(crafts[0]?.id || '');
  const craft = useMemo(() => crafts.find((c) => c.id === craftId) || crafts[0], [crafts, craftId]);
  const stats = useMemo(() => (craft ? computeStats(craft) : null), [craft]);
  const stages = useMemo(() => (craft ? computeStages(craft) : []), [craft]);

  if (!craft) {
    return (
      <div className="screen">
        <div className="empty-state">
          <h2>Nothing to plan</h2>
          <p>Build a vessel first, then come back for the delta-v budget.</p>
          <button className="btn accent" onClick={() => navigate('/vab')}>
            Open VAB
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="screen">
      <div className="screen-head">
        <div>
          <span className="eyebrow">Flight Planner</span>
          <h2>Delta-v budget</h2>
          <p className="sub">
            Compare the vessel’s staged delta-v against common destinations, and check the liftoff TWR and
            recovery gear before launch.
          </p>
        </div>
        <button className="btn accent" onClick={() => navigate('/tracking')}>
          <Play size={15} /> Launch from registry
        </button>
      </div>

      <div className="planner-grid">
        <div className="panel">
          <div className="field">
            <label className="field-label" htmlFor="planner-craft">
              Vessel
            </label>
            <select
              id="planner-craft"
              className="field-input"
              value={craft.id}
              onChange={(e) => setCraftId(e.target.value)}
            >
              {crafts.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name} ({item.type})
                </option>
              ))}
            </select>
          </div>
          <CraftPreview craft={craft} />
          <div className="stat-grid">
            <div>
              <p>Total Δv</p>
              <strong className="accent">{Math.round(stats.totalDeltaV).toLocaleString('en-US')} m/s</strong>
            </div>
            <div>
              <p>Liftoff TWR</p>
              <strong className={stats.twr < 1.05 ? 'warn' : ''}>{stats.twr.toFixed(2)}</strong>
            </div>
            <div>
              <p>Mass</p>
              <strong>{stats.mass.toFixed(1)} t</strong>
            </div>
            <div>
              <p>Stages</p>
              <strong>{stages.length}</strong>
            </div>
            <div>
              <p>Crew</p>
              <strong>{stats.crew}</strong>
            </div>
            <div>
              <p>Science gear</p>
              <strong className={stats.hasScience ? 'accent' : ''}>{stats.hasScience ? 'yes' : 'no'}</strong>
            </div>
          </div>
          {!stats.hasParachute && (
            <p className="warn-line">No parachute fitted — plan a powered or runway landing.</p>
          )}
        </div>

        <div className="panel">
          <div className="panel-head row">
            <h3>
              <Route size={15} /> Destination budget
            </h3>
            <span className="tag">{settings.mode}</span>
          </div>
          <div className="destination-list">
            {DESTINATIONS.map((destination) => {
              const enough = stats.totalDeltaV >= destination.dv;
              const margin = stats.totalDeltaV - destination.dv;
              return (
                <div className={`destination ${enough ? 'ok' : 'short'}`} key={destination.id}>
                  <div>
                    <strong>{destination.name}</strong>
                    <p>{destination.note}</p>
                  </div>
                  <div className="destination-figures">
                    <span>{destination.dv.toLocaleString('en-US')} m/s</span>
                    <span className={enough ? 'accent-text' : 'warn'}>
                      {margin >= 0 ? `+${Math.round(margin)}` : `${Math.round(margin)}`} m/s
                    </span>
                  </div>
                  <div className="progress">
                    <i
                      style={{
                        width: `${Math.min(100, (stats.totalDeltaV / destination.dv) * 100)}%`,
                      }}
                    />
                  </div>
                </div>
              );
            })}
          </div>

          <div className="panel-head row">
            <h3>Stage breakdown</h3>
          </div>
          <div className="stage-list">
            {stages.map((stage, index) => (
              <div className="stage-row" key={`plan-stage-${index}`}>
                <div>
                  <strong>Stage {index + 1}</strong>
                  <p>
                    {stage.engineCount} engines · {Math.round(stage.fuel)} u
                  </p>
                </div>
                <div className="stage-figures">
                  <span>{Math.round(stage.thrust)} kN</span>
                  <span>TWR {stage.twr.toFixed(2)}</span>
                  <span className="accent-text">{Math.round(stage.deltaV)} m/s</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
