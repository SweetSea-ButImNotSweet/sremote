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
  const { target = null, element = null, instanceId = null, source = 'adapter', mediaType = 'adapter', eventId, causedBy, state = null, ...extra } = input;

  const event = String(rawEvent || '')
    .trim()
    .toLowerCase();
  const resolvedCause =
    causedBy !== undefined ? causedBy || null : getCause(target || element || instanceId || 'unknown') || (instanceId ? getCause(instanceId) : null);

  return {
    eventId: eventId !== undefined ? eventId : nextId(),
    event,
    ...(target !== null ? { target } : {}),
    ...(element !== null ? { element } : {}),
    ...(instanceId !== null ? { instanceId } : {}),
    source,
    causedBy: resolvedCause,
    mediaType,
    ...(state ? { state } : {}),
    ...extra,
  };
}
