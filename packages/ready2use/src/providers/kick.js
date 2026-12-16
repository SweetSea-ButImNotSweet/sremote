import { createSimpleIframe } from '../core/dom-utils.js';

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

export const kick = {
  name: 'kick',
  async setup(options, { instanceId }) {
    const channel = options.channel || options.user || options.username || options.url;
    const iframe = await createSimpleIframe('kick', options, instanceId, {
      src: buildKickEmbedUrl(channel),
      allow: 'autoplay; fullscreen; encrypted-media',
    });
    return {
      element: iframe,
      iframe,
      adapter: {
        load(source) {
          iframe.src = buildKickEmbedUrl(source);
        },
      },
    };
  },
};
