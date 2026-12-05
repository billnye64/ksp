import { useEffect, useMemo, useState } from 'react';
import { Copy, Lock, Play, Plus, Save, Trash2 } from 'lucide-react';
import CraftPreview from './CraftPreview.jsx';
import {
  addRadialPart,
  addStackPart,
  cloneCraft,
  computeStats,
  emptyCraft,
  removePart,
  renameCraft,
  validateCraft,
} from '../lib/craft.js';
import { SPH_CATEGORIES, VAB_CATEGORIES, getPart, partsForCategory } from '../data/parts.js';
import { unlockedParts } from '../data/tech.js';

const SYMMETRY = [1, 2, 3, 4];

export default function Editor({ type, crafts, settings, onSave, onDelete, onLaunch, navigate }) {
  const isPlane = type === 'plane';
  const categories = isPlane ? SPH_CATEGORIES : VAB_CATEGORIES;
  const list = useMemo(() => crafts.filter((c) => c.type === type), [crafts, type]);

  const [craft, setCraft] = useState(() => list[0] || emptyCraft(type));
  const [category, setCategory] = useState(categories[0].id);
  const [symmetry, setSymmetry] = useState(1);
  const [selectedUid, setSelectedUid] = useState(null);
  const [message, setMessage] = useState('');
  const [dirty, setDirty] = useState(false);

  useEffect(() => {
    if (!list.some((c) => c.id === craft.id)) {
      setCraft(list[0] || emptyCraft(type));
      setSelectedUid(null);
      setDirty(false);
    }
  }, [list, craft.id, type]);

  const stats = useMemo(() => computeStats(craft), [craft]);
  const validation = useMemo(() => validateCraft(craft), [craft]);
  const unlocked = useMemo(
    () => (settings.mode === 'sandbox' ? null : unlockedParts(settings.researched)),
    [settings.mode, settings.researched],
  );
  const parts = useMemo(() => partsForCategory(category), [category]);

  const mutate = (next, note) => {
    setCraft(next);
    setDirty(true);
    if (note) setMessage(note);
  };

  const hostPart =
    craft.parts.find((p) => p.uid === selectedUid) ||
    craft.parts.filter((p) => !p.attachUid).slice(-1)[0] ||
    null;

  const handleAdd = (def) => {
    if (unlocked && !unlocked.has(def.id)) {
      setMessage(`${def.name} is still locked — research it in R&D.`);
      return;
    }
    if (def.nodes?.radial) {
      if (!hostPart) {
        setMessage('Add a stack part first so radial parts have a host.');
        return;
      }
      if (isPlane) {
        let next = craft;
        for (const side of ['left', 'right']) {
          next = addRadialPart(next, def.id, hostPart.uid, { side, symmetry: 1 });
        }
        mutate(next, `${def.name} attached to ${getPart(hostPart.partId)?.short || 'host'}.`);
        return;
      }
      const next = addRadialPart(craft, def.id, hostPart.uid, { symmetry });
      mutate(next, `${def.name} attached ×${symmetry}.`);
      return;
    }
    mutate(addStackPart(craft, def.id), `${def.name} added to the stack.`);
  };

  const handleRemove = (uid) => {
    mutate(removePart(craft, uid), 'Part removed.');
    if (selectedUid === uid) setSelectedUid(null);
  };

  const handleSave = () => {
    const saved = onSave(craft);
    setCraft(saved);
    setDirty(false);
    setMessage(`Saved “${saved.name}”.`);
  };

  const handleLaunch = () => {
    if (!validation.ok) {
      setMessage(validation.problems.join(' '));
      return;
    }
    const saved = onSave(craft);
    setCraft(saved);
    setDirty(false);
    onLaunch(saved);
  };

  const handleNew = () => {
    setCraft(emptyCraft(type));
    setSelectedUid(null);
    setDirty(true);
    setMessage('New design started.');
  };

  const handleDelete = () => {
    if (!list.some((c) => c.id === craft.id)) {
      setCraft(emptyCraft(type));
      setSelectedUid(null);
      return;
    }
    onDelete(craft.id);
    const next = list.find((c) => c.id !== craft.id);
    setCraft(next || emptyCraft(type));
    setSelectedUid(null);
    setDirty(false);
  };

  const handleDuplicate = () => {
    const copy = cloneCraft(craft);
    const saved = onSave(copy);
    setCraft(saved);
    setDirty(false);
    setMessage(`Duplicated as “${saved.name}”.`);
  };

  return (
    <div className="screen editor">
      <div className="screen-head">
        <div>
          <span className="eyebrow">{isPlane ? 'Spaceplane Hangar' : 'Vehicle Assembly Building'}</span>
          <h2>{isPlane ? 'Spaceplane Editor' : 'Rocket Editor'}</h2>
          <p className="sub">
            {isPlane
              ? 'Stack cockpits and fuselage sections along the runway axis, then bolt wings, gear and jets on.'
              : 'Stack parts vertically, attach boosters and fins radially, then check staging before launch.'}
          </p>
        </div>
        <div className="editor-head-actions">
          <button className="btn ghost" onClick={() => navigate('/')}>
            Back to KSC
          </button>
          <button className="btn ghost" onClick={handleNew}>
            <Plus size={15} /> New
          </button>
          <button className="btn" onClick={handleSave} disabled={!dirty && !!craft.id}>
            <Save size={15} /> {dirty ? 'Save craft' : 'Saved'}
          </button>
          <button className="btn accent" onClick={handleLaunch}>
            <Play size={15} /> Launch
          </button>
        </div>
      </div>

      <div className="editor-grid">
        <aside className="editor-panel">
          <div className="panel-head row">
            <h3>Hangar</h3>
            <span className="tag">{list.length}</span>
          </div>
          <div className="part-list">
            {list.map((item) => (
              <button
                key={item.id}
                className={`part-row ${item.id === craft.id ? 'selected' : ''}`}
                onClick={() => {
                  setCraft(item);
                  setSelectedUid(null);
                  setDirty(false);
                  setMessage('');
                }}
              >
                <span className="label">
                  {item.name}
                  <em>
                    {item.parts.length} parts · ₡{Math.round(computeStats(item).cost).toLocaleString('en-US')}
                  </em>
                </span>
              </button>
            ))}
            {list.length === 0 && <p className="empty small">No saved designs yet.</p>}
          </div>
          <div className="row gap wrap">
            <button className="btn ghost sm" onClick={handleDuplicate}>
              <Copy size={13} /> Duplicate
            </button>
            <button className="btn danger sm" onClick={handleDelete}>
              <Trash2 size={13} /> Delete
            </button>
          </div>
        </aside>

        <section className="editor-viewport">
          <div className="field">
            <label className="field-label" htmlFor="craft-name">
              Vessel name
            </label>
            <input
              id="craft-name"
              className="field-input"
              value={craft.name}
              onChange={(e) => mutate(renameCraft(craft, e.target.value))}
              maxLength={48}
            />
          </div>

          <CraftPreview craft={craft} />

          <div className="stats-row">
            <div className="stat">
              <p>Parts</p>
              <strong>{stats.partCount}</strong>
            </div>
            <div className="stat">
              <p>Mass</p>
              <strong>
                {stats.mass.toFixed(1)} <small>t</small>
              </strong>
            </div>
            <div className="stat">
              <p>Δv</p>
              <strong className="accent">
                {Math.round(stats.totalDeltaV).toLocaleString('en-US')} <small>m/s</small>
              </strong>
            </div>
            <div className="stat">
              <p>Liftoff TWR</p>
              <strong className={stats.twr >= 1.2 ? 'accent' : stats.twr > 0 ? 'warn' : ''}>
                {stats.twr.toFixed(2)}
              </strong>
            </div>
            <div className="stat">
              <p>Cost</p>
              <strong>₡{Math.round(stats.cost).toLocaleString('en-US')}</strong>
            </div>
            <div className="stat">
              <p>Crew</p>
              <strong>{stats.crew}</strong>
            </div>
          </div>

          <div className="stage-list">
            <div className="stage-row head">
              <strong>Staging</strong>
              <span>Thrust / TWR / Δv</span>
            </div>
            {stats.stages.length === 0 && <p className="empty small">Add engines and tanks to build stages.</p>}
            {stats.stages.map((stage, index) => (
              <div className="stage-row" key={`stage-${index}`}>
                <div>
                  <strong>Stage {index + 1}</strong>
                  <p>
                    {stage.engineCount} engine{stage.engineCount === 1 ? '' : 's'} ·{' '}
                    {Math.round(stage.fuel).toLocaleString('en-US')} u fuel
                  </p>
                </div>
                <div className="stage-figures">
                  <span>{Math.round(stage.thrust).toLocaleString('en-US')} kN</span>
                  <span>{stage.twr.toFixed(2)}</span>
                  <span className="accent-text">
                    {Math.round(stage.deltaV).toLocaleString('en-US')} m/s
                  </span>
                </div>
              </div>
            ))}
          </div>

          {message && <p className="status-line">{message}</p>}
          {!validation.ok && (
            <p className="warn-line">Needs work: {validation.problems.join(' ')}</p>
          )}
        </section>

        <aside className="editor-panel">
          <div className="catalog-cats">
            {categories.map((cat) => (
              <button
                key={cat.id}
                className={cat.id === category ? 'active' : ''}
                onClick={() => setCategory(cat.id)}
              >
                {cat.label}
              </button>
            ))}
          </div>

          {!isPlane && (
            <div className="symmetry-row">
              <span className="field-label">Symmetry</span>
              {SYMMETRY.map((value) => (
                <button
                  key={value}
                  className={`chip ${symmetry === value ? 'active' : ''}`}
                  onClick={() => setSymmetry(value)}
                >
                  ×{value}
                </button>
              ))}
            </div>
          )}

          <div className="catalog-list">
            {parts.map((def) => {
              const locked = unlocked ? !unlocked.has(def.id) : false;
              return (
                <button
                  key={def.id}
                  className={`catalog-item ${locked ? 'locked' : ''}`}
                  onClick={() => handleAdd(def)}
                  disabled={locked}
                  title={def.description}
                >
                  <span className="name">
                    {def.name}
                    {locked && <Lock size={11} />}
                  </span>
                  <span className="desc">{def.description}</span>
                  <span className="meta">
                    <span>{def.dryMass.toFixed(2)} t dry</span>
                    <span>₡{def.cost}</span>
                    {def.thrust > 0 && <span>{Math.round(def.thrust)} kN</span>}
                    {def.isp > 0 && <span>Isp {def.isp}s</span>}
                  </span>
                </button>
              );
            })}
            {parts.length === 0 && <p className="empty small">No parts in this category.</p>}
          </div>

          <div className="attached-parts">
            <div className="panel-head row">
              <h3>Attached</h3>
              <span className="tag">{craft.parts.length}</span>
            </div>
            <div className="part-list scroll">
              {craft.parts.map((part) => {
                const def = getPart(part.partId);
                return (
                  <div
                    key={part.uid}
                    className={`part-row ${selectedUid === part.uid ? 'selected' : ''}`}
                  >
                    <button className="label" onClick={() => setSelectedUid(part.uid)}>
                      {def?.short || def?.name || part.partId}
                      <em>{part.attachUid ? 'radial' : 'stack'}</em>
                    </button>
                    <button
                      className="part-row button"
                      onClick={() => handleRemove(part.uid)}
                      aria-label={`Remove ${def?.name || part.partId}`}
                    >
                      <Trash2 size={12} />
                    </button>
                  </div>
                );
              })}
              {craft.parts.length === 0 && (
                <p className="empty small">Pick a part from the catalog to start.</p>
              )}
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
