import { DEFAULT_EVENT_DIALECT, normalizeDialect, resolvePrimaryCanonical } from './dialect.js';

let eventSequence = 0;

/**
 * Generates a monotonically increasing event provenance ID.
 * @returns {number}
 */
export function nextEventId() {
  eventSequence += 1;
  return eventSequence;
}

/**
 * Normalizes an incoming raw event (from HTML5 DOM, Ready2Use/custom adapter, or lifecycle)
 * into an unambiguous Canonical Event ID and attaches provenance metadata (`eventId`, `sourceDialect`).
 *
 * @param {string} rawEvent
 * @param {any} [payload={}]
 * @param {Object} [options={}]
 * @param {'html5' | 'sremote' | 'vivid'} [options.sourceDialect='html5']
 * @returns {{ canonicalEvent: string, payload: Object }}
 */
export function normalizeIngressEvent(rawEvent, payload = {}, options = {}) {
  const sourceDialect = normalizeDialect(options.sourceDialect || payload?.sourceDialect || DEFAULT_EVENT_DIALECT);
  const canonicalEvent = resolvePrimaryCanonical(rawEvent, sourceDialect);
  const payloadObj = typeof payload === 'object' && payload !== null ? { ...payload } : { value: payload };

  if (payloadObj.eventId === undefined) {
    payloadObj.eventId = nextEventId();
  }
  payloadObj.canonicalEvent = canonicalEvent;
  if (!payloadObj.sourceDialect) {
    payloadObj.sourceDialect = sourceDialect;
  }

  return { canonicalEvent, payload: payloadObj };
}
