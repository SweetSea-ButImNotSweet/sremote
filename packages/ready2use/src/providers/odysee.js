import { createSimpleIframe } from '../core/dom-utils.js';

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

export const odysee = {
  name: 'odysee',
  async setup(options, { instanceId }) {
    const video = options.video || options.url || options.claim;
    const iframe = await createSimpleIframe('odysee', options, instanceId, {
      src: buildOdyseeEmbedUrl(video),
    });
    return {
      element: iframe,
      iframe,
      adapter: {
        load(source) {
          iframe.src = buildOdyseeEmbedUrl(source);
        },
      },
    };
  },
};
