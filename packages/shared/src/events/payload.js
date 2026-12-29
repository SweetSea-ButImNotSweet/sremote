import { getActiveActionScope } from './origin-detector.js';

/**
 * Standardized SRemote event payload builder.
 * Automatically resolves `causedBy` from the active action scope when not explicitly provided.
 *
 * @param {string} event - Event name
 * @param {Object} [options={}] - Payload options
 * @returns {Object} Standardized event payload
 */
export function buildEventPayload(event, options = {}) {
  const ev = String(event || '').toLowerCase();
  const {
    instanceId = 'unknown',
    source = 'adapter',
    mediaType = 'adapter',
    state = null,
    causedBy,
    ...extra
  } = typeof options === 'object' && options !== null ? options : { value: options };

  const resolvedCause = causedBy !== undefined ? causedBy || null : (getActiveActionScope(instanceId)?.source ?? null);

  return { source, instanceId, mediaType, event: ev, causedBy: resolvedCause, ...(state ? { state } : {}), ...extra };
}
