/**
 * @typedef {Object} ActionScope
 * @property {string} action
 * @property {*} [value]
 * @property {string|null} [cmdId]
 * @property {string} [instanceId]
 * @property {number} timestamp
 */

/** @type {ActionScope|null} */
let currentActiveScope = null;
/** @type {Map<string, ActionScope>} */
const scopeByInstance = new Map();

function deferMicrotask(cb) {
  if (typeof globalThis !== 'undefined' && typeof globalThis.queueMicrotask === 'function') {
    globalThis.queueMicrotask(cb);
  } else {
    Promise.resolve()
      .then(cb)
      .catch(() => {});
  }
}

export function runInActionScope(action, value, meta = {}, fn) {
  const normAction = String(action || '').toLowerCase();
  const instanceId = meta?.instanceId || 'unknown';
  const cmdId = meta?.cmdId || null;

  const scope = { action: normAction, value, cmdId, instanceId, timestamp: Date.now() };
  currentActiveScope = scope;
  if (instanceId !== 'unknown') {
    scopeByInstance.set(instanceId, scope);
  }

  const clearScope = () => {
    deferMicrotask(() => {
      if (currentActiveScope === scope) currentActiveScope = null;
      if (instanceId !== 'unknown' && scopeByInstance.get(instanceId) === scope) {
        scopeByInstance.delete(instanceId);
      }
    });
  };

  try {
    const res = fn();
    if (res && typeof res.then === 'function') {
      return res.finally(clearScope);
    }
    clearScope();
    return res;
  } catch (err) {
    clearScope();
    throw err;
  }
}

/**
 * Gets the currently active action scope, optionally scoped to an instanceId.
 * @param {string} [instanceId]
 * @returns {ActionScope|null}
 */
export function getActiveActionScope(instanceId) {
  if (instanceId && instanceId !== 'unknown' && scopeByInstance.has(instanceId)) {
    return scopeByInstance.get(instanceId) || null;
  }
  return currentActiveScope;
}

/**
 * Detects whether an event was triggered programmatically by SRemote or by human interaction.
 *
 * @param {Object} params
 * @param {string} params.eventName - Event being inspected
 * @param {string} [params.instanceId] - Instance target ID
 * @returns {boolean} True if programmatic
 */
export function isProgrammatic({ eventName, instanceId } = {}) {
  if (!eventName) return false;
  const scope = getActiveActionScope(instanceId);
  if (!scope) return false;

  const scopeInst = scope.instanceId;
  return !scopeInst || scopeInst === 'unknown' || !instanceId || instanceId === 'unknown' || scopeInst === instanceId;
}
