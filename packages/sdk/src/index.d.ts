import type {
  SRemoteCapabilities,
  SRemoteMediaState,
  SRemoteInstanceData,
  SRemoteEventPayload,
  SRemoteEventHandler,
  SRemoteActionName,
  SRemoteEventName,
  LoadSourceDTO,
  RepeatModeDTO,
  QualityDTO,
  SubtitleDTO,
  TimeRangeSegmentDTO,
  SRemoteEventDialect,
  SRemoteActionResult,
  SRemoteError,
  SRemoteErrorCode,
} from '@sremote/shared';

export type {
  SRemoteCapabilities,
  SRemoteMediaState,
  SRemoteInstanceData,
  SRemoteEventPayload,
  SRemoteEventHandler,
  SRemoteActionName,
  SRemoteEventName,
  LoadSourceDTO,
  RepeatModeDTO,
  QualityDTO,
  SubtitleDTO,
  TimeRangeSegmentDTO,
  SRemoteEventDialect,
  SRemoteActionResult,
  SRemoteError,
  SRemoteErrorCode,
};

export { SREMOTE_EVENTS, SREMOTE_ACTIONS, MEDIA_EVENTS, ERROR_CODE } from '@sremote/shared';

/**
 * Configuration options for initializing the SRemote client SDK.
 */
export interface SRemoteSubscribeOptions {
  key?: string | null;
  dialect?: SRemoteEventDialect;
  signal?: AbortSignal;
}

export interface SRemoteClientOptions {
  /**
   * Whether to fallback to direct DOM query execution when the userscript is not available
   * (works only for same-origin iframes or media elements on the parent page).
   * @default true
   */
  fallbackToDom?: boolean;

  /**
   * Maximum wait time (in milliseconds) for detecting the SRemote userscript before resolving `.ready()`.
   * @default 2000
   */
  timeout?: number;

  /**
   * Domain passkey required if the parent website has enabled domain lock authorization.
   * @default null
   */
  passkey?: string | null;

  /**
   * Whether to treat the last ~0.8s before the end of media playback as the ended event.
   * @default false
   */
  treatAlmostEndAsEnd?: boolean;

  /**
   * Logging verbosity level:
   * - `-1`: Inherit from global/userscript or default
   * - `0`: Silent (no logs)
   * - `1`: Error/Warn
   * - `2`: Info (lifecycle, connections)
   * - `3`: Debug (verbose events, command executions)
   * @default 1
   */
  logLevel?: number;

  /**
   * Pipeline priority order for command dispatching.
   * Can be any combination of `'adapter'`, `'mediasession'`, `'dom'`, `'bridge'`, `'userscript'`.
   * @default ['adapter', 'mediasession', 'dom', 'bridge']
   */
  driverPriority?: Array<'adapter' | 'mediasession' | 'dom' | 'bridge' | 'userscript' | string>;

  /**
   * Event dialect used for listening and wildcard dispatching.
   * - `'html5'`: Classic HTML5 media events (`play`, `timeupdate`, `waiting`, ...)
   * - `'sremote'`: Semantic labels (`play`, `progress`, `buffering`, `seek:start`, ...)
   * - `'vivid'`: Vivid BAD SQUAD street-music dialect (`drop`, `beat`, `catch-breath`, ...)
   * @default 'html5'
   */
  eventDialect?: SRemoteEventDialect;

  /**
   * Shorthand boolean to enable verbose debug logging (sets logLevel = 3).
   * @default false
   */
  debug?: boolean;

  [key: string]: any;
}

/**
 * The current connection and control mode of the SRemote client.
 * - `'detecting'`: Probing whether the userscript or media elements exist.
 * - `'userscript'`: Connected to the full cross-domain SRemote userscript engine.
 * - `'dom-direct'`: Operating via direct DOM manipulation (same-origin fallback).
 * - `'unsupported'`: Userscript is missing and DOM fallback is unavailable.
 */
export type SRemoteClientMode = 'detecting' | 'userscript' | 'dom-direct' | 'unsupported';

/**
 * Connected media instance information item.
 */
export interface SRemoteInstanceInfo {
  instanceId: string;
  location: string;
  origin: string;
  note?: string;
  mediaType: string | null;
  state: SRemoteMediaState | null;
  capabilities?: SRemoteCapabilities | null;
  status: 'ready' | 'connecting' | 'disconnected' | string;
}

/**
 * Custom Adapter interface for wrapping proprietary or 3rd-party player SDKs
 * (e.g. YouTube Player API `YT.Player`, SoundCloud Widget SDK, Spotify Embed, Vimeo SDK, Video.js).
 */
export interface SRemoteCustomAdapter {
  name?: string;
  capabilities?: SRemoteCapabilities;
  play?: () => void | Promise<void>;
  pause?: () => void | Promise<void>;
  toggle?: () => void | Promise<void>;
  stop?: () => void | Promise<void>;
  seek?: (offset: number) => void | Promise<void>;
  seekTo?: (time: number) => void | Promise<void>;
  getCurrentTime?: () => number | Promise<number>;
  setCurrentTime?: (time: number) => void | Promise<void>;
  getDuration?: () => number | Promise<number>;
  getVolume?: () => number | Promise<number>;
  setVolume?: (vol: number) => void | Promise<void>;
  getMuted?: () => boolean | Promise<boolean>;
  setMuted?: (muted: boolean) => void | Promise<void>;
  getPlaybackRate?: () => number | Promise<number>;
  setPlaybackRate?: (rate: number) => void | Promise<void>;
  paused?: boolean | (() => boolean);
  pip?: (enable?: boolean) => void | Promise<void>;
  requestPip?: (enable?: boolean) => void | Promise<void>;
  fullscreen?: (enable?: boolean) => void | Promise<void>;
  requestFullscreen?: () => void | Promise<void>;
  exitFullscreen?: () => void | Promise<void>;
  setQuality?: (quality: string | number) => void | Promise<void>;
  getQualities?: () => string[] | Promise<string[]>;
  setSubtitle?: (sub: string | null) => void | Promise<void>;
  getSubtitles?: () => Array<{ id: string; label?: string; src?: string; lang?: string }> | Promise<any[]>;
  setShuffle?: (shuffle: boolean) => void | Promise<void>;
  setRepeat?: (mode: 'off' | 'all' | 'one' | boolean) => void | Promise<void>;
  next?: () => void | Promise<void>;
  previous?: () => void | Promise<void>;
  load?: (source: any) => void | Promise<void>;
  getState?: () => SRemoteMediaState | Promise<SRemoteMediaState>;
  emit?: (event: string, payload?: any) => void;
  mediaElement?: HTMLMediaElement | null;
  handledEvents?: string[];
  fallbackEvents?: boolean;
  [key: string]: any;
}

/**
 * Options for `sremote.hello()` discovery broadcast.
 */
export interface SRemoteHelloOptions {
  multiMode?: boolean | null;
  treatAlmostEndAsEnd?: boolean;
  trackParent?: boolean;
  target?: Window;
  key?: string;
  css?: string;
  [key: string]: any;
}

/**
 * Options for configuring the Userscript Installation Guide Modal.
 */
export interface SRemoteInstallModalOptions {
  userscriptUrl?: string;
  title?: string;
  description?: string;
  autoDetect?: boolean;
  onClose?: (result?: { success: boolean }) => void;
  onSuccess?: () => void;
}

/**
 * Handle returned when presenting the installation modal.
 */
export interface SRemoteInstallModalHandle {
  host: HTMLElement | null;
  close: () => void;
}

/**
 * Instance Management Subsystem (`sremote.instances`).
 */
export interface SRemoteInstancesNamespace {
  /**
   * Pre-assign a custom instance ID to an `<iframe>` element before or during handshake.
   */
  assign(iframeOrSelector: string | HTMLIFrameElement, customId: string): boolean;

  /**
   * Get the DOM `<iframe>` element corresponding to an instance ID.
   */
  getIframe(instanceId?: string, key?: string): HTMLIFrameElement | null;

  /**
   * Get the current snapshot state of an instance.
   */
  get(instanceId?: string, key?: string): SRemoteMediaState | null;

  /**
   * Get the evaluated capabilities of an instance.
   */
  capabilities(instanceId?: string, key?: string): SRemoteCapabilities | null;
  getCapabilities(instanceId?: string, key?: string): SRemoteCapabilities | null;

  /**
   * Get a list of all currently connected media instances and adapters.
   */
  list(key?: string): SRemoteInstanceInfo[];

  /**
   * Configure multi-media mode (`true` for forced multi, `false` for single, `null` for auto).
   */
  setMultiMode(mode: boolean | null, key?: string): void;

  /**
   * Check whether multi-media mode is currently active.
   */
  isMultiMode(key?: string): boolean;

  /**
   * Set exclusive playback mode (`'auto'` to pause others automatically, `instanceId`, or `null`).
   */
  setExclusive(mode: 'auto' | string | null, key?: string): void;

  /**
   * Actively poll GM Storage for hidden or background iframe media instances.
   */
  query(key?: string): any[];

  /**
   * Annotate instances with friendly descriptive labels.
   */
  note(dict: Record<string, string>, key?: string): void;
}

/**
 * Custom Adapters Subsystem (`sremote.adapters`).
 */
export interface SRemoteAdaptersNamespace {
  /**
   * Register a custom adapter object for third-party player SDKs.
   */
  register(adapter: SRemoteCustomAdapter, instanceId?: string, key?: string): string | null;

  /**
   * Unregister and remove a custom adapter.
   */
  unregister(instanceId: string, key?: string): boolean;

  /**
   * Retrieve an active custom adapter object.
   */
  get(instanceId?: string, key?: string): SRemoteCustomAdapter | null;

  /**
   * Check if an adapter with the specified instance ID is currently registered.
   */
  has(instanceId: string): boolean;

  /**
   * Get an array of all currently registered custom adapters.
   */
  list(): SRemoteInstanceInfo[];

  /**
   * Underlying Map of registered custom adapters.
   */
  readonly map: Map<string, SRemoteCustomAdapter>;
}

/**
 * RPC & Cross-Frame Messaging Subsystem (`sremote.rpc`).
 */
export interface SRemoteRpcNamespace {
  /**
   * Call a custom RPC action inside the target iframe.
   */
  call(action: string, params?: any, instanceId?: string, key?: string): Promise<any>;

  /**
   * Bridge arbitrary window `postMessage` directly into the iframe's window context.
   */
  postMessage(message: any, targetOrigin?: string, instanceId?: string | null, from?: string, key?: string | null): boolean;

  /**
   * Subscribe to messages bridged from child iframes.
   */
  onMessage(handler: (data: any) => void, key?: string): () => void;
}

/**
 * Dynamic Iframe CSS Subsystem (`sremote.css`).
 */
export interface SRemoteCssNamespace {
  /**
   * Inject dynamic CSS styles into the iframe document.
   */
  set(css: string, instanceId?: string, key?: string): Promise<any>;

  /**
   * Retrieve dynamic CSS styles currently active in the iframe.
   */
  get(instanceId?: string, key?: string): Promise<any>;

  /**
   * Remove custom dynamic CSS styles from the iframe.
   */
  remove(instanceId?: string, key?: string): Promise<any>;
}

/**
 * Base abstract strategy driver for SRemote client operations.
 */
export declare abstract class BaseDriver {
  options: Record<string, any>;
  constructor(options?: Record<string, any>);
  getPasskey(key?: string | null): string | null;

  play(target?: string | HTMLElement, key?: string): Promise<SRemoteActionResult<boolean>>;
  pause(target?: string | HTMLElement, key?: string): Promise<SRemoteActionResult<boolean>>;
  toggle(target?: string | HTMLElement, key?: string): Promise<SRemoteActionResult<boolean>>;
  stop(target?: string | HTMLElement, key?: string): Promise<SRemoteActionResult<boolean>>;
  seek(offset: number, target?: string | HTMLElement, key?: string): Promise<SRemoteActionResult<boolean>>;
  seekTo(time: number, target?: string | HTMLElement, key?: string): Promise<SRemoteActionResult<boolean>>;
  volume(vol: number, target?: string | HTMLElement, key?: string): Promise<SRemoteActionResult<boolean>>;
  mute(muted?: boolean, target?: string | HTMLElement, key?: string): Promise<SRemoteActionResult<boolean>>;
  speed(rate: number, target?: string | HTMLElement, key?: string): Promise<SRemoteActionResult<boolean>>;
  pip(enable?: boolean, target?: string | HTMLElement, key?: string): Promise<SRemoteActionResult<boolean>>;
  load(source: any, target?: string | HTMLElement, key?: string): Promise<SRemoteActionResult<boolean>>;
  quality(level: string | number, target?: string | HTMLElement, key?: string): Promise<SRemoteActionResult<boolean>>;
  getQualities(target?: string | HTMLElement, key?: string): Promise<SRemoteActionResult<QualityDTO[] | string[]>>;
  subtitle(track: string | null, target?: string | HTMLElement, key?: string): Promise<SRemoteActionResult<boolean>>;
  getSubtitles(target?: string | HTMLElement, key?: string): Promise<SRemoteActionResult<SubtitleDTO[]>>;
  shuffle(enable?: boolean, target?: string | HTMLElement, key?: string): Promise<SRemoteActionResult<boolean>>;
  repeat(mode?: 'off' | 'all' | 'one' | boolean, target?: string | HTMLElement, key?: string): Promise<SRemoteActionResult<boolean>>;
  next(target?: string | HTMLElement, key?: string): Promise<SRemoteActionResult<boolean>>;
  previous(target?: string | HTMLElement, key?: string): Promise<SRemoteActionResult<boolean>>;

  useAdapter(adapter: SRemoteCustomAdapter, instanceId?: string, key?: string): string | null;
  removeAdapter(instanceId: string, key?: string): boolean;
  getCustomAdapter(instanceId?: string, key?: string): SRemoteCustomAdapter | null;

  on(event: string, handler: (data: any) => void, keyOrOptions?: string | SRemoteSubscribeOptions | null): () => void;
  off(event: string, handler?: (data: any) => void): void;
}

/**
 * Driver interfacing with the cross-domain host environment (userscript / electron / tauri).
 */
export declare class BridgeDriver extends BaseDriver {
  constructor(options?: SRemoteClientOptions);
  isAvailable(): boolean;
  getApi(required?: boolean): any;
  call(action: string, params?: any, instanceId?: string, key?: string): Promise<any>;
  postWindowMessage(message: any, targetOrigin?: string, instanceId?: string | null, from?: string, key?: string | null): boolean;
  getIframe(instanceId?: string, key?: string): HTMLIFrameElement | null;
  list(key?: string): SRemoteInstanceInfo[];
  status(instanceId?: string, key?: string): SRemoteMediaState | null;
  capabilities(instanceId?: string, key?: string): SRemoteCapabilities | null;
  assignId(iframeOrSelector: string | HTMLIFrameElement, customId: string): boolean;
  bindMetadata(meta: any, instanceId?: string, key?: string): void;
  setMultiMode(mode: boolean | null, key?: string): void;
  isMultiMode(key?: string): boolean;
  setExclusive(mode: 'auto' | string | null, key?: string): void;
  query(key?: string): any[];
  [key: string]: any;
}

/**
 * Driver operating via direct DOM access and local media tracking (same-origin fallback).
 */
export declare class DomDriver extends BaseDriver {
  adaptersMap: Map<string, SRemoteCustomAdapter>;
  eventListeners: Map<string, Set<(data: any) => void>>;
  trackedMediaElements: WeakSet<Element>;
  multiMode: boolean;
  exclusiveMode: 'auto' | boolean | string;

  constructor(options?: SRemoteClientOptions);
  initDomAutoTracking(): void;
  trackMediaElement(mediaEl: HTMLMediaElement): void;
  startAdapterStatePolling(instanceId: string, adapter: SRemoteCustomAdapter): void;
  stopAdapterStatePolling(instanceId: string): void;
  resolveMediaElement(target: any): HTMLMediaElement | null;
  list(): SRemoteInstanceInfo[];
  setMultiMode(mode: boolean | null): void;
  isMultiMode(): boolean;
  setExclusive(mode: 'auto' | boolean | string | null): void;
  getCapabilities(targetOrId?: string | HTMLElement): SRemoteCapabilities | null;
  emit(event: string, payload?: any): void;
  [key: string]: any;
}

/**
 * SRemote Client SDK - Unified cross-domain iframe media controller and abstraction layer.
 */
export class SRemoteClient {
  constructor(options?: SRemoteClientOptions);

  /**
   * Current operational mode.
   */
  mode: SRemoteClientMode;

  /**
   * Active driver instance (UserscriptDriver or DomDriver).
   */
  readonly activeDriver: BaseDriver | null;

  /**
   * Check if the cross-domain SRemote userscript is active and connected on the page.
   */
  isUserscriptAvailable(): boolean;

  /**
   * Asynchronously wait until SRemote completes initial handshake and detection.
   */
  ready(): Promise<this>;

  /**
   * Synchronize registered parent adapters into the userscript environment.
   */
  syncAdaptersToUserscript(): void;

  // --- Sub-Namespaces ---
  instances: SRemoteInstancesNamespace;
  adapters: SRemoteAdaptersNamespace;
  rpc: SRemoteRpcNamespace;
  css: SRemoteCssNamespace;
  debug: {
    scan(): Promise<any[]>;
    getMediaElement(instanceId?: string | null): HTMLElement | null;
    inspect(instanceId?: string | null): HTMLElement | null;
    getState(instanceId?: string | null): Promise<any>;
    capabilities(instanceId?: string | null): SRemoteCapabilities | null;
    getCapabilities(instanceId?: string | null): SRemoteCapabilities | null;
    dump(instanceId?: string | null): Promise<any>;
    setSource(sourceUrlOrBlob: string | Blob | File, instanceId?: string | null): Promise<any>;
    logLevel(newLevel?: number): number;
  };

  /**
   * Unified Driver Execution Pipeline
   */
  execute<T = any>(
    actionName: string,
    payload?: any,
    context?: { targetId?: string | HTMLElement | null; passkey?: string | null; [key: string]: any },
  ): Promise<SRemoteActionResult<T>>;

  /**
   * Scopes a specific iframe, media element or instance for fluent chaining.
   */
  select(target?: string | HTMLElement | null, options?: { key?: string | null }): SRemoteFluentInstance;

  /**
   * Scopes multiple iframes, media elements or broadcasts across all instances for fluent chaining.
   */
  all(selector?: string | Array<string | HTMLElement> | null, options?: { key?: string | null }): SRemoteFluentGroupInstance;

  // --- Quick Playback Controls (Root / Default Instance) ---
  play(): Promise<SRemoteActionResult<boolean>>;
  pause(): Promise<SRemoteActionResult<boolean>>;
  toggle(): Promise<SRemoteActionResult<boolean>>;
  stop(): Promise<SRemoteActionResult<boolean>>;
  seek(offset: number): Promise<SRemoteActionResult<boolean>>;
  seekTo(time: number): Promise<SRemoteActionResult<boolean>>;
  volume(vol: number): Promise<SRemoteActionResult<boolean>>;
  mute(muted?: boolean): Promise<SRemoteActionResult<boolean>>;
  speed(rate: number): Promise<SRemoteActionResult<boolean>>;
  pip(enable?: boolean): Promise<SRemoteActionResult<boolean>>;
  fullscreen(enable?: boolean, targetOrId?: string | HTMLElement | null): Promise<SRemoteActionResult<boolean>>;
  requestFullscreen(targetOrId?: string | HTMLElement | null): Promise<SRemoteActionResult<boolean>>;
  exitFullscreen(targetOrId?: string | HTMLElement | null): Promise<SRemoteActionResult<boolean>>;
  isFullscreen(targetOrId?: string | HTMLElement | null): boolean;
  bufferedRanges(targetOrId?: string | HTMLElement | null): TimeRangeSegmentDTO[];
  seekableRanges(targetOrId?: string | HTMLElement | null): TimeRangeSegmentDTO[];
  isLive(targetOrId?: string | HTMLElement | null): boolean;
  seekToLive(targetOrId?: string | HTMLElement | null, key?: string | null): Promise<SRemoteActionResult<boolean>>;
  getEventDialect(): SRemoteEventDialect;
  setEventDialect(dialect: SRemoteEventDialect): SRemoteEventDialect;
  quality(level: string | number): Promise<SRemoteActionResult<boolean>>;
  getQualities(): Promise<SRemoteActionResult<QualityDTO[] | string[]>>;
  subtitle(track: string | null): Promise<SRemoteActionResult<boolean>>;
  getSubtitles(): Promise<SRemoteActionResult<SubtitleDTO[]>>;
  shuffle(enable?: boolean): Promise<SRemoteActionResult<boolean>>;
  repeat(mode?: RepeatModeDTO): Promise<SRemoteActionResult<boolean>>;
  next(): Promise<SRemoteActionResult<boolean>>;
  previous(): Promise<SRemoteActionResult<boolean>>;
  load(source: string | LoadSourceDTO): Promise<SRemoteActionResult<boolean>>;
  swap(source: string | LoadSourceDTO): Promise<SRemoteActionResult<boolean>>;
  status(instanceId?: string, key?: string | null): SRemoteMediaState | null;
  capabilities(targetOrId?: string | HTMLElement, key?: string | null): SRemoteCapabilities | null;

  // --- Global Lifecycle & Events ---
  hello(options?: SRemoteHelloOptions, key?: string): Promise<boolean | void>;
  bindMetadata(meta: any, instanceId?: string, key?: string): void;
  emit(event: string, payload?: any): void;
  on(event: string, handler: (data: any) => void, keyOrOptions?: string | SRemoteSubscribeOptions | null): () => void;
  off(event: string, handler?: (data: any) => void): void;
  destroy(): void;

  showInstallModal(options?: SRemoteInstallModalOptions): SRemoteInstallModalHandle;
}

/**
 * Scoped, Promise-like (Thenable) fluent chain instance for an individual media/iframe target.
 */
export interface SRemoteFluentInstance extends PromiseLike<SRemoteFluentInstance> {
  // Flow Modifiers
  lenient(): this;
  strict(): this;

  // Reactive State & Tap
  readonly state: SRemoteMediaState;
  tap(fn: (state: SRemoteMediaState) => void): this;

  // Pure Playback Chaining (Clean Verbs)
  play(): this;
  pause(): this;
  toggle(): this;
  stop(): this;
  seek(offset: number): this;
  seekTo(time: number): this;
  seekToLive(): this;
  volume(val: number): this;
  mute(val?: boolean): this;
  speed(rate: number): this;
  pip(enable?: boolean): this;
  fullscreen(enable?: boolean): this;
  requestFullscreen(): this;
  exitFullscreen(): this;
  seekToLive(): this;
  load(source: string | LoadSourceDTO): this;
  quality(level: string | number): this;
  subtitle(track: string | null): this;
  shuffle(enable?: boolean): this;
  repeat(mode?: RepeatModeDTO): this;
  next(): this;
  previous(): this;
  swap(urlOrOptions: string | object): this;

  // Scoped Inspection & Events
  status(): SRemoteMediaState | null;
  isFullscreen(): boolean;
  bufferedRanges(): TimeRangeSegmentDTO[];
  seekableRanges(): TimeRangeSegmentDTO[];
  isLive(): boolean;
  capabilities(): SRemoteCapabilities | null;
  bindMetadata(meta: any): void;
  on(event: string, handler: (data: any) => void, options?: SRemoteSubscribeOptions): () => void;
  off(event: string, handler?: (data: any) => void): void;

  // Thenable Interface & Error Boundary
  then<TResult1 = SRemoteFluentInstance, TResult2 = never>(
    onfulfilled?: ((value: SRemoteFluentInstance) => TResult1 | PromiseLike<TResult1>) | undefined | null,
    onrejected?: ((reason: any) => TResult2 | PromiseLike<TResult2>) | undefined | null,
  ): Promise<TResult1 | TResult2>;
  catch<TResult = never>(onrejected?: ((reason: any) => TResult | PromiseLike<TResult>) | undefined | null): this & Promise<any | TResult>;
  finally(onfinally?: (() => void) | undefined | null): Promise<any>;
}

/**
 * Scoped, Promise-like (Thenable) fluent chain instance for multi-instance broadcasting.
 */
export interface SRemoteFluentGroupInstance extends PromiseLike<SRemoteFluentGroupInstance> {
  // Flow Modifiers
  lenient(): this;
  strict(): this;

  // Reactive State & Tap (Group Snapshot Array)
  readonly state: SRemoteMediaState[];
  tap(fn: (states: SRemoteMediaState[]) => void): this;

  // Pure Playback Chaining (Clean Verbs)
  play(): this;
  pause(): this;
  toggle(): this;
  stop(): this;
  seek(offset: number): this;
  seekTo(time: number): this;
  seekToLive(): this;
  volume(val: number): this;
  mute(val?: boolean): this;
  speed(rate: number): this;
  pip(enable?: boolean): this;
  fullscreen(enable?: boolean): this;
  requestFullscreen(): this;
  exitFullscreen(): this;
  seekToLive(): this;
  load(source: string | LoadSourceDTO): this;
  quality(level: string | number): this;
  subtitle(track: string | null): this;
  shuffle(enable?: boolean): this;
  repeat(mode?: RepeatModeDTO): this;
  next(): this;
  previous(): this;
  swap(urlOrOptions: string | object): this;

  // Lifecycle
  destroy(): this;

  // Thenable Interface & Error Boundary
  then<TResult1 = SRemoteFluentGroupInstance, TResult2 = never>(
    onfulfilled?: ((value: SRemoteFluentGroupInstance) => TResult1 | PromiseLike<TResult1>) | undefined | null,
    onrejected?: ((reason: any) => TResult2 | PromiseLike<TResult2>) | undefined | null,
  ): Promise<TResult1 | TResult2>;
  catch<TResult = never>(onrejected?: ((reason: any) => TResult | PromiseLike<TResult>) | undefined | null): this & Promise<any | TResult>;
  finally(onfinally?: (() => void) | undefined | null): Promise<any>;
}

export interface SRemoteCallable {
  /**
   * Selects a target player (selector, DOM element, or instance ID) for fluent, chainable execution.
   * @example
   * await sremote('#hero-video').play().seek(10).volume(0.8);
   */
  (target?: string | HTMLElement | null, options?: { key?: string | null }): SRemoteFluentInstance;

  /**
   * Selects multiple players or broadcasts across all instances.
   * @example
   * await sremote.all('.video-player').pause();
   */
  all(selector?: string | Array<string | HTMLElement> | null, options?: { key?: string | null }): SRemoteFluentGroupInstance;
}

export declare function showInstallModal(options?: SRemoteInstallModalOptions): SRemoteInstallModalHandle;

export declare function createSRemote(options?: SRemoteClientOptions): SRemoteClient;

export declare const sremote: SRemoteClient & SRemoteCallable;
export default sremote;

export declare class AdapterDriver {
  constructor(options?: any);
  adaptersMap: Map<string, any>;
  has(instanceId: string): boolean;
  list(): SRemoteInstanceInfo[];
  get(instanceId?: string): SRemoteCustomAdapter | null;
  register(rawAdapter: SRemoteCustomAdapter, customInstanceId?: string | null): string | null;
  unregister(instanceId?: string): boolean;
  isAvailable(): boolean;
  [key: string]: any;
}

export declare class MediaSessionDriver {
  constructor(options?: any);
  isAvailable(): boolean;
  isEligible(): boolean;
  [key: string]: any;
}

export { BridgeDriver as UserscriptDriver };
