import type { SRemoteActionResult, SRemoteCapabilities, SRemoteEvent, SRemoteEventDialect, SRemoteMediaState } from './public.js';

export declare const ACTION_MATRIX: Readonly<Record<string, any>>;

export declare const dom: {
  resolve(target: string | HTMLElement | null, doc?: Document | null): HTMLMediaElement | null;
  findAll(options?: { getKnownShadowRoots?: () => Array<any>; doc?: Document }): HTMLMediaElement[];
  watch(
    onMediaAdded: (mediaElement: HTMLMediaElement) => void,
    options?: { getKnownShadowRoots?: () => Array<any>; doc?: Document; onMediaRemoved?: (node: Element) => void },
  ): { disconnect: () => void; scanNow: () => HTMLMediaElement[] };
  isValid(media: any, options?: { minSize?: number; requireConnected?: boolean }): boolean;
  hasSource(media: any): boolean;
  getFullscreenElement(): Element | null;
  isElementFullscreen(element?: Element | null): boolean;
  requestFullscreen(element: Element | null): Promise<boolean>;
  exitFullscreen(mediaElement?: Element | null): Promise<boolean>;
  claimAdapter(element: any, adapter?: any): void;
  getAdapterClaim(element: any): { adapter: any } | null;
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

export declare class InstanceManager {
  constructor(options?: InstanceManagerOptions);
  instances: Map<any, any>;
  channelMap: Map<string, any>;
  elementToKeyMap: WeakMap<Element, any>;
  eventBus: EventBus;
  currentActiveInstanceId: any;
  tagManager: TagManager;
  getLatestActiveKey(): any;
  emitGlobalEvent(event: string, payload?: any): void;
  on(event: string, handler: (payload: any) => void, keyOrOptions?: string | { key?: string | null; dialect?: SRemoteEventDialect; signal?: AbortSignal } | null): () => void;
  off(event: string, handler?: (payload: any) => void): void;
  register(targetKey: any, entry?: Record<string, any>): any;
  has(target: any): boolean;
  setNote(target: any, note: string): boolean;
  updateState(target: any, state: any, options?: Record<string, any>): boolean;
  toInfo(targetKey: any, info?: any): any;
  list(filter?: { source?: string } | null): any[];
  resolve(target: any): any;
  unregisterInstance(target: any): boolean;
  removeInstance(target: any, reason?: string): void;
  destroy(): void;
}

export declare class TagManager {
  constructor(options?: { instances?: Map<any, any>; elementToKeyMap?: WeakMap<Element, any> });
  tag(target: any, tagName: string): boolean;
  untag(tagName: string, target?: any): boolean;
  getByTag(tagName: string): any[];
  getTags(targetKey: any): string[];
  resolve(target: any): any[];
  syncElement(targetKey: any, element: any): void;
  cleanupInstance(targetKey: any): void;
}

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
  constructor(initialOptions?: { transportState?: string; mediaState?: string });
  readonly state: { transport: string; media: string; isReady: boolean; isConnected: boolean };
  readonly transportState: string;
  readonly mediaState: string;
  canTransitionTransport(nextState: string): boolean;
  canTransitionMedia(nextState: string): boolean;
  transitionTransport(nextState: string): boolean;
  transitionMedia(nextState: string): boolean;
}

export declare const PROGRESS_THROTTLE_MS: number;
export declare const TIMEUPDATE_LOG_THROTTLE_MS: number;
export declare const TIMEUPDATE_THROTTLE_MS: number;
export declare function normalizeDialect(dialect?: string): SRemoteEventDialect;
export declare function toEvent(rawEvent: string, options?: Record<string, any>): SRemoteEvent;
export declare class EventBus {
  constructor(options?: {
    defaultDialect?: SRemoteEventDialect;
    logger?: any;
    onSubscribe?: (meta: any) => void;
    provenanceCacheSize?: number;
  });
  on(event: string, handler: (data: any) => void, keyOrOptions?: string | { key?: string | null; dialect?: SRemoteEventDialect; signal?: AbortSignal } | null): () => void;
  off(event: string, handler?: (data: any) => void): void;
  emit(canonicalEvent: string, payload?: any): void;
  getDialect(): SRemoteEventDialect;
  setDialect(dialect: SRemoteEventDialect): SRemoteEventDialect;
  destroy(): void;
  readonly buckets: Map<string, Set<any>>;
}

export declare function readSnapshot(target: any): SRemoteMediaState | null;
export declare function serializeTimeRanges(ranges: TimeRanges | Array<{ start: number; end: number }> | null | undefined): Array<{ start: number; end: number }>;
export declare function setMediaDiagnostics(media: any, patch: Partial<{ isBuffering: boolean; isStalled: boolean; autoplayBlocked: boolean }>): void;
export declare function evaluateCapabilities(target: any): SRemoteCapabilities;
export declare function toActionResult<T = any>(raw: any, extra?: Record<string, any>, options?: Record<string, any>): SRemoteActionResult<T>;
export declare function getNativeProperty(element: any, property: string, defaultValue?: any): any;
export declare function setNativeProperty(element: any, property: string, value: any): boolean;
export declare function withCause<T>(instanceId: string, source: string, callback: () => T): T;
export declare function getCause(instanceId?: string): string | null;
export declare function wrapAdapter(rawAdapter: any, options?: { instanceId?: string; onEmit?: (event: string, payload: any) => void; source?: string }): any;
export declare function normalizeTarget(target: any): {
  __normalizedTarget: true;
  kind: 'default' | 'element' | 'selector' | 'tag' | 'adapter';
  tag: string | null;
  element: Element | null;
  selector: string | null;
  adapter: Record<string, any> | null;
  raw: any;
};

export declare function resolveTarget(
  target: any,
  options?: { instanceManager?: InstanceManager | null; scanDOM?: boolean; isCrossOriginIframe?: (element: Element | null) => boolean; multiple?: boolean },
): { source: 'adapter' | 'dom' | 'bridge' | string; instance: any; targetKey: any } | { ambiguous: true; count: number } | any[] | null;

export declare class DomDriver {
  name: string;
  enabled: boolean;
  readonly isTracking: boolean;
  constructor(options?: Record<string, any>);
  start(): void;
  stop(): void;
  trackMediaElement(mediaElement: any): void;
  untrackMediaElement(mediaElement: any): void;
  suppressMediaElement(mediaElementOrNode: any): void;
  list(): any[];
  inspect(target: any): any;
  execute(command: any): Promise<any>;
  destroy(): void;
}
