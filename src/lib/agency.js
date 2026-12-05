import { DEFAULT_FLAG } from './storage.js';

/**
 * Local Space Agency account store.
 *
 * Everything lives in localStorage: profiles (display name, agency name, flag,
 * password hash) plus which profile is active. There is no backend. The
 * password hash is an FNV-1a digest used only as a local profile lock — it is
 * not cryptographic protection and never leaves this browser.
 */

const KEY = 'ksc.agency.v1';

const EMPTY = {
  version: 1,
  profiles: [],
  activeId: null,
  lastPlayedId: null,
  guest: false,
};

const uid = () => `ag-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

function digest(salt, password) {
  let hash = 0x811c9dc5;
  const input = `${salt}::${password}`;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(16).padStart(8, '0');
}

const clean = (value, fallback = '') =>
  typeof value === 'string' ? value.trim().slice(0, 64) : fallback;

const cleanFlag = (flag) => ({
  name: clean(flag?.name, 'Kerbal Space Program') || 'Kerbal Space Program',
  color1: /^#[0-9a-f]{6}$/i.test(flag?.color1 || '') ? flag.color1 : DEFAULT_FLAG.color1,
  color2: /^#[0-9a-f]{6}$/i.test(flag?.color2 || '') ? flag.color2 : DEFAULT_FLAG.color2,
  emblem: clean(flag?.emblem, 'K').slice(0, 2) || 'K',
});

function normalizeProfile(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const name = clean(raw.name);
  if (!name) return null;
  return {
    id: typeof raw.id === 'string' && raw.id ? raw.id : uid(),
    name,
    agencyName: clean(raw.agencyName, `${name}'s Space Agency`) || `${name}'s Space Agency`,
    flag: cleanFlag(raw.flag),
    passHash: typeof raw.passHash === 'string' ? raw.passHash : '',
    salt: typeof raw.salt === 'string' ? raw.salt : '',
    createdAt: Number(raw.createdAt) || Date.now(),
    lastPlayedAt: Number(raw.lastPlayedAt) || 0,
  };
}

export function loadAgencyState() {
  if (typeof window === 'undefined') return { ...EMPTY };
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return { ...EMPTY };
    const parsed = JSON.parse(raw);
    const profiles = Array.isArray(parsed?.profiles)
      ? parsed.profiles.map(normalizeProfile).filter(Boolean)
      : [];
    return {
      version: 1,
      profiles,
      activeId: profiles.some((p) => p.id === parsed?.activeId) ? parsed.activeId : null,
      lastPlayedId: profiles.some((p) => p.id === parsed?.lastPlayedId) ? parsed.lastPlayedId : null,
      guest: Boolean(parsed?.guest),
    };
  } catch {
    return { ...EMPTY };
  }
}

export function saveAgencyState(state) {
  if (typeof window === 'undefined') return state;
  try {
    window.localStorage.setItem(KEY, JSON.stringify({ ...state, version: 1 }));
  } catch {
    /* storage unavailable — keep the in-memory state */
  }
  return state;
}

export const activeProfile = (state) =>
  state.profiles.find((profile) => profile.id === state.activeId) || null;

export const resumeProfile = (state) =>
  activeProfile(state) || state.profiles.find((profile) => profile.id === state.lastPlayedId) || null;

export function createProfile({ name, agencyName, password, flag }) {
  const state = loadAgencyState();
  const displayName = clean(name);
  if (displayName.length < 2) {
    return { ok: false, error: 'Enter a profile name with at least 2 characters.' };
  }
  if (state.profiles.some((profile) => profile.name.toLowerCase() === displayName.toLowerCase())) {
    return { ok: false, error: 'That profile name is already registered on this browser.' };
  }
  const secret = typeof password === 'string' ? password : '';
  if (secret.length > 0 && secret.length < 4) {
    return { ok: false, error: 'Use at least 4 characters for the profile password.' };
  }
  const salt = Math.random().toString(36).slice(2, 10);
  const profile = normalizeProfile({
    id: uid(),
    name: displayName,
    agencyName: clean(agencyName) || `${displayName}'s Space Agency`,
    flag: cleanFlag(flag),
    salt,
    passHash: secret ? digest(salt, secret) : '',
    createdAt: Date.now(),
    lastPlayedAt: Date.now(),
  });
  const next = {
    ...state,
    profiles: [...state.profiles, profile],
    activeId: profile.id,
    lastPlayedId: profile.id,
    guest: false,
  };
  return { ok: true, state: saveAgencyState(next), profile };
}

export function signInProfile({ name, password }) {
  const state = loadAgencyState();
  const displayName = clean(name);
  const profile = state.profiles.find(
    (item) => item.name.toLowerCase() === displayName.toLowerCase(),
  );
  if (!profile) {
    return { ok: false, error: 'No local profile with that name. Create an account first.' };
  }
  if (profile.passHash) {
    if (digest(profile.salt, typeof password === 'string' ? password : '') !== profile.passHash) {
      return { ok: false, error: 'Incorrect password for this profile.' };
    }
  }
  const updated = { ...profile, lastPlayedAt: Date.now() };
  const next = {
    ...state,
    profiles: state.profiles.map((item) => (item.id === profile.id ? updated : item)),
    activeId: profile.id,
    lastPlayedId: profile.id,
    guest: false,
  };
  return { ok: true, state: saveAgencyState(next), profile: updated };
}

export function startGuest() {
  const state = loadAgencyState();
  const next = { ...state, activeId: null, guest: true };
  return { ok: true, state: saveAgencyState(next), profile: null };
}

export function signOutAgency() {
  const state = loadAgencyState();
  return saveAgencyState({ ...state, activeId: null, guest: false });
}

export function updateProfile(patch) {
  const state = loadAgencyState();
  if (!state.activeId) return state;
  const next = {
    ...state,
    profiles: state.profiles.map((profile) =>
      profile.id === state.activeId
        ? normalizeProfile({
            ...profile,
            ...patch,
            flag: patch.flag ? cleanFlag(patch.flag) : profile.flag,
            lastPlayedAt: Date.now(),
          })
        : profile,
    ),
  };
  return saveAgencyState(next);
}

export function deleteProfile(id) {
  const state = loadAgencyState();
  const next = {
    ...state,
    profiles: state.profiles.filter((profile) => profile.id !== id),
    activeId: state.activeId === id ? null : state.activeId,
    lastPlayedId: state.lastPlayedId === id ? null : state.lastPlayedId,
  };
  return saveAgencyState(next);
}

export function exportAgencyJSON() {
  const state = loadAgencyState();
  return JSON.stringify(
    {
      app: 'kerbal-space-center',
      kind: 'agency-profile',
      version: 1,
      exportedAt: new Date().toISOString(),
      profiles: state.profiles.map((profile) => ({ ...profile, passHash: profile.passHash })),
    },
    null,
    2,
  );
}

export function importAgencyJSON(text) {
  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch {
    return { ok: false, error: 'That file is not valid JSON.' };
  }
  const incoming = Array.isArray(parsed) ? parsed : parsed?.profiles;
  if (!Array.isArray(incoming) || incoming.length === 0) {
    return { ok: false, error: 'No agency profiles found in that file.' };
  }
  const state = loadAgencyState();
  const merged = [...state.profiles];
  let imported = 0;
  for (const raw of incoming) {
    const profile = normalizeProfile(raw);
    if (!profile) continue;
    const index = merged.findIndex(
      (item) => item.id === profile.id || item.name.toLowerCase() === profile.name.toLowerCase(),
    );
    if (index >= 0) merged[index] = { ...merged[index], ...profile, id: merged[index].id };
    else merged.push(profile);
    imported += 1;
  }
  if (imported === 0) {
    return { ok: false, error: 'Those profile records were not readable.' };
  }
  const first = merged.find((profile) => profile.name === normalizeProfile(incoming[0])?.name);
  const next = saveAgencyState({
    ...state,
    profiles: merged,
    activeId: state.activeId || first?.id || null,
    lastPlayedId: state.lastPlayedId || first?.id || null,
  });
  return { ok: true, state: next, imported };
}
