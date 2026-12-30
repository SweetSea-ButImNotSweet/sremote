import { applyElementAttributes, createTempNode } from '../core/dom-utils.js';
import { createPlayerJsAdapter } from '../core/playerjs-adapter.js';

function buildMuxEmbedUrl(options) {
  const input = options.playbackId || options.videoId || options.url;
  if (!input) {
    throw new Error('[sremote:mux] Missing required source option (playbackId, videoId, or url).');
  }
  const str = String(input).trim();
  if (/^https?:\/\//i.test(str)) {
    const u = new URL(str);
    if (u.hostname.includes('player.mux.com')) return u.toString();
    const id = u.pathname.split('/').filter(Boolean).pop();
    if (id) return `https://player.mux.com/${encodeURIComponent(id)}`;
    return u.toString();
  }
  const url = new URL(`https://player.mux.com/${encodeURIComponent(str)}`);
  if (options.autoplay) url.searchParams.set('autoplay', 'any');
  if (options.muted) url.searchParams.set('muted', 'true');
  if (options.loop) url.searchParams.set('loop', 'true');
  if (options.startTime != null) url.searchParams.set('start-time', String(options.startTime));
  return url.toString();
}

/**
 * @experimental Unverified B2B provider — written based on official Mux documentation as-is.
 */
export const mux = {
  name: 'mux',
  experimental: true,
  async setup(options, { instanceId }) {
    const width = options.width || '100%';
    const height = options.height || '100%';
    const { hiddenWrapper, tempNode, cleanup } = createTempNode(instanceId, width, height);

    const iframe = document.createElement('iframe');
    iframe.id = `sremote-mux-${instanceId}`;
    iframe.allow = 'accelerometer; gyroscope; autoplay; encrypted-media; picture-in-picture; fullscreen';
    iframe.allowFullscreen = true;
    iframe.src = buildMuxEmbedUrl(options);

    const {
      adapter,
      ready,
      destroy: destroyAdapter,
    } = createPlayerJsAdapter(iframe, {
      providerName: 'mux',
      originCheck: origin => !origin || /^https:\/\/player\.mux\.com$/i.test(origin),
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
        const nextOpts = typeof source === 'string' ? { playbackId: source } : { ...options, ...source };
        iframe.src = buildMuxEmbedUrl(nextOpts);
      },
      destroy,
    };
  },
};
