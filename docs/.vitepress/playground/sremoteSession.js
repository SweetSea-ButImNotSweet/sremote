let cachedModulesPromise = null;

/**
 * Loads `@sremote/sdk` and `@sremote/ready2use` once in the browser and awaits `sremote.ready()`.
 */
export async function loadSRemoteModules() {
  if (typeof window === 'undefined') {
    return { sremote: null, ready2use: null };
  }
  if (!cachedModulesPromise) {
    cachedModulesPromise = (async () => {
      const [sdkModule, ready2useModule] = await Promise.all([
        import('@sremote/sdk').catch(() => null),
        import('@sremote/ready2use').catch(() => null),
      ]);
      const sremote = sdkModule?.sremote || window.sremote || null;
      if (sremote && typeof sremote.ready === 'function') {
        try {
          await sremote.ready();
        } catch {}
      }
      return { sremote, ready2use: ready2useModule || null };
    })();
  }
  return cachedModulesPromise;
}

/**
 * Checks whether an incoming SRemote event payload belongs to the given element or adapter.
 */
export function matchesTarget(payload, element, adapter = null) {
  const eventTarget = payload?.target || payload?.element;
  if (!eventTarget) return false;
  if (element && (eventTarget === element || eventTarget === element.contentWindow)) return true;
  if (adapter && eventTarget === adapter) return true;
  return false;
}

/**
 * Applies a partial `MediaState` snapshot onto a reactive UI state object.
 */
export function applyMediaState(targetState, rawState, options = {}) {
  if (!targetState || !rawState || typeof rawState !== 'object') return;
  if (typeof rawState.paused === 'boolean') targetState.paused = rawState.paused;
  if (!options.isSeeking && Number.isFinite(Number(rawState.currentTime))) {
    targetState.currentTime = Number(rawState.currentTime);
  }
  const duration = Number(rawState.duration);
  if (Number.isFinite(duration) && duration > 0) targetState.duration = duration;
  if (Number.isFinite(Number(rawState.volume))) targetState.volume = Number(rawState.volume);
  if (typeof rawState.muted === 'boolean') targetState.muted = rawState.muted;
  if (Number.isFinite(Number(rawState.playbackRate))) targetState.playbackRate = Number(rawState.playbackRate);
  if (typeof rawState.isLive === 'boolean') targetState.isLive = rawState.isLive;
  if (typeof rawState.fullscreen === 'boolean') targetState.fullscreen = rawState.fullscreen;
}

/**
 * Executes a fluent action in lenient mode and always resolves to a normalized `ActionResult`.
 */
export async function executeFluentAction(controller, action, value) {
  if (!controller || typeof controller[action] !== 'function') {
    return {
      ok: false,
      data: null,
      error: { code: 'UNSUPPORTED_ACTION', message: `Action '${action}' is unavailable` },
    };
  }
  const chain = typeof controller.lenient === 'function' ? controller.lenient() : controller;
  try {
    const result = value !== undefined ? await chain[action](value) : await chain[action]();
    if (result && typeof result === 'object' && 'ok' in result) return result;
    return { ok: true, data: result ?? null, error: null };
  } catch (error) {
    return {
      ok: false,
      data: null,
      error: { code: 'COMMAND_FAILED', message: error?.message || String(error) },
    };
  }
}

/**
 * Formats an `ActionResult` error object into a concise UI status string.
 */
export function formatActionError(error) {
  if (!error) return '';
  const code = error.code ? `[${error.code}] ` : '';
  return `${code}${error.message || 'Unknown error'}`;
}
