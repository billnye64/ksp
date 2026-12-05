import { Download, RefreshCw, RotateCcw } from 'lucide-react';

export default function SettingsScreen({
  settings,
  updateSettings,
  resetProgram,
  onReplayTutorial,
  crafts,
  flights,
  recordings,
}) {
  const exportSave = () => {
    const payload = {
      exportedAt: new Date().toISOString(),
      settings,
      crafts,
      flights,
      recordings,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'ksc-save.json';
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="screen">
      <div className="screen-head">
        <div>
          <span className="eyebrow">Administration</span>
          <h2>Program settings</h2>
          <p className="sub">
            Everything is local: no account, no server calls. Export the save if you want a backup.
          </p>
        </div>
      </div>

      <div className="cols-2">
        <div className="panel">
          <div className="panel-head row">
            <h3>Gameplay</h3>
            <span className="tag">{settings.mode}</span>
          </div>
          <div className="toggle-row">
            <label className="toggle-row">
              <input
                type="checkbox"
                checked={settings.mode === 'career'}
                onChange={(e) => updateSettings({ mode: e.target.checked ? 'career' : 'sandbox' })}
              />
              Career mode (part unlocks &amp; funds)
            </label>
          </div>
          <label className="toggle-row">
            <input
              type="checkbox"
              checked={settings.autoStage}
              onChange={(e) => updateSettings({ autoStage: e.target.checked })}
            />
            Suggest staging when a tank empties
          </label>
          <label className="toggle-row">
            <input
              type="checkbox"
              checked={settings.sound}
              onChange={(e) => updateSettings({ sound: e.target.checked })}
            />
            Interface sounds
          </label>
          <div className="field">
            <label className="field-label" htmlFor="default-warp">
              Default time warp
            </label>
            <select
              id="default-warp"
              className="field-input"
              value={settings.warp}
              onChange={(e) => updateSettings({ warp: Number(e.target.value) })}
            >
              {[1, 2, 5, 20, 100].map((value) => (
                <option key={value} value={value}>
                  {value}×
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="panel">
          <div className="panel-head row">
            <h3>Local save</h3>
            <span className="tag">localStorage</span>
          </div>
          <div className="stat-grid">
            <div>
              <p>Crafts</p>
              <strong>{crafts.length}</strong>
            </div>
            <div>
              <p>Flights</p>
              <strong>{flights.length}</strong>
            </div>
            <div>
              <p>Recordings</p>
              <strong>{recordings.length}</strong>
            </div>
            <div>
              <p>Science</p>
              <strong>{settings.science}</strong>
            </div>
            <div>
              <p>Funds</p>
              <strong>₡{Math.round(settings.funds).toLocaleString('en-US')}</strong>
            </div>
            <div>
              <p>Reputation</p>
              <strong>{settings.reputation}</strong>
            </div>
          </div>
          <div className="row gap wrap">
            <button className="btn ghost" onClick={exportSave}>
              <Download size={14} /> Export save
            </button>
            <button className="btn ghost" onClick={onReplayTutorial}>
              <RotateCcw size={14} /> Replay tutorial
            </button>
            <button className="btn danger" onClick={resetProgram}>
              <RefreshCw size={14} /> Reset program
            </button>
          </div>
          <p className="empty small">
            Reset clears crafts, flights, recordings and unlocks from this browser and reseeds the starter
            rocket and spaceplane.
          </p>
        </div>
      </div>
    </div>
  );
}
