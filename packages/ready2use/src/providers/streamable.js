import { BaseProvider, defineProvider } from '../core/base-provider.js';

/**
 * Normalizes Streamable clip code or URL into an embed URL.
 * @param {string} input
 * @returns {string}
 */
function buildStreamableEmbedUrl(input) {
  if (!input) {
    throw new Error('[sremote:streamable] Missing required source option (shortcode, code, url, or videoId).');
  }
  const str = String(input).trim();
  if (str.startsWith('http')) {
    if (str.includes('/e/')) return str;
    const match = str.match(/streamable\.com\/([a-zA-Z0-9]+)/);
    if (match) return `https://streamable.com/e/${match[1]}`;
    return str;
  }
  return `https://streamable.com/e/${str}`;
}

/**
 * Provider for Streamable Video Player
 */
export class StreamableProvider extends BaseProvider {
  constructor() {
    super('streamable');
  }

  async initPlayer(options, instanceId) {
    const shortcode = options.shortcode || options.code || options.url || options.videoId;
    return this.initSimpleIframe(options, instanceId, { src: buildStreamableEmbedUrl(shortcode), allow: 'autoplay; fullscreen; encrypted-media' });
  }

  createAdapter(playerInfo, context) {
    return this.createSimpleIframeAdapter(playerInfo, context, buildStreamableEmbedUrl);
  }
}

export const { provider: streamableProvider, facade: streamable } = defineProvider(StreamableProvider);
