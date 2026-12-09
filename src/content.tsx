import { render, h } from 'preact';
import { Panel } from './panel';
import css from './panel.css?inline';
import {
  getVideoId,
  getVideoElement,
  isElementVisible,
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

const DEBUG = true;
const log = (...args: unknown[]) => {
  if (DEBUG) console.log('[SectionLoop]', ...args);
};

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
// Panel starts hidden on each page load — the action-row button is the visible entry point.
let panelVisible = false;
let timeupdateHandler: (() => void) | null = null;
let metadataHandler: (() => void) | null = null;
let rateHandler: (() => void) | null = null;

function describeElement(el: Element | null): string {
  const chain: string[] = [];
  let cur: Element | null = el;
  for (let depth = 0; depth < 5 && cur; depth++) {
    const id = cur.id ? `#${cur.id}` : '';
    chain.push(`${cur.tagName.toLowerCase()}${id}`);
    cur = cur.parentElement;
  }
  return chain.join(' < ');
}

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
  videoWaitObserver?.disconnect();
  videoWaitObserver = null;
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

let videoWaitObserver: MutationObserver | null = null;

function attachVideoListeners(): void {
  detachVideoListeners();
  const video = getVideo();
  if (!video) {
    // Video element not rendered yet (early in the SPA lifecycle) — attach as soon as it appears.
    log('attachVideoListeners: video not in DOM yet, waiting…');
    videoWaitObserver?.disconnect();
    videoWaitObserver = new MutationObserver(() => {
      if (getVideo()) {
        videoWaitObserver?.disconnect();
        videoWaitObserver = null;
        attachVideoListeners();
      }
    });
    videoWaitObserver.observe(document.body, { childList: true, subtree: true });
    return;
  }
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
    if (persist && state.videoId) void clearRegion(state.videoId).catch((err) => log('clearRegion failed', err));
  } else if (persist && state.videoId) {
    void saveRegion(state.videoId, region).catch((err) => log('saveRegion failed', err));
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
        if (state.videoId) void clearRegion(state.videoId).catch((err) => log('clearRegion failed', err));
        state.looping = false;
        state.region = state.duration > 0 ? { a: 0, b: state.duration } : null;
        rerender();
      },
      onRegionChange: (region: Region) => setRegion(region),
      onRateChange: (rate: number) => {
        state.settings = { ...state.settings, rate };
        void saveSettings({ rate }).catch((err) => log('saveSettings failed', err));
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

let cancelPanelWait: (() => void) | null = null;

function mountPanel(): void {
  cancelPanelWait?.();
  cancelPanelWait = waitForAnchor((anchor) => {
    cancelPanelWait = null;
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

// Prevents stacking up parallel waitForActionBar observers when
// ensureActionButton fires repeatedly before the row exists.
let insertPending = false;
let cancelActionBarWait: (() => void) | null = null;

function mountActionButton(): void {
  if (insertPending) {
    log('mountActionButton() already waiting for the action bar — skipping');
    return;
  }
  if (actionBtn?.isConnected && isElementVisible(actionBtn)) return;
  insertPending = true;
  const pendingTimer = window.setTimeout(() => {
    insertPending = false;
    cancelActionBarWait = null;
  }, 10_000); // don't get stuck if the row never appears
  log('mountActionButton() called; waiting for action bar…');
  cancelActionBarWait = waitForActionBar((slot) => {
    insertPending = false;
    cancelActionBarWait = null;
    window.clearTimeout(pendingTimer);
    log(
      'slot found. parent =',
      slot.parent.tagName,
      '| anchor =',
      slot.after?.tagName ?? '(none → appending at end)'
    );
    if (actionBtn?.isConnected && isElementVisible(actionBtn) && actionBtn.parentElement === slot.parent) {
      log('button already connected and visible — skipping insert');
      return;
    }
    if (!actionBtn) actionBtn = createActionButton();
    actionBtn.classList.toggle('sl-on', panelVisible);
    actionBtn.setAttribute('aria-pressed', String(panelVisible));
    if (slot.after && slot.after.parentElement === slot.parent) {
      slot.after.insertAdjacentElement('afterend', actionBtn);
      log('inserted AFTER', slot.after.tagName);
    } else {
      slot.parent.appendChild(actionBtn);
      log('appended to end of', slot.parent.tagName);
    }
    log('insert done. isConnected =', actionBtn.isConnected, '| parent chain:', describeElement(actionBtn.parentElement));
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
  btn.className = 'sl-action-btn';
  btn.type = 'button';
  btn.title = 'Toggle SectionLoop panel';
  btn.setAttribute('aria-label', 'Toggle SectionLoop panel');
  btn.setAttribute('aria-pressed', 'false');
  btn.innerHTML =
    '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M7 7h10v3l4-4-4-4v3H5v6h2V7zm10 10H7v-3l-4 4 4 4v-3h12v-6h-2v4z" fill="currentColor"/></svg>';
  btn.addEventListener('click', togglePanel);
  return btn;
}

// Incremented on every navigation/teardown so async boot() results can be discarded if stale.
let bootGeneration = 0;

function teardown(): void {
  log('teardown()', { videoId: state.videoId, hadButton: !!actionBtn, buttonConnected: actionBtn?.isConnected });
  bootGeneration++; // invalidate any in-flight boot()
  cancelActionBarWait?.(); // drop any pending wait for the action row
  cancelActionBarWait = null;
  insertPending = false;
  cancelPanelWait?.(); // drop any pending wait for the panel anchor
  cancelPanelWait = null;
  detachVideoListeners();
  actionBtn?.remove(); // drop our node even if YouTube left it in a stale row
  actionBtn = null;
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

async function boot(): Promise<void> {
  const gen = ++bootGeneration;
  const videoId = getVideoId();
  log('boot() videoId =', videoId, '| panelVisible =', panelVisible, '| gen =', gen);
  if (!videoId) return;
  mountActionButton();

  state.videoId = videoId;
  // Only the playback rate is persisted; hide toggles are session-only.
  const persisted = await loadSettings();
  if (gen !== bootGeneration) return log('boot() stale after settings load — dropping', { gen });
  state.settings = { ...state.settings, rate: persisted.rate };
  applyHideStyles(state.settings.hideSuggestions, state.settings.hideComments);

  const saved = await loadRegion(videoId);
  if (gen !== bootGeneration) return log('boot() stale after region load — dropping', { gen });
  state.region = saved; // restored markers, loop stays off
  state.looping = false;

  attachVideoListeners(); // every navigation, independent of panel visibility
  applyRate();

  if (panelVisible) mountPanel();
}

// YouTube rebuilds the action row on SPA navigation and can drop our inserted
// button. Watch for that and re-insert it (throttled).
let ensureScheduled = false;
function ensureActionButton(): void {
  if (ensureScheduled) return;
  ensureScheduled = true;
  window.setTimeout(() => {
    ensureScheduled = false;
    if (!getVideoId()) {
      log('ensureActionButton: not a watch page, skip');
      return;
    }
    if (actionBtn && actionBtn.isConnected && isElementVisible(actionBtn)) {
      return; // present and visible — nothing to do
    }
    log('ensureActionButton: button missing → re-inserting', { hadRef: !!actionBtn, videoId: getVideoId() });
    mountActionButton();
  }, 400);
}

async function start(): Promise<void> {
  injectStyles();
  const buttonKeeper = new MutationObserver(() => {
    if (getVideoId()) ensureActionButton();
  });
  buttonKeeper.observe(document.body, { childList: true, subtree: true });
  watchPlaylistPanel(() => {
    applyHideStyles(state.settings.hideSuggestions, state.settings.hideComments);
  });
  await boot();
  // YouTube is a single-page app: re-run on every navigation.
  window.addEventListener('yt-navigate-finish', () => {
    teardown();
    void boot();
    ensureActionButton();
  });
  window.addEventListener('pageshow', ensureActionButton); // back/forward cache restores
  // Backstop: even with zero DOM mutations, re-check once a second.
  window.setInterval(() => {
    if (getVideoId() && (!actionBtn || !actionBtn.isConnected || !isElementVisible(actionBtn))) {
      ensureActionButton();
    }
  }, 1000);
}

void start();
