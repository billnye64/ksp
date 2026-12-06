/**
 * Kerbal Space Center — coastal peninsula layout.
 *
 * The centre sits on a green coastal plain: the ocean is to the east (+x),
 * the mountain range to the west (-x). Positions are ground-plane metres
 * [x, z]; `size` is [width, height, depth]. Terrain around the core is
 * flattened so every facility sits on level ground.
 */

export const CORE_GROUND = 1.6;
export const COAST_BASE = 202;

/** Coastline x for a given z (ocean lies east of this line). */
export function coastX(z) {
  return COAST_BASE + Math.sin(z * 0.011) * 24 + Math.sin(z * 0.027 + 1.2) * 8;
}

export const BUILDINGS = [
  {
    id: 'vab',
    name: 'Vehicle Assembly Building',
    short: 'VAB',
    route: '/vab',
    kind: 'vab',
    position: [-90, -70],
    size: [46, 54, 44],
    accent: '#5aa9e6',
    description: 'Design, stage and balance rockets in the towering assembly hall.',
    status: 'Operational',
    staff: '184 engineers',
  },
  {
    id: 'pad',
    name: 'Launch Pad',
    short: 'Pad',
    route: '/pad',
    kind: 'pad',
    position: [130, -40],
    size: [34, 6, 34],
    accent: '#f6e05e',
    description: 'Elevated octagonal pad with blast trench, gantry and water deluge tower.',
    status: 'Ready',
    staff: '32 pad crew',
  },
  {
    id: 'sph',
    name: 'Spaceplane Hangar',
    short: 'SPH',
    route: '/sph',
    kind: 'sph',
    position: [0, 60],
    size: [46, 18, 40],
    accent: '#62c9f5',
    description: 'Barrel-roof hangar with side control tower, taxiway and the coastal runway.',
    status: 'Operational',
    staff: '96 engineers',
  },
  {
    id: 'runway',
    name: 'Runway',
    short: 'Runway',
    route: '/runway',
    kind: 'runway',
    position: [95, 112],
    size: [200, 0.8, 28],
    accent: '#62c9f5',
    description: 'East-west asphalt runway with threshold bars and approach lights over the coast.',
    status: 'Ready',
    staff: '14 tower crew',
  },
  {
    id: 'astronaut',
    name: 'Astronaut Complex',
    short: 'Astronauts',
    route: '/astronauts',
    kind: 'astronaut',
    position: [-80, 60],
    size: [40, 14, 26],
    accent: '#8fe36b',
    description: 'Crescent crew quarters with glass atrium and the flag plaza.',
    status: 'Operational',
    staff: '21 kerbonauts',
  },
  {
    id: 'rnd',
    name: 'Research and Development',
    short: 'R&D',
    route: '/rnd',
    kind: 'rnd',
    position: [-165, -4],
    size: [34, 12, 26],
    accent: '#a78bfa',
    description: 'Geodesic science domes, elevated walkways and the wind tunnel bridge.',
    status: 'Operational',
    staff: '63 scientists',
  },
  {
    id: 'windtunnel',
    name: 'Aerodynamics Wind Tunnel',
    short: 'Wind Tunnel',
    route: '/windtunnel',
    kind: 'windtunnel',
    position: [-150, 44],
    size: [30, 12, 20],
    accent: '#62c9f5',
    description: 'Illuminated test chamber with a 350 km/h turbine fan, smoke streamlines and live aero telemetry.',
    status: 'Ready',
    staff: '11 aerodynamicists',
  },
  {
    id: 'tracking',
    name: 'Tracking Station',
    short: 'Tracking',
    route: '/tracking',
    kind: 'tracking',
    position: [120, -150],
    size: [30, 10, 26],
    accent: '#62c9f5',
    description: 'Three rotating parabolic dishes beside the control bunker.',
    status: 'Operational',
    staff: '18 flight controllers',
  },
  {
    id: 'admin',
    name: 'Administration Building',
    short: 'Admin',
    route: '/settings',
    kind: 'admin',
    position: [-24, -128],
    size: [30, 15, 22],
    accent: '#8fe36b',
    description: 'Pillared administration hall with reflecting pool and program records.',
    status: 'Operational',
    staff: '40 administrators',
  },
  {
    id: 'mission',
    name: 'Mission Control',
    short: 'Missions',
    route: '/missions',
    kind: 'mission',
    position: [18, -128],
    size: [26, 12, 20],
    accent: '#8fe36b',
    description: 'Compact flight control centre beside the VAB, watching every launch.',
    status: 'Operational',
    staff: '27 controllers',
  },
  {
    id: 'flag',
    name: 'Flag Pole',
    short: 'Flag',
    route: '/flag',
    kind: 'flag',
    position: [-40, -78],
    size: [0.5, 12, 0.5],
    accent: '#8fe36b',
    description: 'Choose the agency flag that flies over the center.',
    status: 'Operational',
  },
];

export const BUILDING_MAP = Object.fromEntries(BUILDINGS.map((b) => [b.id, b]));

/**
 * Ground connections. kind drives the surface material:
 *  - gravel  : the wide Crawlerway between the VAB and the pad
 *  - paved   : ordinary facility road with a centre line
 *  - taxiway : wide asphalt link from the SPH to the runway
 */
export const ROADS = [
  // The wide gravel Crawlerway: VAB out to the launch pad
  { from: [-90, -44], to: [130, -40], kind: 'gravel', width: 26 },
  // VAB down to administration and mission control
  { from: [-90, -96], to: [-24, -116], kind: 'paved', width: 9 },
  { from: [-24, -116], to: [18, -120], kind: 'paved', width: 8 },
  // Administration north to the astronaut complex
  { from: [-24, -128], to: [-64, 16], kind: 'paved', width: 9 },
  { from: [-64, 16], to: [-80, 44], kind: 'paved', width: 9 },
  // Astronaut complex across to the SPH
  { from: [-58, 60], to: [-24, 60], kind: 'paved', width: 9 },
  // SPH taxiway out to the runway
  { from: [23, 60], to: [68, 60], kind: 'taxiway', width: 16 },
  { from: [68, 60], to: [68, 96], kind: 'taxiway', width: 16 },
  // Pad south to the tracking station
  { from: [130, -24], to: [120, -138], kind: 'paved', width: 9 },
  // VAB west to R&D
  { from: [-90, -70], to: [-152, -12], kind: 'paved', width: 9 },
  // Mission control to tracking
  { from: [18, -118], to: [112, -146], kind: 'paved', width: 8 },
  // R&D north to the aerodynamics wind tunnel
  { from: [-152, -12], to: [-150, 32], kind: 'paved', width: 8 },
  // Wind tunnel across to the SPH apron (aero testing route)
  { from: [-136, 44], to: [-26, 52], kind: 'paved', width: 8 },
  // Flag plaza beside the VAB
  { from: [-88, -76], to: [-42, -78], kind: 'paved', width: 6 },
];

/**
 * Where a launched vessel appears.
 * VAB rockets stand on the launch mount above the pad deck; SPH spaceplanes
 * spawn on the western threshold of the runway pointing east down the centreline.
 */
export const LAUNCH_SITES = {
  pad: {
    id: 'pad',
    label: 'Launch Pad',
    position: [128.5, CORE_GROUND + 11.6, -39],
    vertical: true,
  },
  runway: {
    id: 'runway',
    label: 'Runway · west threshold',
    position: [6, CORE_GROUND + 0.5, 112],
    vertical: false,
  },
  circuit: {
    id: 'circuit',
    label: 'Race Circuit · start/finish grid',
    position: [0, CORE_GROUND + 0.4, -150],
    vertical: false,
  },
};

/**
 * Pick the launch site for a craft: F1/GT cars roll onto the race circuit grid,
 * SPH spaceplanes take the runway threshold, everything else stands on the pad.
 */
export function launchSiteFor(craft) {
  if (craft?.type === 'car') return LAUNCH_SITES.circuit;
  return craft?.type === 'plane' ? LAUNCH_SITES.runway : LAUNCH_SITES.pad;
}

export const NAV_ITEMS = [
  { route: '/ksc', label: 'Space Center', icon: 'home' },
  { route: '/vab', label: 'VAB', icon: 'rocket' },
  { route: '/sph', label: 'SPH', icon: 'plane' },
  { route: '/tracking', label: 'Tracking', icon: 'radar' },
  { route: '/missions', label: 'Missions', icon: 'flag' },
  { route: '/rnd', label: 'R&D', icon: 'flask' },
  { route: '/planner', label: 'Planner', icon: 'route' },
  { route: '/recordings', label: 'Recordings', icon: 'video' },
];

/** Kerbals on the roster (local, no backend). */
export const KERBALS = [
  { id: 'jeb', name: 'Jebediah Kerman', role: 'Pilot', missions: 14, courage: 0.9, stupidity: 0.4 },
  { id: 'bill', name: 'Bill Kerman', role: 'Engineer', missions: 9, courage: 0.6, stupidity: 0.2 },
  { id: 'bob', name: 'Bob Kerman', role: 'Scientist', missions: 8, courage: 0.4, stupidity: 0.3 },
  { id: 'val', name: 'Valentina Kerman', role: 'Pilot', missions: 11, courage: 0.85, stupidity: 0.15 },
  { id: 'gene', name: 'Gene Kerman', role: 'Flight Director', missions: 21, courage: 0.7, stupidity: 0.1 },
  { id: 'wernher', name: 'Wernher von Kerman', role: 'Chief Engineer', missions: 3, courage: 0.5, stupidity: 0.05 },
];
