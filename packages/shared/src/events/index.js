// --- Canonical Concise Modern API ---

export { wrapAdapter } from './adapter-decorator.js';
export * from './constants.js';
export * from './dialect.js';
export { createCanonicalEventBus } from './event-bus.js';
export { normalizeIngressEvent } from './normalizer.js';
export { getActiveActionScope, isProgrammatic, runInActionScope } from './origin-detector.js';
export { buildEventPayload } from './payload.js';
export { captureMediaSnapshot, normalizeMediaSnapshot, serializeTimeRanges, setMediaDiagnostics } from './snapshot.js';
export { evaluateCapabilities, hasMediaSource, isValidMedia } from './validator.js';

import { MEDIA_EVENTS } from './constants.js';
import { bindDomMedia } from './dom-binder.js';
import { evaluateCapabilities } from './validator.js';

export const capabilities = { get: evaluateCapabilities };
export const events = { bind: bindDomMedia, MEDIA_EVENTS };
