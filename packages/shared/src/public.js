/**
 * @sremote/shared Public API Contracts
 * Stable protocol, action schema, error codes, and ActionResult helpers.
 */
export { ACTION_MATRIX, ACTION_REGISTRY, actions } from './actions/action-engine.js';
export * from './api/schema.js';
export { SREMOTE_ACTIONS, SREMOTE_EVENTS } from './constants.js';
export { MEDIA_EVENTS } from './events/constants.js';
export { PACKET_TYPE, packet } from './protocol/envelope.js';
export * from './protocol/handshake-contract.js';
export { ERROR_CODE, fail, isActionResult, ok } from './protocol/result.js';
