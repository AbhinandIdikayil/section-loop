export interface Region {
  a: number;
  b: number;
}

export interface Settings {
  rate: number;
  hideSuggestions: boolean;
  hideComments: boolean;
}

export const DEFAULT_SETTINGS: Settings = {
  rate: 1,
  hideSuggestions: false,
  hideComments: false,
};

const SETTINGS_KEY = 'sectionloop:settings';
const regionKey = (videoId: string) => `sectionloop:region:${videoId}`;

// Only the playback rate is persisted. Hide suggestions / hide comments are session-only.
export async function loadSettings(): Promise<Settings> {
  const raw = await chrome.storage.sync.get(SETTINGS_KEY);
  const stored = raw[SETTINGS_KEY] ?? {};
  return { ...DEFAULT_SETTINGS, rate: stored.rate ?? DEFAULT_SETTINGS.rate };
}

export async function saveSettings(patch: Partial<Settings>): Promise<Settings> {
  const next = { ...(await loadSettings()), ...patch };
  await chrome.storage.sync.set({ [SETTINGS_KEY]: { rate: next.rate } });
  return next;
}

export async function loadRegion(videoId: string): Promise<Region | null> {
  const raw = await chrome.storage.sync.get(regionKey(videoId));
  const value = raw[regionKey(videoId)];
  if (value && Number.isFinite(value.a) && Number.isFinite(value.b) && value.b > value.a) {
    return { a: value.a, b: value.b };
  }
  return null;
}

export async function saveRegion(videoId: string, region: Region): Promise<void> {
  await chrome.storage.sync.set({ [regionKey(videoId)]: region });
}

export async function clearRegion(videoId: string): Promise<void> {
  await chrome.storage.sync.remove(regionKey(videoId));
}
