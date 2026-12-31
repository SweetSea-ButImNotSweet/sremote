export function isSRemoteHostBridge(target) {
  if (!target || typeof target !== 'object') return false;
  if (target[Symbol.for('__sremote_source__')] === 'sdk') return false;
  return typeof target.getCapabilities === 'function' && typeof target.invoke === 'function' && typeof target.subscribe === 'function';
}

export const isNativeSRemoteInstance = isSRemoteHostBridge;
