import { useEffect } from 'react';

const TABS = [
  {
    id: 'flight',
    label: 'FLIGHT & THROTTLE',
    rows: [
      ['Shift / Ctrl', 'Throttle up / down'],
      ['Z', 'Full throttle'],
      ['X', 'Cut throttle'],
      ['Space', 'Stage separation'],
      ['T', 'Toggle SAS'],
      ['R', 'Toggle RCS'],
      ['G', 'Landing gear'],
      ['B', 'Wheel brakes'],
      ['U', 'Lights'],
    ],
  },
  {
    id: 'attitude',
    label: 'ATTITUDE & EVA',
    rows: [
      ['W / S', 'Pitch down / up'],
      ['A / D', 'Yaw left / right'],
      ['Q / E', 'Roll left / right'],
      ['WASD + Space', 'Kerbal walk / jump'],
      ['R', 'EVA jetpack toggle'],
      ['Shift / Ctrl', 'Jetpack ascend / descend'],
      ['F', 'Plant agency flag'],
      ['B', 'Board rover, pod or facility'],
      ['G', 'Wave at nearby Kerbals'],
    ],
  },
  {
    id: 'editor',
    label: 'VAB / SPH EDITOR',
    rows: [
      ['Click + Drag', 'Drag a part onto the craft'],
      ['X', 'Cycle symmetry 1× / 2× / 3× / 4× / 6× / 8×'],
      ['R', 'Radial ↔ mirror symmetry'],
      ['C', 'Toggle angle snap'],
      ['1 / 2 / 3', 'Place / offset / rotate gizmo'],
      ['W A S D Q E', 'Fine rotate while dragging'],
      ['Drag gizmo', 'Slide or angle placed parts'],
    ],
  },
  {
    id: 'camera',
    label: 'CAMERA & MAP',
    rows: [
      ['M', 'Toggle Orbital Map'],
      [', / .', 'Time warp down / up'],
      ['F5 / F9', 'Quick save / load'],
      ['F12', 'Flight vectors'],
      ['Drag', 'Orbit camera'],
      ['Scroll', 'Zoom camera'],
      ['C', 'Toggle this controls sheet'],
      ['Esc', 'Close overlays / exit walk'],
    ],
  },
];

export default function ControlsOverlay({ open, onClose, initialTab = 'flight' }) {
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (event) => {
      if (event.key === 'Escape' || event.key === 'c' || event.key === 'C') {
        event.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div className="controls-backdrop" role="dialog" aria-modal="true" aria-label="Controls and keybinds">
      <div className="controls-modal">
        <header className="controls-head">
          <div>
            <h2>CONTROLS &amp; KEYBINDS</h2>
            <p>Every input in the simulator, from the pad to EVA.</p>
          </div>
          <button type="button" className="controls-close" onClick={onClose} aria-label="Close controls">
            ✕
          </button>
        </header>

        <div className="controls-tabs" role="tablist">
          {TABS.map((tab) => (
            <a key={tab.id} className="controls-tab" href={`#controls-${tab.id}`}>
              {tab.label}
            </a>
          ))}
        </div>

        <div className="controls-grid">
          {TABS.map((tab) => (
            <section key={tab.id} id={`controls-${tab.id}`} className={`controls-column ${tab.id === initialTab ? 'is-primary' : ''}`}>
              <h3>{tab.label}</h3>
              <dl>
                {tab.rows.map(([keys, action]) => (
                  <div key={`${tab.id}-${keys}`}>
                    <dt>
                      {keys.split(' / ').map((key) => (
                        <kbd key={key}>{key}</kbd>
                      ))}
                    </dt>
                    <dd>{action}</dd>
                  </div>
                ))}
              </dl>
            </section>
          ))}
        </div>

        <footer className="controls-foot">
          <span>
            Press <kbd>C</kbd> any time to reopen this sheet.
          </span>
          <button type="button" className="controls-ok" onClick={onClose}>
            GOT IT
          </button>
        </footer>
      </div>
    </div>
  );
}
