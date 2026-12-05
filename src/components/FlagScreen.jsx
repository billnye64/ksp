import { useState } from 'react';
import { Save } from 'lucide-react';
import { DEFAULT_FLAG } from '../lib/storage.js';

const PRESETS = [
  { name: 'Kerbal Space Program', color1: '#8fe36b', color2: '#0a1114', emblem: 'K' },
  { name: 'Jebediah Heavy Industries', color1: '#ff9f43', color2: '#1b1207', emblem: 'J' },
  { name: 'Mun Exploration Guild', color1: '#62c9f5', color2: '#08131a', emblem: 'M' },
  { name: 'Duna Colonial Authority', color1: '#ff7361', color2: '#1a0b09', emblem: 'D' },
];

export default function FlagScreen({ settings, updateSettings, navigate }) {
  const [flag, setFlag] = useState({ ...DEFAULT_FLAG, ...(settings.flag || {}) });

  const save = () => {
    updateSettings({ flag });
    navigate('/');
  };

  return (
    <div className="screen">
      <div className="screen-head">
        <div>
          <span className="eyebrow">Flag Pole</span>
          <h2>Program flag</h2>
          <p className="sub">
            The flag is stitched from your colours and emblem, then stored with the rest of the save in this
            browser.
          </p>
        </div>
        <button className="btn accent" onClick={save}>
          <Save size={15} /> Save flag
        </button>
      </div>

      <div className="flag-grid">
        <div className="panel flag-panel">
          <div
            className="flag-preview"
            style={{ background: `linear-gradient(135deg, ${flag.color1} 0%, ${flag.color1} 52%, ${flag.color2} 52%, ${flag.color2} 100%)` }}
          >
            <span>{flag.emblem || 'K'}</span>
          </div>
          <p className="flag-name">{flag.name}</p>
        </div>

        <div className="panel">
          <div className="field">
            <label className="field-label" htmlFor="flag-name">
              Agency name
            </label>
            <input
              id="flag-name"
              className="field-input"
              maxLength={36}
              value={flag.name}
              onChange={(e) => setFlag({ ...flag, name: e.target.value })}
            />
          </div>
          <div className="row gap">
            <div className="field">
              <label className="field-label" htmlFor="flag-color1">
                Primary
              </label>
              <input
                id="flag-color1"
                type="color"
                className="field-input color"
                value={flag.color1}
                onChange={(e) => setFlag({ ...flag, color1: e.target.value })}
              />
            </div>
            <div className="field">
              <label className="field-label" htmlFor="flag-color2">
                Secondary
              </label>
              <input
                id="flag-color2"
                type="color"
                className="field-input color"
                value={flag.color2}
                onChange={(e) => setFlag({ ...flag, color2: e.target.value })}
              />
            </div>
            <div className="field">
              <label className="field-label" htmlFor="flag-emblem">
                Emblem
              </label>
              <input
                id="flag-emblem"
                className="field-input"
                maxLength={2}
                value={flag.emblem}
                onChange={(e) => setFlag({ ...flag, emblem: e.target.value.toUpperCase() })}
              />
            </div>
          </div>

          <div className="panel-head row">
            <h3>Presets</h3>
          </div>
          <div className="flag-presets">
            {PRESETS.map((preset) => (
              <button key={preset.name} className="btn ghost sm" onClick={() => setFlag(preset)}>
                {preset.name}
              </button>
            ))}
          </div>
          <p className="empty small">
            Tip: the flag appears on the campus flag pole and on the flight screen HUD.
          </p>
        </div>
      </div>
    </div>
  );
}
