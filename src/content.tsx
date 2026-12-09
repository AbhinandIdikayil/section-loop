import { render, h } from 'preact';
import { Panel } from './panel';
import css from './panel.css?inline';
import {
  getVideoId,
  getVideoElement,
  waitForAnchor,
  waitForActionBar,
  applyHideStyles,
  watchPlaylistPanel,
} from './youtube-dom';
import {
  loadRegion,
  saveRegion,
  clearRegion,
  loadSettings,
  saveSettings,
  type Region,
  type Settings,
} from './storage';

const CONTAINER_ID = 'sectionloop-panel-root';

interface AppState {
  videoId: string | null;
  region: Region | null;
  looping: boolean;
  settings: Settings;
  duration: number;
}

const state: AppState = {
  videoId: null,
  region: null,
  looping: false,
  settings: { rate: 1, hideSuggestions: false, hideComments: false },
  duration: 0,
};

let container: HTMLDivElement | null = null;
let actionBtn: HTMLButtonElement | null = null;
let panelVisible = true;
let timeupdateHandler: (() => void) | null = null;
let metadataHandler: (() => void) | null = null;
let rateHandler: (() => void) | null = null;

function getVideo(): HTMLVideoElement | null {
  return getVideoElement();
}

function seekToStart(): void {
  const video = getVideo();
  if (video && state.region) video.currentTime = state.region.a;
}

function applyRate(): void {
  const video = getVideo();
  if (video) video.playbackRate = state.settings.rate;
}

/** Until the user touches anything, the region spans the whole video (A at 0, B at end). */
function ensureDefaultRegion(): void {
  if (!state.region && state.duration > 0) {
    state.region = { a: 0, b: state.duration };
  }
}

function detachVideoListeners(): void {
  const video = getVideo();
  if (video) {
    if (timeupdateHandler) video.removeEventListener('timeupdate', timeupdateHandler);
    if (metadataHandler) video.removeEventListener('loadedmetadata', metadataHandler);
  }
  if (rateHandler) {
    document.removeEventListener('ratechange', rateHandler, true);
    rateHandler = null;
  }
  timeupdateHandler = null;
  metadataHandler = null;
}

function attachVideoListeners(): void {
  const video = getVideo();
  if (!video) return;
  timeupdateHandler = () => {
    if (!state.looping || !state.region) return;
    if (video.currentTime >= state.region.b - 0.05) {
      video.currentTime = state.region.a;
    }
  };
  metadataHandler = () => {
    state.duration = Number.isFinite(video.duration) ? video.duration : 0;
    ensureDefaultRegion();
    applyRate();
    rerender();
  };
  // YouTube can reset the rate on its own UI events; reapply ours.
  rateHandler = () => {
    if (Math.abs(video.playbackRate - state.settings.rate) > 0.01) {
      video.playbackRate = state.settings.rate;
    }
  };
  video.addEventListener('timeupdate', timeupdateHandler);
  video.addEventListener('loadedmetadata', metadataHandler);
  document.addEventListener('ratechange', rateHandler, true);
  state.duration = Number.isFinite(video.duration) ? video.duration : 0;
  ensureDefaultRegion();
}

function setRegion(region: Region | null, opts: { persist?: boolean } = {}): void {
  const { persist = true } = opts;
  if (region && region.a > region.b) region = { a: region.b, b: region.a }; // auto-swap
  if (region && region.b - region.a < 0.1) region = { a: region.a, b: region.a + 0.1 };
  state.region = region;
  if (!region) {
    state.looping = false;
    if (persist && state.videoId) void clearRegion(state.videoId);
  } else if (persist && state.videoId) {
    void saveRegion(state.videoId, region);
  }
  rerender();
}

function rerender(): void {
  if (!container) return;
  const videoId = state.videoId;
  if (!videoId) return;
  render(
    h(Panel, {
      videoId,
      region: state.region,
      looping: state.looping,
      settings: state.settings,
      duration: state.duration,
      getCurrentTime: () => getVideo()?.currentTime ?? 0,
      onSetA: () => {
        const t = getVideo()?.currentTime ?? 0;
        const b = state.region?.b ?? (state.duration > t ? state.duration : t + 1);
        setRegion({ a: t, b }); // swap handles b < a
      },
      onSetB: () => {
        const t = getVideo()?.currentTime ?? 0;
        setRegion({ a: state.region?.a ?? 0, b: t }); // swap handles b < a
      },
      onToggleLoop: () => {
        if (!state.region) return;
        state.looping = !state.looping;
        if (state.looping) seekToStart();
        rerender();
      },
      onClear: () => {
        // Reset to the default full-video region and drop any persisted region.
        if (state.videoId) void clearRegion(state.videoId);
        state.looping = false;
        state.region = state.duration > 0 ? { a: 0, b: state.duration } : null;
        rerender();
      },
      onRegionChange: (region: Region) => setRegion(region),
      onRateChange: (rate: number) => {
        state.settings = { ...state.settings, rate };
        void saveSettings({ rate });
        applyRate();
        rerender();
      },
      onToggleHideSuggestions: () => {
        state.settings = { ...state.settings, hideSuggestions: !state.settings.hideSuggestions };
        applyHideStyles(state.settings.hideSuggestions, state.settings.hideComments);
        rerender();
      },
      onToggleHideComments: () => {
        state.settings = { ...state.settings, hideComments: !state.settings.hideComments };
        applyHideStyles(state.settings.hideSuggestions, state.settings.hideComments);
        rerender();
      },
    }),
    container
  );
}

function injectStyles(): void {
  if (document.getElementById('sectionloop-panel-style')) return;
  const style = document.createElement('style');
  style.id = 'sectionloop-panel-style';
  style.textContent = css;
  document.head.appendChild(style);
}

function mountPanel(): void {
  waitForAnchor((anchor) => {
    if (container?.isConnected) {
      rerender();
      return;
    }
    injectStyles();
    if (!container) {
      container = document.createElement('div');
      container.id = CONTAINER_ID;
      attachVideoListeners();
    }
    anchor.before(container); // between channel row and description
    applyRate();
    rerender();
  });
}

function mountActionButton(): void {
  waitForActionBar((slot) => {
    if (actionBtn?.isConnected) return;
    if (!actionBtn) actionBtn = createActionButton();
    actionBtn.classList.toggle('sl-on', panelVisible);
    actionBtn.setAttribute('aria-pressed', String(panelVisible));
    if (slot.after && slot.after.parentElement === slot.parent) {
      slot.after.insertAdjacentElement('afterend', actionBtn);
    } else {
      slot.parent.appendChild(actionBtn);
    }
  });
}

function togglePanel(): void {
  panelVisible = !panelVisible;
  actionBtn?.classList.toggle('sl-on', panelVisible);
  actionBtn?.setAttribute('aria-pressed', String(panelVisible));
  if (!panelVisible) {
    container?.remove(); // keep state + listeners; just detach the view
    return;
  }
  if (state.videoId) mountPanel();
}

function createActionButton(): HTMLButtonElement {
  const btn = document.createElement('button');
  btn.className = 'sl-action-btn sl-on';
  btn.type = 'button';
  btn.title = 'Toggle SectionLoop panel';
  btn.setAttribute('aria-label', 'Toggle SectionLoop panel');
  btn.setAttribute('aria-pressed', 'true');
  btn.innerHTML =
    '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M7 7h10v3l4-4-4-4v3H5v6h2V7zm10 10H7v-3l-4 4 4 4v-3h12v-6h-2v4z" fill="currentColor"/></svg>';
  btn.addEventListener('click', togglePanel);
  return btn;
}

async function boot(): Promise<void> {
  const videoId = getVideoId();
  if (!videoId) return;
  mountActionButton();

  state.videoId = videoId;
  // Only the playback rate is persisted; hide toggles are session-only.
  const persisted = await loadSettings();
  state.settings = { ...state.settings, rate: persisted.rate };
  applyHideStyles(state.settings.hideSuggestions, state.settings.hideComments);

  const saved = await loadRegion(videoId);
  state.region = saved; // restored markers, loop stays off
  state.looping = false;

  if (panelVisible) mountPanel();
}

function teardown(): void {
  detachVideoListeners();
  actionBtn = null; // old DOM node is discarded by YouTube's SPA navigation
  if (container) {
    render(null, container);
    container.remove();
    container = null;
  }
  state.videoId = null;
  state.region = null;
  state.looping = false;
  state.duration = 0;
}

async function start(): Promise<void> {
  injectStyles();
  watchPlaylistPanel(() => {
    applyHideStyles(state.settings.hideSuggestions, state.settings.hideComments);
  });
  await boot();
  // YouTube is a single-page app: re-run on every navigation.
  window.addEventListener('yt-navigate-finish', () => {
    teardown();
    void boot();
  });
}

void start();
