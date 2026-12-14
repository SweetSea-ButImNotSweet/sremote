import { BaseProvider, defineProvider } from '../core/base-provider.js';
import { applyElementAttributes, waitForIframeLoad } from '../core/dom-utils.js';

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
    const width = options.width || '100%';
    const height = options.height || '100%';
    const video = options.video || options.url || options.claim;

    const iframe = document.createElement('iframe');
    iframe.id = `sremote-odysee-${instanceId}`;
    iframe.allow = 'autoplay; fullscreen';
    iframe.allowFullscreen = true;
    iframe.src = buildOdyseeEmbedUrl(video);

    applyElementAttributes(iframe, width, height, instanceId);

    await waitForIframeLoad(iframe, options.timeout || 4000);

    return { player: { iframe }, element: iframe, iframe, destroy: () => {} };
  }

  createAdapter(playerInfo, context) {
    const iframe = context?.iframe || playerInfo?.iframe;

    const adapter = {
      load(video) {
        if (iframe) {
          iframe.src = buildOdyseeEmbedUrl(video);
        }
      },
    };

    adapter.capabilities = { ...this.getCapabilities(adapter), seek: false };

    return adapter;
  }
}

export const { provider: odyseeProvider, facade: odysee } = defineProvider(OdyseeProvider);
