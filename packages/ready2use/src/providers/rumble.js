import { BaseProvider, defineProvider } from '../core/base-provider.js';
import { applyElementAttributes, waitForIframeLoad } from '../core/dom-utils.js';

/**
 * Normalizes Rumble video URL or ID into an embed URL.
 * @param {string} input
 * @returns {string}
 */
function buildRumbleEmbedUrl(input) {
  if (!input) {
    throw new Error('[sremote:rumble] Missing required source option (video, videoId, or url).');
  }
  const str = String(input).trim();
  if (str.startsWith('http')) {
    if (str.includes('/embed/')) return str;
    const match = str.match(/rumble\.com\/(v[a-zA-Z0-9]+)(?:[/?#.-]|$)/i) || str.match(/rumble\.com\/([a-zA-Z0-9_]+)(?:\.html|[/?#]|$)/i);
    if (match) return `https://rumble.com/embed/${match[1]}/`;
    return str;
  }
  const idMatch = str.match(/^(v[a-zA-Z0-9]+)(?:-|$)/i);
  return `https://rumble.com/embed/${idMatch ? idMatch[1] : str}/`;
}

/**
 * Provider for Rumble Embed Player
 * Note: Rumble uses HTML5 video inside iframe (controlled automatically via SRemote userscript).
 */
export class RumbleProvider extends BaseProvider {
  constructor() {
    super('rumble');
  }

  async initPlayer(options, instanceId) {
    const width = options.width || '100%';
    const height = options.height || '400px';
    const video = options.video || options.videoId || options.url;

    const iframe = document.createElement('iframe');
    iframe.id = `sremote-rumble-${instanceId}`;
    iframe.allow = 'autoplay; fullscreen';
    iframe.allowFullscreen = true;
    iframe.src = buildRumbleEmbedUrl(video);

    applyElementAttributes(iframe, width, height, instanceId);

    await waitForIframeLoad(iframe, options.timeout || 4000);

    return { player: { iframe }, element: iframe, iframe, destroy: () => {} };
  }

  createAdapter(playerInfo, context) {
    const iframe = context?.iframe || playerInfo?.iframe;

    const adapter = {
      load(video) {
        if (iframe) {
          iframe.src = buildRumbleEmbedUrl(video);
        }
      },
    };

    adapter.capabilities = { ...this.getCapabilities(adapter), seek: false };

    return adapter;
  }
}

export const { provider: rumbleProvider, facade: rumble } = defineProvider(RumbleProvider);
