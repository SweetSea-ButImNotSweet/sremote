// --- Canonical Concise Modern API ---

export { wrapAdapter } from './adapter-decorator.js';
export * from './constants.js';
export * from './dialect.js';
export { createCanonicalEventBus } from './event-bus.js';
export { toEvent } from './event-factory.js';
export { getCause, withCause } from './origin-detector.js';
export { captureMediaSnapshot, serializeTimeRanges, setMediaDiagnostics } from './snapshot.js';
export { evaluateCapabilities, hasMediaSource, isValidMedia } from './validator.js';

import { bindDomMedia } from '../dom/dom-binder.js';

export const events = { bind: bindDomMedia };
