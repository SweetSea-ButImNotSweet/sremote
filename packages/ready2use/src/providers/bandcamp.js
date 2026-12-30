import { createSimpleIframe } from '../core/dom-utils.js';

/**
 * Builds Bandcamp embedded player iframe URL.
 * @param {Object} options
 * @returns {string}
 */
function buildBandcampEmbedUrl(options = {}) {
  const opts = typeof options === 'string' ? { trackId: options } : options || {};
  const rawUrl = typeof opts.url === 'string' ? opts.url : '';
  const albumFromUrl = rawUrl.match(/EmbeddedPlayer\/(?:.*\/)?album=(\d+)/i)?.[1];
  const trackFromUrl = rawUrl.match(/EmbeddedPlayer\/(?:.*\/)?track=(\d+)/i)?.[1];
  const albumId = opts.albumId || opts.album || albumFromUrl;
  const trackId = opts.trackId || opts.track || trackFromUrl;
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
  throw new Error('[sremote:bandcamp] Missing numeric albumId/trackId. Standard Bandcamp slug URLs require an EmbeddedPlayer URL or explicit ID.');
}

export const bandcamp = {
  name: 'bandcamp',
  async setup(options, { instanceId }) {
    const iframe = await createSimpleIframe('bandcamp', options, instanceId, {
      src: buildBandcampEmbedUrl(options),
      height: options.size === 'small' ? '42px' : '120px',
      allow: 'autoplay',
      allowFullscreen: false,
      border: '0',
    });
    return {
      element: iframe,
      adapter: null,
      load(source) {
        iframe.src = buildBandcampEmbedUrl(source);
      },
    };
  },
};
