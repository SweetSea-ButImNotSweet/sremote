import { actions, ERROR_CODE, fail } from '@sremote/shared/public';
import { evaluateCapabilities, normalizeTarget } from '@sremote/shared/internal';

export class MediaSessionDriver {
  constructor(options = {}) {
    this.name = 'mediasession';
    this.options = { passkey: null, ...options };
    this.logger = options.logger || null;
    this.instanceId = 'mediasession-direct';
    this._handlers = new Map();
    this._hookedSession = null;
    this._originalSetActionHandler = null;

    this._mockSession = {
      get playbackState() {
        return typeof navigator !== 'undefined' ? navigator.mediaSession?.playbackState || 'none' : 'none';
      },
      get metadata() {
        return typeof navigator !== 'undefined' ? navigator.mediaSession?.metadata || null : null;
      },
      invoke: async (msAction, details = {}) => {
        const handler = this._handlers.get(msAction);
        if (typeof handler === 'function') {
          await handler({ action: msAction, ...details });
          return true;
        }
        const nativeSession = typeof navigator !== 'undefined' ? navigator.mediaSession : null;
        if (nativeSession && typeof nativeSession.invoke === 'function') {
          return nativeSession.invoke(msAction, details);
        }
        if (nativeSession && typeof nativeSession.callActionHandler === 'function') {
          return nativeSession.callActionHandler(msAction, details);
        }
        return false;
      },
    };

    this._installHook();
  }

  _installHook() {
    if (!this.isAvailable()) return;
    const mediaSession = navigator.mediaSession;
    if (this._hookedSession === mediaSession) return;

    const originalSet = typeof mediaSession.setActionHandler === 'function' ? mediaSession.setActionHandler : null;
    if (!originalSet) return;

    this._hookedSession = mediaSession;
    this._originalSetActionHandler = originalSet;

    const handlers = this._handlers;
    mediaSession.setActionHandler = function (action, handler) {
      if (typeof handler === 'function') {
        handlers.set(action, handler);
      } else {
        handlers.delete(action);
      }
      return originalSet.call(this, action, handler);
    };
  }

  isAvailable() {
    return typeof navigator !== 'undefined' && Boolean(navigator.mediaSession);
  }

  /**
   * Evaluates if the in-page MediaSession has registered handlers, custom metadata, or active playback state.
   */
  isEligible() {
    if (!this.isAvailable()) return false;
    const mediaSession = navigator.mediaSession;
    if (!mediaSession) return false;

    if (this._handlers.size > 0) return true;
    if (typeof mediaSession.invoke === 'function' || typeof mediaSession.callActionHandler === 'function') {
      return true;
    }
    if (mediaSession.metadata && (mediaSession.metadata.title || mediaSession.metadata.artist || mediaSession.metadata.album)) {
      return true;
    }
    if (mediaSession.playbackState && mediaSession.playbackState !== 'none') {
      return true;
    }
    return false;
  }

  resolve(target) {
    if (!this.isAvailable()) return null;
    const descriptor = normalizeTarget(target);
    if (descriptor.tag === 'mediasession' || descriptor.tag === this.instanceId || (descriptor.kind === 'default' && this.isEligible())) {
      return { instance: this._mockSession, targetKey: this.instanceId };
    }
    return null;
  }

  inspect(target) {
    if (!this.resolve(target)) return null;
    const mediaSession = navigator.mediaSession;
    const has = action => this._handlers.has(action);
    const baseCaps = evaluateCapabilities(null);

    return {
      state: { paused: mediaSession.playbackState !== 'playing', playbackState: mediaSession.playbackState || 'none', metadata: mediaSession.metadata || null },
      capabilities: {
        ...baseCaps,
        play: baseCaps.play || has('play'),
        pause: baseCaps.pause || has('pause'),
        toggle: baseCaps.toggle || has('play') || has('pause'),
        stop: baseCaps.stop || has('stop'),
        seek: baseCaps.seek || has('seekto') || has('seekforward') || has('seekbackward'),
        next: baseCaps.next || has('nexttrack'),
        previous: baseCaps.previous || has('previoustrack'),
        hasMediaSession: true,
      },
    };
  }

  async execute(command) {
    const canonical = command?.action;
    if (!this.isAvailable()) {
      return fail(ERROR_CODE.NO_MEDIA_FOUND, 'MediaSession API is unavailable', { action: canonical });
    }
    if (this.logger?.scope) {
      this.logger.scope('action').log(`(MediaSessionDriver) Executing '${canonical}' via MediaSession`, command?.value);
    }
    const result = await actions.runMediaSession(this._mockSession, canonical, command?.value, { validated: Boolean(command?.validated) });
    return { ...result, action: canonical, instanceId: command?.resolved?.instanceId ?? command?.target ?? this.instanceId };
  }

  destroy() {
    if (this._hookedSession && this._originalSetActionHandler) {
      try {
        this._hookedSession.setActionHandler = this._originalSetActionHandler;
      } catch {}
    }
    this._hookedSession = null;
    this._originalSetActionHandler = null;
    this._handlers.clear();
  }
}
