const GLOBAL_SCOPE_KEY = 'unknown';

/** @type {Map<string, string>} instanceId -> cause source */
const causeByInstance = new Map();

function deferMicrotask(cb) {
  if (typeof globalThis !== 'undefined' && typeof globalThis.queueMicrotask === 'function') {
    globalThis.queueMicrotask(cb);
  } else {
    Promise.resolve()
      .then(cb)
      .catch(() => {});
  }
}

/**
 * Runs `fn` while attributing any events emitted for `instanceId` to `source`.
 * Re-entrant safe: nested calls reuse the outer cause instead of overwriting it.
 *
 * @template T
 * @param {string} instanceId
 * @param {string} source
 * @param {() => T} fn
 * @returns {T}
 */
export function withCause(instanceId, source, fn) {
  const key = instanceId || GLOBAL_SCOPE_KEY;
  if (causeByInstance.has(key) || causeByInstance.has(GLOBAL_SCOPE_KEY)) {
    return fn();
  }

  const label = source || 'programmatic';
  causeByInstance.set(key, label);

  const clear = () => {
    deferMicrotask(() => {
      if (causeByInstance.get(key) === label) {
        causeByInstance.delete(key);
      }
    });
  };

  try {
    const res = fn();
    if (res && typeof res.then === 'function') {
      return res.finally(clear);
    }
    clear();
    return res;
  } catch (err) {
    clear();
    throw err;
  }
}

/**
 * Returns the active cause label for `instanceId`, or `null` if triggered externally.
 * @param {string} [instanceId]
 * @returns {string|null}
 */
export function getCause(instanceId) {
  if (instanceId && instanceId !== GLOBAL_SCOPE_KEY) {
    return causeByInstance.get(instanceId) || causeByInstance.get(GLOBAL_SCOPE_KEY) || null;
  }
  return causeByInstance.get(GLOBAL_SCOPE_KEY) || null;
}
