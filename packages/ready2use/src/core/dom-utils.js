import { dom } from '@sremote/shared/internal';

/**
 * DOM utility functions for player mounting and containment
 */

/**
 * Resolves a container target to an HTMLElement
 * @param {string|HTMLElement} target
 * @returns {HTMLElement|null}
 */
export function resolveElement(target) {
  if (!target) return null;
  if (target?.nodeType === 1 || (typeof target === 'object' && target !== null && typeof target.appendChild === 'function')) {
    return target;
  }
  if (typeof document === 'undefined') return null;
  if (typeof target === 'string') {
    return document.querySelector(target);
  }
  return null;
}

let domNodeCounter = 0;

function nextDomKey(prefix = 'player') {
  domNodeCounter += 1;
  return `${prefix}-${domNodeCounter}`;
}

/**
 * Creates a hidden temporary container for player SDK initialization
 * @param {string} [domKey]
 * @param {number|string} [width='100%']
 * @param {number|string} [height='100%']
 * @returns {{ hiddenWrapper: HTMLDivElement, tempNode: HTMLDivElement, cleanup: () => void }}
 */
export function createTempNode(domKey = nextDomKey('temp'), width = '100%', height = '100%') {
  const tempNode = document.createElement('div');
  tempNode.id = `sremote-temp-node-${domKey}`;
  tempNode.style.width = typeof width === 'number' ? `${width}px` : width;
  tempNode.style.height = typeof height === 'number' ? `${height}px` : height;

  const hiddenWrapper = document.createElement('div');
  hiddenWrapper.style.display = 'none';
  hiddenWrapper.appendChild(tempNode);

  if (document.body) {
    document.body.appendChild(hiddenWrapper);
  }

  const cleanup = () => {
    try {
      if (hiddenWrapper.parentNode) {
        hiddenWrapper.parentNode.removeChild(hiddenWrapper);
      }
    } catch {}
  };

  return { hiddenWrapper, tempNode, cleanup };
}

/**
 * Applies dimensions and attributes to an element
 * @param {HTMLElement} el
 * @param {number|string} [width='100%']
 * @param {number|string} [height='100%']
 * @param {string} [instanceId]
 */
export function applyElementAttributes(el, width = '100%', height = '100%') {
  if (!el) return;
  if (width !== undefined) {
    el.style.width = typeof width === 'number' ? `${width}px` : width;
  }
  if (height !== undefined) {
    el.style.height = typeof height === 'number' ? `${height}px` : height;
  }
}

/**
 * Waits for an iframe to trigger its load event or times out safely.
 * @param {HTMLIFrameElement} iframe
 * @param {number} [timeoutMs=5000]
 * @returns {Promise<void>}
 */
export function waitForIframeLoad(iframe, timeoutMs = 5000) {
  if (!iframe || typeof window === 'undefined') return Promise.resolve();

  return new Promise(resolve => {
    let done = false;
    let timer = null;

    const onFinish = () => {
      if (done) return;
      done = true;
      if (timer) clearTimeout(timer);
      iframe.removeEventListener('load', onFinish);
      iframe.removeEventListener('error', onFinish);
      resolve();
    };

    try {
      // If the iframe already has readyState complete in some browsers
      if (iframe.contentDocument?.readyState === 'complete') {
        resolve();
        return;
      }
    } catch {}

    iframe.addEventListener('load', onFinish, { once: true });
    iframe.addEventListener('error', onFinish, { once: true });

    if (timeoutMs > 0) {
      timer = setTimeout(onFinish, timeoutMs);
    }
  });
}

/**
 * Creates a mount target inside options.container or a hidden temporary wrapper.
 * @param {Object} options
 * @param {string} instanceId
 * @param {string} prefix
 * @param {number|string} [width='100%']
 * @param {number|string} [height='100%']
 * @returns {{ targetNode: HTMLDivElement, hiddenWrapper: HTMLDivElement|null, cleanup: () => void }}
 */
export function createHiddenMountTarget(options, domKey, prefix, width = '100%', height = '100%') {
  const key = domKey || nextDomKey(prefix);
  if (options?.container) {
    const targetNode = document.createElement('div');
    targetNode.id = `sremote-${prefix}-${key}`;
    applyElementAttributes(targetNode, width, height);
    options.container.appendChild(targetNode);
    return { targetNode, hiddenWrapper: null, cleanup: () => {} };
  }

  const { hiddenWrapper, tempNode, cleanup } = createTempNode(key, width, height);
  return { targetNode: tempNode, hiddenWrapper, cleanup };
}

/**
 * Waits for an iframe postMessage handshake, iframe load, or timeout.
 * @param {{ iframe: HTMLIFrameElement, origin: string, predicate: (data: any) => boolean, timeoutMs?: number }} config
 * @returns {Promise<void>}
 */
export function waitForIframeHandshake({ iframe, origin, predicate, timeoutMs = 4000 }) {
  return new Promise(resolve => {
    let resolved = false;
    let timer = null;

    const onDone = () => {
      if (resolved) return;
      resolved = true;
      if (timer) clearTimeout(timer);
      if (typeof window !== 'undefined') {
        window.removeEventListener('message', onMessage);
      }
      resolve();
    };

    const onMessage = event => {
      if (origin && event.origin !== origin) return;
      if (iframe?.contentWindow && event.source && event.source !== iframe.contentWindow) return;
      let data = event.data;
      if (typeof data === 'string') {
        try {
          data = JSON.parse(data);
        } catch {
          return;
        }
      }
      if (predicate(data)) {
        onDone();
      }
    };

    if (typeof window !== 'undefined') {
      window.addEventListener('message', onMessage);
    }

    timer = setTimeout(onDone, timeoutMs);
  });
}

/**
 * Polls a container for a matching selector until found or timed out.
 * @param {HTMLElement} container
 * @param {string} selector
 * @param {number} [timeoutMs=4000]
 * @returns {Promise<HTMLElement|null>}
 */
export function pollForElement(container, selector, timeoutMs = 4000) {
  if (!container) return Promise.resolve(null);
  const existing = container.querySelector(selector);
  if (existing) return Promise.resolve(existing);

  return new Promise(resolve => {
    let done = false;
    let observer = null;
    let timer = null;

    const finish = element => {
      if (done) return;
      done = true;
      try {
        observer?.disconnect();
      } catch {}
      if (timer) clearTimeout(timer);
      resolve(element || null);
    };

    if (typeof MutationObserver === 'function') {
      observer = new MutationObserver(() => {
        const found = container.querySelector(selector);
        if (found) finish(found);
      });
      observer.observe(container, { childList: true, subtree: true });
    }

    timer = setTimeout(() => {
      finish(container.querySelector(selector));
    }, timeoutMs);
  });
}

/**
 * Creates a standardized iframe element for simple embed providers.
 * @param {string} name
 * @param {Object} options
 * @param {string} instanceId
 * @param {Object} config
 * @returns {Promise<HTMLIFrameElement>}
 */
export async function createSimpleIframe(name, options, domKeyOrConfig, maybeConfig) {
  const config = typeof domKeyOrConfig === 'object' && domKeyOrConfig !== null ? domKeyOrConfig : maybeConfig;
  const domKey = typeof domKeyOrConfig === 'string' ? domKeyOrConfig : nextDomKey(name);
  const { src, width = '100%', height = '100%', allow = 'autoplay; fullscreen', allowFullscreen = true, border = null } = config;
  const iframe = document.createElement('iframe');
  iframe.id = `sremote-${name}-${domKey}`;
  iframe.allow = allow;
  if (allowFullscreen) iframe.allowFullscreen = true;
  if (border !== null) iframe.style.border = border;
  iframe.src = src;

  applyElementAttributes(iframe, options.width || width, options.height || height);
  await waitForIframeLoad(iframe, options.timeout || 4000);
  return iframe;
}

/**
 * Attaches SRemote DOM metadata attributes and adapter reference to the element.
 * @param {HTMLElement|null} element
 * @param {string} providerName
 * @param {Object|null} adapter
 * @param {boolean} [bare=false]
 */
export function annotateElement(element, providerName, adapter, bare = false) {
  if (!element) return;
  element.setAttribute('data-sremote-provider', providerName);
  if (element.tagName === 'IFRAME') {
    try {
      if (!element.hasAttribute('allowfullscreen')) element.setAttribute('allowfullscreen', '');
      const curAllow = element.getAttribute('allow') || '';
      const tokens = curAllow
        .split(';')
        .map(s => s.trim())
        .filter(Boolean);
      if (!tokens.some(t => t === 'fullscreen' || t.startsWith('fullscreen '))) {
        tokens.push('fullscreen');
        element.setAttribute('allow', tokens.join('; '));
      }
    } catch {}
  }
  if (adapter) {
    dom.claimAdapter(element, adapter);
  }
  if (bare) {
    try {
      element.style.width = '';
      element.style.height = '';
    } catch {}
  }
}
