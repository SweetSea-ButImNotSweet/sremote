/**
 * Dynamic script loader with singleton promise caching
 */
const loadedScripts = new Map();

function loadScript(src, timeoutMs = 10000) {
  if (typeof window === 'undefined') return Promise.reject(new Error('Window is not available'));
  if (loadedScripts.has(src)) return loadedScripts.get(src);

  const promise = new Promise((resolve, reject) => {
    let settled = false;
    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      loadedScripts.delete(src);
      reject(new Error(`[SRemote:SDKLoader] Script load timed out after ${timeoutMs}ms: ${src}`));
    }, timeoutMs);

    const finish = fn => val => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      fn(val);
    };

    const existing = document.querySelector(`script[src="${src}"]`);
    if (existing) {
      if (existing.getAttribute('data-loaded') === 'true' || existing.readyState === 'complete') {
        finish(resolve)();
        return;
      }
      existing.addEventListener('load', finish(resolve), { once: true });
      existing.addEventListener(
        'error',
        finish(e => {
          loadedScripts.delete(src);
          reject(e);
        }),
        { once: true },
      );
      return;
    }

    const script = document.createElement('script');
    script.src = src;
    script.async = true;
    script.onload = () => {
      script.setAttribute('data-loaded', 'true');
      finish(resolve)();
    };
    script.onerror = err => {
      loadedScripts.delete(src);
      finish(reject)(err);
    };
    document.head.appendChild(script);
  });

  loadedScripts.set(src, promise);
  return promise;
}

let ytSdkPromise = null;
/**
 * Loads the YouTube IFrame Player API and resolves when window.YT and window.YT.Player are ready.
 * @returns {Promise<typeof window.YT>}
 */
export function loadYouTubeIframeApi() {
  if (typeof window === 'undefined') return Promise.reject(new Error('Window is not available'));
  if (window.YT?.Player) {
    return Promise.resolve(window.YT);
  }

  if (ytSdkPromise) return ytSdkPromise;

  ytSdkPromise = new Promise((resolve, reject) => {
    const prevOnYouTubeIframeAPIReady = window.onYouTubeIframeAPIReady;

    window.onYouTubeIframeAPIReady = () => {
      if (typeof prevOnYouTubeIframeAPIReady === 'function') {
        try {
          prevOnYouTubeIframeAPIReady();
        } catch {}
      }
      resolve(window.YT);
    };

    loadScript('https://www.youtube.com/iframe_api').catch(err => {
      ytSdkPromise = null;
      reject(err);
    });
  });

  return ytSdkPromise;
}

let vimeoSdkPromise = null;
/**
 * Loads the Vimeo Player SDK and resolves when window.Vimeo is ready.
 * @returns {Promise<typeof window.Vimeo>}
 */
export function loadVimeoSdk() {
  if (typeof window === 'undefined') return Promise.reject(new Error('Window is not available'));
  if (window.Vimeo?.Player) {
    return Promise.resolve(window.Vimeo);
  }

  if (vimeoSdkPromise) return vimeoSdkPromise;

  vimeoSdkPromise = loadScript('https://player.vimeo.com/api/player.js')
    .then(() => window.Vimeo)
    .catch(err => {
      vimeoSdkPromise = null;
      throw err;
    });

  return vimeoSdkPromise;
}

let scSdkPromise = null;
/**
 * Loads the SoundCloud Widget API and resolves when window.SC is ready.
 * @returns {Promise<typeof window.SC>}
 */
export function loadSoundCloudSdk() {
  if (typeof window === 'undefined') return Promise.reject(new Error('Window is not available'));
  if (window.SC?.Widget) {
    return Promise.resolve(window.SC);
  }

  if (scSdkPromise) return scSdkPromise;

  scSdkPromise = loadScript('https://w.soundcloud.com/player/api.js')
    .then(() => window.SC)
    .catch(err => {
      scSdkPromise = null;
      throw err;
    });

  return scSdkPromise;
}

let dailymotionSdkPromise = null;
/**
 * Loads the Dailymotion Player SDK and resolves when window.dailymotion is ready.
 * @returns {Promise<typeof window.dailymotion>}
 */
export function loadDailymotionSdk() {
  if (typeof window === 'undefined') return Promise.reject(new Error('Window is not available'));
  if (window.dailymotion?.createPlayer) {
    return Promise.resolve(window.dailymotion);
  }

  if (dailymotionSdkPromise) return dailymotionSdkPromise;

  dailymotionSdkPromise = loadScript('https://geo.dailymotion.com/libs/player.js')
    .then(() => window.dailymotion)
    .catch(err => {
      dailymotionSdkPromise = null;
      throw err;
    });

  return dailymotionSdkPromise;
}

let twitchSdkPromise = null;
/**
 * Loads the Twitch Interactive Player SDK and resolves when window.Twitch is ready.
 * @returns {Promise<typeof window.Twitch>}
 */
export function loadTwitchSdk() {
  if (typeof window === 'undefined') return Promise.reject(new Error('Window is not available'));
  if (window.Twitch?.Player) {
    return Promise.resolve(window.Twitch);
  }

  if (twitchSdkPromise) return twitchSdkPromise;

  twitchSdkPromise = loadScript('https://player.twitch.tv/js/embed/v1.js')
    .then(() => window.Twitch)
    .catch(err => {
      twitchSdkPromise = null;
      throw err;
    });

  return twitchSdkPromise;
}

let mixcloudSdkPromise = null;
/**
 * Loads the Mixcloud Widget API and resolves when window.Mixcloud is ready.
 * @returns {Promise<typeof window.Mixcloud>}
 */
export function loadMixcloudSdk() {
  if (typeof window === 'undefined') return Promise.reject(new Error('Window is not available'));
  if (window.Mixcloud?.PlayerWidget) {
    return Promise.resolve(window.Mixcloud);
  }

  if (mixcloudSdkPromise) return mixcloudSdkPromise;

  mixcloudSdkPromise = loadScript('https://widget.mixcloud.com/media/js/widgetApi.js')
    .then(() => window.Mixcloud)
    .catch(err => {
      mixcloudSdkPromise = null;
      throw err;
    });

  return mixcloudSdkPromise;
}

let spotifySdkPromise = null;
/**
 * Loads the Spotify IFrame API SDK and resolves when window.onSpotifyIframeApiReady fires with IFrameAPI.
 * @returns {Promise<any>}
 */
export function loadSpotifySdk() {
  if (typeof window === 'undefined') return Promise.reject(new Error('Window is not available'));
  if (window.SpotifyIframeApi) {
    return Promise.resolve(window.SpotifyIframeApi);
  }

  if (spotifySdkPromise) return spotifySdkPromise;

  spotifySdkPromise = new Promise((resolve, reject) => {
    const prevReady = window.onSpotifyIframeApiReady;

    window.onSpotifyIframeApiReady = IFrameAPI => {
      window.SpotifyIframeApi = IFrameAPI;
      if (typeof prevReady === 'function') {
        try {
          prevReady(IFrameAPI);
        } catch {}
      }
      resolve(IFrameAPI);
    };

    loadScript('https://open.spotify.com/embed/iframe-api/v1').catch(err => {
      spotifySdkPromise = null;
      reject(err);
    });
  });

  return spotifySdkPromise;
}

let facebookSdkPromise = null;
/**
 * Loads the Facebook JavaScript SDK and resolves when window.FB is ready.
 * @param {string|null} [appId=''] Optional Facebook App ID (can be empty string or null)
 * @returns {Promise<typeof window.FB>}
 */
export function loadFacebookSdk(appId = '') {
  if (typeof window === 'undefined') return Promise.reject(new Error('Window is not available'));
  if (window.FB) {
    return Promise.resolve(window.FB);
  }

  if (facebookSdkPromise) return facebookSdkPromise;

  facebookSdkPromise = new Promise((resolve, reject) => {
    const prevFbAsyncInit = window.fbAsyncInit;

    window.fbAsyncInit = () => {
      if (window.FB) {
        const initOptions = { xfbml: true, version: 'v18.0' };
        if (appId) {
          initOptions.appId = appId;
        }
        window.FB.init(initOptions);
      }
      if (typeof prevFbAsyncInit === 'function') {
        try {
          prevFbAsyncInit();
        } catch {}
      }
      resolve(window.FB);
    };

    loadScript('https://connect.facebook.net/en_US/sdk.js').catch(err => {
      facebookSdkPromise = null;
      reject(err);
    });
  });

  return facebookSdkPromise;
}

let twitterSdkPromise = null;
/**
 * Loads the Twitter / X widgets.js SDK and resolves when window.twttr is ready.
 * @returns {Promise<any>}
 */
export function loadTwitterSdk() {
  if (typeof window === 'undefined') return Promise.reject(new Error('Window is not available'));
  if (window.twttr?.widgets) {
    return Promise.resolve(window.twttr);
  }

  if (twitterSdkPromise) return twitterSdkPromise;

  twitterSdkPromise = loadScript('https://platform.twitter.com/widgets.js')
    .then(() => {
      if (window.twttr && typeof window.twttr.ready === 'function') {
        return new Promise(resolve => {
          window.twttr.ready(() => resolve(window.twttr));
        });
      }
      return window.twttr;
    })
    .catch(err => {
      twitterSdkPromise = null;
      throw err;
    });

  return twitterSdkPromise;
}

let peerTubeSdkPromise = null;
/**
 * Loads the PeerTube Embed API SDK and resolves when window.PeerTubePlayer is ready.
 * @returns {Promise<any>}
 */
export function loadPeerTubeSdk() {
  if (typeof window === 'undefined') return Promise.reject(new Error('Window is not available'));
  if (window.PeerTubePlayer) {
    return Promise.resolve(window.PeerTubePlayer);
  }

  if (peerTubeSdkPromise) return peerTubeSdkPromise;

  peerTubeSdkPromise = loadScript('https://unpkg.com/@peertube/embed-api/build/player.min.js')
    .then(() => window.PeerTubePlayer)
    .catch(err => {
      peerTubeSdkPromise = null;
      throw err;
    });

  return peerTubeSdkPromise;
}

let instagramSdkPromise = null;
/**
 * Loads the Instagram embed.js script and resolves when window.instgrm is available.
 * @returns {Promise<any>}
 */
export function loadInstagramSdk() {
  if (typeof window === 'undefined') return Promise.reject(new Error('Window is not available'));
  if (window.instgrm?.Embeds) {
    return Promise.resolve(window.instgrm);
  }

  if (instagramSdkPromise) return instagramSdkPromise;

  instagramSdkPromise = loadScript('https://www.instagram.com/embed.js')
    .then(() => window.instgrm)
    .catch(err => {
      instagramSdkPromise = null;
      throw err;
    });

  return instagramSdkPromise;
}

let threadsSdkPromise = null;
/**
 * Loads the Threads embed.js script.
 * @returns {Promise<void>}
 */
export function loadThreadsSdk() {
  if (typeof window === 'undefined') return Promise.reject(new Error('Window is not available'));
  if (threadsSdkPromise) return threadsSdkPromise;

  threadsSdkPromise = loadScript('https://www.threads.net/embed.js')
    .then(() => {})
    .catch(err => {
      threadsSdkPromise = null;
      throw err;
    });

  return threadsSdkPromise;
}

let musicKitSdkPromise = null;
/**
 * Loads the Apple MusicKit JS v3 SDK and resolves when window.MusicKit is ready.
 * @returns {Promise<any>}
 */
export function loadMusicKitSdk() {
  if (typeof window === 'undefined') return Promise.reject(new Error('Window is not available'));
  if (window.MusicKit) {
    return Promise.resolve(window.MusicKit);
  }

  if (musicKitSdkPromise) return musicKitSdkPromise;

  musicKitSdkPromise = new Promise((resolve, reject) => {
    const onLoaded = () => {
      document.removeEventListener('musickitloaded', onLoaded);
      resolve(window.MusicKit);
    };

    if (window.MusicKit) {
      return resolve(window.MusicKit);
    }

    document.addEventListener('musickitloaded', onLoaded);

    loadScript('https://js-cdn.music.apple.com/musickit/v3/musickit.js').catch(err => {
      document.removeEventListener('musickitloaded', onLoaded);
      musicKitSdkPromise = null;
      reject(err);
    });
  });

  return musicKitSdkPromise;
}

let wistiaSdkPromise = null;
/**
 * Loads the Wistia E-v1 Player API script (`window._wq`).
 * @experimental Unverified B2B loader — written from official docs as-is.
 */
export function loadWistiaSdk() {
  if (typeof window === 'undefined') return Promise.reject(new Error('Window is not available'));
  window._wq = window._wq || [];
  if (window.Wistia) return Promise.resolve(window.Wistia);
  if (wistiaSdkPromise) return wistiaSdkPromise;

  wistiaSdkPromise = loadScript('https://fast.wistia.com/assets/external/E-v1.js')
    .then(() => window.Wistia)
    .catch(err => {
      wistiaSdkPromise = null;
      throw err;
    });
  return wistiaSdkPromise;
}

let vidyardSdkPromise = null;
/**
 * Loads the Vidyard Embed v4 Player API script (`window.VidyardV4` / `window.onVidyardAPI`).
 * @experimental Unverified B2B loader — written from official docs as-is.
 */
export function loadVidyardSdk() {
  if (typeof window === 'undefined') return Promise.reject(new Error('Window is not available'));
  if (window.VidyardV4?.api) return Promise.resolve(window.VidyardV4);
  if (vidyardSdkPromise) return vidyardSdkPromise;

  vidyardSdkPromise = new Promise((resolve, reject) => {
    const prev = window.onVidyardAPI;
    window.onVidyardAPI = vidyardEmbed => {
      if (typeof prev === 'function') {
        try {
          prev(vidyardEmbed);
        } catch {}
      }
      resolve(vidyardEmbed || window.VidyardV4);
    };

    loadScript('https://play.vidyard.com/embed/v4.js')
      .then(() => {
        if (window.VidyardV4?.api) resolve(window.VidyardV4);
      })
      .catch(err => {
        vidyardSdkPromise = null;
        reject(err);
      });
  });
  return vidyardSdkPromise;
}

let apiVideoSdkPromise = null;
/**
 * Loads the api.video Player SDK (`window.PlayerSdk`).
 * @experimental Unverified B2B loader — written from official docs as-is.
 */
export function loadApiVideoSdk() {
  if (typeof window === 'undefined') return Promise.reject(new Error('Window is not available'));
  if (window.PlayerSdk) return Promise.resolve(window.PlayerSdk);
  if (apiVideoSdkPromise) return apiVideoSdkPromise;

  apiVideoSdkPromise = loadScript('https://unpkg.com/@api.video/player-sdk')
    .then(() => window.PlayerSdk)
    .catch(err => {
      apiVideoSdkPromise = null;
      throw err;
    });
  return apiVideoSdkPromise;
}

let sproutVideoSdkPromise = null;
/**
 * Loads the SproutVideo Player API script (`window.SV.Player`).
 * @experimental Unverified B2B loader — written from official docs as-is.
 */
export function loadSproutVideoSdk() {
  if (typeof window === 'undefined') return Promise.reject(new Error('Window is not available'));
  if (window.SV?.Player) return Promise.resolve(window.SV);
  if (sproutVideoSdkPromise) return sproutVideoSdkPromise;

  sproutVideoSdkPromise = loadScript('https://c.sproutvideo.com/player_api.js')
    .then(() => window.SV)
    .catch(err => {
      sproutVideoSdkPromise = null;
      throw err;
    });
  return sproutVideoSdkPromise;
}

let vdoCipherSdkPromise = null;
/**
 * Loads the VdoCipher v2 Player API script (`window.VdoPlayer`).
 * @experimental Unverified B2B loader — written from official docs as-is.
 */
export function loadVdoCipherSdk() {
  if (typeof window === 'undefined') return Promise.reject(new Error('Window is not available'));
  if (window.VdoPlayer) return Promise.resolve(window.VdoPlayer);
  if (vdoCipherSdkPromise) return vdoCipherSdkPromise;

  vdoCipherSdkPromise = loadScript('https://player.vdocipher.com/v2/api.js')
    .then(() => window.VdoPlayer)
    .catch(err => {
      vdoCipherSdkPromise = null;
      throw err;
    });
  return vdoCipherSdkPromise;
}

let kinescopeSdkPromise = null;
/**
 * Loads the Kinescope IFrame Player API script (`window.Kinescope.IframePlayer`).
 * @experimental Unverified B2B loader — written from official docs as-is.
 */
export function loadKinescopeSdk() {
  if (typeof window === 'undefined') return Promise.reject(new Error('Window is not available'));
  if (window.Kinescope?.IframePlayer) return Promise.resolve(window.Kinescope.IframePlayer);
  if (kinescopeSdkPromise) return kinescopeSdkPromise;

  kinescopeSdkPromise = loadScript('https://player.kinescope.io/latest/iframe.player.js')
    .then(() => window.Kinescope?.IframePlayer)
    .catch(err => {
      kinescopeSdkPromise = null;
      throw err;
    });
  return kinescopeSdkPromise;
}
