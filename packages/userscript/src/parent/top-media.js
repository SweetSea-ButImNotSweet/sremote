import { dom, DomDriver, evaluateCapabilities, readSnapshot, TIMEUPDATE_LOG_THROTTLE_MS } from '@sremote/shared/internal';
import { logger } from '../core/config.js';

function replaceStaleTopMedia(instanceManager, activeElement) {
  for (const [oldKey, oldInstance] of Array.from(instanceManager.instances.entries())) {
    if (oldKey === activeElement) continue;
    const oldElement = oldInstance?.mediaElement || oldInstance?.iframeEl;
    if (activeElement && oldElement && (oldElement === activeElement || oldElement.contains?.(activeElement) || activeElement.contains?.(oldElement))) {
      continue;
    }
    if (oldInstance?.isTopMedia && oldElement && !oldElement.isConnected) {
      logger.log('%c[SRemote:lifecycle] Replacing stale disconnected top-media', 'color: #f59e0b;');
      instanceManager.removeInstance(oldKey, 'replaced_by_new_instance');
    }
  }
}

/**
 * Sets up lightweight auto-tracking of <video> and <audio> elements on the Top DOM
 * by delegating DOM observation, registration, and event binding to shared DomDriver.
 *
 * @param {Object} instanceManager - SRemote instance manager
 * @param {Object} [options={}]
 * @returns {{ start: Function, stop: Function, destroy: Function, untrackElement: Function, suppressMediaElement: Function, isTracking: boolean, topMediaElementsMap: Map<any, HTMLMediaElement> }}
 */
export function setupTopMediaTracker(instanceManager, options = {}) {
  if (typeof document === 'undefined') {
    return {
      start: () => {},
      stop: () => {},
      destroy: () => {},
      untrackElement: () => {},
      suppressMediaElement: () => {},
      isTracking: false,
      topMediaElementsMap: new Map(),
    };
  }

  const topMediaElementsMap = new Map();
  let lastTimeupdateLog = 0;

  const driver = new DomDriver({
    instanceManager,
    logger,
    autoTrack: options.autoStart === true,
    eventSource: 'top-dom',
    buildMetadata: (mediaElement, baseMetadata) => ({
      ...baseMetadata,
      location: typeof location !== 'undefined' ? location.href : '',
      origin: typeof location !== 'undefined' ? location.origin : '',
      note: 'Top DOM Media',
      capabilities: evaluateCapabilities(mediaElement),
      state: readSnapshot(mediaElement),
      lastSeen: Date.now(),
      isTopMedia: true,
      mediaElement,
    }),
    onTracked: mediaElement => {
      if (instanceManager.instances.size > 0) {
        replaceStaleTopMedia(instanceManager, mediaElement);
      }
      topMediaElementsMap.set(mediaElement, mediaElement);
      if (!instanceManager.currentActiveInstanceId) {
        instanceManager.currentActiveInstanceId = mediaElement;
      }
      const mediaType = mediaElement.tagName ? mediaElement.tagName.toLowerCase() : 'video';
      instanceManager.emitGlobalEvent('accept', {
        source: 'top-dom',
        target: mediaElement,
        element: mediaElement,
        mediaType,
        location: location.href,
        origin: location.origin,
        event: 'accept',
      });
    },
    onElementEvent: (eventName, payload, instanceInfo, mediaElement) => {
      const now = Date.now();
      instanceInfo.lastSeen = now;
      if (payload?.state) {
        instanceInfo.state = payload.state;
      }
      if ((eventName === 'play' || eventName === 'playing') && dom.hasSource(mediaElement)) {
        instanceManager.currentActiveInstanceId = mediaElement;
      }
      if (eventName !== 'timeupdate' || now - lastTimeupdateLog >= TIMEUPDATE_LOG_THROTTLE_MS) {
        if (eventName === 'timeupdate') lastTimeupdateLog = now;
        logger.scope('dom').debug(`Top DOM media event -> ${eventName}`, payload);
      }
    },
    onUntracked: mediaElement => {
      topMediaElementsMap.delete(mediaElement);
      if (instanceManager.instances.has(mediaElement)) {
        instanceManager.removeInstance(mediaElement, 'dom-removed');
      }
    },
  });

  return {
    start: () => driver.start(),
    stop: () => driver.stop(),
    destroy: () => driver.destroy(),
    untrackElement: element => driver.untrackMediaElement(element),
    suppressMediaElement: targetOrElement => driver.suppressMediaElement(targetOrElement),
    get isTracking() {
      return driver.isTracking;
    },
    topMediaElementsMap,
  };
}
