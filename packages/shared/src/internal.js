/**
 * @sremote/shared Internal Monorepo Subsystems
 * Explicit named exports for @sremote/sdk, @sremote/userscript, and tests.
 */

export { ACTION_MATRIX } from './actions/action-matrix.js';
export { installApiCommands } from './api/builder.js';
export { ConnectionManager } from './connection/index.js';
export { ADAPTER_CLAIM_SYM, claimAdapter, dom, getAdapterClaim } from './dom/dom-hunter.js';
export { getNativeMediaProp, getNativeMediaProp as getNative, setNativeMediaProp, setNativeMediaProp as setNative } from './dom/native-media.js';
export {
  buildEventPayload,
  captureMediaSnapshot,
  captureMediaSnapshot as readSnapshot,
  createCanonicalEventBus,
  createCanonicalEventBus as createEventBus,
  evaluateCapabilities,
  evaluateCapabilities as getCapabilities,
  events,
  getActiveActionScope,
  getActiveActionScope as getActionScope,
  isProgrammatic,
  normalizeDialect,
  normalizeIngressEvent,
  normalizeIngressEvent as normalizeEvent,
  PROGRESS_THROTTLE_MS,
  runInActionScope,
  runInActionScope as withActionScope,
  serializeTimeRanges,
  setMediaDiagnostics,
  TIMEUPDATE_LOG_THROTTLE_MS,
  TIMEUPDATE_THROTTLE_MS,
  wrapAdapter,
} from './events/index.js';
export { createInstanceManager, generateInstanceId, instance } from './instance-manager.js';
export { getGlobalLogLevel, logger, setGlobalLogLevel } from './logger.js';
export { ensureActionResult, ensureActionResult as toResult } from './protocol/result.js';
export { createFSM, HierarchicalFSM, MediaState, TransportState } from './state/fsm.js';
export { createTagManager } from './tag-manager.js';
