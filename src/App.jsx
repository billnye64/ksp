import { useCallback, useEffect, useMemo, useState } from 'react';
import { useHashRoute } from './hooks/useHashRoute.js';
import * as store from './lib/storage.js';
import {
  activeProfile,
  createProfile,
  exportAgencyJSON,
  importAgencyJSON,
  loadAgencyState,
  signInProfile,
  signOutAgency,
  startGuest,
} from './lib/agency.js';
import MainMenu from './components/MainMenu.jsx';
import TopBar from './components/TopBar.jsx';
import SpaceCenter from './components/SpaceCenter.jsx';
import ModManager from './components/ModManager.jsx';
import Editor from './components/Editor.jsx';
import Flight from './components/Flight.jsx';
import Tracking from './components/Tracking.jsx';
import Missions from './components/Missions.jsx';
import RnD from './components/RnD.jsx';
import Planner from './components/Planner.jsx';
import Recordings from './components/Recordings.jsx';
import FlagScreen from './components/FlagScreen.jsx';
import SettingsScreen from './components/SettingsScreen.jsx';
import Astronauts from './components/Astronauts.jsx';
import MapScreen from './components/MapScreen.jsx';
import Tutorial from './components/Tutorial.jsx';
import Rover from './components/Rover.jsx';
import RaceCircuit from './components/RaceCircuit.jsx';
import WindTunnel from './components/WindTunnel.jsx';
import ControlsOverlay from './components/ControlsOverlay.jsx';

const TITLES = {
  '/': 'Main Menu',
  '/ksc': 'Space Center',
  '/vab': 'Vehicle Assembly Building',
  '/pad': 'Launch Pad',
  '/sph': 'Spaceplane Hangar',
  '/runway': 'Runway',
  '/flight': 'Flight',
  '/tracking': 'Tracking Station',
  '/missions': 'Mission Control',
  '/rnd': 'Research & Development',
  '/planner': 'Mission Planner',
  '/recordings': 'Flight Recordings',
  '/flag': 'Flag Designer',
  '/settings': 'Settings',
  '/astronauts': 'Astronaut Complex',
  '/map': 'Orbital Map',
  '/rover': 'Rover Garage',
  '/race': 'Race Circuit',
  '/windtunnel': 'Wind Tunnel',
};

/** Screens that own the whole viewport (no global chrome). */
const FULL_BLEED = new Set(['/', '/ksc', '/flight', '/rover', '/race', '/windtunnel']);

import { launchSiteFor } from './data/buildings.js';

export default function App() {
  const [route, navigate] = useHashRoute();
  const [settings, setSettings] = useState(() => store.loadSettings());
  const [crafts, setCrafts] = useState(() => store.loadCrafts());
  const [flights, setFlights] = useState(() => store.loadFlights());
  const [recordings, setRecordings] = useState(() => store.loadRecordings());
  const [tutorial, setTutorial] = useState(() => store.loadTutorial());
  const [agency, setAgency] = useState(() => loadAgencyState());
  const [launch, setLaunch] = useState(null);
  const [toast, setToast] = useState(null);
  const [showControls, setShowControls] = useState(false);

  const path = route.split('?')[0];
  const profile = activeProfile(agency);
  const fullBleed = FULL_BLEED.has(path);

  useEffect(() => {
    document.title = `${TITLES[path] || 'Space Center'} — KSP Simulator`;
  }, [path]);

  // Global C key toggles the controls & keybinds sheet (ignoring text fields).
  useEffect(() => {
    const onKeyDown = (event) => {
      if (event.key !== 'c' && event.key !== 'C') return;
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      const tag = (event.target?.tagName || '').toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select' || event.target?.isContentEditable) return;
      event.preventDefault();
      setShowControls((open) => !open);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  useEffect(() => {
    if (!toast) return undefined;
    const timer = window.setTimeout(() => setToast(null), 4200);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const updateSettings = useCallback((patch) => {
    setSettings((prev) => store.saveSettings({ ...prev, ...patch }));
  }, []);

  const saveCraft = useCallback((craft) => {
    const saved = store.upsertCraft(craft);
    setCrafts(store.loadCrafts());
    setToast(`Saved “${saved.name}” to your local hangar.`);
    return saved;
  }, []);

  const deleteCraft = useCallback((id) => {
    store.deleteCraft(id);
    setCrafts(store.loadCrafts());
    setToast('Craft deleted from local storage.');
  }, []);

  const startLaunch = useCallback(
    (craft, launchSite) => {
      const active = { craft, launchSite: launchSite || launchSiteFor(craft), at: Date.now() };
      try {
        window.sessionStorage.setItem('ksc.activeVessel', JSON.stringify(active));
      } catch {
        /* storage can be unavailable in private mode */
      }
      setLaunch(active);
      navigate(active.launchSite === 'circuit' ? '/race' : '/flight');
    },
    [navigate],
  );

  const completeFlight = useCallback((summary) => {
    const result = store.recordFlight(summary);
    setFlights(result.flights);
    setSettings(result.settings);
    if (result.newlyCompleted.length > 0) {
      setToast(
        `Contract complete: ${result.newlyCompleted.length} new mission${
          result.newlyCompleted.length > 1 ? 's' : ''
        } archived.`,
      );
    }
    return result;
  }, []);

  const saveRecording = useCallback((recording) => {
    setRecordings(store.saveRecording(recording));
    setToast('Flight telemetry saved to recordings.');
  }, []);

  const deleteRecording = useCallback((id) => {
    setRecordings(store.deleteRecording(id));
  }, []);

  const updateTutorial = useCallback((next) => {
    setTutorial(store.saveTutorial(next));
  }, []);

  const resetProgram = useCallback(() => {
    store.resetProgram();
    setSettings(store.loadSettings());
    setCrafts(store.loadCrafts());
    setFlights(store.loadFlights());
    setRecordings(store.loadRecordings());
    setTutorial(store.loadTutorial());
    setLaunch(null);
    navigate('/');
    setToast('Program reset. Fresh save created locally.');
  }, [navigate]);

  /* ------------------------- agency account actions ------------------------ */

  const handleCreate = useCallback(
    (payload) => {
      const result = createProfile(payload);
      if (!result.ok) return result;
      setAgency(result.state);
      if (payload?.flag) updateSettings({ flag: payload.flag });
      setToast(`Agency “${result.profile.agencyName}” created on this browser.`);
      return result;
    },
    [updateSettings],
  );

  const handleSignIn = useCallback((payload) => {
    const result = signInProfile(payload);
    if (!result.ok) return result;
    setAgency(result.state);
    setToast(`Welcome back, ${result.profile.name}.`);
    return result;
  }, []);

  const handleGuest = useCallback(() => {
    const result = startGuest();
    setAgency(result.state);
    setToast('Continuing as guest — progress saves to this browser.');
    return result;
  }, []);

  const handleSignOut = useCallback(() => {
    setAgency(signOutAgency());
    setToast('Signed out of the local agency profile.');
  }, []);

  const handleImport = useCallback((text) => {
    const result = importAgencyJSON(text);
    if (result.ok) {
      setAgency(result.state);
      setToast(`Imported ${result.imported} agency profile${result.imported === 1 ? '' : 's'}.`);
    }
    return result;
  }, []);

  const enterGame = useCallback(
    (mode) => {
      if (mode) updateSettings({ mode });
      navigate('/ksc');
    },
    [navigate, updateSettings],
  );

  const agencyName = profile?.agencyName || (agency.guest ? 'Guest Agency' : 'Kerbal Space Center');

  const screen = useMemo(() => {
    switch (path) {
      case '/':
        return (
          <MainMenu
            agency={agency}
            profile={profile}
            guest={agency.guest}
            saves={{ crafts: crafts.length, flights: flights.length }}
            settings={settings}
            onUpdateSettings={updateSettings}
            onStart={enterGame}
            onCreate={handleCreate}
            onSignIn={handleSignIn}
            onGuest={handleGuest}
            onSignOut={handleSignOut}
            onImport={handleImport}
            onExport={exportAgencyJSON}
          />
        );
      case '/ksc':
        return (
          <SpaceCenter
            settings={settings}
            crafts={crafts}
            flights={flights}
            recordings={recordings}
            agencyName={agencyName}
            navigate={navigate}
            updateSettings={updateSettings}
            warp={settings.warp}
            onWarpChange={(value) => updateSettings({ warp: value })}
            onLaunch={startLaunch}
          />
        );
      case '/vab':
      case '/pad':
        return (
          <Editor
            key="vab"
            type="rocket"
            crafts={crafts}
            settings={settings}
            onSave={saveCraft}
            onDelete={deleteCraft}
            onLaunch={startLaunch}
            navigate={navigate}
          />
        );
      case '/sph':
      case '/runway':
        return (
          <Editor
            key="sph"
            type="plane"
            crafts={crafts}
            settings={settings}
            onSave={saveCraft}
            onDelete={deleteCraft}
            onLaunch={startLaunch}
            navigate={navigate}
          />
        );
      case '/rover':
        return <Rover navigate={navigate} settings={settings} />;
      case '/race':
        return <RaceCircuit craft={launch?.craft} onExit={() => navigate('/ksc')} />;
      case '/windtunnel':
        return (
          <WindTunnel
            craft={launch?.craft || crafts.find((c) => c.type === 'plane') || crafts[0]}
            onExit={() => navigate('/ksc')}
          />
        );
      case '/flight':
        return launch ? (
          <Flight
            key={`${launch.craft.id}-${launch.at}`}
            craft={launch.craft}
            launchSite={launch.launchSite}
            settings={settings}
            onComplete={completeFlight}
            onSaveRecording={saveRecording}
            navigate={navigate}
          />
        ) : (
          <div className="screen">
            <div className="empty-state">
              <h2>No vessel on the pad</h2>
              <p>Pick a rocket in the VAB or a spaceplane in the SPH, then hit launch.</p>
              <div className="row gap">
                <button className="btn primary" onClick={() => navigate('/vab')}>
                  Open VAB
                </button>
                <button className="btn" onClick={() => navigate('/sph')}>
                  Open SPH
                </button>
              </div>
            </div>
          </div>
        );
      case '/tracking':
        return (
          <Tracking
            crafts={crafts}
            flights={flights}
            onLaunch={startLaunch}
            onDelete={deleteCraft}
            navigate={navigate}
          />
        );
      case '/missions':
        return <Missions missions flights={flights} settings={settings} navigate={navigate} />;
      case '/rnd':
        return <RnD settings={settings} updateSettings={updateSettings} />;
      case '/planner':
        return <Planner crafts={crafts} settings={settings} navigate={navigate} />;
      case '/recordings':
        return <Recordings recordings={recordings} onDelete={deleteRecording} navigate={navigate} />;
      case '/flag':
        return <FlagScreen settings={settings} updateSettings={updateSettings} navigate={navigate} />;
      case '/settings':
        return (
          <SettingsScreen
            settings={settings}
            updateSettings={updateSettings}
            resetProgram={resetProgram}
            onReplayTutorial={() => updateTutorial({ step: 0, dismissed: false })}
            crafts={crafts}
            flights={flights}
            recordings={recordings}
          />
        );
      case '/astronauts':
        return <Astronauts settings={settings} flights={flights} navigate={navigate} />;
      case '/map':
        return <MapScreen flights={flights} settings={settings} navigate={navigate} />;
      default:
        return (
          <div className="screen">
            <div className="empty-state">
              <h2>Unknown screen</h2>
              <p>That console does not exist. Head back to the Space Center.</p>
              <button className="btn primary" onClick={() => navigate('/ksc')}>
                Return to KSC
              </button>
            </div>
          </div>
        );
    }
  }, [
    path,
    agency,
    agencyName,
    profile,
    crafts,
    settings,
    flights,
    recordings,
    launch,
    saveCraft,
    deleteCraft,
    startLaunch,
    completeFlight,
    saveRecording,
    deleteRecording,
    updateSettings,
    updateTutorial,
    resetProgram,
    navigate,
    enterGame,
    handleCreate,
    handleSignIn,
    handleGuest,
    handleSignOut,
    handleImport,
  ]);

  return (
    <div className={`app ${fullBleed ? 'app-full' : ''}`}>
      {!fullBleed && (
        <TopBar
          route={path}
          settings={settings}
          navigate={navigate}
          onControls={() => setShowControls(true)}
        />
      )}
      <main className={`app-main ${fullBleed ? 'app-main-full' : ''}`}>{screen}</main>
      {!fullBleed && (
        <footer className="app-footer">
          <span>Kerbal Space Center · reconstructed Vite + React + Three.js build</span>
          <span className="footer-note">
            All crafts, contracts and flights are saved in this browser only.
          </span>
        </footer>
      )}
      <ModManager />
      <ControlsOverlay open={showControls} onClose={() => setShowControls(false)} />
      {toast && (
        <div className="toast" role="status">
          {toast}
        </div>
      )}
      {!tutorial.dismissed && !fullBleed && (
        <Tutorial tutorial={tutorial} onUpdate={updateTutorial} />
      )}
    </div>
  );
}
