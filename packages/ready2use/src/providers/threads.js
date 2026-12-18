import { applyElementAttributes, createTempNode, pollForElement } from '../core/dom-utils.js';
import { loadThreadsSdk } from '../utils/sdk-loader.js';

function normalizeThreadsUrl(input, options = {}) {
  if (!input) {
    throw new Error('[sremote:threads] Missing required source option (postUrl, url, id, or videoId).');
  }
  const str = String(input).trim();
  if (str.startsWith('http://') || str.startsWith('https://')) {
    return str;
  }
  if (str.includes('/post/')) {
    return `https://www.threads.net/${str.replace(/^\//, '')}`;
  }
  if (options.username) {
    const user = String(options.username).replace(/^@/, '');
    return `https://www.threads.net/@${user}/post/${str}`;
  }
  return `https://www.threads.net/post/${str}`;
}

export const threads = {
  name: 'threads',
  async setup(options, { instanceId }) {
    await loadThreadsSdk();
    const width = options.width || '540px';
    const height = options.height || 'auto';
    const postUrl = normalizeThreadsUrl(options.postUrl || options.url || options.id || options.videoId, options);

    const { hiddenWrapper, tempNode, cleanup } = createTempNode(instanceId, width, height);

    const blockquote = document.createElement('blockquote');
    blockquote.className = 'text-post-media';
    blockquote.setAttribute('data-text-post-permalink', postUrl);
    blockquote.setAttribute('data-text-post-version', '0');
    blockquote.style.background = '#FFF';
    blockquote.style.border = '0';
    blockquote.style.borderRadius = '8px';
    blockquote.style.boxShadow = '0 0 1px 0 rgba(0,0,0,0.5),0 1px 10px 0 rgba(0,0,0,0.15)';
    blockquote.style.margin = '1px';
    blockquote.style.maxWidth = typeof width === 'number' ? `${width}px` : width;
    blockquote.style.minWidth = '326px';
    blockquote.style.padding = '0';
    blockquote.style.width = 'calc(100% - 2px)';

    const anchor = document.createElement('a');
    anchor.href = postUrl;
    anchor.target = '_blank';
    anchor.rel = 'noopener noreferrer';
    anchor.textContent = 'Post on Threads';
    blockquote.appendChild(anchor);

    tempNode.appendChild(blockquote);

    if (typeof window !== 'undefined') {
      try {
        window.threads?.Embeds?.process?.(tempNode);
        window.instgrm?.Embeds?.process?.(tempNode);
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
      adapter: null,
      destroy: () => cleanup(),
    };
  },
};
