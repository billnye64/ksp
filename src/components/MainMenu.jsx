import { useMemo, useRef, useState } from 'react';
import OrbitalScene from './OrbitalScene.jsx';

const CREDITS = [
  ['Kerbal Space Center', 'Orbital main menu and coastal space center reconstruction'],
  ['Flight dynamics', 'Two-body gravity, drag, staging and parachute model'],
  ['Craft design', 'VAB / SPH part assembly with delta-v and TWR analysis'],
  ['Rendering', 'Three.js WebGL scenes, procedural planet and terrain'],
  ['Persistence', 'Browser localStorage for profiles, craft and flight logs'],
];

function FlagSwatch({ flag, size = 30 }) {
  return (
    <span
      className="flag-swatch"
      style={{
        width: size,
        height: size,
        background: `linear-gradient(135deg, ${flag?.color1 || '#8fe36b'} 0 50%, ${flag?.color2 || '#0a1114'} 50% 100%)`,
      }}
      aria-hidden="true"
    >
      <span className="flag-emblem">{flag?.emblem || 'K'}</span>
    </span>
  );
}

export default function MainMenu({
  agency,
  profile,
  guest,
  saves,
  onStart,
  onCreate,
  onSignIn,
  onGuest,
  onSignOut,
  onImport,
  onExport,
  onOpenSettings,
}) {
  const [mode, setMode] = useState(null);
  const [form, setForm] = useState({ name: '', agencyName: '', password: '' });
  const [flag, setFlag] = useState({ color1: '#8fe36b', color2: '#0a1114', emblem: 'K' });
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [showCredits, setShowCredits] = useState(false);
  const fileRef = useRef(null);

  const savedLabel = useMemo(() => {
    if (!saves || saves.crafts === 0) return 'No saved craft yet';
    const parts = [`${saves.crafts} saved craft`];
    if (saves.flights) parts.push(`${saves.flights} flight${saves.flights === 1 ? '' : 's'}`);
    return parts.join(' · ');
  }, [saves]);

  const reset = () => {
    setForm({ name: '', agencyName: '', password: '' });
    setError('');
  };

  const openMode = (next) => {
    setMode(next);
    reset();
    setNotice('');
  };

  const submit = (event) => {
    event.preventDefault();
    const result = mode === 'create' ? onCreate({ ...form, flag }) : onSignIn(form);
    if (!result?.ok) {
      setError(result?.error || 'That did not work. Check the details and try again.');
      return;
    }
    setError('');
    setNotice(mode === 'create' ? 'Agency profile created on this browser.' : 'Signed in.');
    setMode(null);
    reset();
  };

  const handleGuest = () => {
    onGuest();
    setMode(null);
    setError('');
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

  return (
    <div className="menu-screen">
      <OrbitalScene />
      <div className="menu-scrim" aria-hidden="true" />

      <header className="menu-head">
        <div className="menu-badge" aria-hidden="true">
          KSP
        </div>
        <div>
          <p className="menu-eyebrow">Kerbal Space Center</p>
          <h1 className="menu-title">KERBAL SPACE PROGRAM</h1>
          <p className="menu-sub">Orbital menu · low Kerbin orbit · {agency.profiles.length} local profile{agency.profiles.length === 1 ? '' : 's'}</p>
        </div>
      </header>

      <main className="menu-body">
        <nav className="menu-actions hud-panel" aria-label="Main menu">
          <button type="button" className="menu-btn primary" onClick={onStart}>
            <span className="menu-btn-label">Start Game</span>
            <span className="menu-btn-note">Enter the Space Center</span>
          </button>
          <button type="button" className="menu-btn" onClick={onStart}>
            <span className="menu-btn-label">Resume Saved</span>
            <span className="menu-btn-note">{savedLabel}</span>
          </button>
          <button type="button" className="menu-btn" onClick={onOpenSettings}>
            <span className="menu-btn-label">Settings</span>
            <span className="menu-btn-note">Audio, difficulty, save data</span>
          </button>
          <button type="button" className="menu-btn" onClick={() => setShowCredits(true)}>
            <span className="menu-btn-label">Credits</span>
            <span className="menu-btn-note">Builders of this program</span>
          </button>
        </nav>

        <aside className="menu-account hud-panel" aria-label="Space agency account">
          <div className="account-bar">
            <span className="account-label">Space Agency Account</span>
            <span className={`account-state ${profile ? 'on' : ''}`}>
              {profile ? 'Signed in' : guest ? 'Guest' : 'Not signed in'}
            </span>
          </div>

          <div className="account-body">
            <FlagSwatch flag={profile?.flag || flag} size={44} />
            <div className="account-identity">
              <strong>{profile?.agencyName || (guest ? 'Guest Agency' : 'No agency yet')}</strong>
              <span>
                {profile ? `Director ${profile.name}` : guest ? 'Progress saves locally' : 'Sign in, create an account, or play as guest'}
              </span>
            </div>
          </div>

          {profile ? (
            <div className="account-actions">
              <button type="button" className="btn ghost sm" onClick={handleExport}>
                Export JSON
              </button>
              <button type="button" className="btn ghost sm" onClick={() => fileRef.current?.click()}>
                Import JSON
              </button>
              <button type="button" className="btn sm" onClick={onSignOut}>
                Sign Out
              </button>
            </div>
          ) : (
            <div className="account-actions">
              <button type="button" className="btn accent sm" onClick={() => openMode('signin')}>
                Sign In
              </button>
              <button type="button" className="btn sm" onClick={() => openMode('create')}>
                Create Account
              </button>
              <button type="button" className="btn ghost sm" onClick={handleGuest}>
                Continue as Guest
              </button>
            </div>
          )}

          {mode ? (
            <form className="account-form" onSubmit={submit}>
              <div className="account-form-row">
                <label htmlFor="acct-name">Profile name</label>
                <input
                  id="acct-name"
                  value={form.name}
                  autoComplete="username"
                  onChange={(event) => setForm({ ...form, name: event.target.value })}
                  placeholder="Jebediah Kerman"
                />
              </div>
              {mode === 'create' ? (
                <>
                  <div className="account-form-row">
                    <label htmlFor="acct-agency">Agency name</label>
                    <input
                      id="acct-agency"
                      value={form.agencyName}
                      onChange={(event) => setForm({ ...form, agencyName: event.target.value })}
                      placeholder="Kerbal Space Agency"
                    />
                  </div>
                  <div className="account-form-row">
                    <label>Flag</label>
                    <div className="flag-editor">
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
                        className="flag-emblem-input"
                        aria-label="Flag emblem letter"
                        maxLength={2}
                        value={flag.emblem}
                        onChange={(event) => setFlag({ ...flag, emblem: event.target.value.toUpperCase() })}
                      />
                      <FlagSwatch flag={flag} size={28} />
                    </div>
                  </div>
                </>
              ) : null}
              <div className="account-form-row">
                <label htmlFor="acct-pass">
                  Password <span className="muted-note">{mode === 'create' ? '(optional, local only)' : ''}</span>
                </label>
                <input
                  id="acct-pass"
                  type="password"
                  autoComplete={mode === 'create' ? 'new-password' : 'current-password'}
                  value={form.password}
                  onChange={(event) => setForm({ ...form, password: event.target.value })}
                  placeholder="••••"
                />
              </div>
              <div className="account-form-actions">
                <button type="submit" className="btn accent sm">
                  {mode === 'create' ? 'Create Agency' : 'Sign In'}
                </button>
                <button type="button" className="btn ghost sm" onClick={() => setMode(null)}>
                  Cancel
                </button>
              </div>
            </form>
          ) : null}

          {agency.profiles.length > 0 && !mode ? (
            <div className="account-profiles">
              <span className="account-label">Local profiles</span>
              {agency.profiles.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className={`account-profile ${item.id === agency.activeId ? 'active' : ''}`}
                  onClick={() => {
                    const result = onSignIn({ name: item.name, password: '' });
                    if (!result?.ok) {
                      setMode('signin');
                      setForm({ name: item.name, agencyName: '', password: '' });
                      setError(result?.error || '');
                    }
                  }}
                >
                  <FlagSwatch flag={item.flag} size={20} />
                  <span>{item.name}</span>
                  <small>{item.agencyName}</small>
                </button>
              ))}
            </div>
          ) : null}

          {error ? <p className="account-error">{error}</p> : null}
          {!error && notice ? <p className="account-notice">{notice}</p> : null}

          <p className="account-foot">
            Profiles, agency names and flags are stored in this browser only. Use JSON export to move them.
          </p>

          <input ref={fileRef} type="file" accept="application/json,.json" hidden onChange={handleFile} />
        </aside>
      </main>

      <footer className="menu-foot">
        <span>Kerbin low orbit · {savedLabel}</span>
        <span className="menu-foot-hint">Drag to look around the menu scene</span>
      </footer>

      {showCredits ? (
        <div className="menu-modal-scrim" role="dialog" aria-modal="true" aria-label="Credits">
          <div className="menu-modal hud-panel">
            <h2>Credits</h2>
            <ul>
              {CREDITS.map(([title, note]) => (
                <li key={title}>
                  <strong>{title}</strong>
                  <span>{note}</span>
                </li>
              ))}
            </ul>
            <p className="account-foot">
              A fan-made reconstruction inspired by Kerbal Space Program. All simulation, art and data here are
              generated locally in this browser.
            </p>
            <button type="button" className="btn accent" onClick={() => setShowCredits(false)}>
              Close
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
