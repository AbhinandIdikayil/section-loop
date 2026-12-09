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

/** True only if the element is rendered with non-zero size and not hidden/inert/detached. */
export function isElementVisible(el: Element): boolean {
  if (el.closest('[hidden], [inert]')) return false;
  const rect = el.getBoundingClientRect();
  return rect.width > 0 && rect.height > 0;
}

const DEBUG = true;
const log = (...args: unknown[]) => {
  if (DEBUG) console.log('[SectionLoop]', ...args);
};

export function findActionBarSlot(): ActionBarSlot | null {
  // YouTube can keep a hidden/stale copy of the action row in the DOM during SPA
  // navigation (display:none / zero-size). Only accept a *visible* row.
  const rows = document.querySelectorAll('#top-level-buttons-computed');
  let hiddenCopies = 0;
  for (const row of Array.from(rows)) {
    if (!isElementVisible(row)) {
      hiddenCopies++;
      continue;
    }
    const likeDislike =
      row.querySelector('segmented-like-dislike-button-view-model') ??
      row.querySelector('ytd-segmented-like-dislike-button-renderer') ??
      row.querySelector('yt-segmented-like-dislike-button-view-model') ??
      row.querySelector('#like-button');
    log(
      'findActionBarSlot: visible row found',
      hiddenCopies ? `(${hiddenCopies} hidden stales skipped)` : '',
      '| likeDislike anchor =',
      likeDislike ? likeDislike.tagName.toLowerCase() : 'NONE'
    );
    return { parent: row, after: likeDislike ?? null };
  }
  log('findActionBarSlot: no visible #top-level-buttons-computed', rows.length ? `(${rows.length} hidden copies)` : '');
  return null;
}

/**
 * Wait until the action row exists (renders asynchronously), then report the slot.
 * Returns a cancel function so a stale wait can be aborted on navigation.
 */
export function waitForActionBar(cb: (slot: ActionBarSlot) => void): () => void {
  let observer: MutationObserver | null = null;
  const cancel = () => {
    observer?.disconnect();
    observer = null;
  };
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
  if (tryInsert('initial')) return cancel;
  let mutationCount = 0;
  observer = new MutationObserver(() => {
    mutationCount++;
    if (tryInsert(`mutation #${mutationCount}`)) {
      log('waitForActionBar: observer disconnecting after', mutationCount, 'mutations');
      cancel();
    }
  });
  observer.observe(document.body, { childList: true, subtree: true });
  log('waitForActionBar: observer armed');
  return cancel;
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

/**
 * Wait until the watch-metadata area exists (YouTube renders it asynchronously).
 * Returns a cancel function so a stale wait can be aborted on navigation.
 */
export function waitForAnchor(cb: (anchor: Element) => void): () => void {
  let observer: MutationObserver | null = null;
  const cancel = () => {
    observer?.disconnect();
    observer = null;
  };
  const tryInsert = () => {
    const anchor = findPanelAnchor();
    if (anchor) {
      cb(anchor);
      return true;
    }
    return false;
  };
  if (tryInsert()) return cancel;
  observer = new MutationObserver(() => {
    if (tryInsert()) cancel();
  });
  observer.observe(document.body, { childList: true, subtree: true });
  return cancel;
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

