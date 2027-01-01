/**
 * @sremote/shared Internal Monorepo Subsystems
 * Explicit named exports for @sremote/sdk, @sremote/userscript, and tests.
 */

export { ACTION_MATRIX } from './actions/action-matrix.js';
export { ConnectionManager } from './connection-manager.js';
export { ADAPTER_CLAIM_SYM, claimAdapter, dom, getAdapterClaim } from './dom/dom-hunter.js';
export { getNativeMediaProp, getNativeMediaProp as getNative, setNativeMediaProp, setNativeMediaProp as setNative } from './dom/native-media.js';
export {
  captureMediaSnapshot,
  captureMediaSnapshot as readSnapshot,
  createCanonicalEventBus,
  createCanonicalEventBus as createEventBus,
  evaluateCapabilities,
  events,
  getCause,
  normalizeDialect,
  PROGRESS_THROTTLE_MS,
  serializeTimeRanges,
  setMediaDiagnostics,
  TIMEUPDATE_LOG_THROTTLE_MS,
  TIMEUPDATE_THROTTLE_MS,
  toEvent,
  withCause,
  wrapAdapter,
} from './events/index.js';
export { createInstanceManager, generateInstanceId, instance } from './instance-manager.js';
export { getGlobalLogLevel, logger, setGlobalLogLevel } from './logger.js';
export { ensureActionResult, ensureActionResult as toResult } from './protocol/result.js';
export { ConnectionStateMachine, createConnectionStateMachine, MediaState, TransportState } from './fsm.js';
export { createTagManager } from './tag-manager.js';
export { classifyTarget, normalizeTarget, resolveTarget } from './target-resolver.js';
export { DomDriver } from './drivers/dom-driver.js';
export { createMediaSessionHook, getMediaSessionCapabilities } from './drivers/mediasession-core.js';
