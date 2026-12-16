import { createSimpleIframe } from '../core/dom-utils.js';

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

export const rumble = {
  name: 'rumble',
  async setup(options, { instanceId }) {
    const video = options.video || options.videoId || options.url;
    const iframe = await createSimpleIframe('rumble', options, instanceId, {
      src: buildRumbleEmbedUrl(video),
      height: '400px',
    });
    return {
      element: iframe,
      iframe,
      adapter: {
        load(source) {
          iframe.src = buildRumbleEmbedUrl(source);
        },
      },
    };
  },
};
