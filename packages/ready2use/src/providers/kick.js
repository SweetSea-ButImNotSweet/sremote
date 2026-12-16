import { BaseProvider, defineProvider } from '../core/base-provider.js';

/**
 * Normalizes Kick channel name or embed URL.
 * @param {string} input
 * @returns {string}
 */
function buildKickEmbedUrl(input) {
  if (!input) {
    throw new Error('[sremote:kick] Missing required source option (channel, user, username, or url).');
  }
  const str = String(input).trim();
  if (str.startsWith('http')) {
    if (str.includes('player.kick.com/')) return str;
    const match = str.match(/kick\.com\/([a-zA-Z0-9_-]+)/);
    if (match) return `https://player.kick.com/${match[1]}`;
    return str;
  }
  return `https://player.kick.com/${str.replace(/^@/, '')}`;
}

/**
 * Provider for Kick Livestream Player
 * Note: Kick uses native video inside iframe (auto-discovered by SRemote userscript).
 */
export class KickProvider extends BaseProvider {
  constructor() {
    super('kick');
  }

  async initPlayer(options, instanceId) {
    const channel = options.channel || options.user || options.username || options.url;
    return this.initSimpleIframe(options, instanceId, { src: buildKickEmbedUrl(channel), allow: 'autoplay; fullscreen; encrypted-media' });
  }

  createAdapter(playerInfo, context) {
    return this.createSimpleIframeAdapter(playerInfo, context, buildKickEmbedUrl);
  }
}

export const { provider: kickProvider, facade: kick } = defineProvider(KickProvider);
