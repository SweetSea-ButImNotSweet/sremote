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
  tap(fn: (state: Record<string, any>) => void): this;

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
  getQualities(): Promise<any>;
  getSubtitles(): Promise<any>;
  on(event: string, handler: (data: any) => void): () => void;
  off(event: string, handler?: (data: any) => void): this;

  // Error boundary
  catch<TResult = never>(onrejected?: ((reason: any) => TResult | PromiseLike<TResult>) | undefined | null): this & Promise<any | TResult>;
}

/**
 * Result returned from provider.create()
 */
export interface ProviderCreateResult<TPlayer = any> {
  /**
   * The generated player DOM Element (HTMLIFrameElement or HTMLVideoElement or HTMLElement).
   */
  element: HTMLElement;

  /**
   * The iframe element if the provider creates an iframe.
   */
  iframe?: HTMLIFrameElement | null;

  /**
   * The SRemote-compatible custom adapter for this instance.
   */
  adapter: SRemoteCustomAdapter;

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
 * Result returned from provider.mount()
 */
export interface ProviderMountResult<TPlayer = any> extends ProviderCreateResult<TPlayer> {}

export declare function create(urlOrOptions: string | object, options?: BaseProviderOptions): Promise<ProviderCreateResult>;
export declare function mount(container: string | HTMLElement, urlOrOptions: string | object, options?: BaseProviderOptions): Promise<ProviderMountResult>;
export declare function resolveProviderFromUrl(url: string, extraOptions?: object): { providerName: string; options: Record<string, any> } | null;
export declare function isSupportedMediaUrl(url: string): boolean;
export declare function getProvider(name: string): BaseProvider | null;
export declare function hasProvider(name: string): boolean;
export declare function registerProvider(name: string, provider: BaseProvider): void;
export declare function listProviders(): string[];

export declare function createRemoteProxy(adapter: SRemoteCustomAdapter, instanceId?: string, swapper?: any): PlayerRemoteControl;

/**
 * Abstract BaseProvider class for creating provider implementations
 */
export declare abstract class BaseProvider<TOptions extends BaseProviderOptions = BaseProviderOptions, TPlayer = any> {
  readonly name: string;
  constructor(name: string);

  loadSdk(): Promise<any>;
  generateInstanceId(customId?: string): string;

  getCapabilities(adapter?: SRemoteCustomAdapter | null): SRemoteCapabilities;
  initPlayer(options: TOptions, instanceId: string): Promise<{ player: TPlayer; element: HTMLElement; iframe?: HTMLIFrameElement; destroy?: () => void }>;
  createAdapter(player: TPlayer, context: { options: TOptions; instanceId: string; element: HTMLElement; iframe?: HTMLIFrameElement | null }): SRemoteCustomAdapter;

  create(options?: TOptions | string): Promise<ProviderCreateResult<TPlayer>>;
  mount(container: string | HTMLElement, options?: TOptions | string): Promise<ProviderMountResult<TPlayer>>;
}

// --- YouTube Provider Definitions ---

export interface YouTubePlayerOptions extends BaseProviderOptions {
  /** YouTube video ID (e.g. "dQw4w9WgXcQ") */
  videoId?: string;
  /** Standard YouTube playerVars configuration. */
  playerVars?: Record<string, any>;
}

export type YouTubePlayerCreateResult = ProviderCreateResult<any>;
export type YouTubePlayerMountResult = ProviderMountResult<any>;

export declare class YouTubeProvider extends BaseProvider<YouTubePlayerOptions, any> {
  constructor();
}

export declare const youtube: {
  create: (options?: YouTubePlayerOptions | string) => Promise<YouTubePlayerCreateResult>;
  mount: (container: string | HTMLElement, options?: YouTubePlayerOptions | string) => Promise<YouTubePlayerMountResult>;
  provider: YouTubeProvider;
};

// --- Vimeo Provider Definitions ---

export interface VimeoPlayerOptions extends BaseProviderOptions {
  /** Vimeo video ID or URL (e.g. "76979871" or "https://vimeo.com/76979871") */
  videoId?: string | number;
  url?: string;
  autoplay?: boolean;
  muted?: boolean;
  playerOptions?: Record<string, any>;
}

export declare class VimeoProvider extends BaseProvider<VimeoPlayerOptions, any> {
  constructor();
}

export declare const vimeo: {
  create: (options?: VimeoPlayerOptions | string | number) => Promise<ProviderCreateResult<any>>;
  mount: (container: string | HTMLElement, options?: VimeoPlayerOptions | string | number) => Promise<ProviderMountResult<any>>;
  provider: VimeoProvider;
};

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

export declare class SoundCloudProvider extends BaseProvider<SoundCloudPlayerOptions, any> {
  constructor();
}

export declare const soundcloud: {
  create: (options?: SoundCloudPlayerOptions | string) => Promise<ProviderCreateResult<any>>;
  mount: (container: string | HTMLElement, options?: SoundCloudPlayerOptions | string) => Promise<ProviderMountResult<any>>;
  provider: SoundCloudProvider;
};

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

export declare class DailymotionProvider extends BaseProvider<DailymotionPlayerOptions, any> {
  constructor();
}

export declare const dailymotion: {
  create: (options?: DailymotionPlayerOptions | string) => Promise<ProviderCreateResult<any>>;
  mount: (container: string | HTMLElement, options?: DailymotionPlayerOptions | string) => Promise<ProviderMountResult<any>>;
  provider: DailymotionProvider;
};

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

export declare class TwitchProvider extends BaseProvider<TwitchPlayerOptions, any> {
  constructor();
}

export declare const twitch: {
  create: (options?: TwitchPlayerOptions | string) => Promise<ProviderCreateResult<any>>;
  mount: (container: string | HTMLElement, options?: TwitchPlayerOptions | string) => Promise<ProviderMountResult<any>>;
  provider: TwitchProvider;
};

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

export declare class MixcloudProvider extends BaseProvider<MixcloudPlayerOptions, any> {
  constructor();
}

export declare const mixcloud: {
  create: (options?: MixcloudPlayerOptions | string) => Promise<ProviderCreateResult<any>>;
  mount: (container: string | HTMLElement, options?: MixcloudPlayerOptions | string) => Promise<ProviderMountResult<any>>;
  provider: MixcloudProvider;
};

// --- Spotify Provider Definitions ---

export interface SpotifyPlayerOptions extends BaseProviderOptions {
  /** Spotify URI (e.g. "spotify:track:4cOdK2wGLETKBW3PvgPWqT") */
  uri?: string;
  url?: string;
  compact?: boolean;
  controllerOptions?: Record<string, any>;
}

export declare class SpotifyProvider extends BaseProvider<SpotifyPlayerOptions, any> {
  constructor();
}

export declare const spotify: {
  create: (options?: SpotifyPlayerOptions | string) => Promise<ProviderCreateResult<any>>;
  mount: (container: string | HTMLElement, options?: SpotifyPlayerOptions | string) => Promise<ProviderMountResult<any>>;
  provider: SpotifyProvider;
};

// --- TikTok Provider Definitions ---

export interface TikTokPlayerOptions extends BaseProviderOptions {
  /** TikTok Video ID (e.g. "6718335390845095173") */
  videoId?: string;
  id?: string;
  musicInfo?: boolean;
  description?: boolean;
  autoplay?: boolean;
}

export declare class TikTokProvider extends BaseProvider<TikTokPlayerOptions, any> {
  constructor();
}

export declare const tiktok: {
  create: (options?: TikTokPlayerOptions | string) => Promise<ProviderCreateResult<any>>;
  mount: (container: string | HTMLElement, options?: TikTokPlayerOptions | string) => Promise<ProviderMountResult<any>>;
  provider: TikTokProvider;
};

// --- NicoNico Provider Definitions ---

export interface NicoNicoPlayerOptions extends BaseProviderOptions {
  /** NicoNico Watch ID (e.g. "so46693656") */
  watchId?: string;
  videoId?: string;
  id?: string;
  autoplay?: boolean;
}

export declare class NicoNicoProvider extends BaseProvider<NicoNicoPlayerOptions, any> {
  constructor();
}

export declare const niconico: {
  create: (options?: NicoNicoPlayerOptions | string) => Promise<ProviderCreateResult<any>>;
  mount: (container: string | HTMLElement, options?: NicoNicoPlayerOptions | string) => Promise<ProviderMountResult<any>>;
  provider: NicoNicoProvider;
};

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

export declare class BilibiliProvider extends BaseProvider<BilibiliPlayerOptions, any> {
  constructor();
}

export declare const bilibili: {
  create: (options?: BilibiliPlayerOptions | string) => Promise<ProviderCreateResult<any>>;
  mount: (container: string | HTMLElement, options?: BilibiliPlayerOptions | string) => Promise<ProviderMountResult<any>>;
  provider: BilibiliProvider;
};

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

export declare class FacebookProvider extends BaseProvider<FacebookPlayerOptions, any> {
  constructor();
  loadSdk(appId?: string): Promise<any>;
}

export declare const facebook: {
  create: (options?: FacebookPlayerOptions | string) => Promise<ProviderCreateResult<any>>;
  mount: (container: string | HTMLElement, options?: FacebookPlayerOptions | string) => Promise<ProviderMountResult<any>>;
  provider: FacebookProvider;
};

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

export declare class TwitterProvider extends BaseProvider<TwitterPlayerOptions, any> {
  constructor();
}

export declare const twitter: {
  create: (options?: TwitterPlayerOptions | string | number) => Promise<ProviderCreateResult<any>>;
  mount: (container: string | HTMLElement, options?: TwitterPlayerOptions | string | number) => Promise<ProviderMountResult<any>>;
  provider: TwitterProvider;
};

// --- PeerTube Provider Definitions ---

export interface PeerTubePlayerOptions extends BaseProviderOptions {
  /** PeerTube Video URL or Embed URL */
  videoUrl?: string;
  url?: string;
  videoId?: string;
  timeout?: number;
}

export declare class PeerTubeProvider extends BaseProvider<PeerTubePlayerOptions, any> {
  constructor();
}

export declare const peertube: {
  create: (options?: PeerTubePlayerOptions | string) => Promise<ProviderCreateResult<any>>;
  mount: (container: string | HTMLElement, options?: PeerTubePlayerOptions | string) => Promise<ProviderMountResult<any>>;
  provider: PeerTubeProvider;
};

// --- Rumble Provider Definitions ---

export interface RumblePlayerOptions extends BaseProviderOptions {
  video?: string;
  videoId?: string;
  url?: string;
  timeout?: number;
}

export declare class RumbleProvider extends BaseProvider<RumblePlayerOptions, any> {
  constructor();
}

export declare const rumble: {
  create: (options?: RumblePlayerOptions | string) => Promise<ProviderCreateResult<any>>;
  mount: (container: string | HTMLElement, options?: RumblePlayerOptions | string) => Promise<ProviderMountResult<any>>;
  provider: RumbleProvider;
};

// --- Kick Provider Definitions ---

export interface KickPlayerOptions extends BaseProviderOptions {
  channel?: string;
  user?: string;
  username?: string;
  url?: string;
  timeout?: number;
}

export declare class KickProvider extends BaseProvider<KickPlayerOptions, any> {
  constructor();
}

export declare const kick: {
  create: (options?: KickPlayerOptions | string) => Promise<ProviderCreateResult<any>>;
  mount: (container: string | HTMLElement, options?: KickPlayerOptions | string) => Promise<ProviderMountResult<any>>;
  provider: KickProvider;
};

// --- Streamable Provider Definitions ---

export interface StreamablePlayerOptions extends BaseProviderOptions {
  shortcode?: string;
  code?: string;
  url?: string;
  videoId?: string;
  timeout?: number;
}

export declare class StreamableProvider extends BaseProvider<StreamablePlayerOptions, any> {
  constructor();
}

export declare const streamable: {
  create: (options?: StreamablePlayerOptions | string) => Promise<ProviderCreateResult<any>>;
  mount: (container: string | HTMLElement, options?: StreamablePlayerOptions | string) => Promise<ProviderMountResult<any>>;
  provider: StreamableProvider;
};

// --- Odysee Provider Definitions ---

export interface OdyseePlayerOptions extends BaseProviderOptions {
  video?: string;
  url?: string;
  claim?: string;
  timeout?: number;
}

export declare class OdyseeProvider extends BaseProvider<OdyseePlayerOptions, any> {
  constructor();
}

export declare const odysee: {
  create: (options?: OdyseePlayerOptions | string) => Promise<ProviderCreateResult<any>>;
  mount: (container: string | HTMLElement, options?: OdyseePlayerOptions | string) => Promise<ProviderMountResult<any>>;
  provider: OdyseeProvider;
};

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

export declare class BandcampProvider extends BaseProvider<BandcampPlayerOptions, any> {
  constructor();
}

export declare const bandcamp: {
  create: (options?: BandcampPlayerOptions | string) => Promise<ProviderCreateResult<any>>;
  mount: (container: string | HTMLElement, options?: BandcampPlayerOptions | string) => Promise<ProviderMountResult<any>>;
  provider: BandcampProvider;
};

// --- Instagram Provider Definitions ---
export interface InstagramPlayerOptions extends BaseProviderOptions {
  postUrl?: string;
  url?: string;
  id?: string;
  captioned?: boolean;
}

export declare class InstagramProvider extends BaseProvider<InstagramPlayerOptions, any> {
  constructor();
}

export declare const instagram: {
  create: (options?: InstagramPlayerOptions | string) => Promise<ProviderCreateResult<any>>;
  mount: (container: string | HTMLElement, options?: InstagramPlayerOptions | string) => Promise<ProviderMountResult<any>>;
  provider: InstagramProvider;
};

// --- Threads Provider Definitions ---
export interface ThreadsPlayerOptions extends BaseProviderOptions {
  postUrl?: string;
  url?: string;
  id?: string;
}

export declare class ThreadsProvider extends BaseProvider<ThreadsPlayerOptions, any> {
  constructor();
}

export declare const threads: {
  create: (options?: ThreadsPlayerOptions | string) => Promise<ProviderCreateResult<any>>;
  mount: (container: string | HTMLElement, options?: ThreadsPlayerOptions | string) => Promise<ProviderMountResult<any>>;
  provider: ThreadsProvider;
};

// --- Apple Music Embed Provider Definitions ---
export interface AppleMusicPlayerOptions extends BaseProviderOptions {
  url?: string;
  src?: string;
  albumId?: string;
  playlistId?: string;
  songId?: string;
}

export declare class AppleMusicProvider extends BaseProvider<AppleMusicPlayerOptions, any> {
  constructor();
}

export declare const applemusic: {
  create: (options?: AppleMusicPlayerOptions | string) => Promise<ProviderCreateResult<any>>;
  mount: (container: string | HTMLElement, options?: AppleMusicPlayerOptions | string) => Promise<ProviderMountResult<any>>;
  provider: AppleMusicProvider;
};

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

export declare class AppleMusicKitProvider extends BaseProvider<AppleMusicKitPlayerOptions, any> {
  constructor();
}

export declare const applemusickit: {
  create: (options?: AppleMusicKitPlayerOptions) => Promise<ProviderCreateResult<any>>;
  mount: (container: string | HTMLElement, options?: AppleMusicKitPlayerOptions) => Promise<ProviderMountResult<any>>;
  provider: AppleMusicKitProvider;
};

declare const _default: {
  BaseProvider: typeof BaseProvider;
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
};

export default _default;
