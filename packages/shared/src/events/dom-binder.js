import { ALMOST_END_MIN_DURATION_SEC, ALMOST_END_RESET_THRESHOLD_SEC, ALMOST_END_THRESHOLD_SEC, MEDIA_EVENTS, PROGRESS_THROTTLE_MS, TIMEUPDATE_THROTTLE_MS } from './constants.js';
import { normalizeIngressEvent } from './normalizer.js';
import { getActiveActionScope, isProgrammatic } from './origin-detector.js';
import { buildEventPayload } from './payload.js';
import { captureMediaSnapshot, setMediaDiagnostics } from './snapshot.js';

/**
 * Attaches standardized event listeners to an HTMLMediaElement with smart end/almostend handling and throttled progress/timeupdate.
 *
 * @param {HTMLMediaElement} media - Target HTMLMediaElement
 * @param {(event: string, payload: Object) => void} onEvent - Event dispatcher callback
 * @param {Object} [options={}] - Options for binding
 * @returns {() => void} Detach / cleanup function to remove all attached listeners
 */
export function bindDomMedia(media, onEvent, options = {}) {
  if (!media || typeof media.addEventListener !== 'function' || typeof onEvent !== 'function') {
    return () => {};
  }

  const { instanceId = 'dom-media', source = 'dom', treatAlmostEndAsEnd = false, useRVFC = false, events = MEDIA_EVENTS, excludedEvents = null } = options;

  const excludedSet = excludedEvents ? (excludedEvents instanceof Set ? excludedEvents : new Set(Array.from(excludedEvents).map(e => String(e).toLowerCase()))) : null;
  const targetEvents = excludedSet?.size > 0 ? events.filter(evt => !excludedSet.has(evt.toLowerCase())) : events;

  if (targetEvents.length === 0) {
    return () => {};
  }

  let hasEmittedAlmostEnd = false;
  let lastTimeupdate = 0;
  let lastProgress = 0;
  let trailingTimeupdateTimer = null;
  let trailingProgressTimer = null;
  let rvfcId = null;
  let rvfcActive = false;
  const boundListeners = [];

  const dispatchStandardizedEvent = (evtName, eventObj = null) => {
    const activeScope = getActiveActionScope();
    const isProg = isProgrammatic({ eventName: evtName, instanceId, media });
    const { canonicalEvent, payload } = normalizeIngressEvent(
      evtName,
      {
        source,
        instanceId,
        mediaType: media.tagName?.toLowerCase() ?? 'video',
        state: captureMediaSnapshot(media),
        isProgrammatic: isProg,
        ...(activeScope?.cmdId ? { causedBy: activeScope.cmdId } : {}),
        originalEvent: eventObj,
      },
      { sourceDialect: 'html5' },
    );

    onEvent(canonicalEvent, buildEventPayload(canonicalEvent, payload));
  };

  const checkAlmostEnd = () => {
    const dur = Number.isFinite(media.duration) ? media.duration : null;
    const curTime = media.currentTime || 0;
    if (!media.loop && dur && dur > ALMOST_END_MIN_DURATION_SEC && curTime >= dur - ALMOST_END_THRESHOLD_SEC && curTime <= dur) {
      if (!hasEmittedAlmostEnd) {
        hasEmittedAlmostEnd = true;
        const almostEndEvent = treatAlmostEndAsEnd ? 'ended' : 'almostend';
        const activeScope = getActiveActionScope();
        const isProg = isProgrammatic({ eventName: almostEndEvent, instanceId, media });
        onEvent(
          almostEndEvent,
          buildEventPayload(almostEndEvent, {
            source,
            instanceId,
            mediaType: media.tagName?.toLowerCase() ?? 'video',
            state: captureMediaSnapshot(media),
            isProgrammatic: isProg,
            ...(activeScope?.cmdId ? { causedBy: activeScope.cmdId } : {}),
          }),
        );
      }
    } else if (dur && curTime < dur - ALMOST_END_RESET_THRESHOLD_SEC) {
      hasEmittedAlmostEnd = false;
    }
  };

  const stopRVFC = () => {
    rvfcActive = false;
    if (rvfcId !== null && typeof media.cancelVideoFrameCallback === 'function') {
      try {
        media.cancelVideoFrameCallback(rvfcId);
      } catch {}
    }
    rvfcId = null;
  };

  const startRVFC = () => {
    if (!useRVFC || rvfcActive || typeof media.requestVideoFrameCallback !== 'function') return;
    rvfcActive = true;
    const onFrame = () => {
      if (!rvfcActive || media.paused || media.ended || !media.isConnected) {
        stopRVFC();
        return;
      }
      const now = Date.now();
      if (now - lastTimeupdate >= TIMEUPDATE_THROTTLE_MS) {
        lastTimeupdate = now;
        checkAlmostEnd();
        dispatchStandardizedEvent('timeupdate');
      }
      rvfcId = media.requestVideoFrameCallback(onFrame);
    };
    rvfcId = media.requestVideoFrameCallback(onFrame);
  };

  for (const evtName of targetEvents) {
    const listener = eventObj => {
      const now = Date.now();

      if (evtName === 'timeupdate') {
        if (rvfcActive) return;
        const remaining = TIMEUPDATE_THROTTLE_MS - (now - lastTimeupdate);
        if (remaining > 0) {
          if (!trailingTimeupdateTimer) {
            trailingTimeupdateTimer = setTimeout(() => {
              trailingTimeupdateTimer = null;
              lastTimeupdate = Date.now();
              checkAlmostEnd();
              dispatchStandardizedEvent('timeupdate', eventObj);
            }, remaining);
          }
          return;
        }

        if (trailingTimeupdateTimer) {
          clearTimeout(trailingTimeupdateTimer);
          trailingTimeupdateTimer = null;
        }
        lastTimeupdate = now;
        checkAlmostEnd();
      }

      if (evtName === 'progress') {
        const remaining = PROGRESS_THROTTLE_MS - (now - lastProgress);
        if (remaining > 0) {
          if (!trailingProgressTimer) {
            trailingProgressTimer = setTimeout(() => {
              trailingProgressTimer = null;
              lastProgress = Date.now();
              dispatchStandardizedEvent('progress', eventObj);
            }, remaining);
          }
          return;
        }

        if (trailingProgressTimer) {
          clearTimeout(trailingProgressTimer);
          trailingProgressTimer = null;
        }
        lastProgress = now;
      }

      if (evtName === 'seeking') {
        hasEmittedAlmostEnd = false;
      }

      if (evtName === 'waiting') {
        setMediaDiagnostics(media, { isBuffering: true });
      } else if (evtName === 'stalled') {
        setMediaDiagnostics(media, { isStalled: true, isBuffering: true });
      } else if (evtName === 'playing' || evtName === 'canplay' || evtName === 'canplaythrough') {
        setMediaDiagnostics(media, { isBuffering: false, isStalled: false, autoplayBlocked: false });
        if (evtName === 'playing') startRVFC();
      } else if (evtName === 'play') {
        setMediaDiagnostics(media, { autoplayBlocked: false });
        startRVFC();
      } else if (evtName === 'pause' || evtName === 'ended') {
        stopRVFC();
      } else if (evtName === 'loadstart') {
        setMediaDiagnostics(media, { isBuffering: false, isStalled: false, autoplayBlocked: false });
      } else if (evtName === 'autoplay:blocked') {
        setMediaDiagnostics(media, { autoplayBlocked: true, isBuffering: false });
      }

      dispatchStandardizedEvent(evtName, eventObj);
    };

    try {
      media.addEventListener(evtName, listener, { passive: true });
      boundListeners.push({ event: evtName, listener });
    } catch {}
  }

  if (useRVFC && !media.paused && !media.ended) {
    startRVFC();
  }

  // Listen for document-level fullscreenchange to keep media fullscreen state in sync
  const docListeners = [];
  if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
    const onFullscreenChange = eventObj => {
      dispatchStandardizedEvent('fullscreenchange', eventObj);
    };
    for (const fsEvt of ['fullscreenchange', 'webkitfullscreenchange']) {
      try {
        document.addEventListener(fsEvt, onFullscreenChange, { passive: true });
        docListeners.push({ event: fsEvt, listener: onFullscreenChange });
      } catch {}
    }
  }

  // Return clean detach function
  return () => {
    stopRVFC();
    if (trailingTimeupdateTimer) {
      clearTimeout(trailingTimeupdateTimer);
      trailingTimeupdateTimer = null;
    }
    if (trailingProgressTimer) {
      clearTimeout(trailingProgressTimer);
      trailingProgressTimer = null;
    }
    for (const { event, listener } of boundListeners) {
      try {
        media.removeEventListener(event, listener);
      } catch {}
    }
    boundListeners.length = 0;
    if (typeof document !== 'undefined' && typeof document.removeEventListener === 'function') {
      for (const { event, listener } of docListeners) {
        try {
          document.removeEventListener(event, listener);
        } catch {}
      }
    }
    docListeners.length = 0;
  };
}
