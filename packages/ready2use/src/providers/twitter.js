import { applyElementAttributes, createTempNode } from '../core/dom-utils.js';
import { extractPrefixedOptions } from '../core/options-utils.js';
import { loadTwitterSdk } from '../core/sdk-loader.js';

function extractTweetId(input) {
  if (!input) {
    throw new Error('[sremote:twitter] Missing required source option (id or url).');
  }
  const str = String(input).trim();
  const match = str.match(/status(?:es)?\/(\d+)/i) || str.match(/^(\d+)$/);
  return match ? match[1] : str;
}

export const twitter = {
  name: 'twitter',
  async setup(options, { domKey }) {
    const twttr = await loadTwitterSdk();
    const width = options.width || '100%';
    const height = options.height || 'auto';
    const tweetId = extractTweetId(options.id || options.url);

    const { hiddenWrapper, tempNode, cleanup } = createTempNode(domKey, width, height);

    const tweetContainer = document.createElement('div');
    tweetContainer.id = `sremote-twitter-${domKey}`;
    tempNode.appendChild(tweetContainer);

    const tweetOptions = {
      theme: options.theme || 'dark',
      align: options.twitter_align || 'center',
      conversation: options.twitter_conversation || 'none',
      cards: options.twitter_cards || 'visible',
      ...extractPrefixedOptions(options, 'twitter_', ['align', 'conversation', 'cards']),
    };

    return new Promise(resolve => {
      let resolved = false;
      let timer = null;

      const finishInit = (renderedElement = null) => {
        if (resolved) return;
        resolved = true;
        if (timer) clearTimeout(timer);

        const iframe = tempNode.querySelector('iframe');
        const element = renderedElement || iframe || tempNode;

        if (element?.parentNode === hiddenWrapper) {
          hiddenWrapper.removeChild(element);
        }
        cleanup();

        applyElementAttributes(element, width, height, domKey);

        resolve({ player: { tweetId, element, iframe }, element, iframe: iframe || (element?.tagName === 'IFRAME' ? element : null), adapter: null, destroy: () => cleanup() });
      };

      if (twttr?.widgets?.createTweet) {
        twttr.widgets
          .createTweet(tweetId, tweetContainer, tweetOptions)
          .then(el => finishInit(el))
          .catch(() => finishInit(null));
      } else {
        finishInit(null);
      }

      timer = setTimeout(() => finishInit(null), options.timeout || 4000);
    });
  },
};
