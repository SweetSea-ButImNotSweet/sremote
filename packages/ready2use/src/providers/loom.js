import { applyElementAttributes, createTempNode } from '../core/dom-utils.js';
import { createPlayerJsAdapter } from '../core/playerjs-adapter.js';

/**
 * Loom embed provider.
 *
 * NOTE: Loom's iframe empirically responds to `context: 'player.js'` postMessage
 * commands, though this is not formally documented as a public Player.js SDK.
 * Live verification is recommended whenever Loom updates its embed player.
 */
function buildLoomEmbedUrl(options) {
  const input = options.videoId || options.id || options.url;
  if (!input) {
    throw new Error('[sremote:loom] Missing required source option (videoId, id, or url).');
  }
  const str = String(input).trim();
  if (/^https?:\/\//i.test(str)) {
    const u = new URL(str);
    if (u.hostname.includes('loom.com')) {
      u.pathname = u.pathname.replace(/^\/share\//, '/embed/');
      return u.toString();
    }
    return u.toString();
  }
  const url = new URL(`https://www.loom.com/embed/${encodeURIComponent(str)}`);
  if (options.autoplay) url.searchParams.set('autoplay', '1');
  if (options.muted) url.searchParams.set('muted', '1');
  if (options.startTime != null) url.searchParams.set('t', String(options.startTime));
  return url.toString();
}

/**
 * @experimental Unverified B2B provider — written from empirical Player.js behavior.
 */
export const loom = {
  name: 'loom',
  experimental: true,
  async setup(options, { instanceId }) {
    const width = options.width || '100%';
    const height = options.height || '100%';
    const { hiddenWrapper, tempNode, cleanup } = createTempNode(instanceId, width, height);

    const iframe = document.createElement('iframe');
    iframe.id = `sremote-loom-${instanceId}`;
    iframe.allow = 'autoplay; fullscreen; encrypted-media; picture-in-picture';
    iframe.allowFullscreen = true;
    iframe.src = buildLoomEmbedUrl(options);

    const {
      adapter,
      ready,
      destroy: destroyAdapter,
    } = createPlayerJsAdapter(iframe, {
      providerName: 'loom',
      originCheck: origin => !origin || /^https:\/\/(?:www\.)?loom\.com$/i.test(origin),
      readyTimeout: options.timeout || 3500,
    });

    tempNode.appendChild(iframe);
    await ready;

    if (iframe.parentNode === hiddenWrapper) {
      hiddenWrapper.removeChild(iframe);
    }
    cleanup();
    applyElementAttributes(iframe, width, height, instanceId);

    const destroy = () => {
      try {
        destroyAdapter();
        cleanup();
      } catch {}
    };

    return {
      element: iframe,
      adapter,
      load(source) {
        const nextOpts = typeof source === 'string' ? { videoId: source } : { ...options, ...source };
        iframe.src = buildLoomEmbedUrl(nextOpts);
      },
      destroy,
    };
  },
};
