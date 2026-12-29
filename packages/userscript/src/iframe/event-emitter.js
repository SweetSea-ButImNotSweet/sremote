import { events } from '@sremote/shared/internal';
import { getVideoState } from './controller.js';

/**
 * Creates the media event listener and rVFC frame-loop manager for media elements inside the iframe.
 * Delegates event binding, throttling, almostend detection, and rVFC to `@sremote/shared` (`events.bind`).
 */
export function createMediaEventEmitter(options) {
  const {
    ctx,
    emitToParent = ctx?.emitToParent || options.emitToParent,
    instanceIdGetter = ctx ? () => ctx.instanceId : options.instanceIdGetter,
    treatAlmostEndAsEndGetter = ctx ? () => ctx.treatAlmostEndAsEnd : options.treatAlmostEndAsEndGetter,
  } = options;
  const getResolver = () => ctx?.resolver || options.resolver;
  const boundMediaElements = new WeakSet();
  const unbindFns = new Set();

  function bindVideoEvents(video) {
    if (!video || boundMediaElements.has(video)) return () => {};
    boundMediaElements.add(video);

    const unbind = events.bind(
      video,
      (evtName, payload) => {
        const activeResolver = getResolver();
        activeResolver?.setActiveMedia(video);
        activeResolver?.setMediaType(video.tagName ? video.tagName.toLowerCase() : 'video');
        const state = getVideoState(video, activeResolver?.getActiveMedia(), activeResolver?.resolveActiveMedia) || payload?.state;
        emitToParent(evtName, {
          isProgrammatic: Boolean(payload?.isProgrammatic),
          ...(payload?.causedBy ? { causedBy: payload.causedBy } : {}),
          state,
        });
      },
      {
        instanceId: instanceIdGetter?.() || 'iframe-media',
        source: 'iframe',
        treatAlmostEndAsEnd: Boolean(treatAlmostEndAsEndGetter?.()),
        useRVFC: true,
      },
    );

    unbindFns.add(unbind);
    return () => {
      unbindFns.delete(unbind);
      unbind();
    };
  }

  function destroy() {
    for (const unbind of Array.from(unbindFns)) {
      try {
        unbind();
      } catch {}
    }
    unbindFns.clear();
  }

  return { bindVideoEvents, destroy };
}
