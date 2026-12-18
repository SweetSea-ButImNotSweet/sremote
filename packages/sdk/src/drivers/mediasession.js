import { actions, ERROR_CODE, fail, ok } from '@sremote/shared';

export class MediaSessionDriver {
  constructor(options = {}) {
    this.options = { passkey: null, ...options };
    this.logger = options.logger || null;
    this.instanceId = 'mediasession-direct';
  }

  isAvailable() {
    return typeof navigator !== 'undefined' && Boolean(navigator.mediaSession);
  }

  /**
   * Evaluates if the in-page MediaSession is genuinely controlled by the page
   * (has real custom metadata or explicit action handlers registered, not just browser defaults).
   */
  isEligible() {
    if (!this.isAvailable()) return false;
    const ms = navigator.mediaSession;
    if (!ms) return false;

    if (ms.metadata && (ms.metadata.title || ms.metadata.artist || ms.metadata.album)) {
      return true;
    }

    if (ms.playbackState && ms.playbackState !== 'none') {
      return true;
    }

    return false;
  }

  resolveTarget(target) {
    if (target === 'mediasession' || target === this.instanceId) {
      return true;
    }
    if (!target && this.isEligible()) {
      return true;
    }
    return false;
  }

  async _execAction(msAction, canonical, details = {}) {
    if (!this.isAvailable()) {
      return fail(ERROR_CODE.NO_MEDIA_FOUND, 'MediaSession API is unavailable', { action: canonical });
    }
    const ms = navigator.mediaSession;

    if (this.logger?.scope) {
      this.logger.scope('action').log(`(MediaSessionDriver) Executing '${msAction}' via MediaSession`, details);
    }

    try {
      if (msAction === 'toggle') {
        const isPaused = ms.playbackState === 'paused';
        const targetAction = isPaused ? 'play' : 'pause';
        if (typeof ms.callActionHandler === 'function') {
          ms.callActionHandler(targetAction, details);
        }
        return ok(true, { action: canonical });
      }

      if (typeof ms.callActionHandler === 'function') {
        ms.callActionHandler(msAction, details);
        return ok(true, { action: canonical });
      }
    } catch (err) {
      if (this.logger?.warn) {
        this.logger.warn(`(MediaSessionDriver) Execution error for '${canonical}':`, err);
      }
      return fail(ERROR_CODE.COMMAND_FAILED, String(err?.message || err), { action: canonical });
    }

    return ok(true, { action: canonical });
  }

  /**
   * Unified Driver Execution Contract
   * @param {string} actionName - Canonical or alias action name
   * @param {*} payload - Action parameter/payload
   * @param {Object} _context - Execution context
   * @returns {Promise<import('@sremote/shared').SRemoteActionResult>}
   */
  async execute(actionName, payload, _context = {}) {
    const canonical = actions.resolve(actionName);
    if (!canonical) {
      return fail(ERROR_CODE.UNKNOWN_ACTION, `Unknown action '${actionName}'`, { action: String(actionName || '') });
    }

    const check = actions.validate(canonical, payload);
    if (!check.ok) {
      return fail(check.code, check.message, { action: canonical });
    }

    switch (canonical) {
      case 'play':
        return this._execAction('play', canonical, { action: 'play' });
      case 'pause':
        return this._execAction('pause', canonical, { action: 'pause' });
      case 'toggle':
        return this._execAction('toggle', canonical, { action: 'toggle' });
      case 'stop':
        return this._execAction('stop', canonical, { action: 'stop' });
      case 'seek':
        return this._execAction(payload < 0 ? 'seekbackward' : 'seekforward', canonical, { seekOffset: Math.abs(payload) });
      case 'seekTo':
        return this._execAction('seekto', canonical, { seekTime: payload });
      case 'next':
        return this._execAction('nexttrack', canonical, { action: 'nexttrack' });
      case 'previous':
        return this._execAction('previoustrack', canonical, { action: 'previoustrack' });
      default:
        return fail(ERROR_CODE.UNSUPPORTED_ACTION, `Action '${canonical}' is not supported by MediaSessionDriver`, { action: canonical });
    }
  }
}
