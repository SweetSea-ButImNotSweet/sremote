import { BaseProvider, defineProvider } from '../core/base-provider.js';
import { applyElementAttributes, waitForIframeLoad } from '../core/dom-utils.js';

/**
 * Builds Apple Music Embed URL from raw input (supports song, album, playlist URLs or IDs).
 * @param {string} input
 * @param {Object} [options]
 * @returns {string}
 */
function buildAppleMusicEmbedUrl(input, options = {}) {
  const storefront = options.storefront || options.country || 'us';
  if (!input) {
    if (options.playlistId) return `https://embed.music.apple.com/${storefront}/playlist/${options.playlistId}`;
    if (options.albumId && options.songId) return `https://embed.music.apple.com/${storefront}/album/${options.albumId}?i=${options.songId}`;
    if (options.albumId) return `https://embed.music.apple.com/${storefront}/album/${options.albumId}`;
    if (options.songId) return `https://embed.music.apple.com/${storefront}/song/${options.songId}`;
    throw new Error('[sremote:applemusic] Missing required source option (url, src, albumId, playlistId, or songId).');
  }
  const str = String(input).trim();
  if (str.startsWith('https://embed.music.apple.com/')) {
    return str;
  }
  if (str.startsWith('https://music.apple.com/')) {
    return str.replace('https://music.apple.com/', 'https://embed.music.apple.com/');
  }
  if (str.includes('/')) {
    return `https://embed.music.apple.com/${str.replace(/^\//, '')}`;
  }
  const type = options.playlistId === str ? 'playlist' : options.songId === str ? 'song' : 'album';
  return `https://embed.music.apple.com/${storefront}/${type}/${str}`;
}

/**
 * Provider for Apple Music Embed (Iframe Player).
 * Does not require Apple Developer Token.
 */
export class AppleMusicProvider extends BaseProvider {
  constructor() {
    super('applemusic');
  }

  async loadSdk() {
    return true;
  }

  async initPlayer(options, instanceId) {
    const width = options.width || '100%';
    const height = options.height || '450px';
    const embedSrc = buildAppleMusicEmbedUrl(options.url || options.src || options.albumId || options.playlistId || options.songId, options);

    const iframe = document.createElement('iframe');
    iframe.id = `sremote-applemusic-${instanceId}`;
    iframe.src = embedSrc;
    iframe.allow = 'autoplay *; encrypted-media *; fullscreen *; clipboard-write';
    iframe.setAttribute('frameborder', '0');
    iframe.setAttribute('sandbox', 'allow-forms allow-popups allow-same-origin allow-scripts allow-top-navigation-by-user-activation');
    iframe.style.width = '100%';
    iframe.style.height = '100%';
    iframe.style.maxWidth = typeof width === 'number' ? `${width}px` : width;
    iframe.style.borderRadius = '12px';

    applyElementAttributes(iframe, width, height, instanceId);

    await waitForIframeLoad(iframe, options.timeout || 4000);

    return {
      player: { iframe, src: embedSrc },
      element: iframe,
      iframe,
      destroy: () => {},
    };
  }

  createAdapter(playerInfo, context) {
    const iframe = context?.iframe || playerInfo?.iframe;
    const element = context?.element || playerInfo?.element || iframe;

    return {
      load(newUrl) {
        if (iframe) {
          iframe.src = buildAppleMusicEmbedUrl(newUrl);
        }
      },
      getState() {
        return { iframe, element, src: iframe?.src || playerInfo?.src };
      },
    };
  }
}

export const { provider: appleMusicProvider, facade: applemusic } = defineProvider(AppleMusicProvider);
