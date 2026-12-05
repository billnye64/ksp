import { useMemo, useRef, useState } from 'react';
import OrbitalScene from './OrbitalScene.jsx';

const CREDITS = [
  ['Kerbal Space Center', 'Orbital menu, coastal space center and flight reconstruction'],
  ['Flight dynamics', 'Two-body gravity, drag, staging, parachute and debris model'],
  ['Craft design', 'VAB / SPH part assembly with delta-v and TWR analysis'],
  ['Rendering', 'Three.js WebGL scenes, procedural planet, clouds and terrain'],
  ['Persistence', 'Browser localStorage for agency profiles, craft and flights'],
];

const MODES = [
  {
    id: 'sandbox',
    name: 'Sandbox',
    note: 'Everything unlocked, unlimited funds. Build anything and fly it.',
  },
  {
    id: 'science',
    name: 'Science',
    note: 'Earn science from flights to unlock new parts in R&D.',
  },
  {
    id: 'career',
    name: 'Career',
    note: 'Funds, reputation and contracts. Run a real space program.',
  },
];

const QUALITY = ['low', 'medium', 'high'];
const CROWD = ['low', 'medium', 'high'];

function KspLogo() {
  return (
    <svg
      className="mn-logo"
      viewBox="0 0 430 158"
      role="img"
      aria-label="Kerbal Space Program"
    >
      <defs>
        <linearGradient id="mnRocket" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#f04438" />
          <stop offset="55%" stopColor="#c81f18" />
          <stop offset="100%" stopColor="#8f120e" />
        </linearGradient>
      </defs>

      {/* vertical red-and-white rocket forming the left cross-bar */}
      <g className="mn-logo-rocket">
        <path d="M34 20 L46 20 L52 34 L52 118 L46 134 L34 134 L28 118 L28 34 Z" fill="url(#mnRocket)" stroke="#fff" strokeWidth="3" />
        <path d="M40 8 L46 20 L34 20 Z" fill="#fff" />
        <rect x="28" y="44" width="24" height="12" fill="#fff" opacity="0.92" />
        <rect x="28" y="86" width="24" height="10" fill="#fff" opacity="0.85" />
        <path d="M28 104 L16 126 L28 120 Z" fill="#f04438" stroke="#fff" strokeWidth="2.4" />
        <path d="M52 104 L64 126 L52 120 Z" fill="#f04438" stroke="#fff" strokeWidth="2.4" />
        <circle cx="40" cy="70" r="6" fill="#0a1114" stroke="#fff" strokeWidth="2.4" />
      </g>

      {/* sweeping red-and-white swoosh under the lettering */}
      <path
        d="M62 112 C150 92 300 92 420 118 L420 128 C300 104 160 104 62 124 Z"
        fill="#e0301f"
        stroke="#fff"
        strokeWidth="2.6"
      />

      <text
        x="76"
        y="92"
        className="mn-logo-word"
        fontSize="66"
        fontStyle="italic"
        fontWeight="800"
        fill="#e0301f"
        stroke="#fff"
        strokeWidth="6"
        paintOrder="stroke"
        letterSpacing="1"
      >
        KERBAL
      </text>
      <text
        x="80"
        y="134"
        className="mn-logo-sub"
        fontSize="19"
        fontStyle="italic"
        fontWeight="700"
        fill="#ffffff"
        letterSpacing="6.5"
      >
        SPACE PROGRAM
      </text>
    </svg>
  );
}

function FlagSwatch({ flag, size = 28 }) {
  return (
    <span
      className="mn-flag"
      style={{
        width: size,
        height: size,
        background: `linear-gradient(135deg, ${flag?.color1 || '#8fe36b'} 0 50%, ${flag?.color2 || '#0a1114'} 50% 100%)`,
      }}
      aria-hidden="true"
    >
      <span>{flag?.emblem || 'K'}</span>
    </span>
  );
}

function Modal({ title, note, onClose, children, wide = false }) {
  return (
    <div className="mn-modal-scrim" role="dialog" aria-modal="true" aria-label={title}>
      <div className={`mn-modal hud-panel ${wide ? 'wide' : ''}`}>
        <header className="mn-modal-head">
          <div>
            <h2>{title}</h2>
            {note ? <p>{note}</p> : null}
          </div>
          <button type="button" className="mn-modal-close" onClick={onClose} aria-label="Close">
            ✕
          </button>
        </header>
        <div className="mn-modal-body">{children}</div>
      </div>
    </div>
  );
}

export default function MainMenu({
  agency,
  profile,
  guest,
  saves,
  settings,
  onStart,
  onCreate,
  onSignIn,
  onGuest,
  onSignOut,
  onImport,
  onExport,
  onUpdateSettings,
}) {
  const [modal, setModal] = useState(null);
  const [form, setForm] = useState({ name: '', agencyName: '', password: '' });
  const [flag, setFlag] = useState({ color1: '#8fe36b', color2: '#0a1114', emblem: 'K' });
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const fileRef = useRef(null);

  const signedIn = Boolean(profile);
  const badgeName = profile?.agencyName || (guest ? 'Guest Agency' : null);
  const commander = profile?.name || (guest ? 'Guest' : null);

  const savedLabel = useMemo(() => {
    if (!saves || saves.crafts === 0) return 'No saved craft yet';
    const parts = [`${saves.crafts} saved craft`];
    if (saves.flights) parts.push(`${saves.flights} flight${saves.flights === 1 ? '' : 's'}`);
    return parts.join(' · ');
  }, [saves]);

  const open = (name) => {
    setModal(name);
    setError('');
    setNotice('');
  };

  const resetForm = () => setForm({ name: '', agencyName: '', password: '' });

  const submitCreate = (event) => {
    event.preventDefault();
    const result = onCreate({ ...form, flag });
    if (!result?.ok) {
      setError(result?.error || 'Could not create that account. Check the details.');
      return;
    }
    resetForm();
    setModal(null);
    setNotice('Agency account created on this browser.');
  };

  const submitSignIn = (event) => {
    event.preventDefault();
    const result = onSignIn(form);
    if (!result?.ok) {
      setError(result?.error || 'No matching local account. Check the name and PIN.');
      return;
    }
    resetForm();
    setModal(null);
    setNotice(`Signed in as ${result.profile?.name || form.name}.`);
  };

  const quickSignIn = (item) => {
    const result = onSignIn({ name: item.name, password: '' });
    if (result?.ok) {
      setModal(null);
      setNotice(`Signed in as ${item.name}.`);
      return;
    }
    setForm({ name: item.name, agencyName: '', password: '' });
    setError(result?.error || 'This account needs its PIN.');
    setModal('signin');
  };

  const handleGuest = () => {
    onGuest();
    setModal(null);
    setNotice('Continuing as guest — progress saves to this browser.');
  };

  const handleExport = () => {
    const json = onExport();
    if (!json) {
      setError('No agency profile to export yet.');
      return;
    }
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `ksc-agency-${(profile?.name || 'guest').toLowerCase().replace(/\s+/g, '-')}.json`;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    setNotice('Agency profile exported as JSON.');
  };

  const handleFile = async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    const result = onImport(text);
    setError(result?.ok ? '' : result?.error || 'That file could not be imported.');
    setNotice(result?.ok ? `Imported ${result.imported} profile${result.imported === 1 ? '' : 's'}.` : '');
    event.target.value = '';
  };

  const patchSettings = (patch) => onUpdateSettings?.(patch);

  return (
    <div className="mn-screen">
      <OrbitalScene />
      <div className="mn-vignette" aria-hidden="true" />

      {/* top-right space agency account bar */}
      <div className="mn-accountbar hud-panel" aria-label="Space agency account">
        {signedIn || guest ? (
          <>
            <FlagSwatch flag={profile?.flag || settings?.flag} size={26} />
            <div className="mn-accountbar-id">
              <strong>{badgeName}</strong>
              <span>{signedIn ? `Commander ${commander}` : 'Guest session'}</span>
            </div>
            <span className={`mn-badge ${guest ? 'guest' : 'active'}`}>{guest ? 'GUEST' : 'ACTIVE'}</span>
            <button type="button" className="mn-mini" onClick={() => open('account')}>
              Account &amp; Profiles
            </button>
            {signedIn ? (
              <button type="button" className="mn-mini ghost" onClick={onSignOut}>
                Sign Out
              </button>
            ) : (
              <button type="button" className="mn-mini ghost" onClick={() => open('create')}>
                Create Account
              </button>
            )}
          </>
        ) : (
          <>
            <div className="mn-accountbar-id">
              <strong>Space Agency Account</strong>
              <span>Not signed in</span>
            </div>
            <button type="button" className="mn-mini" onClick={() => open('signin')}>
              Sign In
            </button>
            <button type="button" className="mn-mini" onClick={() => open('create')}>
              Create Account
            </button>
            <button type="button" className="mn-mini ghost" onClick={handleGuest}>
              Continue as Guest
            </button>
          </>
        )}
      </div>

      {/* left column: logo, gold stack, account prompt */}
      <div className="mn-column">
        <KspLogo />

        <nav className="mn-stack" aria-label="Main menu">
          <button type="button" className="mn-btn primary" onClick={() => open('start')}>
            Start Game
          </button>
          <button type="button" className="mn-btn" onClick={() => open('settings')}>
            Settings
          </button>
          <button type="button" className="mn-btn" onClick={() => open('account')}>
            Account &amp; Profiles
          </button>
          <button type="button" className="mn-btn" onClick={() => open('credits')}>
            Credits
          </button>
        </nav>

        {!signedIn && !guest ? (
          <div className="mn-prompt hud-panel">
            <p>
              <strong>No account yet.</strong> Sign in, create an agency, or jump straight in as a guest.
            </p>
            <div className="mn-prompt-actions">
              <button type="button" className="mn-mini" onClick={() => open('signin')}>
                Sign In
              </button>
              <button type="button" className="mn-mini" onClick={() => open('create')}>
                Create Account
              </button>
              <button type="button" className="mn-mini ghost" onClick={handleGuest}>
                Continue as Guest
              </button>
            </div>
          </div>
        ) : (
          <p className="mn-saved">{savedLabel}</p>
        )}

        {notice ? <p className="mn-notice" role="status">{notice}</p> : null}
      </div>

      <footer className="mn-foot">
        <span>Kerbin low orbit · KSP-style reconstruction</span>
        <span>All progress is stored in this browser</span>
      </footer>

      {modal === 'start' ? (
        <Modal
          title="Start Game"
          note="Choose how your program is run, then launch into the Space Center."
          onClose={() => setModal(null)}
          wide
        >
          <div className="mn-modes">
            {MODES.map((mode) => (
              <button
                key={mode.id}
                type="button"
                className={`mn-mode ${settings?.mode === mode.id ? 'current' : ''}`}
                onClick={() => {
                  patchSettings({ mode: mode.id });
                  setModal(null);
                  onStart(mode.id);
                }}
              >
                <strong>{mode.name}</strong>
                <span>{mode.note}</span>
                {settings?.mode === mode.id ? <em>Current save</em> : null}
              </button>
            ))}
          </div>
        </Modal>
      ) : null}

      {modal === 'settings' ? (
        <Modal
          title="Settings"
          note="Graphics quality, audio and crowd density for this browser."
          onClose={() => setModal(null)}
        >
          <div className="mn-setting">
            <div>
              <strong>Graphics Quality</strong>
              <span>Render resolution and shadow detail in the 3D scenes.</span>
            </div>
            <div className="mn-seg">
              {QUALITY.map((level) => (
                <button
                  key={level}
                  type="button"
                  className={`mn-seg-btn ${(settings?.graphicsQuality || 'high') === level ? 'active' : ''}`}
                  onClick={() => patchSettings({ graphicsQuality: level })}
                >
                  {level}
                </button>
              ))}
            </div>
          </div>

          <div className="mn-setting">
            <div>
              <strong>Audio</strong>
              <span>Engine rumble, UI clicks and mission callouts.</span>
            </div>
            <div className="mn-seg">
              <button
                type="button"
                className={`mn-seg-btn ${settings?.audio !== false ? 'active' : ''}`}
                onClick={() => patchSettings({ audio: true })}
              >
                On
              </button>
              <button
                type="button"
                className={`mn-seg-btn ${settings?.audio === false ? 'active' : ''}`}
                onClick={() => patchSettings({ audio: false })}
              >
                Off
              </button>
            </div>
          </div>

          <div className="mn-setting">
            <div>
              <strong>Audio Volume</strong>
              <span>{Math.round((settings?.volume ?? 0.7) * 100)}%</span>
            </div>
            <input
              type="range"
              min="0"
              max="1"
              step="0.05"
              aria-label="Audio volume"
              value={settings?.volume ?? 0.7}
              onChange={(event) => patchSettings({ volume: Number(event.target.value) })}
            />
          </div>

          <div className="mn-setting">
            <div>
              <strong>Crowd Density</strong>
              <span>Kerbal spectators around the pad and astronaut complex.</span>
            </div>
            <div className="mn-seg">
              {CROWD.map((level) => (
                <button
                  key={level}
                  type="button"
                  className={`mn-seg-btn ${(settings?.crowdDensity || 'medium') === level ? 'active' : ''}`}
                  onClick={() => patchSettings({ crowdDensity: level })}
                >
                  {level}
                </button>
              ))}
            </div>
          </div>

          <button type="button" className="mn-primary" onClick={() => setModal(null)}>
            Done
          </button>
        </Modal>
      ) : null}

      {modal === 'account' || modal === 'create' || modal === 'signin' ? (
        <Modal
          title={modal === 'create' ? 'Create Account' : modal === 'signin' ? 'Sign In' : 'Account & Profiles'}
          note="Local Space Agency accounts, saved in this browser with JSON backup."
          onClose={() => setModal(null)}
          wide
        >
          {modal === 'account' ? (
            <>
              <div className="mn-account-card">
                <FlagSwatch flag={profile?.flag || flag} size={44} />
                <div>
                  <strong>{profile?.agencyName || (guest ? 'Guest Agency' : 'No active account')}</strong>
                  <span>
                    {profile
                      ? `Commander ${profile.name} · ${agency.profiles.length} local profile${
                          agency.profiles.length === 1 ? '' : 's'
                        }`
                      : guest
                        ? 'Guest session — progress saves locally'
                        : 'Sign in or create an account to save an agency profile'}
                  </span>
                </div>
              </div>

              <div className="mn-row-actions">
                <button type="button" className="mn-primary" onClick={() => { resetForm(); setModal('create'); }}>
                  Create Account
                </button>
                <button type="button" className="mn-secondary" onClick={() => { resetForm(); setModal('signin'); }}>
                  Sign In
                </button>
                <button type="button" className="mn-secondary" onClick={handleGuest}>
                  Continue as Guest
                </button>
                {profile ? (
                  <button type="button" className="mn-secondary" onClick={onSignOut}>
                    Sign Out
                  </button>
                ) : null}
              </div>

              {agency.profiles.length > 0 ? (
                <div className="mn-profiles">
                  <span className="mn-label">Saved local accounts</span>
                  {agency.profiles.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      className={`mn-profile ${item.id === agency.activeId ? 'active' : ''}`}
                      onClick={() => quickSignIn(item)}
                    >
                      <FlagSwatch flag={item.flag} size={22} />
                      <span>{item.name}</span>
                      <small>{item.agencyName}</small>
                    </button>
                  ))}
                </div>
              ) : (
                <p className="mn-muted">No local accounts yet. Create one to save an agency name, flag and PIN.</p>
              )}

              <div className="mn-row-actions">
                <button type="button" className="mn-secondary" onClick={handleExport}>
                  Export JSON backup
                </button>
                <button type="button" className="mn-secondary" onClick={() => fileRef.current?.click()}>
                  Import JSON backup
                </button>
              </div>
              <input ref={fileRef} type="file" accept="application/json,.json" hidden onChange={handleFile} />
            </>
          ) : (
            <form className="mn-form" onSubmit={modal === 'create' ? submitCreate : submitSignIn}>
              <label htmlFor="mn-commander">Commander Name</label>
              <input
                id="mn-commander"
                value={form.name}
                autoComplete="username"
                placeholder="Jebediah Kerman"
                onChange={(event) => setForm({ ...form, name: event.target.value })}
              />

              {modal === 'create' ? (
                <>
                  <label htmlFor="mn-agency">Space Agency Name</label>
                  <input
                    id="mn-agency"
                    value={form.agencyName}
                    placeholder="Kerbal Space Agency"
                    onChange={(event) => setForm({ ...form, agencyName: event.target.value })}
                  />

                  <label>Agency Flag</label>
                  <div className="mn-flag-editor">
                    <input
                      type="color"
                      aria-label="Flag primary colour"
                      value={flag.color1}
                      onChange={(event) => setFlag({ ...flag, color1: event.target.value })}
                    />
                    <input
                      type="color"
                      aria-label="Flag secondary colour"
                      value={flag.color2}
                      onChange={(event) => setFlag({ ...flag, color2: event.target.value })}
                    />
                    <input
                      className="mn-emblem"
                      aria-label="Flag emblem"
                      maxLength={2}
                      value={flag.emblem}
                      onChange={(event) => setFlag({ ...flag, emblem: event.target.value.toUpperCase() })}
                    />
                    <FlagSwatch flag={flag} size={30} />
                  </div>
                </>
              ) : null}

              <label htmlFor="mn-pin">
                PIN / Password <span className="mn-muted">{modal === 'create' ? '(optional, local only)' : ''}</span>
              </label>
              <input
                id="mn-pin"
                type="password"
                autoComplete={modal === 'create' ? 'new-password' : 'current-password'}
                value={form.password}
                placeholder="••••"
                onChange={(event) => setForm({ ...form, password: event.target.value })}
              />

              {error ? <p className="mn-error">{error}</p> : null}

              <div className="mn-row-actions">
                <button type="submit" className="mn-primary">
                  {modal === 'create' ? 'Create Account' : 'Sign In'}
                </button>
                <button type="button" className="mn-secondary" onClick={() => setModal('account')}>
                  Back
                </button>
              </div>
            </form>
          )}

          {error && modal === 'account' ? <p className="mn-error">{error}</p> : null}
          {notice ? <p className="mn-notice" role="status">{notice}</p> : null}
        </Modal>
      ) : null}

      {modal === 'credits' ? (
        <Modal
          title="Credits"
          note="A fan-made reconstruction inspired by Kerbal Space Program."
          onClose={() => setModal(null)}
        >
          <ul className="mn-credits">
            {CREDITS.map(([title, note]) => (
              <li key={title}>
                <strong>{title}</strong>
                <span>{note}</span>
              </li>
            ))}
          </ul>
          <p className="mn-muted">
            All simulation, art and data here are generated locally in this browser. No backend, no tracking.
          </p>
          <button type="button" className="mn-primary" onClick={() => setModal(null)}>
            Close
          </button>
        </Modal>
      ) : null}
    </div>
  );
}
