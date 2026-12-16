import { createSimpleIframe } from '../core/dom-utils.js';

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

export const streamable = {
  name: 'streamable',
  async setup(options, { instanceId }) {
    const shortcode = options.shortcode || options.code || options.url || options.videoId;
    const iframe = await createSimpleIframe('streamable', options, instanceId, {
      src: buildStreamableEmbedUrl(shortcode),
      allow: 'autoplay; fullscreen; encrypted-media',
    });
    return {
      element: iframe,
      iframe,
      adapter: {
        load(source) {
          iframe.src = buildStreamableEmbedUrl(source);
        },
      },
    };
  },
};
