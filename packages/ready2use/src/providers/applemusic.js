import { applyElementAttributes, waitForIframeLoad } from '../core/dom-utils.js';

/**
 * Builds Apple Music Embed URL from raw input (supports song, album, playlist URLs or IDs).
 * @param {string} input
 * @param {Object} [options]
 * @returns {string}
 */
function buildAppleMusicEmbedUrl(input, options = {}) {
  const storefront = options.applemusic_storefront || 'us';
  if (!input) {
    if (options.playlist) return `https://embed.music.apple.com/${storefront}/playlist/${options.playlist}`;
    if (options.album && options.track) return `https://embed.music.apple.com/${storefront}/album/${options.album}?i=${options.track}`;
    if (options.album) return `https://embed.music.apple.com/${storefront}/album/${options.album}`;
    if (options.track) return `https://embed.music.apple.com/${storefront}/song/${options.track}`;
    throw new Error('[sremote:applemusic] Missing required source option (url, id, album, playlist, or track).');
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
  const type = options.playlist === str ? 'playlist' : options.track === str ? 'song' : 'album';
  return `https://embed.music.apple.com/${storefront}/${type}/${str}`;
}

export const applemusic = {
  name: 'applemusic',
  async setup(options, { domKey }) {
    const width = options.width || '100%';
    const height = options.height || '450px';
    const embedSrc = buildAppleMusicEmbedUrl(options.url || options.album || options.playlist || options.track || options.id, options);

    const iframe = document.createElement('iframe');
    iframe.id = `sremote-applemusic-${domKey}`;
    iframe.src = embedSrc;
    iframe.allow = 'autoplay *; encrypted-media *; fullscreen *; clipboard-write';
    iframe.setAttribute('frameborder', '0');
    iframe.setAttribute('sandbox', 'allow-forms allow-popups allow-same-origin allow-scripts allow-top-navigation-by-user-activation');
    iframe.style.width = '100%';
    iframe.style.height = '100%';
    iframe.style.maxWidth = typeof width === 'number' ? `${width}px` : width;
    iframe.style.borderRadius = '12px';

    applyElementAttributes(iframe, width, height, domKey);
    await waitForIframeLoad(iframe, options.timeout || 4000);

    return {
      player: { iframe, src: embedSrc },
      element: iframe,
      adapter: null,
      load(newUrl) {
        iframe.src = buildAppleMusicEmbedUrl(newUrl);
      },
    };
  },
};
