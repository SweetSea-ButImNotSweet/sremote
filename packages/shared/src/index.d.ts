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
  pip: boolean;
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

export interface SRemoteInstanceData {
  instanceId: string;
  origin?: string;
  location?: string;
  note?: string;
  state?: 'playing' | 'paused' | 'stopped' | 'buffering' | 'idle' | string;
  mediaType?: 'video' | 'audio' | 'adapter' | 'mediasession' | string;
  currentTime?: number;
  duration?: number | null;
  volume?: number;
  muted?: boolean;
  playbackRate?: number;
  speed?: number;
  lastSeen?: number;
  assignedId?: string;
  capabilities?: SRemoteCapabilities;
}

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
  pictureInPicture?: boolean;
  quality?: string | number;
  subtitle?: string | null;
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

export interface SRemoteEventPayload {
  source: string;
  instanceId: string;
  mediaType: string;
  event: string;
  isProgrammatic?: boolean;
  eventId?: number;
  canonicalEvent?: string;
  sourceDialect?: SRemoteEventDialect;
  state?: SRemoteMediaState | null;
  [key: string]: any;
}

export type SRemoteEventDialect = 'html5' | 'sremote' | 'vivid';

export type SRemoteEventHandler = (data: any) => void;

export declare const SREMOTE_EVENTS: {
  readonly READY: 'sremote:ready';
  readonly STATE_CHANGE: 'sremote:state-change';
  readonly DISCONNECT: 'sremote:disconnect';
  readonly PERMISSION_DECISION: 'sremote:permission_decision';
  readonly AUTOPLAY_BLOCKED: 'autoplay:blocked';
};

export type SRemoteEventName = (typeof SREMOTE_EVENTS)[keyof typeof SREMOTE_EVENTS];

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
  readonly ENTER_PIP: 'enterPip';
  readonly EXIT_PIP: 'exitPip';
  readonly PIP: 'pip';
  readonly ENTER_FULLSCREEN: 'enterFullscreen';
  readonly EXIT_FULLSCREEN: 'exitFullscreen';
  readonly FULLSCREEN: 'fullscreen';
  readonly LOAD: 'load';
  readonly QUALITY: 'quality';
  readonly GET_QUALITIES: 'getQualities';
  readonly SUBTITLE: 'subtitle';
  readonly GET_SUBTITLES: 'getSubtitles';
  readonly SHUFFLE: 'shuffle';
  readonly REPEAT: 'repeat';
  readonly NEXT: 'next';
  readonly PREVIOUS: 'previous';
  readonly SWAP: 'swap';
};

export type SRemoteActionName = (typeof SREMOTE_ACTIONS)[keyof typeof SREMOTE_ACTIONS];

export declare const ERROR_CODE: {
  readonly INVALID_ARGUMENT: 'INVALID_ARGUMENT';
  readonly UNKNOWN_ACTION: 'UNKNOWN_ACTION';
  readonly UNSUPPORTED_ACTION: 'UNSUPPORTED_ACTION';
  readonly NO_MEDIA_FOUND: 'NO_MEDIA_FOUND';
  readonly NOT_ALLOWED_ERROR: 'NOT_ALLOWED_ERROR';
  readonly METHOD_NOT_FOUND: 'METHOD_NOT_FOUND';
  readonly RPC_ERROR: 'RPC_ERROR';
  readonly TIMEOUT: 'TIMEOUT';
  readonly DISCONNECTED: 'DISCONNECTED';
  readonly AUTH_FAILED: 'AUTH_FAILED';
  readonly INSTANCE_NOT_FOUND: 'INSTANCE_NOT_FOUND';
  readonly WHERE_IS_INSTANCE_ID: 'WHERE_IS_INSTANCE_ID';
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
  instanceId?: string | null;
  state?: SRemoteMediaState | null;
  source?: string;
  autoplayBlocked?: boolean;
  requiresUserGesture?: boolean;
  [key: string]: any;
}

export declare function ok<T = any>(data?: T | null, extra?: Record<string, any>): SRemoteActionResult<T>;
export declare function fail(code: SRemoteErrorCode, message: string, extra?: Record<string, any>): SRemoteActionResult<null>;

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
  validate(value: any): { ok: true; value: any } | { ok: false; code: SRemoteErrorCode; message: string };
}

export declare const ACTION_REGISTRY: Readonly<Record<SRemoteActionName, SRemoteActionDescriptor>>;
export declare const ACTION_MATRIX: Readonly<Record<string, any>>;

export declare const MEDIA_EVENTS: readonly string[];
export declare const SAFE_FALLBACK_EVENTS: readonly string[];

// --- Domain Modules ---

export declare const dom: {
  resolve(target: string | HTMLElement | null, doc?: Document | null): HTMLMediaElement | null;
  query(root?: any, visitedRoots?: Set<any>, options?: any): HTMLMediaElement[];
  findAll(options?: { getKnownShadowRoots?: () => Array<any>; doc?: Document }): HTMLMediaElement[];
  watch(
    onMediaAdded: (mediaEl: HTMLMediaElement) => void,
    options?: { getKnownShadowRoots?: () => Array<any>; doc?: Document },
  ): { disconnect: () => void; scanNow: () => HTMLMediaElement[] };
  isValid(media: any, options?: { minSize?: number; requireConnected?: boolean }): boolean;
  hasSource(media: any): boolean;
};

export declare const state: { get(media: any): SRemoteMediaState | null; createPayload(event: string, options?: any): SRemoteEventPayload };

export declare const capabilities: { get(target: any): SRemoteCapabilities };

export declare const actions: {
  run<T = any>(target: any, action: string, value?: any, options?: Record<string, any>): Promise<SRemoteActionResult<T>>;
  can(target: any, action: string): boolean;
  resolve(action: string): SRemoteActionName | null;
  validate(action: string, value?: any): { ok: boolean; id?: SRemoteActionName; value?: any; code?: SRemoteErrorCode; message?: string };
  safePlay(el: HTMLMediaElement, options?: Record<string, any>): Promise<any>;
  safePause(el: HTMLMediaElement): void;
  wrapAdapter(rawAdapter: any, options?: { instanceId?: string; onEmit?: (event: string, payload: any) => void; source?: string }): any;
  isAdapter(target: any): boolean;
};

export declare const events: {
  bind(
    media: any,
    onEvent: (event: string, payload: any) => void,
    options?: {
      instanceId?: string;
      source?: string;
      treatAlmostEndAsEnd?: boolean;
      events?: readonly string[] | string[];
      excludedEvents?: readonly string[] | string[] | Set<string> | null;
    },
  ): () => void;
  readonly MEDIA_EVENTS: readonly string[];
  readonly SAFE_FALLBACK_EVENTS: readonly string[];
};

export declare const instance: { createManager(options?: InstanceManagerOptions): InstanceManager; generateId(prefix?: string): string };

export declare const logger: {
  create(options?: { prefix?: string; level?: number; getLevel?: () => number; defaultLevel?: number }): Logger;
  readonly default: Logger;
  readonly LEVELS: { readonly INHERIT: -1; readonly SILENT: 0; readonly ERROR: 1; readonly INFO: 2; readonly DEBUG: 3 };
  resolveLevel(localLevel?: number, defaultLevel?: number): number;
  getGlobalOverride(): number | null;
  log(...args: any[]): void;
  debug(...args: any[]): void;
  warn(...args: any[]): void;
  error(...args: any[]): void;
};

export declare const constants: { readonly ACTIONS: typeof SREMOTE_ACTIONS; readonly EVENTS: typeof SREMOTE_EVENTS };

export interface InstanceManagerOptions {
  ns?: string;
  logger?: { log?: (...args: any[]) => void; debug?: (...args: any[]) => void; warn?: (...args: any[]) => void; error?: (...args: any[]) => void };
  onSignal?: (payload: any) => void;
  getIframeCount?: () => number;
}

export interface InstanceManager {
  instances: Map<string, any>;
  assignedIframeIdMap: Map<string, any>;
  iframeToAssignedIdMap: WeakMap<any, string>;
  globalEventListeners: Map<string, Set<Function>>;
  currentActiveInstanceId: string | null;
  setCurrentActiveInstanceId: (id: string | null) => void;
  isSessionLocked: boolean;
  verifySessionPasskey: (candidateKey?: string | null) => boolean;
  setSessionLocked: (locked: boolean, passkey?: string | null) => void;
  isSessionDenied: boolean;
  setSessionDenied: (denied: boolean) => void;
  readonly sessionDeniedOrigins: Set<string>;
  isOriginDenied: (origin?: string | null) => boolean;
  denyOrigin: (origin: string) => void;
  clearDeniedOrigins: () => void;
  readonly lastAcceptedData: any;
  readonly lastStateData: any;
  getLatestActiveInstanceId: () => string | null;
  tagManager: TagManager;
  broadcastToPorts: (payload: any, excludeInstanceId?: string | null) => void;
  notifyMediaCountChange: () => void;
  emitGlobalEvent: (event: string, payload?: any) => void;
  on: (event: string, handler: (payload: any) => void) => () => void;
  off: (event: string, handler?: (payload: any) => void) => void;
  removeInstance: (instanceId: string, reason?: string) => void;
}

export interface TagManager {
  tag: (target: any, tagName: string) => boolean;
  untag: (tagName: string, target?: any) => boolean;
  getByTag: (tagName: string) => string[];
  getTags: (instanceId: string) => string[];
  resolve: (target: any) => string[];
  syncElement: (instanceId: string, el: any) => void;
  cleanupInstance: (instanceId: string) => void;
  listTags: () => Record<string, string[]>;
}

export declare function createTagManager(options?: { instances?: Map<string, any>; iframeToAssignedIdMap?: WeakMap<any, string> }): TagManager;

export declare const LOG_LEVELS: { readonly INHERIT: -1; readonly SILENT: 0; readonly ERROR: 1; readonly INFO: 2; readonly DEBUG: 3 };

export interface Logger {
  readonly level: number;
  setLevel: (level: number) => void;
  log: (...args: any[]) => void;
  debug: (...args: any[]) => void;
  warn: (...args: any[]) => void;
  error: (...args: any[]) => void;
  scope: (prefix: string) => { log: (...args: any[]) => void; debug: (...args: any[]) => void; warn: (...args: any[]) => void; error: (...args: any[]) => void };
}

export declare const API_SPEC: any;
export declare function buildSRemoteApi(context: {
  dispatchCommand?: (action: string, value?: any, targetInstanceId?: string | null, key?: string | null) => Promise<any>;
  handlers?: Record<string, any>;
  eventsManager?: { on?: any; off?: any; emit?: any };
  lifecycleHandlers?: { hello?: any; lock?: any; bindMetadata?: any };
  customExtensions?: Record<string, any>;
}): any;

export declare const TransportState: {
  readonly DISCONNECTED: 'DISCONNECTED';
  readonly CONNECTING: 'CONNECTING';
  readonly CONNECTED: 'CONNECTED';
  readonly TERMINATED: 'TERMINATED';
};

export declare const MediaState: {
  readonly NONE: 'NONE';
  readonly NO_MEDIA: 'NO_MEDIA';
  readonly READY: 'READY';
  readonly PLAYING: 'PLAYING';
  readonly PAUSED: 'PAUSED';
  readonly ENDED: 'ENDED';
};

export declare class HierarchicalFSM {
  constructor(initialOptions?: any);
  readonly state: { transport: string; media: string; isReady: boolean; isConnected: boolean };
  readonly transportState: string;
  readonly mediaState: string;
  canTransitionTransport(nextState: string): boolean;
  canTransitionMedia(nextState: string): boolean;
  transitionTransport(nextState: string, meta?: any): boolean;
  transitionMedia(nextState: string, meta?: any): boolean;
  canExecute(action: string): boolean;
  onChange(listener: (state: any, event: any) => void): () => void;
  destroy(): void;
}

export declare function createFSM(initialOptions?: any): HierarchicalFSM;

export declare class ConnectionManager {
  constructor(options?: any);
  readonly state: any;
  readonly isConnected: boolean;
  readonly isReady: boolean;
  connect(context?: any): Promise<boolean>;
  notifyMediaChange(hasMedia: boolean, mediaState?: string): void;
  disconnect(): void;
  terminate(): void;
}

export declare const PACKET_TYPE: {
  readonly RPC_REQUEST: 'RPC_REQUEST';
  readonly RPC_RESPONSE: 'RPC_RESPONSE';
  readonly COMMAND: 'COMMAND';
  readonly COMMAND_ACK: 'COMMAND_ACK';
  readonly EVENT: 'EVENT';
  readonly HANDSHAKE: 'HANDSHAKE';
  readonly HEARTBEAT: 'HEARTBEAT';
  readonly CONTROL: 'CONTROL';
};

export type SRemotePacketType = (typeof PACKET_TYPE)[keyof typeof PACKET_TYPE];

export interface SRemoteEnvelopeMeta {
  timestamp: number;
  source: string;
  instanceId?: string | null;
  [key: string]: any;
}

export interface SRemoteEnvelope<T = any, TType extends string = SRemotePacketType> {
  id: string;
  type: TType;
  action: string;
  payload: T;
  meta: SRemoteEnvelopeMeta;
}

export type SRemoteTypedEnvelope =
  | SRemoteEnvelope<{ value: any }, 'COMMAND'>
  | SRemoteEnvelope<SRemoteActionResult, 'COMMAND_ACK'>
  | SRemoteEnvelope<any, 'RPC_REQUEST'>
  | SRemoteEnvelope<SRemoteActionResult, 'RPC_RESPONSE'>
  | SRemoteEnvelope<SRemoteEventPayload | Record<string, any> | null, 'EVENT'>
  | SRemoteEnvelope<Record<string, any> | null, 'CONTROL'>
  | SRemoteEnvelope<Record<string, any> | null, 'HEARTBEAT'>
  | SRemoteEnvelope<Record<string, any> | null, 'HANDSHAKE'>;

export declare const packet: {
  create<T = any>(options: { type: string; action: string; payload?: T; id?: string | null; meta?: any; freeze?: boolean }): SRemoteEnvelope<T>;
  parse(raw: any): SRemoteTypedEnvelope | null;
  cmd(action: string, value?: any, meta?: any, id?: string | null): SRemoteEnvelope<{ value: any }, 'COMMAND'>;
  ack(cmdId: string, result: SRemoteActionResult | any, meta?: any): SRemoteEnvelope<SRemoteActionResult, 'COMMAND_ACK'>;
  rpcReq(action: string, params?: any, meta?: any, id?: string | null): SRemoteEnvelope<any, 'RPC_REQUEST'>;
  rpcRes(rpcId: string, result: SRemoteActionResult | any, meta?: any): SRemoteEnvelope<SRemoteActionResult, 'RPC_RESPONSE'>;
  control(action: string, payload?: any, meta?: any): SRemoteEnvelope<any, 'CONTROL'>;
  event(eventName: string, payload?: any, meta?: any): SRemoteEnvelope<any, 'EVENT'>;
};
export declare const CANONICAL_EVENTS: Readonly<{
  readonly PLAY: 'play';
  readonly PLAYING: 'playing';
  readonly PAUSE: 'pause';
  readonly SEEKING: 'seeking';
  readonly SEEKED: 'seeked';
  readonly CAN_PLAY: 'canplay';
  readonly CAN_PLAY_THROUGH: 'canplaythrough';
  readonly WAITING: 'waiting';
  readonly STALLED: 'stalled';
  readonly TIME_UPDATE: 'timeupdate';
  readonly ENDED: 'ended';
  readonly ERROR: 'error';
  readonly VOLUME_CHANGE: 'volumechange';
  readonly RATE_CHANGE: 'ratechange';
  readonly LOAD_START: 'loadstart';
  readonly LOADED_METADATA: 'loadedmetadata';
  readonly BUFFER_PROGRESS: 'buffer:progress';
  readonly EMPTIED: 'emptied';
}>;
export declare const DEFAULT_EVENT_DIALECT: SRemoteEventDialect;
export declare const EVENT_DIALECTS: readonly SRemoteEventDialect[];
export declare function normalizeDialect(dialect?: string): SRemoteEventDialect;
export declare function resolveCanonicalEvents(eventName: string, dialect?: SRemoteEventDialect): string[];
export declare function resolvePrimaryCanonical(eventName: string, sourceDialect?: SRemoteEventDialect): string;
export declare function toDialectEvent(canonicalEvent: string, dialect?: SRemoteEventDialect): string;
export declare function nextEventId(): number;
export declare function normalizeIngressEvent(
  rawEvent: string,
  payload?: any,
  options?: { sourceDialect?: SRemoteEventDialect },
): { canonicalEvent: string; payload: Record<string, any> };
export declare function createCanonicalEventBus(options?: {
  defaultDialect?: SRemoteEventDialect;
  stripPrefix?: string | null;
  logger?: any;
  onSubscribe?: (meta: any) => void;
  provenanceCacheSize?: number;
}): {
  on(event: string, handler: (data: any) => void, keyOrOptions?: string | { key?: string | null; dialect?: SRemoteEventDialect; signal?: AbortSignal } | null): () => void;
  off(event: string, handler?: (data: any) => void): void;
  emit(canonicalEvent: string, payload?: any): void;
  getDialect(): SRemoteEventDialect;
  setDialect(dialect: SRemoteEventDialect): SRemoteEventDialect;
  destroy(): void;
  readonly buckets: Map<string, Set<any>>;
};

export declare function buildEventPayload(event: string, options?: any): SRemoteEventPayload;

export declare function isValidMedia(media: any, options?: { minSize?: number; requireConnected?: boolean }): boolean;

export declare function hasMediaSource(media: any): boolean;

export declare function runInActionScope<T>(action: string, value: any, meta: { cmdId?: string | null; instanceId?: string }, fn: () => T): T;
export declare function getActiveActionScope(): { action: string; value?: any; cmdId?: string | null; instanceId?: string; timestamp: number } | null;
export declare function isProgrammatic(params: { eventName: string; instanceId?: string }): boolean;

export declare function bindDomMedia(media: any, onEvent: (event: string, payload: any) => void, options?: any): () => void;

export declare function wrapAdapter(rawAdapter: any, options?: { instanceId?: string; onEmit?: (event: string, payload: any) => void; source?: string }): any;

export declare function createConnectionManager(options?: any): ConnectionManager;
