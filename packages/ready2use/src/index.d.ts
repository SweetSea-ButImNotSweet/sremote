import type {
  LoadSourceDTO,
  RepeatModeDTO,
  SRemoteActionResult,
  SRemoteCapabilities,
  SRemoteClient,
  SRemoteCustomAdapter,
  SRemoteFluentActions,
  SRemoteFluentInstance,
} from '@sremote/sdk';

export type { LoadSourceDTO, RepeatModeDTO, SRemoteActionResult, SRemoteCapabilities, SRemoteClient, SRemoteCustomAdapter, SRemoteFluentActions };

/**
 * Unified input options accepted by all `@sremote/ready2use` providers.
 */
export interface Ready2UseOptions {
  // --- Common Media Source ---
  /** Universal media URL (or `spotify:` URI). */
  url?: string;
  /** Universal media/item identifier (video ID, track ID, tweet ID, playback ID, etc.). */
  id?: string | number;
  /** Channel name for livestreaming platforms (`twitch`, `kick`). */
  channel?: string;
  /** Playlist ID or object (`youtube`, `applemusic`, `musickit`). */
  playlist?: string | object;
  /** Album ID or object (`bandcamp`, `applemusic`, `musickit`). */
  album?: string | object;
  /** Track or song ID/object (`bandcamp`, `applemusic`, `musickit`). */
  track?: string | object;

  // --- Common Playback & State ---
  /** Start playback automatically when supported. */
  autoplay?: boolean;
  /** Start muted when supported. */
  muted?: boolean;
  /** Loop playback when supported. */
  loop?: boolean;
  /** Initial playback offset in seconds. */
  startTime?: number;
  /** Show or hide native player controls when supported. */
  controls?: boolean;
  /** Explicitly mark stream as live (propagates to `remote.state.isLive`). */
  isLive?: boolean;

  // --- Common Layout & UI ---
  /** Width of the player element / iframe. @default "100%" */
  width?: number | string;
  /** Height of the player element / iframe. @default "100%" */
  height?: number | string;
  /** Light/dark theme (`twitter`, `mixcloud`, `spotify`). */
  theme?: 'dark' | 'light';
  /** Accent color (`soundcloud`, `vimeo`, `youtube`, `bandcamp`). */
  color?: string;
  /** Hide cover artwork (`soundcloud`, `mixcloud`). */
  hideCover?: boolean;

  // --- SRemote Lifecycle ---
  /** Provider initialization timeout in milliseconds. */
  timeout?: number;
  /** Optional tag to attach to the registered player. */
  tag?: string;
  /** Optional instance name (auto-registers as a tag when `tag` is omitted). */
  name?: string;
  /** Optional custom SRemote client instance. */
  sremote?: SRemoteClient;
  /** Automatically register the created adapter with SRemote if available. @default true */
  register?: boolean;
  /** Start `res.remote` in lenient mode (failed commands log warnings instead of throwing). @default false */
  lenient?: boolean;
  /** Skip adding SRemote DOM annotation attributes when true. */
  bare?: boolean;

  // --- Provider-Exclusive Options (`<provider>_*`) ---
  bilibili_bvid?: string;
  bilibili_aid?: string | number;
  bilibili_cid?: string | number;
  bilibili_page?: number;
  bilibili_danmaku?: boolean;
  bilibili_highQuality?: boolean;
  bilibili_sandbox?: string | boolean;

  twitch_collection?: string;
  twitch_parent?: string | string[];

  bunnystream_libraryId?: string | number;
  sproutvideo_securityToken?: string;
  vdocipher_otp?: string;
  vdocipher_playbackInfo?: string;

  applemusic_storefront?: string;
  musickit_developerToken?: string;
  musickit_appName?: string;
  musickit_appBuild?: string;

  facebook_appId?: string;
  facebook_showText?: boolean;
  tiktok_musicInfo?: boolean;
  tiktok_description?: boolean;
  twitter_align?: 'left' | 'right' | 'center';
  twitter_conversation?: 'none' | 'all';
  twitter_cards?: 'visible' | 'hidden';
  instagram_captioned?: boolean;
  threads_username?: string;
  soundcloud_visual?: boolean;
  soundcloud_showTeaser?: boolean;
  mixcloud_mini?: boolean;
  bandcamp_size?: 'small' | 'large';
  bandcamp_artwork?: 'small' | 'large' | 'none';
  bandcamp_bgcol?: string;
  vidyard_type?: 'inline' | 'lightbox';

  [key: string]: any;
}

export type BaseProviderOptions = Ready2UseOptions;

/**
 * Unified fluent remote control interface for player instance.
 */
export interface PlayerRemoteControl extends Omit<SRemoteFluentInstance, 'swap'> {
  readonly adapter?: SRemoteCustomAdapter | null;

  /**
   * Seamlessly swaps media in-place or cross-platform while preserving instanceId.
   */
  swap(urlOrOptions: string | object): Promise<ProviderMountResult<any>>;
}

/**
 * Result returned from create()
 */
export interface ProviderCreateResult<TPlayer = any> {
  /**
   * Root DOM element mounted into the container (either a wrapper element such as
   * `<div>`/`<blockquote>`, or the `<iframe>` itself when no wrapper is used; `null` for headless providers).
   */
  element: HTMLElement | null;

  /**
   * The underlying `<iframe>` element if the provider renders an iframe (equals `element`
   * when un-wrapped, or the inner `<iframe>` when `element` is a wrapper; `null` otherwise).
   */
  iframe: HTMLIFrameElement | null;

  /**
   * The SRemote-compatible custom adapter for this instance (null if provider has no JS SDK).
   */
  adapter: SRemoteCustomAdapter | null;

  /**
   * The unified remote controller for this instance.
   */
  remote: PlayerRemoteControl;

  /**
   * The underlying native SDK player instance.
   */
  player: TPlayer;

  /**
   * The evaluated capabilities for this provider/player.
   */
  capabilities: SRemoteCapabilities;

  /**
   * Destroys the player, cleans up DOM, and releases memory listeners.
   */
  destroy: (options?: { keepLocalClient?: boolean }) => void;

  /**
   * Seamlessly swaps media in-place or cross-platform while preserving instanceId.
   */
  swap: (urlOrOptions: string | object) => Promise<ProviderMountResult<any>>;
}

/**
 * Result returned from mount()
 */
export interface ProviderMountResult<TPlayer = any> extends ProviderCreateResult<TPlayer> {}

export interface ProviderSetupResult<TPlayer = any> {
  /** Root DOM element to mount (wrapper or the `<iframe>` itself). */
  element?: HTMLElement | null;
  /** Optional inner `<iframe>` when `element` is a wrapper container (omitted when `element` itself is the `<iframe>`). */
  iframe?: HTMLIFrameElement | null;
  player?: TPlayer;
  adapter?: SRemoteCustomAdapter | null;
  load?: (source: string | object) => void | Promise<void>;
  destroy?: () => void;
}

export interface ProviderDescriptor<TOptions extends BaseProviderOptions = BaseProviderOptions, TPlayer = any> {
  readonly name: string;
  setup(
    options: TOptions,
    context: { domKey: string; container: HTMLElement | null; options: TOptions; emit: (event: string, payload?: any) => void },
  ): Promise<ProviderSetupResult<TPlayer>>;
}

export declare function create<TOptions extends BaseProviderOptions = BaseProviderOptions, TPlayer = any>(
  providerOrUrlOrOptions: ProviderDescriptor<TOptions, TPlayer> | string | object,
  options?: TOptions,
): Promise<ProviderCreateResult<TPlayer>>;
export declare function mount<TOptions extends BaseProviderOptions = BaseProviderOptions, TPlayer = any>(
  container: string | HTMLElement,
  providerOrUrlOrOptions: ProviderDescriptor<TOptions, TPlayer> | string | object,
  options?: TOptions,
): Promise<ProviderMountResult<TPlayer>>;
export declare function resolveProviderFromUrl(url: string, extraOptions?: object): { providerName: string; options: Record<string, any> } | null;
export declare function isSupportedMediaUrl(url: string): boolean;
export declare function getProvider(name: string): ProviderDescriptor | null;
export declare function hasProvider(name: string): boolean;
export declare function registerProvider(nameOrDescriptor: string | ProviderDescriptor, maybeDescriptor?: ProviderDescriptor): void;
export declare function listProviders(): string[];

// --- Unified Provider Declarations ---

export type YouTubePlayerCreateResult = ProviderCreateResult<any>;
export type YouTubePlayerMountResult = ProviderMountResult<any>;

export declare const youtube: ProviderDescriptor<Ready2UseOptions, any>;
export declare const vimeo: ProviderDescriptor<Ready2UseOptions, any>;
export declare const soundcloud: ProviderDescriptor<Ready2UseOptions, any>;
export declare const dailymotion: ProviderDescriptor<Ready2UseOptions, any>;
export declare const twitch: ProviderDescriptor<Ready2UseOptions, any>;
export declare const mixcloud: ProviderDescriptor<Ready2UseOptions, any>;
export declare const spotify: ProviderDescriptor<Ready2UseOptions, any>;
export declare const tiktok: ProviderDescriptor<Ready2UseOptions, any>;
export declare const niconico: ProviderDescriptor<Ready2UseOptions, any>;
export declare const bilibili: ProviderDescriptor<Ready2UseOptions, any>;
export declare const facebook: ProviderDescriptor<Ready2UseOptions, any>;
export declare const twitter: ProviderDescriptor<Ready2UseOptions, any>;
export declare const peertube: ProviderDescriptor<Ready2UseOptions, any>;
export declare const rumble: ProviderDescriptor<Ready2UseOptions, any>;
export declare const kick: ProviderDescriptor<Ready2UseOptions, any>;
export declare const streamable: ProviderDescriptor<Ready2UseOptions, any>;
export declare const odysee: ProviderDescriptor<Ready2UseOptions, any>;
export declare const bandcamp: ProviderDescriptor<Ready2UseOptions, any>;
export declare const instagram: ProviderDescriptor<Ready2UseOptions, any>;
export declare const threads: ProviderDescriptor<Ready2UseOptions, any>;
export declare const applemusic: ProviderDescriptor<Ready2UseOptions, any>;
export declare const applemusickit: ProviderDescriptor<Ready2UseOptions, any>;
export declare const mux: ProviderDescriptor<Ready2UseOptions, any>;
export declare const gumlet: ProviderDescriptor<Ready2UseOptions, any>;
export declare const bunnystream: ProviderDescriptor<Ready2UseOptions, any>;
export declare const loom: ProviderDescriptor<Ready2UseOptions, any>;
export declare const wistia: ProviderDescriptor<Ready2UseOptions, any>;
export declare const vidyard: ProviderDescriptor<Ready2UseOptions, any>;
export declare const apivideo: ProviderDescriptor<Ready2UseOptions, any>;
export declare const sproutvideo: ProviderDescriptor<Ready2UseOptions, any>;
export declare const vdocipher: ProviderDescriptor<Ready2UseOptions, any>;
export declare const kinescope: ProviderDescriptor<Ready2UseOptions, any>;

declare const _default: {
  create: typeof create;
  mount: typeof mount;
  resolveProviderFromUrl: typeof resolveProviderFromUrl;
  isSupportedMediaUrl: typeof isSupportedMediaUrl;
  getProvider: typeof getProvider;
  registerProvider: typeof registerProvider;
  hasProvider: typeof hasProvider;
  listProviders: typeof listProviders;
  youtube: typeof youtube;
  vimeo: typeof vimeo;
  soundcloud: typeof soundcloud;
  dailymotion: typeof dailymotion;
  twitch: typeof twitch;
  mixcloud: typeof mixcloud;
  spotify: typeof spotify;
  tiktok: typeof tiktok;
  niconico: typeof niconico;
  bilibili: typeof bilibili;
  facebook: typeof facebook;
  twitter: typeof twitter;
  peertube: typeof peertube;
  rumble: typeof rumble;
  kick: typeof kick;
  streamable: typeof streamable;
  odysee: typeof odysee;
  bandcamp: typeof bandcamp;
  instagram: typeof instagram;
  threads: typeof threads;
  applemusic: typeof applemusic;
  applemusickit: typeof applemusickit;
  mux: typeof mux;
  gumlet: typeof gumlet;
  bunnystream: typeof bunnystream;
  loom: typeof loom;
  wistia: typeof wistia;
  vidyard: typeof vidyard;
  apivideo: typeof apivideo;
  sproutvideo: typeof sproutvideo;
  vdocipher: typeof vdocipher;
  kinescope: typeof kinescope;
};

export default _default;
