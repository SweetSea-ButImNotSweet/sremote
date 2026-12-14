import { BaseProvider, defineProvider } from '../core/base-provider.js';
import { applyElementAttributes, createTempNode, pollForElement } from '../core/dom-utils.js';
import { loadInstagramSdk } from '../utils/sdk-loader.js';

/**
 * Normalizes Instagram URL (post, reel, tv).
 * @param {string} input
 * @returns {string}
 */
function normalizeInstagramUrl(input) {
  if (!input) {
    throw new Error('[sremote:instagram] Missing required source option (postUrl, url, id, or videoId).');
  }
  const str = String(input).trim();
  if (str.startsWith('http://') || str.startsWith('https://')) {
    return str;
  }
  // If shortcode provided
  return `https://www.instagram.com/p/${str}/`;
}

/**
 * Provider for Instagram Post / Reel Embed.
 * Note: Instagram Embed does not offer a two-way JavaScript media playback controller API.
 * The adapter provides lifecycle helpers and container state.
 */
export class InstagramProvider extends BaseProvider {
  constructor() {
    super('instagram');
  }

  async loadSdk() {
    return loadInstagramSdk();
  }

  async initPlayer(options, instanceId) {
    const instgrm = await this.loadSdk();
    const width = options.width || '540px';
    const height = options.height || 'auto';
    const postUrl = normalizeInstagramUrl(options.postUrl || options.url || options.id || options.videoId);

    const { hiddenWrapper, tempNode, cleanup } = createTempNode(instanceId, width, height);

    const blockquote = document.createElement('blockquote');
    blockquote.className = 'instagram-media';
    blockquote.setAttribute('data-instgrm-permalink', postUrl);
    blockquote.setAttribute('data-instgrm-version', '14');
    blockquote.style.background = '#FFF';
    blockquote.style.border = '0';
    blockquote.style.borderRadius = '3px';
    blockquote.style.boxShadow = '0 0 1px 0 rgba(0,0,0,0.5),0 1px 10px 0 rgba(0,0,0,0.15)';
    blockquote.style.margin = '1px';
    blockquote.style.maxWidth = typeof width === 'number' ? `${width}px` : width;
    blockquote.style.minWidth = '326px';
    blockquote.style.padding = '0';
    blockquote.style.width = 'calc(100% - 2px)';

    if (options.captioned) {
      blockquote.setAttribute('data-instgrm-captioned', '');
    }

    const anchor = document.createElement('a');
    anchor.href = postUrl;
    anchor.target = '_blank';
    anchor.rel = 'noopener noreferrer';
    anchor.textContent = 'View this post on Instagram';
    blockquote.appendChild(anchor);

    tempNode.appendChild(blockquote);

    if (instgrm?.Embeds && typeof instgrm.Embeds.process === 'function') {
      try {
        instgrm.Embeds.process(tempNode);
      } catch {}
    }

    const iframe = await pollForElement(tempNode, 'iframe', options.timeout || 4000);
    const element = tempNode;

    if (element?.parentNode === hiddenWrapper) {
      hiddenWrapper.removeChild(element);
    }
    cleanup();

    applyElementAttributes(element, width, height, instanceId);

    return {
      player: { postUrl, element, iframe },
      element,
      iframe: iframe || (element?.tagName === 'IFRAME' ? element : null),
      destroy: () => {
        cleanup();
      },
    };
  }

  createAdapter(_playerInfo, _context) {
    // Instagram embeds do not support direct 2-way playback controller API.
    // Returning null prevents SRemote from registering a non-functional media adapter.
    return null;
  }
}

export const { provider: instagramProvider, facade: instagram } = defineProvider(InstagramProvider);
