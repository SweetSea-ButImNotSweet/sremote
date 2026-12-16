import { BaseProvider, defineProvider } from '../core/base-provider.js';

/**
 * Normalizes Odysee video path or URL into an embed URL.
 * @param {string} input
 * @returns {string}
 */
function buildOdyseeEmbedUrl(input) {
  if (!input) {
    throw new Error('[sremote:odysee] Missing required source option (video, url, or claim).');
  }
  const str = String(input).trim();
  if (str.startsWith('http')) {
    if (str.includes('/$/embed/')) return str;
    return str.replace('odysee.com/', 'odysee.com/$/embed/');
  }
  return `https://odysee.com/$/embed/${str.replace(/^\//, '')}`;
}

/**
 * Provider for Odysee / LBRY Embed Player
 */
export class OdyseeProvider extends BaseProvider {
  constructor() {
    super('odysee');
  }

  async initPlayer(options, instanceId) {
    const video = options.video || options.url || options.claim;
    return this.initSimpleIframe(options, instanceId, { src: buildOdyseeEmbedUrl(video) });
  }

  createAdapter(playerInfo, context) {
    return this.createSimpleIframeAdapter(playerInfo, context, buildOdyseeEmbedUrl);
  }
}

export const { provider: odyseeProvider, facade: odysee } = defineProvider(OdyseeProvider);
