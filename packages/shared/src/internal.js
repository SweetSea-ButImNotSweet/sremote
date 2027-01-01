/**
 * @sremote/shared Internal Monorepo Subsystems
 * Explicit named exports for @sremote/sdk, @sremote/userscript, and tests.
 */

export { ACTION_MATRIX } from './actions/action-matrix.js';
export { ADAPTER_CLAIM_SYM, claimAdapter, dom, getAdapterClaim } from './dom/dom-hunter.js';
export { getNativeProperty, setNativeProperty } from './dom/native-media.js';
export {
  createEventBus,
  evaluateCapabilities,
  events,
  getCause,
  normalizeDialect,
  PROGRESS_THROTTLE_MS,
  readSnapshot,
  serializeTimeRanges,
  setMediaDiagnostics,
  TIMEUPDATE_LOG_THROTTLE_MS,
  TIMEUPDATE_THROTTLE_MS,
  toEvent,
  withCause,
  wrapAdapter,
} from './events/index.js';
export { generateInstanceId, InstanceManager } from './instance-manager.js';
export { getGlobalLogLevel, logger, setGlobalLogLevel } from './logger.js';
export { toActionResult } from './protocol/result.js';
export { ConnectionStateMachine, MediaState, TransportState } from './fsm.js';
export { createTagManager } from './tag-manager.js';
export { classifyTarget, normalizeTarget, resolveTarget } from './target-resolver.js';
export { DomDriver } from './drivers/dom-driver.js';
