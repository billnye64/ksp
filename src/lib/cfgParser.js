/**
 * Real KSP `.cfg` part importer.
 *
 * Parses a standard `PART { ... }` configuration block into the simulator's part
 * schema: title, manufacturer, category, mass, dragModelType, RESOURCE amounts,
 * ModuleEngines maxThrust + atmosphereCurve, rescaleFactor and attachment nodes.
 *
 * The parser is deliberately tolerant: it strips `//` and `/* *\/` comments,
 * accepts `+PART` patches, quoted or unquoted values, and ignores MODULE blocks
 * it does not model (they are counted and reported instead).
 */

const CATEGORY_MAP = {
  pods: 'pods',
  command: 'pods',
  propulsion: 'engines',
  engines: 'engines',
  fueltank: 'tanks',
  fuel: 'tanks',
  payload: 'tanks',
  structural: 'structure',
  coupling: 'decouplers',
  aero: 'aero',
  aerodynamic: 'aero',
  utility: 'utility',
  science: 'science',
  none: 'utility',
  ground: 'gear',
  thermal: 'aero',
  communication: 'utility',
  electrical: 'utility',
  control: 'utility',
};

/** KSP resource names we can actually store on a part. */
const RESOURCE_ALIASES = {
  liquidfuel: 'LiquidFuel',
  oxidizer: 'Oxidizer',
  solidfuel: 'SolidFuel',
  monopropellant: 'MonoPropellant',
  xenongas: 'XenonGas',
  argongas: 'XenonGas',
  ablator: 'Ablator',
  electriccharge: 'ElectricCharge',
  ore: 'Ore',
  intakeair: 'IntakeAir',
};

export function stripComments(text) {
  return String(text || '')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/(^|[^:])\/\/[^\n]*/g, '$1');
}

/** Split `key = value` pairs and nested `NODE { ... }` blocks at one level. */
function parseBlock(body) {
  const entries = [];
  let i = 0;
  const text = body;

  while (i < text.length) {
    // skip whitespace and stray punctuation
    while (i < text.length && /[\s,;]/.test(text[i])) i += 1;
    if (i >= text.length) break;

    // read a token (key or node name)
    let start = i;
    while (i < text.length && !/[=\s{}]/.test(text[i])) i += 1;
    const key = text.slice(start, i).trim();
    if (!key) {
      i += 1;
      continue;
    }

    while (i < text.length && /\s/.test(text[i])) i += 1;

    if (text[i] === '=') {
      i += 1;
      while (i < text.length && /[ \t]/.test(text[i])) i += 1;
      let value = '';
      if (text[i] === '"' || text[i] === "'") {
        const quote = text[i];
        i += 1;
        start = i;
        while (i < text.length && text[i] !== quote) i += 1;
        value = text.slice(start, i);
        i += 1;
      } else {
        start = i;
        while (i < text.length && !/[\n{}]/.test(text[i])) i += 1;
        value = text.slice(start, i).trim();
      }
      entries.push({ type: 'pair', key, value });
      continue;
    }

    if (text[i] === '{') {
      // find the matching closing brace
      let depth = 0;
      start = i + 1;
      let j = i;
      for (; j < text.length; j += 1) {
        if (text[j] === '{') depth += 1;
        else if (text[j] === '}') {
          depth -= 1;
          if (depth === 0) break;
        }
      }
      const inner = text.slice(start, j);
      entries.push({ type: 'node', key, inner, children: parseBlock(inner) });
      i = j + 1;
      continue;
    }

    // stray token with no value
    entries.push({ type: 'pair', key, value: '' });
  }
  return entries;
}

const num = (value, fallback = 0) => {
  const parsed = Number.parseFloat(String(value ?? '').replace(/[^0-9.eE+-]/g, ''));
  return Number.isFinite(parsed) ? parsed : fallback;
};

const pairValue = (children, key) => {
  const found = children.find((entry) => entry.type === 'pair' && entry.key.toLowerCase() === key.toLowerCase());
  return found ? found.value : undefined;
};

const allPairs = (children, key) =>
  children.filter((entry) => entry.type === 'pair' && entry.key.toLowerCase() === key.toLowerCase());

const nodesOf = (children, key) =>
  children.filter((entry) => entry.type === 'node' && entry.key.toLowerCase() === key.toLowerCase());

/** Locate the first PART (or +PART) block in a .cfg document. */
export function extractPartBlock(text) {
  const clean = stripComments(text);
  const match = /(^|\s)\+?PART\s*\{/i.exec(clean);
  if (!match) return null;
  const open = clean.indexOf('{', match.index);
  let depth = 0;
  for (let i = open; i < clean.length; i += 1) {
    if (clean[i] === '{') depth += 1;
    else if (clean[i] === '}') {
      depth -= 1;
      if (depth === 0) return clean.slice(open + 1, i);
    }
  }
  return null;
}

const slug = (value) =>
  String(value || 'part')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 40) || 'part';

/**
 * Parse `.cfg` text into `{ def, report }`.
 * `def` is a ready-to-register part; `report` is the human-readable import log.
 */
export function parseKspCfg(text, options = {}) {
  const block = extractPartBlock(text);
  if (!block) {
    throw new Error('No PART { ... } block found. Paste a full KSP part config.');
  }
  const children = parseBlock(block);

  const name = pairValue(children, 'name') || 'ImportedPart';
  const title = pairValue(children, 'title') || name;
  const manufacturer = pairValue(children, 'manufacturer') || 'Unknown';
  const categoryRaw = pairValue(children, 'category') || 'Utility';
  const categoryKey = String(categoryRaw).toLowerCase().replace(/[^a-z]/g, '');
  const category = CATEGORY_MAP[categoryKey] || 'utility';
  const mass = num(pairValue(children, 'mass'), 0.1);
  const cost = num(pairValue(children, 'cost'), 100);
  const rescale = num(pairValue(children, 'rescaleFactor'), 1) || 1;
  const dragModelType = pairValue(children, 'dragModelType') || 'default';
  const techRequired = pairValue(children, 'TechRequired') || '';

  /* ------------------------------- resources ------------------------------- */
  const resources = {};
  const resourceReport = [];
  for (const node of nodesOf(children, 'RESOURCE')) {
    const resName = pairValue(node.children, 'name') || '';
    const maxAmount = num(pairValue(node.children, 'maxAmount'), 0);
    const key = RESOURCE_ALIASES[String(resName).toLowerCase().replace(/[^a-z]/g, '')];
    if (!key || maxAmount <= 0) {
      if (resName) resourceReport.push({ name: resName, amount: maxAmount, kept: false });
      continue;
    }
    resources[key] = (resources[key] || 0) + Math.round(maxAmount);
    resourceReport.push({ name: key, amount: Math.round(maxAmount), kept: true });
  }

  /* -------------------------------- engines -------------------------------- */
  const modules = nodesOf(children, 'MODULE');
  const engineModule = modules.find(
    (node) => String(pairValue(node.children, 'name') || '').toLowerCase() === 'moduleengines' ||
      String(pairValue(node.children, 'name') || '').toLowerCase() === 'moduleenginesfx',
  );
  let thrust = 0;
  let isp = 0;
  let ispVac = 0;
  if (engineModule) {
    thrust = num(pairValue(engineModule.children, 'maxthrust'), 0);
    const curve = nodesOf(engineModule.children, 'atmospherecurve')[0];
    if (curve) {
      const keys = allPairs(curve.children, 'key');
      for (const entry of keys) {
        const parts = String(entry.value).trim().split(/\s+/);
        const pressure = num(parts[0], 0);
        const ispAt = num(parts[1], 0);
        if (pressure <= 0.01) ispVac = ispAt;
        if (pressure >= 0.9) isp = ispAt;
      }
      if (!isp && keys.length) isp = num(String(keys[keys.length - 1].value).trim().split(/\s+/)[1], 0);
      if (!ispVac) ispVac = isp;
    }
  }

  /* ---------------------------------- nodes -------------------------------- */
  const nodeKeys = children.filter((entry) => entry.type === 'pair' && /^node_/i.test(entry.key));
  const stackKeys = nodeKeys.filter((entry) => /^node_stack_/i.test(entry.key));
  const radialKeys = nodeKeys.filter((entry) => /^node_attach$/i.test(entry.key));
  let radius = 0.625 * rescale;
  let height = 1 * rescale;
  const firstStack = stackKeys[0] ? String(stackKeys[0].value).split(',').map((v) => num(v, 0)) : null;
  if (firstStack && firstStack.length >= 5 && firstStack[4] > 0) radius = firstStack[4] * rescale;
  // measure the vertical span between the top and bottom stack nodes
  if (stackKeys.length >= 2) {
    const a = String(stackKeys[0].value).split(',').map((v) => num(v, 0));
    const b = String(stackKeys[stackKeys.length - 1].value).split(',').map((v) => num(v, 0));
    const span = Math.abs((a[1] || 0) - (b[1] || 0));
    if (span > 0.05) height = span * rescale;
  }

  const nodes = {
    top: stackKeys.some((entry) => /top/i.test(entry.key)) || stackKeys.length >= 1,
    bottom: stackKeys.some((entry) => /bottom/i.test(entry.key)) || stackKeys.length >= 2,
    radial: radialKeys.length > 0,
  };
  if (!nodes.top && !nodes.bottom && !nodes.radial) nodes.radial = true;

  /* ---------------------------------- shape -------------------------------- */
  let shape = 'tank';
  if (engineModule) shape = 'engine';
  else if (category === 'pods') shape = 'pod';
  else if (category === 'science') shape = 'science';
  else if (category === 'parachutes') shape = 'chute';
  else if (category === 'gear') shape = 'gear';
  else if (category === 'aero') shape = 'wing';
  else if (nodes.radial && !nodes.top && !nodes.bottom) shape = 'battery';

  const id = `cfg_${slug(name)}${options.suffix ? `_${options.suffix}` : ''}`;

  const def = {
    id,
    name: title,
    short: title.length > 22 ? `${title.slice(0, 20)}…` : title,
    category,
    description: `${manufacturer} · imported from .cfg${dragModelType !== 'default' ? ` · ${dragModelType}` : ''}${
      engineModule ? ` · ${Math.round(thrust)} kN` : ''
    }`,
    dryMass: Math.max(0.001, mass * rescale * rescale * rescale),
    resources,
    cost: Math.max(1, Math.round(cost)),
    height: Math.max(0.08, height),
    radius: Math.max(0.05, radius),
    shape,
    nodes,
    tech: null,
    thrust: thrust * rescale * rescale,
    thrustVac: thrust * rescale * rescale * 1.05,
    isp: isp || undefined,
    thrustIsp: ispVac || undefined,
    imported: true,
    cfg: {
      name,
      title,
      manufacturer,
      category: String(categoryRaw),
      mass,
      dragModelType,
      rescaleFactor: rescale,
      techRequired,
      resources: resourceReport,
      modules: modules.map((node) => pairValue(node.children, 'name')).filter(Boolean),
      thrust,
      isp,
      ispVac,
      nodeCount: nodeKeys.length,
    },
  };

  if (!def.thrust) {
    delete def.thrust;
    delete def.thrustVac;
  }

  const report = {
    name,
    title,
    manufacturer,
    category: def.category,
    mass: def.dryMass,
    rescale,
    dragModelType,
    thrust,
    isp,
    ispVac,
    resources: resourceReport,
    modules: def.cfg.modules,
    nodes: nodes,
    ignoredModules: def.cfg.modules.filter(
      (moduleName) => !['moduleengines', 'moduleenginesfx'].includes(String(moduleName).toLowerCase()),
    ),
  };

  return { def, report };
}

/**
 * Measure an uploaded .obj mesh so an imported part can be sized from real
 * geometry. Returns null when the text is not a usable Wavefront OBJ.
 */
export function measureObj(text) {
  if (!/^\s*(v|f|o|g)\s/m.test(String(text || ''))) return null;
  let minX = Infinity;
  let minY = Infinity;
  let minZ = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  let maxZ = -Infinity;
  let count = 0;
  for (const line of String(text).split('\n')) {
    if (line.startsWith('v ')) {
      const [, x, y, z] = line.trim().split(/\s+/);
      const nx = Number(x);
      const ny = Number(y);
      const nz = Number(z);
      if (!Number.isFinite(nx) || !Number.isFinite(ny) || !Number.isFinite(nz)) continue;
      minX = Math.min(minX, nx); maxX = Math.max(maxX, nx);
      minY = Math.min(minY, ny); maxY = Math.max(maxY, ny);
      minZ = Math.min(minZ, nz); maxZ = Math.max(maxZ, nz);
      count += 1;
    }
  }
  if (count < 3) return null;
  return {
    vertices: count,
    size: { x: maxX - minX, y: maxY - minY, z: maxZ - minZ },
    height: Math.max(maxY - minY, maxZ - minZ),
    radius: Math.max(maxX - minX, maxZ - minZ) / 2,
  };
}
