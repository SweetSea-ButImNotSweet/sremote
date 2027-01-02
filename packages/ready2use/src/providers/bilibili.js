import { applyElementAttributes, waitForIframeLoad } from '../core/dom-utils.js';

function buildBilibiliUrl(options = {}) {
  const opts = typeof options === 'string' ? { id: options } : options || {};
  const params = new URLSearchParams();

  let rawId = opts.bilibili_bvid || opts.bilibili_aid || opts.id;
  if (rawId && typeof rawId === 'object') {
    rawId = rawId.bilibili_bvid || rawId.bilibili_aid || rawId.id || null;
  }

  const rawUrl = opts.url || (typeof rawId === 'string' && rawId.includes('bilibili.com') ? rawId : null);

  let bvid = null;
  let aid = null;

  if (rawUrl) {
    const bvMatch = String(rawUrl).match(/BV[a-zA-Z0-9]+/i);
    const avMatch = String(rawUrl).match(/\/video\/(?:av)?(\d+)/i) || String(rawUrl).match(/\bav(\d+)/i) || String(rawUrl).match(/[?&]aid=(\d+)/i);
    if (bvMatch) {
      bvid = bvMatch[0];
    } else if (avMatch) {
      aid = avMatch[1];
    }
  }

  if (!bvid && !aid && rawId) {
    const idStr = String(rawId).trim();
    if (idStr !== '[object Object]') {
      if (/^BV/i.test(idStr)) {
        bvid = idStr;
      } else {
        aid = idStr.replace(/^av/i, '');
      }
    }
  }

  if (bvid) {
    params.set('bvid', bvid);
  } else if (aid) {
    params.set('aid', String(aid).replace(/^av/i, ''));
  } else {
    throw new Error('[sremote:bilibili] Missing required source option (bilibili_bvid, bilibili_aid, id, or url).');
  }

  if (opts.bilibili_cid) params.set('cid', opts.bilibili_cid);
  if (opts.bilibili_page) params.set('page', opts.bilibili_page);
  if (opts.startTime) params.set('t', opts.startTime);

  const autoPlay = opts.autoplay ?? false;
  params.set('autoplay', autoPlay ? '1' : '0');

  if (opts.bilibili_danmaku !== undefined) {
    params.set('danmaku', opts.bilibili_danmaku ? '1' : '0');
  }
  if (opts.bilibili_highQuality !== undefined) {
    params.set('high_quality', opts.bilibili_highQuality ? '1' : '0');
  }

  return `https://player.bilibili.com/player.html?${params.toString()}`;
}

export const bilibili = {
  name: 'bilibili',
  async setup(options, { domKey }) {
    const width = options.width || '100%';
    const height = options.height || '100%';

    const iframe = document.createElement('iframe');
    iframe.id = `sremote-bilibili-${domKey}`;
    iframe.allow = 'autoplay; encrypted-media; fullscreen';
    iframe.allowFullscreen = true;
    iframe.style.border = 'none';
    if (options.bilibili_sandbox) {
      iframe.setAttribute('sandbox', options.bilibili_sandbox);
    }
    iframe.src = buildBilibiliUrl(options);

    applyElementAttributes(iframe, width, height, domKey);
    await waitForIframeLoad(iframe, options.timeout || 4000);

    return { player: { iframe, options }, element: iframe, adapter: null };
  },
};
