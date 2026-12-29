import { hasMediaSource, isValidMedia } from '../events/index.js';

export const ADAPTER_CLAIM_SYM = Symbol.for('__sremote_adapter__');

/**
 * Marks a DOM element as claimed by an SRemote adapter.
 * @param {Element|null|undefined} el
 * @param {string} instanceId
 * @param {Object|null} [adapter=null]
 */
export function claimAdapter(el, instanceId, adapter = null) {
  if (!el || typeof el !== 'object') return;
  try {
    el[ADAPTER_CLAIM_SYM] = { instanceId: String(instanceId || ''), adapter: adapter || null };
  } catch {}
}

/**
 * Reads the adapter claim on a DOM element, if any.
 * @param {Element|null|undefined} el
 * @returns {{ instanceId: string, adapter: Object|null }|null}
 */
export function getAdapterClaim(el) {
  const claim = el?.[ADAPTER_CLAIM_SYM];
  if (!claim) return null;
  if (typeof claim === 'object' && 'instanceId' in claim) return claim;
  if (typeof claim === 'string') return { instanceId: claim, adapter: null };
  return { instanceId: '', adapter: claim };
}

/**
 * Resolves a media element from a selector, DOM node, or same-origin iframe.
 *
 * @param {string|HTMLElement|null} target
 * @param {Document|null} [doc=document]
 * @returns {HTMLMediaElement|null}
 */
export function resolveMediaElement(target, doc = typeof document !== 'undefined' ? document : null) {
  if (!doc) return null;

  if (!target) {
    return doc.querySelector('video, audio');
  }

  if (typeof target === 'string') {
    const el = doc.querySelector(target);
    if (!el) return null;
    if (el.tagName === 'VIDEO' || el.tagName === 'AUDIO') return el;
    if (el.tagName === 'IFRAME') {
      try {
        return el.contentDocument?.querySelector('video, audio') ?? null;
      } catch {
        return null;
      }
    }
    return el.querySelector('video, audio');
  }

  if (target.nodeType === 1) {
    if (target.tagName === 'VIDEO' || target.tagName === 'AUDIO') return target;
    if (target.tagName === 'IFRAME') {
      try {
        return target.contentDocument?.querySelector('video, audio') || null;
      } catch {
        return null;
      }
    }
    return target.querySelector?.('video, audio') || null;
  }

  return null;
}

/**
 * Recursively queries media elements across DOM tree, open Shadow DOM, and accessible iframes.
 *
 * @param {Node|Document|ShadowRoot} [root=document] - Starting root
 * @param {Set} [visitedRoots=new Set()] - Set of already visited roots to prevent loops
 * @param {Object} [options] - Validation options
 * @returns {HTMLMediaElement[]}
 */
function queryMediaDeep(root = typeof document !== 'undefined' ? document : null, visitedRoots = new Set(), options = {}) {
  const list = [];
  try {
    if (!root || visitedRoots.has(root)) return list;
    visitedRoots.add(root);

    // 1. Direct native C++ query for media elements (0.01ms)
    if (root.querySelectorAll) {
      const found = root.querySelectorAll('video, audio');
      for (let i = 0; i < found.length; i++) {
        const el = found[i];
        if (isValidMedia(el, options)) {
          list.push(el);
        }
      }

      // 2. Query only iframes/frames for child documents - never query '*'
      const iframes = root.querySelectorAll('iframe, frame');
      for (let i = 0; i < iframes.length; i++) {
        try {
          const childDoc = iframes[i].contentDocument || iframes[i].contentWindow?.document;
          if (childDoc && !visitedRoots.has(childDoc)) {
            list.push(...queryMediaDeep(childDoc, visitedRoots, options));
          }
        } catch {}
      }
    }
  } catch {}
  return list;
}

/**
 * Finds all active and valid media elements in document, including known closed shadow roots.
 *
 * @param {Object} [options]
 * @param {() => Array<ShadowRoot|Node>} [options.getKnownShadowRoots] - Hook to get closed shadow roots
 * @param {Document} [options.doc] - Document root (defaults to document)
 * @returns {HTMLMediaElement[]}
 */
export function findAllMedia(options = {}) {
  if (typeof document === 'undefined') return [];
  const doc = options.doc || document;
  const visitedRoots = new Set();
  const mediaList = queryMediaDeep(doc, visitedRoots, options);

  // Scan through all captured shadow roots (including closed mode hooks if provided)
  if (typeof options.getKnownShadowRoots === 'function') {
    try {
      const shadowRoots = options.getKnownShadowRoots() || [];
      for (let i = 0; i < shadowRoots.length; i++) {
        const sr = shadowRoots[i];
        if (sr && !visitedRoots.has(sr)) {
          const subMedia = queryMediaDeep(sr, visitedRoots, options);
          for (let j = 0; j < subMedia.length; j++) {
            if (!mediaList.includes(subMedia[j])) {
              mediaList.push(subMedia[j]);
            }
          }
        }
      }
    } catch {}
  }

  return mediaList;
}

/**
 * Creates a DOM MutationObserver watcher that continuously discovers new media elements.
 *
 * @param {(mediaEl: HTMLMediaElement) => void} onMediaAdded - Callback when new media is detected
 * @param {Object} [options]
 * @param {() => Array<ShadowRoot|Node>} [options.getKnownShadowRoots] - Hook for closed shadow roots
 * @param {Document} [options.doc] - Document root
 * @returns {{ disconnect: () => void, scanNow: () => HTMLMediaElement[] }}
 */
function createMediaWatcher(onMediaAdded, options = {}) {
  if (typeof document === 'undefined') {
    return { disconnect: () => {}, scanNow: () => [] };
  }

  const doc = options.doc || document;
  const seenMedia = new WeakSet();

  const handleMedia = el => {
    if (!el || seenMedia.has(el)) return;
    seenMedia.add(el);
    if (typeof onMediaAdded === 'function') {
      onMediaAdded(el);
    }
  };

  // Initial full scan
  const initialMedia = findAllMedia(options);
  for (const m of initialMedia) {
    handleMedia(m);
  }

  let observer = null;
  if (typeof MutationObserver !== 'undefined') {
    try {
      observer = new MutationObserver(mutations => {
        for (const m of mutations) {
          for (const node of m.addedNodes) {
            if (node.nodeType === 1) {
              const tag = node.tagName?.toUpperCase?.();
              if (tag === 'VIDEO' || tag === 'AUDIO') {
                if (isValidMedia(node, options)) {
                  handleMedia(node);
                }
              }

              // Scan descendants of added node using direct selectors ONLY
              if (node.querySelectorAll) {
                const subMedia = node.querySelectorAll('video, audio');
                for (let i = 0; i < subMedia.length; i++) {
                  if (isValidMedia(subMedia[i], options)) {
                    handleMedia(subMedia[i]);
                  }
                }

                const subIframes = node.querySelectorAll('iframe, frame');
                for (let i = 0; i < subIframes.length; i++) {
                  try {
                    const childDoc = subIframes[i].contentDocument || subIframes[i].contentWindow?.document;
                    if (childDoc) {
                      const iframeMedia = queryMediaDeep(childDoc, new Set(), options);
                      for (const im of iframeMedia) {
                        handleMedia(im);
                      }
                    }
                  } catch {}
                }
              }
            }
          }
        }
      });

      const rootEl = doc.documentElement || doc.body;
      if (rootEl) {
        observer.observe(rootEl, { childList: true, subtree: true });
      }
    } catch {}
  }

  return {
    disconnect: () => {
      if (observer) {
        try {
          observer.disconnect();
        } catch {}
        observer = null;
      }
    },
    scanNow: () => {
      const current = findAllMedia(options);
      for (const m of current) {
        handleMedia(m);
      }
      return current;
    },
  };
}

/**
 * Ensures an iframe element has `allow="fullscreen"` and `allowfullscreen` attributes.
 * @param {Element|null|undefined} el
 */
function ensureIframeFullscreenAllow(el) {
  if (el?.tagName !== 'IFRAME') return;
  try {
    if (!el.hasAttribute('allowfullscreen')) {
      el.setAttribute('allowfullscreen', '');
    }
    const curAllow = el.getAttribute('allow') || '';
    const tokens = curAllow
      .split(';')
      .map(s => s.trim())
      .filter(Boolean);
    if (!tokens.some(t => t === 'fullscreen' || t.startsWith('fullscreen '))) {
      tokens.push('fullscreen');
      el.setAttribute('allow', tokens.join('; '));
    }
  } catch {}
}

function getFullscreenElement() {
  if (typeof document === 'undefined') return null;
  return document.fullscreenElement || document.webkitFullscreenElement || null;
}

function isElementFullscreen(el) {
  const fsEl = getFullscreenElement();
  if (!fsEl) return false;
  if (!el) return true;
  return fsEl === el || Boolean(fsEl.contains?.(el)) || Boolean(el.contains?.(fsEl));
}

async function requestElementFullscreen(el) {
  if (!el) return false;
  ensureIframeFullscreenAllow(el);
  if (getFullscreenElement() === el) return true;
  if (typeof el.requestFullscreen === 'function') {
    await el.requestFullscreen();
    return true;
  }
  if (typeof el.webkitRequestFullscreen === 'function') {
    await el.webkitRequestFullscreen();
    return true;
  }
  if (typeof el.webkitEnterFullscreen === 'function') {
    await el.webkitEnterFullscreen();
    return true;
  }
  return false;
}

async function exitDocumentFullscreen(mediaElement = null) {
  if (typeof document !== 'undefined') {
    if (document.fullscreenElement && typeof document.exitFullscreen === 'function') {
      await document.exitFullscreen();
      return true;
    }
    if (document.webkitFullscreenElement && typeof document.webkitExitFullscreen === 'function') {
      await document.webkitExitFullscreen();
      return true;
    }
  }
  if (mediaElement && typeof mediaElement.webkitExitFullscreen === 'function') {
    await mediaElement.webkitExitFullscreen();
    return true;
  }
  return false;
}

export const dom = {
  resolve: resolveMediaElement,
  findAll: findAllMedia,
  watch: createMediaWatcher,
  isValid: isValidMedia,
  hasSource: hasMediaSource,
  getFullscreenElement,
  isElementFullscreen,
  requestFullscreen: requestElementFullscreen,
  exitFullscreen: exitDocumentFullscreen,
  claimAdapter,
  getAdapterClaim,
};
