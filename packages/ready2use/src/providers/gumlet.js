import { applyElementAttributes, createTempNode } from '../core/dom-utils.js';
import { createPlayerJsAdapter } from '../core/playerjs-adapter.js';

function buildGumletEmbedUrl(options) {
  const input = options.assetId || options.videoId || options.url;
  if (!input) {
    throw new Error('[sremote:gumlet] Missing required source option (assetId, videoId, or url).');
  }
  const str = String(input).trim();
  if (/^https?:\/\//i.test(str)) {
    const u = new URL(str);
    if (u.hostname.includes('play.gumlet.io') && u.pathname.includes('/embed/')) {
      return u.toString();
    }
    const match = u.pathname.match(/\/(?:embed|watch)\/([a-zA-Z0-9_-]+)/);
    if (match) return `https://play.gumlet.io/embed/${match[1]}`;
    return u.toString();
  }
  const url = new URL(`https://play.gumlet.io/embed/${encodeURIComponent(str)}`);
  if (options.autoplay) url.searchParams.set('autoplay', 'true');
  if (options.muted) url.searchParams.set('muted', 'true');
  if (options.loop) url.searchParams.set('loop', 'true');
  if (options.startTime != null) url.searchParams.set('t', String(options.startTime));
  return url.toString();
}

/**
 * @experimental Unverified B2B provider — written based on official Gumlet documentation as-is.
 */
export const gumlet = {
  name: 'gumlet',
  experimental: true,
  async setup(options, { instanceId }) {
    const width = options.width || '100%';
    const height = options.height || '100%';
    const { hiddenWrapper, tempNode, cleanup } = createTempNode(instanceId, width, height);

    const iframe = document.createElement('iframe');
    iframe.id = `sremote-gumlet-${instanceId}`;
    iframe.allow = 'accelerometer; gyroscope; autoplay; encrypted-media; picture-in-picture; fullscreen';
    iframe.allowFullscreen = true;
    iframe.referrerPolicy = 'origin';
    iframe.src = buildGumletEmbedUrl(options);

    const {
      adapter,
      ready,
      destroy: destroyAdapter,
    } = createPlayerJsAdapter(iframe, {
      providerName: 'gumlet',
      originCheck: origin => !origin || /^https:\/\/(?:play\.)?gumlet\.io$/i.test(origin),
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
        const nextOpts = typeof source === 'string' ? { assetId: source } : { ...options, ...source };
        iframe.src = buildGumletEmbedUrl(nextOpts);
      },
      destroy,
    };
  },
};
