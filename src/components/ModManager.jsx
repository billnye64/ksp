import { useMemo, useRef, useState } from 'react';
import { Box, Check, Download, FileCode2, FolderOpen, Search, Settings2, Trash2, X } from 'lucide-react';
import { MOD_PACKS, MOD_PACK_MAP } from '../data/modPacks.js';
import { MOD_PARTS } from '../data/modParts.js';
import { OPM_BODIES } from '../data/opm.js';
import { parseKspCfg } from '../lib/cfgParser.js';
import {
  REENTRY_DIFFICULTY,
  clearImportedParts,
  closeMods,
  useModsPanelOpen,
  importCfgPart,
  removeImportedPart,
  setModEnabled,
  setModSettings,
  useMods,
} from '../lib/mods.js';

const TABS = [
  { id: 'packs', label: 'MOD PACKS', icon: Box },
  { id: 'import', label: 'IMPORT .CFG', icon: FileCode2 },
  { id: 'settings', label: 'SETTINGS', icon: Settings2 },
];

const CATEGORY_ORDER = ['Autopilot', 'Parts', 'Audio', 'Planets', 'Visuals', 'Gameplay', 'Tools', 'Robotics'];

/** Tiny OBJ bounds reader — lets an imported .obj size the procedural mesh. */
function objBounds(text) {
  const verts = text.split('\n').filter((line) => line.trim().startsWith('v '));
  if (!verts.length) return null;
  let minX = Infinity;
  let minY = Infinity;
  let minZ = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  let maxZ = -Infinity;
  for (const line of verts) {
    const [, x, y, z] = line.trim().split(/\s+/).map(Number);
    if (!Number.isFinite(x)) continue;
    minX = Math.min(minX, x);
    minY = Math.min(minY, y);
    minZ = Math.min(minZ, z);
    maxX = Math.max(maxX, x);
    maxY = Math.max(maxY, y);
    maxZ = Math.max(maxZ, z);
  }
  if (!Number.isFinite(minX)) return null;
  return { height: maxY - minY, radius: Math.max(maxX - minX, maxZ - minZ) / 2 };
}

export default function ModManager() {
  const open = useModsPanelOpen();
  const onClose = closeMods;
  const mods = useMods();
  const [tab, setTab] = useState('packs');
  const [query, setQuery] = useState('');
  const [cfgText, setCfgText] = useState('');
  const [meshInfo, setMeshInfo] = useState(null);
  const [parsed, setParsed] = useState(null);
  const [error, setError] = useState(null);
  const cfgInput = useRef(null);
  const meshInput = useRef(null);

  const enabledCount = MOD_PACKS.filter((pack) => mods.enabled[pack.id]).length;
  const importedCount = mods.imported.length;

  const packs = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return MOD_PACKS.filter((pack) => {
      if (!needle) return true;
      return `${pack.name} ${pack.author} ${pack.category} ${pack.blurb}`.toLowerCase().includes(needle);
    }).sort((a, b) => {
      const ai = CATEGORY_ORDER.indexOf(a.category);
      const bi = CATEGORY_ORDER.indexOf(b.category);
      return (ai < 0 ? 99 : ai) - (bi < 0 ? 99 : bi) || a.name.localeCompare(b.name);
    });
  }, [query]);

  const partCountFor = (packId) => MOD_PARTS.filter((part) => part.mod === packId).length;

  const readCfgFile = (file) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      setCfgText(String(reader.result || ''));
      setParsed(null);
      setError(null);
    };
    reader.readAsText(file);
  };

  const readMeshFile = (file) => {
    if (!file) return;
    const isObj = /\.obj$/i.test(file.name);
    if (!isObj) {
      setMeshInfo({ name: file.name, kind: 'glb', bounds: null });
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const bounds = objBounds(String(reader.result || ''));
      setMeshInfo({ name: file.name, kind: 'obj', bounds });
    };
    reader.readAsText(file);
  };

  const doParse = () => {
    const result = parseKspCfg(cfgText);
    if (!result.ok) {
      setError(result.error);
      setParsed(null);
      return;
    }
    setError(null);
    setParsed(result);
  };

  const doImport = () => {
    const result = parsed || parseKspCfg(cfgText);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    const def = { ...result.def };
    if (meshInfo) {
      def.mesh = {
        name: meshInfo.name,
        kind: meshInfo.kind,
        bounds: meshInfo.bounds,
      };
      // A real mesh with known bounds overrides the .cfg node guesses.
      if (meshInfo.bounds) {
        def.height = meshInfo.bounds.height * (def.rescaleFactor || 1);
        def.radius = meshInfo.bounds.radius * (def.rescaleFactor || 1);
      }
    }
    const outcome = importCfgPart(def, { source: meshInfo?.name || 'pasted .cfg', report: result.report });
    if (!outcome.ok) {
      setError(outcome.error || 'Import failed.');
      return;
    }
    setParsed(result);
    setError(null);
    setCfgText('');
    setMeshInfo(null);
  };

  return (
    <div
      className={`mm-backdrop${open ? '' : ' mm-hidden'}`}
      role="dialog"
      aria-modal="true"
      aria-label="KSC Mod Manager"
    >
      <div className="mm-panel">
        <header className="mm-head">
          <div>
            <h2 className="mm-title">KSC MOD MANAGER</h2>
            <p className="mm-sub">
              {enabledCount} of {MOD_PACKS.length} packs enabled
              {importedCount ? ` · ${importedCount} imported .cfg part${importedCount === 1 ? '' : 's'}` : ''}
              {mods.enabled.opm ? ' · OPM installed' : ''}
            </p>
          </div>
          <button type="button" className="mm-close" onClick={onClose} aria-label="Close mod manager">
            <X size={16} />
          </button>
        </header>

        <nav className="mm-tabs">
          {TABS.map((entry) => {
            const Icon = entry.icon;
            return (
              <button
                key={entry.id}
                type="button"
                className={`mm-tab${tab === entry.id ? ' is-active' : ''}`}
                onClick={() => setTab(entry.id)}
              >
                <Icon size={13} /> {entry.label}
              </button>
            );
          })}
        </nav>

        {tab === 'packs' ? (
          <div className="mm-body">
            <div className="mm-search">
              <Search size={14} />
              <input
                type="search"
                value={query}
                placeholder="Search mod packs, authors, categories…"
                onChange={(event) => setQuery(event.target.value)}
              />
            </div>
            <div className="mm-grid">
              {packs.map((pack) => {
                const on = Boolean(mods.enabled[pack.id]);
                const parts = partCountFor(pack.id);
                return (
                  <article
                    key={pack.id}
                    className={`mm-card${on ? ' is-on' : ''}`}
                    style={{ '--mm-accent': pack.accent }}
                  >
                    <div className="mm-card-head">
                      <div>
                        <h3>{pack.name}</h3>
                        <p className="mm-meta">
                          v{pack.version} · {pack.author} · {pack.category}
                        </p>
                      </div>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={on}
                        aria-label={`Toggle ${pack.name}`}
                        className={`mm-switch${on ? ' is-on' : ''}`}
                        onClick={() => setModEnabled(pack.id, !on)}
                      >
                        <span />
                      </button>
                    </div>
                    <p className="mm-blurb">{pack.blurb}</p>
                    <ul className="mm-features">
                      {pack.features.map((feature) => (
                        <li key={feature}>
                          <Check size={11} /> {feature}
                        </li>
                      ))}
                    </ul>
                    <footer className="mm-card-foot">
                      <span className={`mm-chip${on ? ' is-on' : ''}`}>{on ? 'INSTALLED' : 'DISABLED'}</span>
                      {parts ? <span className="mm-chip">{parts} parts</span> : null}
                      {pack.id === 'opm' ? <span className="mm-chip">{OPM_BODIES.length} bodies</span> : null}
                      {pack.id === 'mechjeb' ? <span className="mm-chip">AR202 case</span> : null}
                    </footer>
                  </article>
                );
              })}
            </div>
          </div>
        ) : null}

        {tab === 'import' ? (
          <div className="mm-body">
            <section className="mm-section">
              <h3 className="mm-section-title">
                <FileCode2 size={13} /> IMPORT KSP .CFG PART
              </h3>
              <p className="mm-hint">
                Paste a standard <code>PART &#123; … &#125;</code> block or open a <code>.cfg</code> file. Title,
                manufacturer, category, mass, dragModelType, RESOURCE amounts, ModuleEngines maxThrust and
                atmosphereCurve, rescaleFactor and attachment nodes are all read.
              </p>
              <div className="mm-actions">
                <button type="button" className="mm-btn" onClick={() => cfgInput.current?.click()}>
                  <FolderOpen size={13} /> OPEN .CFG FILE
                </button>
                <button type="button" className="mm-btn" onClick={() => meshInput.current?.click()}>
                  <Box size={13} /> OPTIONAL .GLB / .OBJ MESH
                </button>
                <button type="button" className="mm-btn mm-btn-primary" onClick={doParse} disabled={!cfgText.trim()}>
                  PARSE CONFIG
                </button>
                <button type="button" className="mm-btn mm-btn-primary" onClick={doImport} disabled={!cfgText.trim()}>
                  <Download size={13} /> IMPORT PART
                </button>
                <input
                  ref={cfgInput}
                  type="file"
                  accept=".cfg,text/plain"
                  hidden
                  onChange={(event) => readCfgFile(event.target.files?.[0])}
                />
                <input
                  ref={meshInput}
                  type="file"
                  accept=".glb,.gltf,.obj"
                  hidden
                  onChange={(event) => readMeshFile(event.target.files?.[0])}
                />
              </div>
              {meshInfo ? (
                <p className="mm-note">
                  Mesh: {meshInfo.name}
                  {meshInfo.bounds
                    ? ` — ${meshInfo.bounds.height.toFixed(2)} m tall, ${meshInfo.bounds.radius.toFixed(2)} m radius`
                    : ' — procedural mesh sized to rescaleFactor'}
                </p>
              ) : null}
              <textarea
                className="mm-textarea"
                spellCheck={false}
                value={cfgText}
                placeholder={`PART\n{\n\tname = myEngine\n\ttitle = LV-909 "Terrier" Liquid Fuel Engine\n\tmanufacturer = Jebediah Kerman's Junkyard\n\tcategory = Engine\n\tmass = 0.5\n\trescaleFactor = 1.25\n\tRESOURCE\n\t{\n\t\tname = LiquidFuel\n\t\tamount = 90\n\t\tmaxAmount = 90\n\t}\n\tMODULE\n\t{\n\t\tname = ModuleEngines\n\t\tmaxThrust = 60\n\t\tatmosphereCurve\n\t\t{\n\t\t\tkey = 0 345\n\t\t\tkey = 1 85\n\t\t}\n\t}\n}`}
                onChange={(event) => {
                  setCfgText(event.target.value);
                  setParsed(null);
                  setError(null);
                }}
              />
              {error ? <p className="mm-error">{error}</p> : null}
              {parsed ? (
                <div className="mm-preview">
                  <h4>{parsed.def.name}</h4>
                  <p className="mm-meta">
                    {parsed.def.manufacturer} · {parsed.def.category} · {parsed.def.shape} · id{' '}
                    <code>{parsed.def.id}</code>
                  </p>
                  <div className="mm-kv">
                    <span>Mass</span>
                    <strong>{parsed.def.dryMass.toFixed(3)} t</strong>
                    <span>Size</span>
                    <strong>
                      {parsed.def.height.toFixed(2)} m × ⌀{(parsed.def.radius * 2).toFixed(2)} m
                    </strong>
                    <span>Drag model</span>
                    <strong>{parsed.report.dragModelType}</strong>
                    <span>Thrust</span>
                    <strong>{parsed.def.thrust ? `${parsed.def.thrust} kN` : '—'}</strong>
                    <span>Isp (ASL / VAC)</span>
                    <strong>
                      {parsed.def.isp ? `${parsed.def.isp} / ${parsed.def.ispVac} s` : '—'}
                    </strong>
                    <span>Resources</span>
                    <strong>
                      {Object.keys(parsed.def.resources).length
                        ? Object.entries(parsed.def.resources)
                            .map(([key, value]) => `${key} ${value}`)
                            .join(', ')
                        : 'none'}
                    </strong>
                    <span>Nodes</span>
                    <strong>
                      {[
                        parsed.def.nodes.top ? 'top' : null,
                        parsed.def.nodes.bottom ? 'bottom' : null,
                        parsed.def.nodes.radial ? 'radial' : null,
                      ]
                        .filter(Boolean)
                        .join(' · ') || 'none'}
                    </strong>
                  </div>
                  <p className="mm-note">{parsed.report.summary}</p>
                </div>
              ) : null}
            </section>

            <section className="mm-section">
              <h3 className="mm-section-title">IMPORTED PARTS ({importedCount})</h3>
              {importedCount === 0 ? (
                <p className="mm-hint">Nothing imported yet. Imported parts appear in the VAB/SPH palette immediately.</p>
              ) : (
                <>
                  <ul className="mm-list">
                    {mods.imported.map((entry) => (
                      <li key={entry.def.id}>
                        <div>
                          <strong>{entry.def.name}</strong>
                          <span className="mm-meta">
                            {entry.def.category} · {entry.def.dryMass.toFixed(2)} t
                            {entry.def.thrust ? ` · ${entry.def.thrust} kN` : ''}
                            {entry.meta?.source ? ` · ${entry.meta.source}` : ''}
                          </span>
                        </div>
                        <button
                          type="button"
                          className="mm-btn mm-btn-danger"
                          onClick={() => removeImportedPart(entry.def.id)}
                        >
                          <Trash2 size={12} />
                        </button>
                      </li>
                    ))}
                  </ul>
                  <button type="button" className="mm-btn mm-btn-danger" onClick={clearImportedParts}>
                    <Trash2 size={12} /> REMOVE ALL IMPORTED PARTS
                  </button>
                </>
              )}
            </section>
          </div>
        ) : null}

        {tab === 'settings' ? (
          <div className="mm-body">
            <section className="mm-section">
              <h3 className="mm-section-title">REENTRY DIFFICULTY</h3>
              <p className="mm-hint">
                Controls Deadly Reentry: heat-shield ablator burn, unshielded part destruction, G-LOC and structural
                failure. Firefly plasma visuals always render.
              </p>
              <div className="mm-choices">
                {REENTRY_DIFFICULTY.map((level) => {
                  const active = (mods.settings.reentryDifficulty || 'normal') === level.id;
                  return (
                    <button
                      key={level.id}
                      type="button"
                      className={`mm-choice${active ? ' is-active' : ''}`}
                      onClick={() => setModSettings({ reentryDifficulty: level.id })}
                    >
                      <strong>{level.label}</strong>
                      <span>{level.blurb}</span>
                    </button>
                  );
                })}
              </div>
            </section>

            <section className="mm-section">
              <h3 className="mm-section-title">CHATTERER VOLUME</h3>
              <div className="mm-row">
                <input
                  type="range"
                  min="0"
                  max="1"
                  step="0.05"
                  value={mods.settings.chattererVolume ?? 0.5}
                  onChange={(event) => setModSettings({ chattererVolume: Number(event.target.value) })}
                />
                <strong>{Math.round((mods.settings.chattererVolume ?? 0.5) * 100)}%</strong>
                <button
                  type="button"
                  className={`mm-btn${mods.settings.chattererMuted ? '' : ' mm-btn-primary'}`}
                  onClick={() => setModSettings({ chattererMuted: !mods.settings.chattererMuted })}
                >
                  {mods.settings.chattererMuted ? 'MUTED' : 'AUDIBLE'}
                </button>
              </div>
            </section>

            <section className="mm-section">
              <h3 className="mm-section-title">VISUAL ENHANCEMENTS</h3>
              {[
                { key: 'waterfallPlumes', label: 'Waterfall volumetric engine plumes' },
                { key: 'evaClouds', label: 'EVE multi-layer cloud decks' },
                { key: 'cityLights', label: 'EVE night-side city lights' },
                { key: 'scatterer', label: 'Scatterer atmospheric rim-glow' },
              ].map((row) => {
                const on = Boolean(mods.settings[row.key]);
                return (
                  <div key={row.key} className="mm-row mm-row-split">
                    <span>{row.label}</span>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={on}
                      aria-label={row.label}
                      className={`mm-switch${on ? ' is-on' : ''}`}
                      onClick={() => setModSettings({ [row.key]: !on })}
                    >
                      <span />
                    </button>
                  </div>
                );
              })}
            </section>

            <section className="mm-section">
              <h3 className="mm-section-title">INSTALLED MANIFEST</h3>
              <ul className="mm-list mm-list-plain">
                {MOD_PACKS.filter((pack) => mods.enabled[pack.id]).map((pack) => (
                  <li key={pack.id}>
                    <strong>{pack.name}</strong>
                    <span className="mm-meta">
                      v{pack.version} · {MOD_PACK_MAP[pack.id]?.author}
                      {partCountFor(pack.id) ? ` · ${partCountFor(pack.id)} parts` : ''}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          </div>
        ) : null}
      </div>
    </div>
  );
}
