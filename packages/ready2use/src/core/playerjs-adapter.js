/**
 * Lightweight, zero-dependency adapter for iframe embeds implementing the
 * open Embedly Player.js postMessage protocol (`context: 'player.js'`).
 *
 * Protocol notes:
 * - Outgoing messages use JSON strings with `{ context: 'player.js', version: '0.0.11', method, value? }`.
 * - Incoming messages accept either JSON strings or plain objects matching `context: 'player.js'`.
 * - Volume in Player.js is 0..100; SRemote adapters normalize volume to 0..1.
 */

const PLAYERJS_CONTEXT = 'player.js';
const PLAYERJS_VERSION = '0.0.11';
const SUBSCRIBED_EVENTS = ['play', 'pause', 'ended', 'timeupdate', 'error'];

function parsePlayerJsMessage(raw) {
  if (!raw) return null;
  if (typeof raw === 'string') {
    try {
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' ? parsed : null;
    } catch {
      return null;
    }
  }
  return typeof raw === 'object' ? raw : null;
}

function clamp01(val) {
  const n = Number(val);
  if (!Number.isFinite(n)) return 0;
  return Math.min(1, Math.max(0, n));
}

/**
 * Attaches a Player.js postMessage controller to an iframe and returns an
 * SRemote-compatible adapter plus a `ready` promise and `destroy()` hook.
 *
 * @param {HTMLIFrameElement} iframe
 * @param {object} [options]
 * @param {(origin: string) => boolean} [options.originCheck] - Predicate to accept message origins.
 * @param {string} [options.targetOrigin='*'] - Target origin for outgoing postMessage calls.
 * @param {number} [options.readyTimeout=3500] - Fallback timeout (ms) before `ready` resolves.
 * @param {boolean} [options.stringify=true] - Whether to JSON.stringify outgoing messages.
 * @param {string} [options.providerName='playerjs'] - Label for diagnostic context.
 */
export function createPlayerJsAdapter(iframe, options = {}) {
  const {
    originCheck = () => true,
    targetOrigin = '*',
    readyTimeout = 3500,
    stringify = true,
  } = options;

  let isPlaying = false;
  let currentTime = 0;
  let duration = 0;
  let volume = 1;
  let muted = false;
  let isReady = false;
  let destroyed = false;
  const supportedMethods = new Set();
  const supportedEvents = new Set();
  const pendingQueue = [];
  let listenerSeq = 0;

  const getState = () => ({
    paused: !isPlaying,
    currentTime,
    duration,
    volume: muted ? 0 : volume,
    muted,
    playbackRate: 1,
  });

  const postRaw = (method, value, listener) => {
    if (destroyed) return;
    const win = iframe?.contentWindow;
    if (!win || typeof win.postMessage !== 'function') return;

    const payload = {
      context: PLAYERJS_CONTEXT,
      version: PLAYERJS_VERSION,
      method,
    };
    if (value !== undefined) payload.value = value;
    if (listener !== undefined) payload.listener = listener;

    const msg = stringify ? JSON.stringify(payload) : payload;
    try {
      win.postMessage(msg, targetOrigin);
    } catch {}
  };

  const sendMethod = (method, value) => {
    if (destroyed) return;
    if (!isReady && method !== 'addEventListener') {
      pendingQueue.push({ method, value });
      return;
    }
    postRaw(method, value);
  };

  const flushQueue = () => {
    while (pendingQueue.length > 0 && !destroyed) {
      const item = pendingQueue.shift();
      postRaw(item.method, item.value);
    }
  };

  const subscribeEvents = () => {
    for (const ev of SUBSCRIBED_EVENTS) {
      if (supportedEvents.size === 0 || supportedEvents.has(ev)) {
        listenerSeq += 1;
        postRaw('addEventListener', ev, `sremote_l_${listenerSeq}`);
      }
    }
  };

  let resolveReady;
  const ready = new Promise(resolve => {
    resolveReady = resolve;
  });

  const timer = setTimeout(() => {
    if (!isReady && !destroyed) {
      resolveReady(false);
    }
  }, readyTimeout);

  const markReady = value => {
    if (Array.isArray(value?.methods)) {
      for (const m of value.methods) supportedMethods.add(m);
    }
    if (Array.isArray(value?.events)) {
      for (const e of value.events) supportedEvents.add(e);
    }
    if (!isReady) {
      isReady = true;
      clearTimeout(timer);
      subscribeEvents();
      flushQueue();
      resolveReady(true);
      adapter.emit?.('ready', { state: getState() });
    }
  };

  const adapter = {
    interventions: { autoEmit: false },
    supports(type, name) {
      if (type === 'method') return supportedMethods.size === 0 || supportedMethods.has(name);
      if (type === 'event') return supportedEvents.size === 0 || supportedEvents.has(name);
      return false;
    },
    play() {
      sendMethod('play');
    },
    pause() {
      sendMethod('pause');
    },
    stop() {
      sendMethod('pause');
      sendMethod('setCurrentTime', 0);
    },
    setCurrentTime(seconds) {
      const target = Number(seconds);
      if (!Number.isFinite(target)) return;
      adapter.emit?.('seeking', { state: { ...getState(), currentTime: target } });
      currentTime = target;
      sendMethod('setCurrentTime', target);
      adapter.emit?.('seeked', { state: getState() });
    },
    getCurrentTime() {
      return currentTime;
    },
    getDuration() {
      return duration;
    },
    getVolume() {
      return muted ? 0 : volume;
    },
    setVolume(vol) {
      volume = clamp01(vol);
      muted = volume === 0;
      sendMethod('setVolume', Math.round(volume * 100));
      adapter.emit?.('volumechange', { state: getState() });
    },
    getMuted() {
      return muted;
    },
    setMuted(nextMuted) {
      muted = Boolean(nextMuted);
      sendMethod(muted ? 'mute' : 'unmute');
      adapter.emit?.('volumechange', { state: getState() });
    },
    paused() {
      return !isPlaying;
    },
    getState,
    destroy() {
      if (destroyed) return;
      destroyed = true;
      clearTimeout(timer);
      pendingQueue.length = 0;
      if (typeof window !== 'undefined' && typeof window.removeEventListener === 'function') {
        window.removeEventListener('message', onMessage);
      }
      resolveReady(false);
    },
  };

  const onMessage = event => {
    if (destroyed) return;
    if (iframe?.contentWindow && event.source && event.source !== iframe.contentWindow) return;
    if (typeof event.origin === 'string' && !originCheck(event.origin)) return;

    const data = parsePlayerJsMessage(event.data);
    if (!data || data.context !== PLAYERJS_CONTEXT) return;

    const ev = data.event;
    const value = data.value;

    if (ev === 'ready') {
      markReady(value);
      return;
    }

    if (ev === 'play') {
      isPlaying = true;
      adapter.emit?.('play', { state: getState() });
    } else if (ev === 'pause') {
      isPlaying = false;
      adapter.emit?.('pause', { state: getState() });
    } else if (ev === 'ended') {
      isPlaying = false;
      if (duration > 0) currentTime = duration;
      adapter.emit?.('ended', { state: { ...getState(), ended: true } });
    } else if (ev === 'timeupdate') {
      if (typeof value?.seconds === 'number' && Number.isFinite(value.seconds)) {
        currentTime = value.seconds;
      }
      if (typeof value?.duration === 'number' && Number.isFinite(value.duration)) {
        duration = value.duration;
      }
      adapter.emit?.('timeupdate', { state: getState() });
    } else if (ev === 'error') {
      adapter.emit?.('error', { error: value, state: getState() });
    } else if (data.method === 'getVolume' && typeof value === 'number') {
      volume = clamp01(value / 100);
    } else if (data.method === 'getDuration' && typeof value === 'number') {
      duration = value;
    } else if (data.method === 'getCurrentTime' && typeof value === 'number') {
      currentTime = value;
    } else if (data.method === 'getMuted' && typeof value === 'boolean') {
      muted = value;
    }
  };

  if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
    window.addEventListener('message', onMessage);
  }

  return { adapter, ready, destroy: () => adapter.destroy(), sendMethod };
}
