import { applyElementAttributes, createTempNode } from '../core/dom-utils.js';
import { createPlayerJsAdapter } from '../core/playerjs-adapter.js';

function buildBunnyStreamEmbedUrl(options) {
  const rawUrl = options.url || options.embedUrl;
  if (rawUrl && /^https?:\/\//i.test(String(rawUrl).trim())) {
    const u = new URL(String(rawUrl).trim());
    if (u.hostname.includes('mediadelivery.net')) {
      u.pathname = u.pathname.replace(/^\/play\//, '/embed/');
      return u.toString();
    }
    return u.toString();
  }

  const libraryId = options.libraryId;
  const videoId = options.videoId || options.guid;
  if (!libraryId || !videoId) {
    throw new Error('[sremote:bunnystream] Missing required source option (url, or libraryId + videoId).');
  }

  const url = new URL(`https://player.mediadelivery.net/embed/${encodeURIComponent(libraryId)}/${encodeURIComponent(videoId)}`);
  if (options.autoplay) url.searchParams.set('autoplay', 'true');
  if (options.muted) url.searchParams.set('muted', 'true');
  if (options.loop) url.searchParams.set('loop', 'true');
  if (options.startTime != null) url.searchParams.set('t', String(options.startTime));
  return url.toString();
}

/**
 * @experimental Unverified B2B provider — written based on official Bunny Stream documentation as-is.
 */
export const bunnystream = {
  name: 'bunnystream',
  experimental: true,
  async setup(options, { instanceId }) {
    const width = options.width || '100%';
    const height = options.height || '100%';
    const { hiddenWrapper, tempNode, cleanup } = createTempNode(instanceId, width, height);

    const iframe = document.createElement('iframe');
    iframe.id = `sremote-bunnystream-${instanceId}`;
    iframe.allow = 'accelerometer; gyroscope; autoplay; encrypted-media; picture-in-picture; fullscreen';
    iframe.allowFullscreen = true;
    iframe.src = buildBunnyStreamEmbedUrl(options);

    const {
      adapter,
      ready,
      destroy: destroyAdapter,
    } = createPlayerJsAdapter(iframe, {
      providerName: 'bunnystream',
      originCheck: origin => !origin || /^https:\/\/(?:player|iframe)\.mediadelivery\.net$/i.test(origin),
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
        const nextOpts = typeof source === 'string' ? { url: source } : { ...options, ...source };
        iframe.src = buildBunnyStreamEmbedUrl(nextOpts);
      },
      destroy,
    };
  },
};
