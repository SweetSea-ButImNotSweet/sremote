/**
 * URL Pattern Resolver for SRemote Ready2Use
 * Automatically detects platform and extracts identifiers and playback options.
 */

function parseTimeParam(val) {
  if (!val) return undefined;
  if (/^\d+$/.test(val)) return Number.parseInt(val, 10);
  const m = String(val).match(/^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?$/);
  if (m && (m[1] || m[2] || m[3])) {
    const h = Number.parseInt(m[1] || '0', 10);
    const min = Number.parseInt(m[2] || '0', 10);
    const s = Number.parseInt(m[3] || '0', 10);
    return h * 3600 + min * 60 + s;
  }
  return undefined;
}

/**
 * Platform matchers table.
 * Each entry specifies a matcher regex and an options parser function.
 */
const URL_RESOLVER_RULES = [
  // 1. YouTube
  {
    provider: 'youtube',
    regex: /(?:youtube\.com\/(?:watch\?|embed\/|shorts\/|v\/)|youtu\.be\/)/i,
    parse: (url, u) => {
      let videoId = null;
      let startTime;
      if (url.includes('youtu.be/')) {
        const parts = u.pathname.split('/').filter(Boolean);
        videoId = parts[0] || null;
      } else if (u.searchParams.has('v')) {
        videoId = u.searchParams.get('v');
      } else {
        const m = u.pathname.match(/\/(?:embed|shorts|v)\/([a-zA-Z0-9_-]+)/);
        if (m) videoId = m[1];
      }
      const t = u.searchParams.get('t') || u.searchParams.get('start');
      if (t) startTime = parseTimeParam(t);
      const list = u.searchParams.get('list') || undefined;
      return { id: videoId, startTime, ...(list ? { playlist: list } : {}), url };
    },
  },

  // 2. Bilibili
  {
    provider: 'bilibili',
    regex: /(?:bilibili\.com\/(?:video\/|bangumi\/play\/)|b23\.tv\/)/i,
    parse: (url, u) => {
      let bvid = null;
      let aid = null;
      const bvMatch = url.match(/BV[a-zA-Z0-9]+/i);
      const avMatch = url.match(/\/video\/(?:av)?(\d+)/i) || url.match(/\bav(\d+)/i) || url.match(/[?&]aid=(\d+)/i);
      if (bvMatch) bvid = bvMatch[0];
      else if (avMatch) aid = avMatch[1];
      const p = u.searchParams.get('p');
      const t = u.searchParams.get('t') || u.searchParams.get('start');
      return {
        id: bvid || aid,
        bilibili_bvid: bvid,
        bilibili_aid: aid,
        url,
        bilibili_page: p ? Number(p) : undefined,
        startTime: t ? parseTimeParam(t) : undefined,
      };
    },
  },

  // 3. NicoNico
  {
    provider: 'niconico',
    regex: /(?:nicovideo\.jp\/watch\/|nico\.ms\/)/i,
    parse: (url, u) => {
      let watchId = null;
      const m = url.match(/(?:watch\/|nico\.ms\/)([a-z0-9]+)/i);
      if (m) watchId = m[1];
      const from = u.searchParams.get('from');
      return { id: watchId, url, startTime: from ? parseTimeParam(from) : undefined };
    },
  },

  // 4. SoundCloud (full URLs + VocaDB "<id> <path>" shorthand)
  { provider: 'soundcloud', regex: /(?:soundcloud\.com\/|^\d+\s+\S+)/i, parse: url => ({ url }) },

  // 5. Spotify
  {
    provider: 'spotify',
    regex: /(?:open\.spotify\.com\/(?:track|album|playlist|show|episode)\/|spotify:)/i,
    parse: (url, u) => {
      let uri = null;
      if (url.startsWith('spotify:')) {
        uri = url;
      } else {
        const m = u.pathname.match(/\/(track|album|playlist|show|episode)\/([a-zA-Z0-9]+)/);
        if (m) uri = `spotify:${m[1]}:${m[2]}`;
      }
      return { id: uri, url };
    },
  },

  // 6. Vimeo
  {
    provider: 'vimeo',
    regex: /vimeo\.com\/(?:video\/)?(\d+)/i,
    parse: (url, u) => {
      const m = url.match(/vimeo\.com\/(?:video\/)?(\d+)/i);
      const videoId = m ? m[1] : null;
      const t = u.searchParams.get('t');
      return { id: videoId, startTime: t ? parseTimeParam(t) : undefined, url };
    },
  },

  // 7. Dailymotion
  {
    provider: 'dailymotion',
    regex: /(?:dailymotion\.com\/(?:video|embed\/video)\/|dai\.ly\/)/i,
    parse: (url, u) => {
      let videoId = null;
      const m = url.match(/(?:video\/|embed\/video\/|dai\.ly\/)([a-zA-Z0-9]+)/);
      if (m) videoId = m[1];
      const start = u.searchParams.get('start');
      return { id: videoId, startTime: start ? parseTimeParam(start) : undefined, url };
    },
  },

  // 8. Twitch
  {
    provider: 'twitch',
    regex: /twitch\.tv\//i,
    parse: (url, u) => {
      let channel = null;
      let video = null;
      const vidMatch = u.pathname.match(/\/videos\/(\d+)/);
      if (vidMatch) {
        video = vidMatch[1];
      } else {
        const parts = u.pathname.split('/').filter(Boolean);
        if (parts.length > 0 && !['directory', 'p', 'downloads'].includes(parts[0])) {
          channel = parts[0];
        }
      }
      return { id: video, channel, isLive: Boolean(channel && !video), url };
    },
  },

  // 9. Mixcloud
  { provider: 'mixcloud', regex: /mixcloud\.com\//i, parse: url => ({ url }) },

  // 10. TikTok
  {
    provider: 'tiktok',
    regex: /(?:tiktok\.com\/@[\w.-]+\/video\/(\d+)|vm\.tiktok\.com\/)/i,
    parse: url => {
      const m = url.match(/video\/(\d+)/);
      const videoId = m ? m[1] : null;
      return { id: videoId, url };
    },
  },

  // 11. Facebook
  { provider: 'facebook', regex: /(?:facebook\.com\/(?:.*\/videos\/|watch\/\?v=)|fb\.watch\/)/i, parse: url => ({ url }) },

  // 12. Twitter / X
  {
    provider: 'twitter',
    regex: /(?:twitter\.com|x\.com)\/(?:#!\/)?(\w+)\/status\/(\d+)/i,
    parse: url => {
      const m = url.match(/status\/(\d+)/);
      return { id: m ? m[1] : null, url };
    },
  },

  // 13. Kick
  {
    provider: 'kick',
    regex: /kick\.com\//i,
    parse: (url, u) => {
      const parts = u.pathname.split('/').filter(Boolean);
      const channel = parts[0] || null;
      return { id: channel, channel, isLive: true, url };
    },
  },

  // 14. Streamable
  {
    provider: 'streamable',
    regex: /streamable\.com\/([a-zA-Z0-9]+)/i,
    parse: url => {
      const m = url.match(/streamable\.com\/([a-zA-Z0-9]+)/i);
      return { id: m ? m[1] : null, url };
    },
  },

  // 15. Rumble
  { provider: 'rumble', regex: /rumble\.com\//i, parse: url => ({ url }) },

  // 16. Odysee
  { provider: 'odysee', regex: /odysee\.com\//i, parse: url => ({ url }) },

  // 17. Bandcamp
  {
    provider: 'bandcamp',
    regex: /bandcamp\.com\//i,
    parse: url => {
      const albumMatch = url.match(/EmbeddedPlayer\/(?:.*\/)?album=(\d+)/i);
      const trackMatch = url.match(/EmbeddedPlayer\/(?:.*\/)?track=(\d+)/i);
      return { ...(albumMatch ? { album: albumMatch[1] } : {}), ...(trackMatch ? { track: trackMatch[1] } : {}), url };
    },
  },

  // 18. Instagram
  {
    provider: 'instagram',
    regex: /instagram\.com\/(?:p|reel|tv)\/([a-zA-Z0-9_-]+)/i,
    parse: (url, u) => {
      const m = u.pathname.match(/\/(?:p|reel|tv)\/([a-zA-Z0-9_-]+)/);
      return { id: m ? m[1] : null, url };
    },
  },

  // 19. Threads
  {
    provider: 'threads',
    regex: /threads\.net\/@[\w.-]+\/post\/([a-zA-Z0-9_-]+)/i,
    parse: (url, u) => {
      const m = u.pathname.match(/\/post\/([a-zA-Z0-9_-]+)/);
      return { id: m ? m[1] : null, url };
    },
  },

  // 20. Apple Music
  { provider: 'applemusic', regex: /music\.apple\.com\//i, parse: url => ({ url }) },

  // 21. PeerTube
  {
    provider: 'peertube',
    regex: /\/(?:w|videos\/watch)\/([a-zA-Z0-9-]+)/i,
    parse: url => {
      const m = url.match(/\/(?:w|videos\/watch)\/([a-zA-Z0-9-]+)/);
      return { id: m ? m[1] : null, url };
    },
  },

  // 22. Mux
  {
    provider: 'mux',
    regex: /player\.mux\.com\/([a-zA-Z0-9_-]+)/i,
    parse: (url, u) => {
      const m = u.pathname.match(/\/([a-zA-Z0-9_-]+)/);
      const t = u.searchParams.get('start-time') || u.searchParams.get('t');
      return { id: m ? m[1] : null, url, startTime: t ? parseTimeParam(t) : undefined };
    },
  },

  // 23. Gumlet
  {
    provider: 'gumlet',
    regex: /(?:play\.)?gumlet\.io\/(?:embed|watch)\/([a-zA-Z0-9_-]+)/i,
    parse: (url, u) => {
      const m = u.pathname.match(/\/(?:embed|watch)\/([a-zA-Z0-9_-]+)/);
      const t = u.searchParams.get('t');
      return { id: m ? m[1] : null, url, startTime: t ? parseTimeParam(t) : undefined };
    },
  },

  // 24. Bunny Stream
  {
    provider: 'bunnystream',
    regex: /(?:player|iframe)\.mediadelivery\.net\/(?:embed|play)\/([a-zA-Z0-9_-]+)\/([a-zA-Z0-9-]+)/i,
    parse: (url, u) => {
      const m = u.pathname.match(/\/(?:embed|play)\/([a-zA-Z0-9_-]+)\/([a-zA-Z0-9-]+)/);
      const t = u.searchParams.get('t');
      return { bunnystream_libraryId: m ? m[1] : null, id: m ? m[2] : null, url, startTime: t ? parseTimeParam(t) : undefined };
    },
  },

  // 25. Loom
  {
    provider: 'loom',
    regex: /loom\.com\/(?:share|embed)\/([a-zA-Z0-9_-]+)/i,
    parse: (url, u) => {
      const m = u.pathname.match(/\/(?:share|embed)\/([a-zA-Z0-9_-]+)/);
      const t = u.searchParams.get('t');
      return { id: m ? m[1] : null, url, startTime: t ? parseTimeParam(t) : undefined };
    },
  },

  // 26. Wistia (experimental)
  {
    provider: 'wistia',
    regex: /wistia\.(?:com|net)\/(?:medias|embed\/iframe)\/([a-zA-Z0-9]+)/i,
    parse: url => {
      const m = url.match(/wistia\.(?:com|net)\/(?:medias|embed\/iframe)\/([a-zA-Z0-9]+)/i);
      return { id: m ? m[1] : null, url };
    },
  },

  // 27. Vidyard (experimental)
  {
    provider: 'vidyard',
    regex: /vidyard\.com\/(?:watch|embed)\/([a-zA-Z0-9_-]+)/i,
    parse: url => {
      const m = url.match(/vidyard\.com\/(?:watch|embed)\/([a-zA-Z0-9_-]+)/i);
      return { id: m ? m[1] : null, url };
    },
  },

  // 28. api.video (experimental)
  {
    provider: 'apivideo',
    regex: /embed\.api\.video\/(vod|live)\/([a-zA-Z0-9_-]+)/i,
    parse: url => {
      const m = url.match(/embed\.api\.video\/(vod|live)\/([a-zA-Z0-9_-]+)/i);
      return { id: m ? m[2] : null, isLive: m ? m[1] === 'live' : false, url };
    },
  },

  // 29. SproutVideo (experimental)
  {
    provider: 'sproutvideo',
    regex: /videos\.sproutvideo\.com\/embed\/([a-zA-Z0-9_-]+)\/([a-zA-Z0-9_-]+)/i,
    parse: url => {
      const m = url.match(/videos\.sproutvideo\.com\/embed\/([a-zA-Z0-9_-]+)\/([a-zA-Z0-9_-]+)/i);
      return { id: m ? m[1] : null, sproutvideo_securityToken: m ? m[2] : null, url };
    },
  },

  // 30. VdoCipher (experimental)
  {
    provider: 'vdocipher',
    regex: /player\.vdocipher\.com\/v2\//i,
    parse: (url, u) => ({ vdocipher_otp: u.searchParams.get('otp') || null, vdocipher_playbackInfo: u.searchParams.get('playbackInfo') || null, url }),
  },

  // 31. Kinescope (experimental)
  {
    provider: 'kinescope',
    regex: /kinescope\.io\/(?:embed\/)?([a-zA-Z0-9_-]+)/i,
    parse: url => {
      const m = url.match(/kinescope\.io\/(?:embed\/)?([a-zA-Z0-9_-]+)/i);
      return { id: m ? m[1] : null, url };
    },
  },
];

/**
 * Resolves a given media URL into matching provider and extracted options.
 * @param {string} url - Target URL to resolve
 * @param {Object} [extraOptions={}] - Supplementary options to merge
 * @returns {{ providerName: string, options: Record<string, any> } | null}
 */
export function resolveProviderFromUrl(url, extraOptions = {}) {
  if (!url || typeof url !== 'string') return null;

  const trimmed = url.trim();
  let parsedUrl = null;
  try {
    parsedUrl = new URL(trimmed.startsWith('//') ? `https:${trimmed}` : trimmed);
  } catch {
    // If not a full URL, try parsing as https
    try {
      parsedUrl = new URL(`https://${trimmed}`);
    } catch {
      // Allow non-URL provider shorthands (e.g. VocaDB SoundCloud "<id> <path>")
      if (!/^\d+\s+\S+/.test(trimmed)) {
        return null;
      }
    }
  }

  for (const rule of URL_RESOLVER_RULES) {
    if (rule.regex.test(trimmed)) {
      const extracted = rule.parse(trimmed, parsedUrl);
      return { providerName: rule.provider, options: { ...extracted, ...extraOptions } };
    }
  }

  return null;
}

/**
 * Checks whether a given media URL is supported by Ready2Use.
 * @param {string} url
 * @returns {boolean}
 */
export function isSupportedMediaUrl(url) {
  return Boolean(resolveProviderFromUrl(url));
}

/**
 * Resolves `{ providerName, options }` from a URL string, options object, or fallback provider name.
 *
 * @param {string|Object} input
 * @param {Object} [options={}]
 * @param {string|null} [defaultProviderName=null]
 * @returns {{ providerName: string|null, options: Object }}
 */
export function resolveProviderTarget(input, options = {}, defaultProviderName = null) {
  if (typeof input === 'string') {
    const resolved = resolveProviderFromUrl(input, options);
    if (!resolved) {
      throw new Error(`[SRemote:Ready2Use] Could not resolve provider from URL: '${input}'`);
    }
    return resolved;
  }

  if (input && typeof input === 'object') {
    if (input.url) {
      const resolved = resolveProviderFromUrl(input.url, { ...input, ...options });
      if (resolved) return resolved;
    }
    return { providerName: input.provider || input.name || defaultProviderName, options: { ...input, ...options } };
  }

  return { providerName: defaultProviderName, options: { ...options } };
}
