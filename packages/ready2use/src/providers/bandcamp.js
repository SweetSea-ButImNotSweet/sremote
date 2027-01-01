import { createSimpleIframe } from '../core/dom-utils.js';

/**
 * Builds Bandcamp embedded player iframe URL.
 * @param {Object} options
 * @returns {string}
 */
function buildBandcampEmbedUrl(options = {}) {
  const opts = typeof options === 'string' ? { track: options } : options || {};
  const rawUrl = typeof opts.url === 'string' ? opts.url : '';
  const albumFromUrl = rawUrl.match(/EmbeddedPlayer\/(?:.*\/)?album=(\d+)/i)?.[1];
  const trackFromUrl = rawUrl.match(/EmbeddedPlayer\/(?:.*\/)?track=(\d+)/i)?.[1];
  const albumId = opts.album || albumFromUrl;
  const trackId = opts.track || opts.id || trackFromUrl;
  const size = opts.bandcamp_size || (opts.bandcamp_artwork === 'none' ? 'small' : 'large');
  const bgcol = (opts.bandcamp_bgcol || '333333').replace(/^#/, '');
  const linkcol = (opts.color || '0f91ff').replace(/^#/, '');
  const artwork = opts.bandcamp_artwork || 'small';

  if (albumId) {
    return `https://bandcamp.com/EmbeddedPlayer/album=${albumId}/size=${size}/bgcol=${bgcol}/linkcol=${linkcol}/artwork=${artwork}/transparent=true/`;
  }
  if (trackId) {
    return `https://bandcamp.com/EmbeddedPlayer/track=${trackId}/size=${size}/bgcol=${bgcol}/linkcol=${linkcol}/artwork=${artwork}/transparent=true/`;
  }
  throw new Error('[sremote:bandcamp] Missing numeric album/track/id. Standard Bandcamp slug URLs require an EmbeddedPlayer URL or explicit ID.');
}

export const bandcamp = {
  name: 'bandcamp',
  async setup(options, { domKey }) {
    const iframe = await createSimpleIframe('bandcamp', options, domKey, {
      src: buildBandcampEmbedUrl(options),
      height: options.bandcamp_size === 'small' ? '42px' : '120px',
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
