import { getCause } from './origin-detector.js';

let eventSeq = 0;

function nextId() {
  eventSeq += 1;
  return eventSeq;
}

/**
 * Builds an internal canonical `SRemoteEvent` with `eventId` and automatic `causedBy`.
 * Dialect translation is intentionally kept at the public SDK boundary (`event-bus.js`).
 *
 * @param {string} rawEvent
 * @param {Object} [opts={}]
 * @returns {Object}
 */
export function toEvent(rawEvent, opts = {}) {
  const input = typeof opts === 'object' && opts !== null ? opts : { value: opts };
  const {
    instanceId = 'unknown',
    source = 'adapter',
    mediaType = 'adapter',
    eventId,
    causedBy,
    state = null,
    ...extra
  } = input;

  const event = String(rawEvent || '').trim().toLowerCase();
  const resolvedCause = causedBy !== undefined ? causedBy || null : getCause(instanceId);

  return {
    eventId: eventId !== undefined ? eventId : nextId(),
    event,
    instanceId,
    source,
    causedBy: resolvedCause,
    mediaType,
    ...(state ? { state } : {}),
    ...extra,
  };
}
