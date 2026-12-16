import { BaseProvider, defineProvider } from '../core/base-provider.js';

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
    const video = options.video || options.videoId || options.url;
    return this.initSimpleIframe(options, instanceId, { src: buildRumbleEmbedUrl(video), height: '400px' });
  }

  createAdapter(playerInfo, context) {
    return this.createSimpleIframeAdapter(playerInfo, context, buildRumbleEmbedUrl);
  }
}

export const { provider: rumbleProvider, facade: rumble } = defineProvider(RumbleProvider);
