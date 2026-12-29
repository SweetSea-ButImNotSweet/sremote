/**
 * Creates lifecycle, event and metadata handlers for parent API (SRemote Handshake v5).
 */
export function createLifecycleHandlers({ instanceManager, validateDomainAccess, topMediaTracker, transportManager, onHelloInitiated = null, logger }) {
  const onEvent = (event, handler, keyOrOptions) => {
    const key = typeof keyOrOptions === 'object' && keyOrOptions !== null ? keyOrOptions.key : keyOrOptions;
    if (!validateDomainAccess(key)) {
      logger.scope('auth').error('Blocked on()! Valid Passkey is required.');
      return () => {};
    }
    return instanceManager.on(event, handler, keyOrOptions);
  };

  const offEvent = (event, handler) => instanceManager.off(event, handler);

  const lockSession = (passkey = null) => {
    instanceManager.setSessionLocked(true, passkey);
    logger.scope('lock').log('SRemote is now session-locked for this page', { hasKey: Boolean(passkey) });
    return true;
  };

  const broadcastHello = (options = {}, target = null) => {
    try {
      onHelloInitiated?.();
    } catch {}
    let targetIframeWindow = target;
    let providedKey = null;
    let customCss = null;
    let treatAlmostEndAsEnd = null;

    if (options && typeof options === 'object') {
      if (typeof options.treatAlmostEndAsEnd === 'boolean') {
        treatAlmostEndAsEnd = options.treatAlmostEndAsEnd;
      }
      if (!targetIframeWindow && options.target) {
        targetIframeWindow = options.target;
      }
      if (options.key) {
        providedKey = String(options.key).trim();
      }
      if (options.css && typeof options.css === 'string') {
        customCss = options.css;
      }
      if (typeof options.trackParent === 'boolean' && topMediaTracker) {
        if (options.trackParent) {
          topMediaTracker.start();
        } else {
          topMediaTracker.stop();
        }
      }
    }

    if (!validateDomainAccess(providedKey)) {
      const hostDomain = location.hostname || 'this_domain';
      logger.scope('auth').error(`Blocked hello() on locked domain '${hostDomain}'! Valid Passkey is required in hello({ key: '...' }).`);
      return false;
    }

    logger.scope('auth').log(`Access authorized for domain '${location.hostname}'`);

    // In-memory update for dynamic configurations
    if (transportManager) {
      transportManager.updateHandshakeConfig({ css: customCss, treatAlmostEndAsEnd });
      transportManager.flushPendingSyns();
      transportManager.discover(targetIframeWindow);
    }

    logger.scope('hello').log('Parent initiated hello discovery (Handshake v5) ->', { hasTarget: !!targetIframeWindow, hasCss: Boolean(customCss) });

    return true;
  };

  return { onEvent, offEvent, lockSession, broadcastHello };
}
