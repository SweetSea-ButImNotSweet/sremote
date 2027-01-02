export interface SRemoteCapabilities {
  play: boolean;
  pause: boolean;
  toggle: boolean;
  stop: boolean;
  seek: boolean;
  volume: boolean;
  muted: boolean;
  speed: boolean;
  playbackRate?: boolean;
  fullscreen?: boolean;
  quality: boolean;
  subtitles: boolean;
  shuffle: boolean;
  repeat: boolean;
  next: boolean;
  previous: boolean;
  load: boolean;
  hasAdapter?: boolean;
  hasNative?: boolean;
  hasMediaSession?: boolean;
}

export type InstanceSource = 'adapter' | 'dom' | 'mediasession' | 'iframe';
export type InstanceStatus = 'connecting' | 'ready' | 'disconnected' | 'terminated';

export interface SRemoteSubscribeOptions {
  key?: string | null;
  dialect?: SRemoteEventDialect;
  signal?: AbortSignal;
}

export interface SRemoteInstanceInfo {
  target: Element | Record<string, any> | string;
  element: Element | null;
  source: InstanceSource;
  mediaType: 'video' | 'audio' | 'adapter' | 'mediasession' | 'idle' | string;
  status: InstanceStatus | string;
  mediaState: SRemoteMediaState | null;
  capabilities: SRemoteCapabilities | null;
  tags: string[];
  note: string;
  lastSeen?: number;
  location?: string;
  origin?: string;
  name?: string;
}

export interface SRemoteInstanceData extends SRemoteInstanceInfo {}

export interface TimeRangeSegmentDTO {
  start: number;
  end: number;
}

export interface SRemoteMediaState {
  paused: boolean;
  ended?: boolean;
  isLive?: boolean;
  currentTime: number;
  duration: number | null;
  buffered?: number;
  bufferedRanges?: TimeRangeSegmentDTO[];
  seekableRanges?: TimeRangeSegmentDTO[];
  volume: number;
  muted: boolean;
  playbackRate: number;
  readyState?: number;
  networkState?: number;
  isBuffering?: boolean;
  isStalled?: boolean;
  autoplayBlocked?: boolean;
  videoWidth?: number;
  videoHeight?: number;
  aspectRatio?: number | null;
  src?: string;
  loop?: boolean;
  repeat?: 'off' | 'one' | 'all' | boolean;
  fullscreen?: boolean;
  quality?: string | number;
  qualities?: QualityDTO[];
  subtitle?: string | null;
  subtitles?: SubtitleDTO[];
  shuffle?: boolean;
  [key: string]: any;
}

export interface LoadSourceDTO {
  src: string;
  type?: string;
  id?: string;
  title?: string;
  poster?: string;
  [key: string]: any;
}

export interface QualityDTO {
  id: string;
  label: string;
  height?: number;
  bitrate?: number;
}

export interface SubtitleDTO {
  id: string;
  label: string;
  lang: string;
  src?: string;
}

export type RepeatModeDTO = boolean | 'off' | 'one' | 'all';

export interface SRemoteCommand<T = any> {
  id: string | null;
  action: string;
  value?: T;
  target: string | null;
  source: string;
}

export interface SRemoteEvent<T = any> {
  eventId: number;
  event: string;
  target?: Element | Record<string, any> | null;
  element?: Element | null;
  source: string;
  causedBy: string | null;
  mediaType: string;
  state?: SRemoteMediaState | null;
  value?: T;
  [key: string]: any;
}

export type SRemoteEventPayload = SRemoteEvent;
export type SRemoteEventDialect = 'html5' | 'sremote' | 'vivid';
export type SRemoteEventHandler = (data: any) => void;

export declare const SREMOTE_EVENTS: {
  readonly STATE_CHANGE: 'sremote:state-change';
  readonly DISCONNECT: 'sremote:disconnect';
  readonly PERMISSION_DECISION: 'sremote:permission_decision';
  readonly AUTOPLAY_BLOCKED: 'autoplay:blocked';
};

export type SRemoteEventName = (typeof SREMOTE_EVENTS)[keyof typeof SREMOTE_EVENTS];

export declare const CONTROL_ACTIONS: {
  readonly PING: 'ping';
  readonly PONG: 'pong';
  readonly DISCONNECT: 'disconnect';
  readonly BRIDGE_POST: 'bridge_post';
  readonly BRIDGE_MESSAGE: 'bridge_message';
};

export declare const DEFAULT_TIMEOUTS: {
  readonly heartbeatIntervalMs: 1500;
  readonly pingThresholdMs: 2000;
  readonly deadTimeoutMs: 30000;
  readonly clientReadyMs: 2000;
  readonly commandAckMs: 3000;
  readonly pendingQueueMs: 10000;
  readonly synRetryMs: 3000;
  readonly synMaxRetries: 3;
};

export declare const EVENT_CATALOG: {
  readonly media: readonly string[];
  readonly provider: readonly string[];
  readonly lifecycle: readonly string[];
  readonly system: readonly string[];
};

export declare const SREMOTE_ACTIONS: {
  readonly PLAY: 'play';
  readonly PAUSE: 'pause';
  readonly TOGGLE: 'toggle';
  readonly STOP: 'stop';
  readonly SEEK: 'seek';
  readonly SEEK_TO: 'seekTo';
  readonly SEEK_TO_LIVE: 'seekToLive';
  readonly VOLUME: 'volume';
  readonly MUTE: 'mute';
  readonly SPEED: 'speed';
  readonly ENTER_FULLSCREEN: 'enterFullscreen';
  readonly EXIT_FULLSCREEN: 'exitFullscreen';
  readonly FULLSCREEN: 'fullscreen';
  readonly LOAD: 'load';
  readonly QUALITY: 'quality';
  readonly SUBTITLE: 'subtitle';
  readonly SHUFFLE: 'shuffle';
  readonly REPEAT: 'repeat';
  readonly NEXT: 'next';
  readonly PREVIOUS: 'previous';
  readonly SWAP: 'swap';
  readonly BIND_METADATA: 'bindMetadata';
};

export type SRemoteActionName = (typeof SREMOTE_ACTIONS)[keyof typeof SREMOTE_ACTIONS];

export declare const ERROR_CODE: {
  readonly INVALID_ARGUMENT: 'INVALID_ARGUMENT';
  readonly UNKNOWN_ACTION: 'UNKNOWN_ACTION';
  readonly UNSUPPORTED_ACTION: 'UNSUPPORTED_ACTION';
  readonly NO_MEDIA_FOUND: 'NO_MEDIA_FOUND';
  readonly NO_MEDIA_SOURCE: 'NO_MEDIA_SOURCE';
  readonly NOT_ALLOWED_ERROR: 'NOT_ALLOWED_ERROR';
  readonly METHOD_NOT_FOUND: 'METHOD_NOT_FOUND';
  readonly RPC_ERROR: 'RPC_ERROR';
  readonly TIMEOUT: 'TIMEOUT';
  readonly DISCONNECTED: 'DISCONNECTED';
  readonly NOT_CONNECTED: 'NOT_CONNECTED';
  readonly AUTH_FAILED: 'AUTH_FAILED';
  readonly INSTANCE_NOT_FOUND: 'INSTANCE_NOT_FOUND';
  readonly COMMAND_FAILED: 'COMMAND_FAILED';
};

export type SRemoteErrorCode = (typeof ERROR_CODE)[keyof typeof ERROR_CODE] | (string & {});

export interface SRemoteError {
  code: SRemoteErrorCode;
  message: string;
}

export interface SRemoteActionResult<T = any> {
  ok: boolean;
  data: T | null;
  error: SRemoteError | null;
  action?: string;
  target?: Element | Record<string, any> | string | null;
  state?: SRemoteMediaState | null;
  source?: string;
  autoplayBlocked?: boolean;
  requiresUserGesture?: boolean;
  [key: string]: any;
}

export declare function ok<T = any>(data?: T | null, extra?: Record<string, any>): SRemoteActionResult<T>;
export declare function fail(code: SRemoteErrorCode, message: string, extra?: Record<string, any>): SRemoteActionResult<null>;
export declare function isActionResult(value: any): value is SRemoteActionResult;

export type SRemoteActionKind = 'command' | 'query' | 'toggle';
export type SRemoteActionCategory = 'playback' | 'timeline' | 'audio' | 'viewport' | 'source' | 'tracks' | 'playlist';

export interface SRemoteActionDescriptor {
  readonly id: SRemoteActionName;
  readonly aliases: readonly string[];
  readonly html5Aliases: readonly string[];
  readonly kind: SRemoteActionKind;
  readonly category: SRemoteActionCategory;
  readonly adapterMethods: readonly string[];
  readonly polyfillRequires: readonly (readonly string[])[];
  readonly emits: readonly string[];
  validate(value: any): SRemoteActionResult;
}

export declare const ACTION_REGISTRY: Readonly<Record<SRemoteActionName, SRemoteActionDescriptor>>;
export declare const API_SPEC: any;
export declare const MEDIA_EVENTS: readonly string[];

export declare const actions: {
  run<T = any>(target: any, action: string | Partial<SRemoteCommand>, value?: any, options?: Record<string, any>): Promise<SRemoteActionResult<T>>;
  runMediaSession<T = any>(mediaSession: any, action: string, value?: any): Promise<SRemoteActionResult<T>>;
  can(target: any, action: string): boolean;
  resolve(action: string): SRemoteActionName | null;
  validate<T = any>(action: string, value?: any): SRemoteActionResult<T>;
  wrapAdapter(rawAdapter: any, options?: { instanceId?: string; onEmit?: (event: string, payload: any) => void; source?: string }): any;
};

export declare const PACKET_TYPE: { readonly COMMAND: 'COMMAND'; readonly ACK: 'ACK'; readonly EVENT: 'EVENT'; readonly CONTROL: 'CONTROL'; readonly HANDSHAKE: 'HANDSHAKE' };

export type SRemotePacketType = (typeof PACKET_TYPE)[keyof typeof PACKET_TYPE];

export interface SRemoteEnvelopeMeta {
  timestamp: number;
  source: string;
  instanceId?: string | null;
  [key: string]: any;
}

export type HandshakeData = { step: 'SYN' | 'SYN_ACK' | 'ACK' | 'DISCOVER' | 'RESET'; sessionId: string; instanceId?: string; payload?: Record<string, any> | null };

export declare const HANDSHAKE_STEPS: { readonly SYN: 'SYN'; readonly SYN_ACK: 'SYN_ACK'; readonly ACK: 'ACK'; readonly DISCOVER: 'DISCOVER'; readonly RESET: 'RESET' };

export declare function createHandshakePacket(options: { step: HandshakeData['step']; sessionId: string; instanceId?: string | null; payload?: Record<string, any> | null }): {
  type: 'HANDSHAKE';
  data: HandshakeData;
};

export declare function isHandshakePacket(message: any): message is { type: 'HANDSHAKE'; data: HandshakeData };

export type WirePacket =
  | { type: 'COMMAND'; data: SRemoteCommand }
  | { type: 'ACK'; data: SRemoteActionResult }
  | { type: 'EVENT'; data: SRemoteEvent }
  | { type: 'CONTROL'; data: { action: string; payload?: any; instanceId?: string | null } }
  | { type: 'HANDSHAKE'; data: HandshakeData };

export declare function toCommand(
  actionOrCommand: string | Partial<SRemoteCommand>,
  value?: any,
  options?: { id?: string | null; target?: string | null; source?: string },
): SRemoteCommand;

export declare const packet: {
  parse(raw: any): WirePacket | null;
  command(
    actionOrCommand: string | Partial<SRemoteCommand>,
    value?: any,
    options?: { id?: string | null; target?: string | null; source?: string },
  ): { type: 'COMMAND'; data: SRemoteCommand };
  ack(commandId: string | null, result: SRemoteActionResult | any, extra?: Record<string, any>): { type: 'ACK'; data: SRemoteActionResult };
  control(action: string, payload?: any, instanceId?: string | null): { type: 'CONTROL'; data: { action: string; payload?: any; instanceId?: string | null } };
  event(event: SRemoteEvent): { type: 'EVENT'; data: SRemoteEvent };
};
