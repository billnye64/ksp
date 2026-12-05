import { useCallback, useEffect, useMemo, useState } from 'react';
import { useHashRoute } from './hooks/useHashRoute.js';
import * as store from './lib/storage.js';
import TopBar from './components/TopBar.jsx';
import SpaceCenter from './components/SpaceCenter.jsx';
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

const TITLES = {
  '/': 'Space Center',
  '/vab': 'Vehicle Assembly Building',
  '/sph': 'Spaceplane Hangar',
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
};

export default function App() {
  const [route, navigate] = useHashRoute();
  const [settings, setSettings] = useState(() => store.loadSettings());
  const [crafts, setCrafts] = useState(() => store.loadCrafts());
  const [flights, setFlights] = useState(() => store.loadFlights());
  const [recordings, setRecordings] = useState(() => store.loadRecordings());
  const [tutorial, setTutorial] = useState(() => store.loadTutorial());
  const [launch, setLaunch] = useState(null);
  const [toast, setToast] = useState(null);

  const path = route.split('?')[0];

  useEffect(() => {
    document.title = `${TITLES[path] || 'Space Center'} — KSP Simulator`;
  }, [path]);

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
    (craft) => {
      setLaunch({ craft, at: Date.now() });
      navigate('/flight');
    },
    [navigate],
  );

  const completeFlight = useCallback((summary) => {
    const result = store.recordFlight(summary);
    setFlights(result.flights);
    setSettings(result.settings);
    if (result.newlyCompleted.length > 0) {
      setToast(`Contract complete: ${result.newlyCompleted.length} new mission${result.newlyCompleted.length > 1 ? 's' : ''} archived.`);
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

  const screen = useMemo(() => {
    switch (path) {
      case '/vab':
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
      case '/flight':
        return launch ? (
          <Flight
            key={`${launch.craft.id}-${launch.at}`}
            craft={launch.craft}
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
      case '/':
        return (
          <SpaceCenter
            settings={settings}
            crafts={crafts}
            flights={flights}
            recordings={recordings}
            navigate={navigate}
            updateSettings={updateSettings}
            warp={settings.warp}
            onWarpChange={(value) => updateSettings({ warp: value })}
          />
        );
      default:
        return (
          <div className="screen">
            <div className="empty-state">
              <h2>Unknown screen</h2>
              <p>That console does not exist. Head back to the Space Center.</p>
              <button className="btn primary" onClick={() => navigate('/')}>
                Return to KSC
              </button>
            </div>
          </div>
        );
    }
  }, [
    path,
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
  ]);

  return (
    <div className={`app ${path === '/flight' ? 'app-flight' : ''}`}>
      {path !== '/flight' && (
        <TopBar route={path} settings={settings} navigate={navigate} />
      )}
      <main className="app-main">{screen}</main>
      {path !== '/flight' && (
        <footer className="app-footer">
          <span>Kerbal Space Center · reconstructed Vite + React + Three.js build</span>
          <span className="footer-note">All crafts, contracts and flights are saved in this browser only.</span>
        </footer>
      )}
      {toast && (
        <div className="toast" role="status">
          {toast}
        </div>
      )}
      {!tutorial.dismissed && path !== '/flight' && (
        <Tutorial tutorial={tutorial} onUpdate={updateTutorial} />
      )}
    </div>
  );
}
