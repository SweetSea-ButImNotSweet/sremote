import { logger, pageWindow } from '../core/config.js';

class MockMediaMetadata {
  constructor(init = {}) {
    this.title = init.title || '';
    this.artist = init.artist || '';
    this.album = init.album || '';
    this.artwork = Array.isArray(init.artwork) ? Object.freeze([...init.artwork]) : Object.freeze([]);
  }
}

if (typeof MediaMetadata === 'undefined') {
  try {
    window.MediaMetadata = MockMediaMetadata;
  } catch {}
}

class MockMediaSession {
  constructor() {
    this.metadata = null;
    this.playbackState = 'none';
    this._handlers = new Map();
  }

  setActionHandler(action, handler) {
    if (typeof handler === 'function') {
      this._handlers.set(action, handler);
    } else {
      this._handlers.delete(action);
    }
  }

  async invoke(action, details = {}) {
    logger.scope('mediaSession').log(`(MediaSession) Invoked -> ${action}`, details);
    const handler = this._handlers.get(action);
    if (typeof handler === 'function') {
      try {
        await handler({ action, ...details });
        if (action === 'play') this.playbackState = 'playing';
        else if (action === 'pause' || action === 'stop') this.playbackState = 'paused';
        return true;
      } catch (e) {
        logger.warn(`[sremote] MockMediaSession handler for ${action} error:`, e);
      }
    }

    return false;
  }
}

export const mockMediaSessionInstance = new MockMediaSession();
export const activeMediaSession = navigator?.mediaSession || mockMediaSessionInstance;

function hookMediaSessionProperty(proto, prop, onMediaSessionChange) {
  try {
    const descriptor = proto ? Object.getOwnPropertyDescriptor(proto, prop) : null;
    if (!descriptor || typeof descriptor.set !== 'function' || descriptor.configurable === false) return;
    Object.defineProperty(proto, prop, {
      configurable: true,
      enumerable: descriptor.enumerable,
      get: descriptor.get,
      set(value) {
        descriptor.set.call(this, value);
        onMediaSessionChange?.(prop);
      },
    });
  } catch {}
}

export function hookMediaSession(onMediaSessionChange = null) {
  try {
    const ms = pageWindow.navigator?.mediaSession || navigator?.mediaSession;
    if (!ms) return;
    const proto = Object.getPrototypeOf(ms);
    const originalSet = proto?.setActionHandler || ms.setActionHandler;
    if (!originalSet) return;

    const wrappedSet = function (action, handler) {
      mockMediaSessionInstance.setActionHandler(action, handler);
      const result = originalSet.call(this, action, handler);
      onMediaSessionChange?.('handlers');
      return result;
    };

    if (proto) proto.setActionHandler = wrappedSet;
    try {
      ms.setActionHandler = wrappedSet;
    } catch {}

    hookMediaSessionProperty(proto, 'playbackState', onMediaSessionChange);
    hookMediaSessionProperty(proto, 'metadata', onMediaSessionChange);
  } catch (e) {
    logger.warn('[sremote] MediaSession hook warning:', e);
  }
}
