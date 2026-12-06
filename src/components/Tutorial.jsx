import { Rocket, X } from 'lucide-react';

const STEPS = [
  {
    title: 'Welcome to the Space Center',
    body: 'This console rebuilds the Kerbal Space Center as a local Vite + React + Three.js app. Everything you build and fly is stored in this browser — no account, no backend.',
  },
  {
    title: 'Build in the VAB and SPH',
    body: 'Open the Vehicle Assembly Building for vertical rockets or the Spaceplane Hangar for winged craft. Add stack parts from the palette, attach fins and boosters radially, then check the stage list and delta-v readout.',
  },
  {
    title: 'Launch and stage',
    body: 'Hit Launch to move to the pad. Throttle up, hold a gravity turn, and press Space (or the Stage button) to separate spent stages. Deploy parachutes before touchdown.',
  },
  {
    title: 'Watch your telemetry',
    body: 'The flight HUD shows altitude, speed, dynamic pressure, G-load and remaining delta-v. Time warp runs at 1× to 100× so long coasts stay short.',
  },
  {
    title: 'Grow the program',
    body: 'Completed contracts pay funds, science and reputation. Spend science in R&D to unlock better parts, plan missions in the Planner, and review every flight in Recordings.',
  },
];

export default function Tutorial({ tutorial, onUpdate }) {
  const index = Math.min(tutorial.step || 0, STEPS.length - 1);
  const step = STEPS[index];
  const last = index === STEPS.length - 1;

  return (
    <div className="tutorial-backdrop" role="dialog" aria-modal="true" aria-label="Getting started">
      <div className="tutorial-card">
        <div className="tutorial-head">
          <span className="tutorial-badge">
            <Rocket size={16} /> Flight training
          </span>
          <button
            className="icon-btn"
            onClick={() => onUpdate({ step: index, dismissed: true })}
            aria-label="Skip tutorial"
          >
            <X size={16} />
          </button>
        </div>
        <h2>{step.title}</h2>
        <p>{step.body}</p>
        <div className="tutorial-dots">
          {STEPS.map((item, i) => (
            <span key={item.title} className={`dot ${i === index ? 'active' : ''}`} />
          ))}
        </div>
        <div className="tutorial-actions">
          <button
            className="btn ghost"
            onClick={() => onUpdate({ step: index, dismissed: true })}
          >
            Skip
          </button>
          <button
            className="btn primary"
            onClick={() => {
              if (last) onUpdate({ step: index, dismissed: true });
              else onUpdate({ step: index + 1, dismissed: false });
            }}
          >
            {last ? 'Start building' : 'Next'}
          </button>
        </div>
      </div>
    </div>
  );
}
