import { ACTION_REGISTRY } from './actions/registry.js';

function toUpperSnake(id) {
  return id.replace(/([a-z0-9])([A-Z])/g, '$1_$2').toUpperCase();
}

export const SREMOTE_EVENTS = Object.freeze({
  READY: 'sremote:ready',
  STATE_CHANGE: 'sremote:state-change',
  DISCONNECT: 'sremote:disconnect',
  PERMISSION_DECISION: 'sremote:permission_decision',
  AUTOPLAY_BLOCKED: 'autoplay:blocked',
});

/**
 * Canonical SRemote action identifiers derived from ACTION_REGISTRY.
 */
export const SREMOTE_ACTIONS = Object.freeze(Object.fromEntries(Object.keys(ACTION_REGISTRY).map(id => [toUpperSnake(id), id])));

export const constants = { ACTIONS: SREMOTE_ACTIONS, EVENTS: SREMOTE_EVENTS };
