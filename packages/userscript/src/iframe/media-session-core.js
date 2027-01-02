import { evaluateCapabilities } from '@sremote/shared/internal';

function hookPropertySetter(proto, prop, onChange) {
  try {
    const descriptor = proto ? Object.getOwnPropertyDescriptor(proto, prop) : null;
    if (!descriptor || typeof descriptor.set !== 'function' || descriptor.configurable === false) return;
    Object.defineProperty(proto, prop, {
      configurable: true,
      enumerable: descriptor.enumerable,
      get: descriptor.get,
      set(value) {
        descriptor.set.call(this, value);
        onChange?.(prop);
      },
    });
  } catch {}
}

/**
 * Installs a shared MediaSession `setActionHandler` (and optional property) hook.
 * Returns a cleanup function that restores `setActionHandler`.
 *
 * @param {Object} [options={}]
 * @returns {Function} unhook
 */
export function createMediaSessionHook(options = {}) {
  const mediaSession = options.mediaSession || (typeof navigator !== 'undefined' ? navigator.mediaSession : null);
  const handlers = options.handlers;
  if (!mediaSession || !handlers) return () => {};

  const proto = options.hookPrototype ? Object.getPrototypeOf(mediaSession) : null;
  const originalSet = proto?.setActionHandler || (typeof mediaSession.setActionHandler === 'function' ? mediaSession.setActionHandler : null);
  if (!originalSet) return () => {};

  const wrappedSet = function (action, handler) {
    if (typeof handler === 'function') {
      handlers.set(action, handler);
    } else {
      handlers.delete(action);
    }
    const result = originalSet.call(this, action, handler);
    options.onActionChange?.(action, handler);
    return result;
  };

  if (proto) {
    try {
      proto.setActionHandler = wrappedSet;
    } catch {}
  }
  try {
    mediaSession.setActionHandler = wrappedSet;
  } catch {}

  if (options.onPropertyChange && proto) {
    hookPropertySetter(proto, 'playbackState', options.onPropertyChange);
    hookPropertySetter(proto, 'metadata', options.onPropertyChange);
  }

  return () => {
    if (proto) {
      try {
        proto.setActionHandler = originalSet;
      } catch {}
    }
    try {
      mediaSession.setActionHandler = originalSet;
    } catch {}
  };
}

/**
 * Builds capability flags from registered MediaSession action handlers.
 *
 * @param {Map<string, Function>} handlers
 * @param {Object|null} [baseCaps=null]
 * @returns {Object}
 */
export function getMediaSessionCapabilities(handlers, baseCaps = null) {
  const caps = baseCaps || evaluateCapabilities(null);
  const has = action => Boolean(handlers?.has?.(action));
  return {
    ...caps,
    play: caps.play || has('play'),
    pause: caps.pause || has('pause'),
    toggle: caps.toggle || has('play') || has('pause'),
    stop: caps.stop || has('stop'),
    seek: caps.seek || has('seekto') || has('seekforward') || has('seekbackward'),
    shuffle: caps.shuffle || has('shuffle'),
    next: caps.next || has('nexttrack'),
    previous: caps.previous || has('previoustrack'),
    hasMediaSession: true,
  };
}
