import { ACTION_REGISTRY } from './actions/registry.js';

export const ADAPTER_CLAIM_SYM = Symbol.for('__sremote_adapter__');

function toUpperSnake(id) {
  return id.replace(/([a-z0-9])([A-Z])/g, '$1_$2').toUpperCase();
}

export const SREMOTE_EVENTS = Object.freeze({
  STATE_CHANGE: 'sremote:state-change',
  DISCONNECT: 'sremote:disconnect',
  PERMISSION_DECISION: 'sremote:permission_decision',
  AUTOPLAY_BLOCKED: 'autoplay:blocked',
});

export const CONTROL_ACTIONS = Object.freeze({ PING: 'ping', PONG: 'pong', DISCONNECT: 'disconnect', BRIDGE_POST: 'bridge_post', BRIDGE_MESSAGE: 'bridge_message' });

export const DEFAULT_TIMEOUTS = Object.freeze({
  heartbeatIntervalMs: 1500,
  pingThresholdMs: 2000,
  deadTimeoutMs: 30000,
  clientReadyMs: 2000,
  commandAckMs: 3000,
  pendingQueueMs: 10000,
  synRetryMs: 3000,
  synMaxRetries: 3,
});

export const EVENT_CATALOG = Object.freeze({
  media: Object.freeze([
    'play',
    'pause',
    'playing',
    'ended',
    'timeupdate',
    'durationchange',
    'volumechange',
    'ratechange',
    'seeking',
    'seeked',
    'progress',
    'canplay',
    'canplaythrough',
    'waiting',
    'stalled',
    'emptied',
    'abort',
    'error',
    'loadeddata',
    'loadedmetadata',
    'loadstart',
    'suspend',
    'encrypted',
    'resize',
    'fullscreenchange',
    'webkitfullscreenchange',
    'buffer:progress',
  ]),
  provider: Object.freeze(['provider:loading', 'provider:ready', 'provider:error', 'provider:swapped']),
  lifecycle: Object.freeze(['accept', 'disconnect', 'noMedia', 'state', 'mediaSessionState', 'autoplay:blocked']),
  system: Object.freeze(['sremote:state-change', 'sremote:disconnect', 'sremote:permission_decision', 'sremote:host:ready', 'sremote:host:ping', 'iframe:message']),
});

export const HOST_BRIDGE_KEY = '__SREMOTE_HOST__';

export const HOST_EVENTS = Object.freeze({ READY: 'sremote:host:ready', PING: 'sremote:host:ping' });

/**
 * Canonical SRemote action identifiers derived from ACTION_REGISTRY.
 */
export const SREMOTE_ACTIONS = Object.freeze(Object.fromEntries(Object.keys(ACTION_REGISTRY).map(id => [toUpperSnake(id), id])));
