import { actions, ERROR_CODE, fail } from '@sremote/shared/public';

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

  /**
   * Unified Driver Execution Contract
   * @param {string} actionName - Canonical or alias action name
   * @param {*} payload - Action parameter/payload
   * @param {Object} _context - Execution context
   * @returns {Promise<import('@sremote/shared/public').SRemoteActionResult>}
   */
  async execute(actionName, payload, context = {}) {
    const canonical = context?.isCanonical ? String(actionName || '') : actions.resolve(actionName) || String(actionName || '');
    if (!this.isAvailable()) {
      return fail(ERROR_CODE.NO_MEDIA_FOUND, 'MediaSession API is unavailable', { action: canonical });
    }
    if (this.logger?.scope) {
      this.logger.scope('action').log(`(MediaSessionDriver) Executing '${canonical}' via MediaSession`, payload);
    }
    const result = await actions.runMediaSession(navigator.mediaSession, canonical, payload);
    return {
      ...result,
      action: canonical,
      instanceId: context?.targetId ?? this.instanceId,
    };
  }
}
