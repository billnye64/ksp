import { FlaskConical, Lock, Unlock } from 'lucide-react';
import { TECH_NODES, nodeState } from '../data/tech.js';

export default function RnD({ settings, updateSettings }) {
  const researched = settings.researched || [];
  const science = settings.science;

  const research = (node) => {
    if (nodeState(node, researched) !== 'available') return;
    if (science < node.cost) return;
    updateSettings({
      science: science - node.cost,
      researched: [...researched, node.id],
    });
  };

  return (
    <div className="screen">
      <div className="screen-head">
        <div>
          <span className="eyebrow">Research &amp; Development</span>
          <h2>Technology tree</h2>
          <p className="sub">
            Spend science from recovered flights to unlock parts. Career saves respect unlocks; sandbox
            ignores them.
          </p>
        </div>
        <div className="program-strip">
          <div>
            <FlaskConical size={14} />
            <span>{science} science available</span>
          </div>
          <div>
            <Unlock size={14} />
            <span>{researched.length} nodes researched</span>
          </div>
        </div>
      </div>

      <div className="tech-grid">
        {TECH_NODES.map((node) => {
          const state = nodeState(node, researched);
          const affordable = science >= node.cost;
          return (
            <article className={`tech-node ${state}`} key={node.id}>
              <div className="tech-head">
                <h4>{node.name}</h4>
                {state === 'locked' ? <Lock size={14} /> : <Unlock size={14} />}
              </div>
              <p>{node.description}</p>
              <div className="tech-meta">
                <span className="tag">₡{node.cost} sci</span>
                <span className="tag">{node.unlocks.length} parts</span>
                <span className={`pill ${state}`}>{state}</span>
              </div>
              {node.requires.length > 0 && (
                <p className="empty small">Requires: {node.requires.join(', ')}</p>
              )}
              {state === 'available' && (
                <button className="btn accent sm" onClick={() => research(node)} disabled={!affordable}>
                  {affordable ? `Research (${node.cost} sci)` : 'Not enough science'}
                </button>
              )}
              {state === 'researched' && <p className="accent-text small">Researched</p>}
            </article>
          );
        })}
      </div>
    </div>
  );
}
