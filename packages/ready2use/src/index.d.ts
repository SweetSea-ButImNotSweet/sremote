import type { LoadSourceDTO, RepeatModeDTO, SRemoteCapabilities, SRemoteClient, SRemoteCustomAdapter } from '@sremote/sdk';

export type { LoadSourceDTO, RepeatModeDTO, SRemoteCapabilities, SRemoteClient, SRemoteCustomAdapter };

/**
 * Standard options accepted by all player providers
 */
export interface BaseProviderOptions {
  /**
   * Width of the player element / iframe.
   * @default "100%"
   */
  width?: number | string;

  /**
   * Height of the player element / iframe.
   * @default "100%"
   */
  height?: number | string;

  /**
   * Optional custom SRemote instance ID.
   */
  instanceId?: string;

  /**
   * Optional custom SRemote client instance.
   */
  sremote?: SRemoteClient;

  /**
   * Automatically register the created adapter with SRemote if available.
   * @default true
   */
  register?: boolean;

  /**
   * Alias for register option.
   * @default true
   */
  autoRegister?: boolean;

  /**
   * Start `res.remote` in lenient mode (failed commands log warnings instead of throwing).
   * Inherits `sremote.options.lenient` if omitted.
   * @default false
   */
  lenient?: boolean;

  [key: string]: any;
}

/**
 * Unified fluent remote control interface for player instance.
 */
export interface PlayerRemoteControl extends PromiseLike<PlayerRemoteControl> {
  readonly instanceId: string;
  readonly adapter: SRemoteCustomAdapter;
  readonly capabilities: SRemoteCapabilities;

  // Flow Modifiers & Key
  lenient(): this;
  strict(): this;
  key(passkey: string | null): this;

  // Reactive State & Tap
  readonly state: Record<string, any>;
  tap(fn: (state: Record<string, any>, lastResult?: any) => void | Promise<void>): this;

  // Playback Controls (Clean Verbs)
  play(): this;
  pause(): this;
  toggle(): this;
  stop(): this;
  seek(seconds: number): this;
  seekTo(seconds: number): this;
  seekToLive(): this;
  volume(volume: number): this;
  mute(muted?: boolean): this;
  speed(rate: number): this;
  next(): this;
  previous(): this;
  load(source: string | LoadSourceDTO): this;
  quality(level: string | number): this;
  subtitle(track: string | null): this;
  shuffle(enable?: boolean): this;
  repeat(mode?: RepeatModeDTO): this;
  swap(urlOrOptions: string | object): this;
  fullscreen(enable?: boolean): this;
  requestFullscreen(): this;
  exitFullscreen(): this;
  isFullscreen(): boolean;
  bufferedRanges(): Array<{ start: number; end: number }>;
  seekableRanges(): Array<{ start: number; end: number }>;
  isLive(): boolean;
  status(): Record<string, any> | null;
  getQualities(): this;
  getSubtitles(): this;
  on(event: string, handler: (data: any) => void): () => void;
  off(event: string, handler?: (data: any) => void): this;

  // Error boundary
  catch<TResult = never>(onrejected?: ((reason: any) => TResult | PromiseLike<TResult>) | undefined | null): this & Promise<any | TResult>;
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
   * The assigned SRemote instance ID.
   */
  instanceId: string;

  /**
   * The evaluated capabilities for this provider/player.
   */
  capabilities: SRemoteCapabilities;

  /**
   * Destroys the player, cleans up DOM, and releases memory listeners.
   */
  destroy: () => void;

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
    context: {
      instanceId: string;
      container: HTMLElement | null;
      options: TOptions;
      emit: (event: string, payload?: any) => void;
    },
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

export declare function createRemoteProxy(adapter: SRemoteCustomAdapter | null, instanceId?: string, swapper?: any, options?: { lenient?: boolean }): PlayerRemoteControl;

// --- YouTube Provider Definitions ---

export interface YouTubePlayerOptions extends BaseProviderOptions {
  /** YouTube video ID (e.g. "dQw4w9WgXcQ") */
  videoId?: string;
  /** Standard YouTube playerVars configuration. */
  playerVars?: Record<string, any>;
}

export type YouTubePlayerCreateResult = ProviderCreateResult<any>;
export type YouTubePlayerMountResult = ProviderMountResult<any>;

export declare const youtube: ProviderDescriptor<YouTubePlayerOptions, any>;

// --- Vimeo Provider Definitions ---

export interface VimeoPlayerOptions extends BaseProviderOptions {
  /** Vimeo video ID or URL (e.g. "76979871" or "https://vimeo.com/76979871") */
  videoId?: string | number;
  url?: string;
  autoplay?: boolean;
  muted?: boolean;
  playerOptions?: Record<string, any>;
}

export declare const vimeo: ProviderDescriptor<VimeoPlayerOptions, any>;

// --- SoundCloud Provider Definitions ---

export interface SoundCloudPlayerOptions extends BaseProviderOptions {
  /** SoundCloud track or playlist URL */
  trackUrl?: string;
  url?: string;
  color?: string;
  autoplay?: boolean;
  visual?: boolean;
  hideCover?: boolean;
  showTeaser?: boolean;
}

export declare const soundcloud: ProviderDescriptor<SoundCloudPlayerOptions, any>;

// --- Dailymotion Provider Definitions ---

export interface DailymotionPlayerOptions extends BaseProviderOptions {
  /** Dailymotion video ID (e.g. "x7tgad0") */
  video?: string;
  videoId?: string;
  autoplay?: boolean;
  muted?: boolean;
  params?: Record<string, any>;
  playerOptions?: Record<string, any>;
}

export declare const dailymotion: ProviderDescriptor<DailymotionPlayerOptions, any>;

// --- Twitch Provider Definitions ---

export interface TwitchPlayerOptions extends BaseProviderOptions {
  /** Twitch channel name */
  channel?: string;
  /** Twitch video ID */
  video?: string;
  /** Twitch collection ID */
  collection?: string;
  /** Domain(s) of parent window */
  parent?: string | string[];
  autoplay?: boolean;
  muted?: boolean;
  playerOptions?: Record<string, any>;
}

export declare const twitch: ProviderDescriptor<TwitchPlayerOptions, any>;

// --- Mixcloud Provider Definitions ---

export interface MixcloudPlayerOptions extends BaseProviderOptions {
  /** Mixcloud feed key / URL (e.g. "/spartacus/party-time/") */
  feed?: string;
  url?: string;
  autoplay?: boolean;
  mini?: boolean;
  hideCover?: boolean;
  light?: boolean;
}

export declare const mixcloud: ProviderDescriptor<MixcloudPlayerOptions, any>;

// --- Spotify Provider Definitions ---

export interface SpotifyPlayerOptions extends BaseProviderOptions {
  /** Spotify URI (e.g. "spotify:track:4cOdK2wGLETKBW3PvgPWqT") */
  uri?: string;
  url?: string;
  compact?: boolean;
  controllerOptions?: Record<string, any>;
}

export declare const spotify: ProviderDescriptor<SpotifyPlayerOptions, any>;

// --- TikTok Provider Definitions ---

export interface TikTokPlayerOptions extends BaseProviderOptions {
  /** TikTok Video ID (e.g. "6718335390845095173") */
  videoId?: string;
  id?: string;
  musicInfo?: boolean;
  description?: boolean;
  autoplay?: boolean;
}

export declare const tiktok: ProviderDescriptor<TikTokPlayerOptions, any>;

// --- NicoNico Provider Definitions ---

export interface NicoNicoPlayerOptions extends BaseProviderOptions {
  /** NicoNico Watch ID (e.g. "so46693656") */
  watchId?: string;
  videoId?: string;
  id?: string;
  autoplay?: boolean;
}

export declare const niconico: ProviderDescriptor<NicoNicoPlayerOptions, any>;

// --- Bilibili Provider Definitions ---

export interface BilibiliPlayerOptions extends BaseProviderOptions {
  /** Bilibili BV ID (e.g. "BV1xx411c7mD") */
  bvid?: string;
  /** Bilibili AV ID (e.g. 170001, "av170001") */
  aid?: string | number;
  avid?: string | number;
  /** Video segment / episode CID */
  cid?: string | number;
  videoId?: string | number;
  id?: string | number;
  page?: number;
  t?: number;
  startTime?: number;
  autoplay?: boolean;
  danmaku?: boolean;
  highQuality?: boolean;
  high_quality?: boolean;
}

export declare const bilibili: ProviderDescriptor<BilibiliPlayerOptions, any>;

// --- Facebook Provider Definitions ---

export interface FacebookPlayerOptions extends BaseProviderOptions {
  /** Facebook Video URL (e.g. "https://www.facebook.com/facebook/videos/10153231379946729/") */
  videoUrl?: string;
  url?: string;
  showText?: boolean;
  autoplay?: boolean;
  controls?: boolean;
  muted?: boolean;
  appId?: string;
  timeout?: number;
}

export declare const facebook: ProviderDescriptor<FacebookPlayerOptions, any>;

// --- Twitter / X Provider Definitions ---

export interface TwitterPlayerOptions extends BaseProviderOptions {
  /** Tweet ID (e.g. "1234567890") or Tweet URL */
  tweetId?: string | number;
  id?: string | number;
  url?: string;
  videoId?: string;
  theme?: 'dark' | 'light';
  align?: 'left' | 'right' | 'center';
  conversation?: 'none' | 'all';
  cards?: 'visible' | 'hidden';
  tweetOptions?: Record<string, any>;
  timeout?: number;
}

export declare const twitter: ProviderDescriptor<TwitterPlayerOptions, any>;

// --- PeerTube Provider Definitions ---

export interface PeerTubePlayerOptions extends BaseProviderOptions {
  /** PeerTube Video URL or Embed URL */
  videoUrl?: string;
  url?: string;
  videoId?: string;
  timeout?: number;
}

export declare const peertube: ProviderDescriptor<PeerTubePlayerOptions, any>;

// --- Rumble Provider Definitions ---

export interface RumblePlayerOptions extends BaseProviderOptions {
  video?: string;
  videoId?: string;
  url?: string;
  timeout?: number;
}

export declare const rumble: ProviderDescriptor<RumblePlayerOptions, any>;

// --- Kick Provider Definitions ---

export interface KickPlayerOptions extends BaseProviderOptions {
  channel?: string;
  user?: string;
  username?: string;
  url?: string;
  timeout?: number;
}

export declare const kick: ProviderDescriptor<KickPlayerOptions, any>;

// --- Streamable Provider Definitions ---

export interface StreamablePlayerOptions extends BaseProviderOptions {
  shortcode?: string;
  code?: string;
  url?: string;
  videoId?: string;
  timeout?: number;
}

export declare const streamable: ProviderDescriptor<StreamablePlayerOptions, any>;

// --- Odysee Provider Definitions ---

export interface OdyseePlayerOptions extends BaseProviderOptions {
  video?: string;
  url?: string;
  claim?: string;
  timeout?: number;
}

export declare const odysee: ProviderDescriptor<OdyseePlayerOptions, any>;

// --- Bandcamp Provider Definitions ---

export interface BandcampPlayerOptions extends BaseProviderOptions {
  albumId?: string | number;
  album?: string | number;
  trackId?: string | number;
  track?: string | number;
  size?: 'small' | 'large';
  bgcol?: string;
  linkcol?: string;
  artwork?: 'small' | 'large' | 'none';
  timeout?: number;
}

export declare const bandcamp: ProviderDescriptor<BandcampPlayerOptions, any>;

// --- Instagram Provider Definitions ---
export interface InstagramPlayerOptions extends BaseProviderOptions {
  postUrl?: string;
  url?: string;
  id?: string;
  captioned?: boolean;
}

export declare const instagram: ProviderDescriptor<InstagramPlayerOptions, any>;

// --- Threads Provider Definitions ---
export interface ThreadsPlayerOptions extends BaseProviderOptions {
  postUrl?: string;
  url?: string;
  id?: string;
}

export declare const threads: ProviderDescriptor<ThreadsPlayerOptions, any>;

// --- Apple Music Embed Provider Definitions ---
export interface AppleMusicPlayerOptions extends BaseProviderOptions {
  url?: string;
  src?: string;
  albumId?: string;
  playlistId?: string;
  songId?: string;
}

export declare const applemusic: ProviderDescriptor<AppleMusicPlayerOptions, any>;

// --- Apple MusicKit JS Provider Definitions ---
export interface AppleMusicKitPlayerOptions extends BaseProviderOptions {
  developerToken?: string;
  appName?: string;
  appBuild?: string;
  song?: string | object;
  album?: string | object;
  playlist?: string | object;
  musicKitOptions?: Record<string, any>;
}

export declare const applemusickit: ProviderDescriptor<AppleMusicKitPlayerOptions, any>;

// --- Mux Provider Definitions ---
export interface MuxPlayerOptions extends BaseProviderOptions {
  playbackId?: string;
  videoId?: string;
  url?: string;
  autoplay?: boolean;
  muted?: boolean;
  loop?: boolean;
  startTime?: number;
  timeout?: number;
}

export declare const mux: ProviderDescriptor<MuxPlayerOptions, any>;

// --- Gumlet Provider Definitions ---
export interface GumletPlayerOptions extends BaseProviderOptions {
  assetId?: string;
  videoId?: string;
  url?: string;
  autoplay?: boolean;
  muted?: boolean;
  loop?: boolean;
  startTime?: number;
  timeout?: number;
}

export declare const gumlet: ProviderDescriptor<GumletPlayerOptions, any>;

// --- Bunny Stream Provider Definitions ---
export interface BunnyStreamPlayerOptions extends BaseProviderOptions {
  libraryId?: string | number;
  videoId?: string;
  guid?: string;
  url?: string;
  embedUrl?: string;
  autoplay?: boolean;
  muted?: boolean;
  loop?: boolean;
  startTime?: number;
  timeout?: number;
}

export declare const bunnystream: ProviderDescriptor<BunnyStreamPlayerOptions, any>;

// --- Loom Provider Definitions ---
export interface LoomPlayerOptions extends BaseProviderOptions {
  videoId?: string;
  id?: string;
  url?: string;
  autoplay?: boolean;
  muted?: boolean;
  startTime?: number;
  timeout?: number;
}

export declare const loom: ProviderDescriptor<LoomPlayerOptions, any>;

// --- Wistia Provider Definitions (Experimental / Unverified) ---
export interface WistiaPlayerOptions extends BaseProviderOptions {
  hashedId?: string;
  videoId?: string;
  id?: string;
  url?: string;
  timeout?: number;
}

export declare const wistia: ProviderDescriptor<WistiaPlayerOptions, any>;

// --- Vidyard Provider Definitions (Experimental / Unverified) ---
export interface VidyardPlayerOptions extends BaseProviderOptions {
  uuid?: string;
  videoId?: string;
  id?: string;
  url?: string;
  type?: 'inline' | 'lightbox';
  timeout?: number;
}

export declare const vidyard: ProviderDescriptor<VidyardPlayerOptions, any>;

// --- api.video Provider Definitions (Experimental / Unverified) ---
export interface ApiVideoPlayerOptions extends BaseProviderOptions {
  videoId?: string;
  id?: string;
  url?: string;
  live?: boolean;
  autoplay?: boolean;
  muted?: boolean;
  loop?: boolean;
  timeout?: number;
}

export declare const apivideo: ProviderDescriptor<ApiVideoPlayerOptions, any>;

// --- SproutVideo Provider Definitions (Experimental / Unverified) ---
export interface SproutVideoPlayerOptions extends BaseProviderOptions {
  videoId?: string;
  id?: string;
  securityToken?: string;
  token?: string;
  url?: string;
  autoplay?: boolean;
  loop?: boolean;
  timeout?: number;
}

export declare const sproutvideo: ProviderDescriptor<SproutVideoPlayerOptions, any>;

// --- VdoCipher Provider Definitions (Experimental / Unverified) ---
export interface VdoCipherPlayerOptions extends BaseProviderOptions {
  otp?: string;
  playbackInfo?: string;
  url?: string;
}

export declare const vdocipher: ProviderDescriptor<VdoCipherPlayerOptions, any>;

// --- Kinescope Provider Definitions (Experimental / Unverified) ---
export interface KinescopePlayerOptions extends BaseProviderOptions {
  videoId?: string;
  id?: string;
  url?: string;
  autoplay?: boolean;
  muted?: boolean;
  loop?: boolean;
}

export declare const kinescope: ProviderDescriptor<KinescopePlayerOptions, any>;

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
