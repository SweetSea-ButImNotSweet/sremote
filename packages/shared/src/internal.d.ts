import type { SRemoteActionResult, SRemoteCapabilities, SRemoteErrorCode, SRemoteEvent, SRemoteEventDialect, SRemoteMediaState } from './public.js';

export declare const ACTION_MATRIX: Readonly<Record<string, any>>;

export declare const dom: {
  resolve(target: string | HTMLElement | null, doc?: Document | null): HTMLMediaElement | null;
  findAll(options?: { getKnownShadowRoots?: () => Array<any>; doc?: Document }): HTMLMediaElement[];
  watch(
    onMediaAdded: (mediaEl: HTMLMediaElement) => void,
    options?: { getKnownShadowRoots?: () => Array<any>; doc?: Document },
  ): { disconnect: () => void; scanNow: () => HTMLMediaElement[] };
  isValid(media: any, options?: { minSize?: number; requireConnected?: boolean }): boolean;
  hasSource(media: any): boolean;
  getFullscreenElement(): Element | null;
  isElementFullscreen(el?: Element | null): boolean;
  requestFullscreen(el: Element | null): Promise<boolean>;
  exitFullscreen(mediaElement?: Element | null): Promise<boolean>;
  claimAdapter(el: any, adapter?: any): void;
  getAdapterClaim(el: any): { adapter: any } | null;
};

export declare const events: {
  bind(
    media: any,
    onEvent: (event: string, payload: any) => void,
    options?: {
      instanceId?: string;
      source?: string;
      useRVFC?: boolean;
      events?: readonly string[] | string[];
      excludedEvents?: readonly string[] | string[] | Set<string> | null;
    },
  ): () => void;
};

export declare const instance: { createManager(options?: InstanceManagerOptions): InstanceManager };
export declare function createInstanceManager(options?: InstanceManagerOptions): InstanceManager;
export declare function generateInstanceId(prefix?: string): string;

export declare const logger: {
  create(options?: { prefix?: string; level?: number; getLevel?: () => number; defaultLevel?: number }): Logger;
  readonly default: Logger;
  readonly LEVELS: { readonly INHERIT: -1; readonly SILENT: 0; readonly ERROR: 1; readonly INFO: 2; readonly DEBUG: 3 };
  resolveLevel(localLevel?: number, defaultLevel?: number): number;
  log(...args: any[]): void;
  debug(...args: any[]): void;
  warn(...args: any[]): void;
  error(...args: any[]): void;
};

export declare function getGlobalLogLevel(): number;
export declare function setGlobalLogLevel(level: number): void;

export interface InstanceManagerOptions {
  ns?: string;
  logger?: { log?: (...args: any[]) => void; debug?: (...args: any[]) => void; warn?: (...args: any[]) => void; error?: (...args: any[]) => void };
}

export interface InstanceManager {
  instances: Map<any, any>;
  channelMap: Map<string, any>;
  elementToKeyMap: WeakMap<Element, any>;
  eventBus: ReturnType<typeof createCanonicalEventBus>;
  currentActiveInstanceId: any;
  setCurrentActiveInstanceId: (target: any) => void;
  isSessionLocked: boolean;
  verifySessionPasskey: (candidateKey?: string | null) => boolean;
  setSessionLocked: (locked: boolean, passkey?: string | null) => void;
  getLatestActiveInstanceId: () => any;
  getLatestActiveKey: () => any;
  tagManager: TagManager;
  emitGlobalEvent: (event: string, payload?: any) => void;
  on: (event: string, handler: (payload: any) => void, keyOrOptions?: string | { key?: string | null; dialect?: SRemoteEventDialect; signal?: AbortSignal } | null) => () => void;
  off: (event: string, handler?: (payload: any) => void) => void;
  removeInstance: (target: any, reason?: string) => void;
}

export interface TagManager {
  tag: (target: any, tagName: string) => boolean;
  untag: (tagName: string, target?: any) => boolean;
  getByTag: (tagName: string) => any[];
  getTags: (targetKey: any) => string[];
  resolve: (target: any) => any[];
  syncElement: (targetKey: any, el: any) => void;
  cleanupInstance: (targetKey: any) => void;
}

export declare function createTagManager(options?: { instances?: Map<any, any>; elementToKeyMap?: WeakMap<Element, any> }): TagManager;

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

export declare class ConnectionStateMachine {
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

export declare function createConnectionStateMachine(initialOptions?: any): ConnectionStateMachine;

export declare class ConnectionManager {
  constructor(options?: any);
  readonly state: any;
  readonly isConnected: boolean;
  connect(context?: any): Promise<boolean>;
  terminate(): void;
}

export declare const DEFAULT_EVENT_DIALECT: SRemoteEventDialect;
export declare function normalizeDialect(dialect?: string): SRemoteEventDialect;
export declare function toEvent(rawEvent: string, opts?: Record<string, any>): SRemoteEvent;
export declare function createCanonicalEventBus(options?: {
  defaultDialect?: SRemoteEventDialect;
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
export declare const createEventBus: typeof createCanonicalEventBus;

export declare function readSnapshot(target: any): SRemoteMediaState | null;
export declare function evaluateCapabilities(target: any): SRemoteCapabilities;
export declare function toResult<T = any>(raw: any, extra?: Record<string, any>, options?: Record<string, any>): SRemoteActionResult<T>;
export declare function getNative(element: any, prop: string): any;
export declare function setNative(element: any, prop: string, value: any): boolean;
export declare function withCause<T>(instanceId: string, source: string, fn: () => T): T;
export declare function getCause(instanceId?: string): string | null;
export declare function wrapAdapter(rawAdapter: any, options?: { instanceId?: string; onEmit?: (event: string, payload: any) => void; source?: string }): any;
export declare function classifyTarget(target: any): {
  kind: 'default' | 'all' | 'element' | 'selector' | 'tag' | 'adapter';
  element?: Element;
  selector?: string;
  value?: string;
  adapter?: Record<string, any>;
};
export declare function normalizeTarget(target: any): {
  __normalizedTarget: true;
  kind: 'default' | 'all' | 'element' | 'selector' | 'tag' | 'adapter';
  tag: string | null;
  element: Element | null;
  selector: string | null;
  adapter: Record<string, any> | null;
  raw: any;
};

export declare function resolveTarget(
  target: any,
  options?: { instanceManager?: InstanceManager | null; scanDOM?: boolean; isCrossOriginIframe?: (el: Element | null) => boolean },
): { source: 'adapter' | 'dom' | 'bridge' | string; instance: any; targetKey: any } | { ambiguous: true; count: number } | null;

export declare class DomDriver {
  name: string;
  enabled: boolean;
  constructor(options?: Record<string, any>);
  list(): any[];
  resolve(target: any): any;
  inspect(target: any): any;
  execute(command: any): Promise<any>;
  destroy(): void;
}

export declare function createMediaSessionHook(options?: Record<string, any>): () => void;
export declare function getMediaSessionCapabilities(handlers: Map<string, Function>, baseCaps?: Record<string, any> | null): Record<string, any>;
