/**
 * @sremote/shared Internal Monorepo Subsystems
 * Explicit named exports for @sremote/sdk, @sremote/userscript, and tests.
 */
export { dom } from './dom/dom-hunter.js';
export { TransportState, MediaState, HierarchicalFSM, createFSM, state } from './state/fsm.js';
export {
  events,
  capabilities,
  createCanonicalEventBus,
  normalizeIngressEvent,
  buildEventPayload,
  captureMediaSnapshot,
  normalizeMediaSnapshot,
  serializeTimeRanges,
  evaluateCapabilities,
  wrapAdapter,
  CANONICAL_EVENTS,
  EVENT_DIALECT_TABLE,
  normalizeDialect,
  resolveCanonicalEvents,
  resolvePrimaryCanonical,
  toDialectEvent,
  runInActionScope,
  getActiveActionScope,
  isProgrammatic,
  setMediaDiagnostics,
  TIMEUPDATE_THROTTLE_MS,
  TIMEUPDATE_LOG_THROTTLE_MS,
  PROGRESS_THROTTLE_MS,
} from './events/index.js';
export { instance, createInstanceManager, generateInstanceId } from './instance-manager.js';
export { createTagManager } from './tag-manager.js';
export { logger, setGlobalLogLevel, getGlobalLogLevel } from './logger.js';
export { ConnectionManager } from './connection/index.js';
export { buildSRemoteApi, installApiCommands } from './api/builder.js';
export { ensureActionResult } from './protocol/result.js';
