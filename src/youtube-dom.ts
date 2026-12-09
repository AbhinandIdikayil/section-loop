const STYLE_ID = 'sectionloop-hide-style';

export function getVideoId(): string | null {
  return new URLSearchParams(window.location.search).get('v');
}

export function getVideoElement(): HTMLVideoElement | null {
  return document.querySelector<HTMLVideoElement>('video.html5-main-video') ?? document.querySelector('video');
}

/** Slot in YouTube's action row (like/dislike/share) for our toggle button. */
export interface ActionBarSlot {
  parent: Element;
  after: Element | null; // insert right after this element (the like/dislike cluster)
}

const DEBUG = true;
const log = (...args: unknown[]) => {
  if (DEBUG) console.log('[SectionLoop]', ...args);
};

export function findActionBarSlot(): ActionBarSlot | null {
  const row = document.querySelector('#top-level-buttons-computed');
  if (!row) {
    log('findActionBarSlot: #top-level-buttons-computed NOT found');
    return null;
  }
  const likeDislike =
    row.querySelector('segmented-like-dislike-button-view-model') ??
    row.querySelector('ytd-segmented-like-dislike-button-renderer') ??
    row.querySelector('yt-segmented-like-dislike-button-view-model') ??
    row.querySelector('#like-button');
  log('findActionBarSlot: row found, likeDislike anchor =', likeDislike ? likeDislike.tagName.toLowerCase() : 'NONE');
  return { parent: row, after: likeDislike ?? null };
}

/** Wait until the action row exists (renders asynchronously), then report the slot. */
export function waitForActionBar(cb: (slot: ActionBarSlot) => void): void {
  const tryInsert = (via: string) => {
    const slot = findActionBarSlot();
    if (slot) {
      log('waitForActionBar: slot resolved via', via);
      cb(slot);
      return true;
    }
    log('waitForActionBar: not ready (via', via + ')');
    return false;
  };
  if (tryInsert('initial')) return;
  let mutationCount = 0;
  const observer = new MutationObserver(() => {
    mutationCount++;
    if (tryInsert(`mutation #${mutationCount}`)) {
      log('waitForActionBar: observer disconnecting after', mutationCount, 'mutations');
      observer.disconnect();
    }
  });
  observer.observe(document.body, { childList: true, subtree: true });
  log('waitForActionBar: observer armed');
}

/** Where the Panel bar is inserted: between the channel row and the description. */
export function findPanelAnchor(): Element | null {
  const description = document.querySelector('ytd-watch-metadata #description');
  return (
    description ??
    document.querySelector('#description') ??
    document.querySelector('ytd-watch-metadata')
  );
}

/** Wait until the watch-metadata area exists (YouTube renders it asynchronously). */
export function waitForAnchor(cb: (anchor: Element) => void): void {
  const tryInsert = () => {
    const anchor = findPanelAnchor();
    if (anchor) {
      cb(anchor);
      return true;
    }
    return false;
  };
  if (tryInsert()) return;
  const observer = new MutationObserver(() => {
    if (tryInsert()) observer.disconnect();
  });
  observer.observe(document.body, { childList: true, subtree: true });
}

export function applyHideStyles(hideSuggestions: boolean, hideComments: boolean): void {
  const playlistEl = document.querySelector('ytd-playlist-panel-renderer');
  const hasPlaylist = !!playlistEl && !playlistEl.hasAttribute('hidden');
  let style = document.getElementById(STYLE_ID) as HTMLStyleElement | null;

  if (!style) {
    style = document.createElement('style');
    style.id = STYLE_ID;
    document.head.appendChild(style);
  }
  const rules: string[] = [];
  if (hideSuggestions) {
    // Hide only the recommendations, not #secondary   — the playlist panel lives in the same rail.
    if (hasPlaylist) {
      rules.push('ytd-watch-next-secondary-results-renderer, #related { display: none !important; }');
    } else {
      rules.push('#secondary { display: none !important; }');
    }

  }
  if (hideComments) {
    rules.push('#comments, ytd-comments#comments { display: none !important; }');
  }

  style.textContent = rules.join('\n');
}

export function formatTime(t: number): string {
  if (!Number.isFinite(t) || t < 0) return '0:00';
  const total = Math.floor(t);
  const m = Math.floor(total / 60);
  const s = total % 60;
  const h = Math.floor(m / 60);
  if (h > 0) return `${h}:${String(m % 60).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  return `${m}:${String(s).padStart(2, '0')}`;
}
let playlistObserver: MutationObserver | null = null;

/** Re-run `reapply` when the playlist panel appears or disappears (async render / SPA nav). */
export function watchPlaylistPanel(reapply: () => void): void {
  if (playlistObserver) return;
  const touchesPlaylist = (nodes: NodeList): boolean => {
    for (const node of Array.from(nodes)) {
      if (
        node instanceof Element &&
        (node.tagName === 'YTD-PLAYLIST-PANEL-RENDERER' ||
          !!node.querySelector?.('ytd-playlist-panel-renderer'))
      ) {
        return true;
      }
    }
    return false;
  };
  playlistObserver = new MutationObserver((mutations) => {
    for (const mutation of mutations) {
      if (touchesPlaylist(mutation.addedNodes) || touchesPlaylist(mutation.removedNodes)) {
        reapply();
        return;
      }
    }
  });
  playlistObserver.observe(document.body, { childList: true, subtree: true });
}

