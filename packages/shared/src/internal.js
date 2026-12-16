/**
 * @sremote/shared Internal Monorepo Subsystems
 * Explicit named exports for @sremote/sdk, @sremote/userscript, and tests.
 */

export { buildSRemoteApi, installApiCommands } from './api/builder.js';
export { ConnectionManager } from './connection/index.js';
export { dom } from './dom/dom-hunter.js';
export {
  buildEventPayload,
  CANONICAL_EVENTS,
  capabilities,
  captureMediaSnapshot,
  createCanonicalEventBus,
  EVENT_DIALECT_TABLE,
  evaluateCapabilities,
  events,
  getActiveActionScope,
  isProgrammatic,
  normalizeDialect,
  normalizeIngressEvent,
  normalizeMediaSnapshot,
  PROGRESS_THROTTLE_MS,
  resolveCanonicalEvents,
  resolvePrimaryCanonical,
  runInActionScope,
  serializeTimeRanges,
  setMediaDiagnostics,
  TIMEUPDATE_LOG_THROTTLE_MS,
  TIMEUPDATE_THROTTLE_MS,
  toDialectEvent,
  wrapAdapter,
} from './events/index.js';
export { createInstanceManager, generateInstanceId, instance } from './instance-manager.js';
export { getGlobalLogLevel, logger, setGlobalLogLevel } from './logger.js';
export { ensureActionResult } from './protocol/result.js';
export { createFSM, HierarchicalFSM, MediaState, state, TransportState } from './state/fsm.js';
export { createTagManager } from './tag-manager.js';
