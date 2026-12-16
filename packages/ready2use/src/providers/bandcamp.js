import { BaseProvider, defineProvider } from '../core/base-provider.js';

/**
 * Builds Bandcamp embedded player iframe URL.
 * @param {Object} options
 * @returns {string}
 */
function buildBandcampEmbedUrl(options = {}) {
  const opts = typeof options === 'string' ? { trackId: options } : options || {};
  const albumId = opts.albumId || opts.album;
  const trackId = opts.trackId || opts.track;
  const size = opts.size || (opts.artwork === 'none' ? 'small' : 'large');
  const bgcol = opts.bgcol || '333333';
  const linkcol = opts.linkcol || '0f91ff';
  const artwork = opts.artwork || 'small';

  if (albumId) {
    return `https://bandcamp.com/EmbeddedPlayer/album=${albumId}/size=${size}/bgcol=${bgcol}/linkcol=${linkcol}/artwork=${artwork}/transparent=true/`;
  }
  if (trackId) {
    return `https://bandcamp.com/EmbeddedPlayer/track=${trackId}/size=${size}/bgcol=${bgcol}/linkcol=${linkcol}/artwork=${artwork}/transparent=true/`;
  }
  throw new Error('[sremote:bandcamp] Missing required source option (albumId/album or trackId/track).');
}

/**
 * Provider for Bandcamp Music Player Widget
 */
export class BandcampProvider extends BaseProvider {
  constructor() {
    super('bandcamp');
  }

  async initPlayer(options, instanceId) {
    return this.initSimpleIframe(options, instanceId, {
      src: buildBandcampEmbedUrl(options),
      height: options.size === 'small' ? '42px' : '120px',
      allow: 'autoplay',
      allowFullscreen: false,
      border: '0',
    });
  }

  createAdapter(playerInfo, context) {
    return this.createSimpleIframeAdapter(playerInfo, context, buildBandcampEmbedUrl, null);
  }
}

export const { provider: bandcampProvider, facade: bandcamp } = defineProvider(BandcampProvider);
