/**
 * Zero-Dependency Hierarchical Finite State Machine Engine
 *
 * Implements a deterministic two-level state hierarchy:
 * 1. Root Transport State: DISCONNECTED -> CONNECTING -> CONNECTED -> TERMINATED
 * 2. Nested Media State (active only when Transport is CONNECTED):
 *    NO_MEDIA (idle / detached) <-> HAS_MEDIA (READY / PLAYING / PAUSED / ENDED)
 */

export const TransportState = Object.freeze({ DISCONNECTED: 'DISCONNECTED', CONNECTING: 'CONNECTING', CONNECTED: 'CONNECTED', TERMINATED: 'TERMINATED' });

export const MediaState = Object.freeze({ NONE: 'NONE', NO_MEDIA: 'NO_MEDIA', READY: 'READY', PLAYING: 'PLAYING', PAUSED: 'PAUSED', ENDED: 'ENDED' });

const VALID_TRANSPORT_TRANSITIONS = {
  [TransportState.DISCONNECTED]: [TransportState.CONNECTING, TransportState.TERMINATED],
  [TransportState.CONNECTING]: [TransportState.CONNECTED, TransportState.DISCONNECTED, TransportState.TERMINATED],
  [TransportState.CONNECTED]: [TransportState.DISCONNECTED, TransportState.TERMINATED],
  [TransportState.TERMINATED]: [],
};

const VALID_MEDIA_TRANSITIONS = {
  [MediaState.NONE]: [MediaState.NO_MEDIA, MediaState.READY],
  [MediaState.NO_MEDIA]: [MediaState.READY],
  [MediaState.READY]: [MediaState.PLAYING, MediaState.PAUSED, MediaState.NO_MEDIA],
  [MediaState.PLAYING]: [MediaState.PAUSED, MediaState.ENDED, MediaState.READY, MediaState.NO_MEDIA],
  [MediaState.PAUSED]: [MediaState.PLAYING, MediaState.ENDED, MediaState.READY, MediaState.NO_MEDIA],
  [MediaState.ENDED]: [MediaState.PLAYING, MediaState.READY, MediaState.NO_MEDIA],
};

export class ConnectionStateMachine {
  constructor(initialOptions = {}) {
    this.transportState = initialOptions.transportState || TransportState.DISCONNECTED;
    this.mediaState = this.transportState === TransportState.CONNECTED ? initialOptions.mediaState || MediaState.NO_MEDIA : MediaState.NONE;
  }

  get state() {
    return {
      transport: this.transportState,
      media: this.mediaState,
      isReady: this.transportState === TransportState.CONNECTED && this.mediaState !== MediaState.NO_MEDIA && this.mediaState !== MediaState.NONE,
      isConnected: this.transportState === TransportState.CONNECTED,
    };
  }

  canTransitionTransport(nextState) {
    if (this.transportState === nextState) return false;
    const allowed = VALID_TRANSPORT_TRANSITIONS[this.transportState] || [];
    return allowed.includes(nextState);
  }

  canTransitionMedia(nextState) {
    if (this.transportState !== TransportState.CONNECTED) return false;
    if (this.mediaState === nextState) return false;
    const allowed = VALID_MEDIA_TRANSITIONS[this.mediaState] || [];
    return allowed.includes(nextState);
  }

  transitionTransport(nextState) {
    if (!this.canTransitionTransport(nextState)) return false;
    this.transportState = nextState;

    if (nextState !== TransportState.CONNECTED) {
      this.mediaState = MediaState.NONE;
    } else if (this.mediaState === MediaState.NONE) {
      this.mediaState = MediaState.NO_MEDIA;
    }

    return true;
  }

  transitionMedia(nextState) {
    if (!this.canTransitionMedia(nextState)) return false;
    this.mediaState = nextState;
    return true;
  }
}

export function createConnectionStateMachine(initialOptions) {
  return new ConnectionStateMachine(initialOptions);
}
