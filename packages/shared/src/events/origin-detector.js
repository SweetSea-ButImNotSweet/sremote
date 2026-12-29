/**
 * @typedef {Object} ActionScope
 * @property {string} action
 * @property {*} [value]
 * @property {string} [source]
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
  const source = meta?.source || 'programmatic';

  const scope = { action: normAction, value, source, instanceId, timestamp: Date.now() };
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
 * Returns `null` if the active scope belongs to a different instance.
 * @param {string} [instanceId]
 * @returns {ActionScope|null}
 */
export function getActiveActionScope(instanceId) {
  if (instanceId && instanceId !== 'unknown' && scopeByInstance.has(instanceId)) {
    return scopeByInstance.get(instanceId) || null;
  }
  const scope = currentActiveScope;
  if (!scope) return null;

  const scopeInst = scope.instanceId;
  const matches = !scopeInst || scopeInst === 'unknown' || !instanceId || instanceId === 'unknown' || scopeInst === instanceId;
  return matches ? scope : null;
}
