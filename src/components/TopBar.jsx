import {
  Coins,
  Flag,
  FlaskConical,
  Home,
  Map,
  Plane,
  Radar,
  Rocket,
  Route,
  Settings,
  Star,
  Users,
  Video,
} from 'lucide-react';
import { NAV_ITEMS } from '../data/buildings.js';

const ICONS = {
  home: Home,
  rocket: Rocket,
  plane: Plane,
  radar: Radar,
  flag: Flag,
  flask: FlaskConical,
  route: Route,
  video: Video,
  map: Map,
  users: Users,
};

const EXTRA_NAV = [
  { route: '/map', label: 'Map', icon: 'map' },
  { route: '/astronauts', label: 'Crew', icon: 'users' },
  { route: '/flag', label: 'Flag', icon: 'flag' },
];

const formatFunds = (value) =>
  `₡${Math.round(value).toLocaleString('en-US')}`;

export default function TopBar({ route, settings, navigate, onControls }) {
  const items = [...NAV_ITEMS, ...EXTRA_NAV];
  return (
    <header className="topbar">
      <button className="brand" onClick={() => navigate('/')} aria-label="Kerbal Space Center home">
        <span className="brand-mark">KSC</span>
        <span className="brand-text">
          <strong>Kerbal Space Center</strong>
          <small>{settings.mode === 'sandbox' ? 'Sandbox Program' : 'Career Program'}</small>
        </span>
      </button>

      <nav className="topnav" aria-label="Facilities">
        {items.map((item) => {
          const Icon = ICONS[item.icon] || Home;
          const active = route === item.route;
          return (
            <button
              key={item.route}
              className={`topnav-item ${active ? 'active' : ''}`}
              onClick={() => navigate(item.route)}
              aria-current={active ? 'page' : undefined}
            >
              <Icon size={15} strokeWidth={1.8} />
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>

      <div className="topstats">
        <span className="stat-chip funds" title="Funds">
          <Coins size={14} />
          {formatFunds(settings.funds)}
        </span>
        <span className="stat-chip science" title="Science">
          <FlaskConical size={14} />
          {settings.science}
        </span>
        <span className="stat-chip rep" title="Reputation">
          <Star size={14} />
          {settings.reputation}
        </span>
        <button
          className="icon-btn controls-badge"
          onClick={() => onControls?.()}
          title="Controls & keybinds (C)"
          aria-label="Controls and keybinds"
        >
          <kbd>C</kbd>
          <span>CONTROLS</span>
        </button>
        <button
          className="icon-btn"
          onClick={() => navigate('/settings')}
          title="Settings"
          aria-label="Settings"
        >
          <Settings size={17} />
        </button>
      </div>
    </header>
  );
}
