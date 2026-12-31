# Compatibility Matrix

This matrix is derived directly from every provider implementation in `packages/ready2use/src/providers/`. It groups all **32 providers** (22 standard + 10 experimental B2B) by their underlying control mechanism.

**Status legend:**
- ✅ **Standard**: Included in `@sremote/ready2use` (not flagged `experimental`).
- 🧪 **Experimental**: Implemented from official docs (or empirical behavior); flagged `experimental: true` and **not yet live-verified**.
- 🔌 **Userscript / View-only**: Returns `adapter: null`. Requires the SRemote Userscript for remote control, or serves as a display-only embed.

---

## Unified Provider Matrix

| Platform | Status | Mechanism | Supported Callbacks | Events |
| :--- | :---: | :--- | :--- | :--- |
| **YouTube** (`youtube`) | ✅ | Official SDK (`YT.Player`) | `play`, `pause`, `stop`, `setCurrentTime`, `getCurrentTime`, `getDuration`, `getVolume`, `setVolume`, `getMuted`, `setMuted`, `getPlaybackRate`, `setPlaybackRate`, `paused`, `getState` | `play`, `pause`, `ended`, `timeupdate`, `seeking`, `seeked`, `volumechange`, `ratechange`, `buffering` |
| **Vimeo** (`vimeo`) | ✅ | Official SDK (`@vimeo/player`) | `play`, `pause`, `stop`, `setCurrentTime`, `getCurrentTime`, `getDuration`, `getVolume`, `setVolume`, `getMuted`, `setMuted`, `getPlaybackRate`, `setPlaybackRate`, `paused`, `getState` | `play`, `pause`, `ended`, `timeupdate`, `seeking`, `seeked`, `volumechange`, `ratechange`, `buffering`, `buffered` |
| **Dailymotion** (`dailymotion`) | ✅ | Official SDK (`loadDailymotionSdk`) | `play`, `pause`, `stop`, `setCurrentTime`, `getCurrentTime`, `getDuration`, `getVolume`, `setVolume`, `getMuted`, `setMuted`, `paused`, `getState` | `play`, `pause`, `ended`, `timeupdate`, `seeking`, `seeked`, `volumechange`, `buffering` |
| **Facebook** (`facebook`) | ✅ | Official SDK (`loadFacebookSdk`) | `play`, `pause`, `stop`, `setCurrentTime`, `getCurrentTime`, `getDuration`, `getVolume`, `setVolume`, `getMuted`, `setMuted`, `paused`, `getState` | `play`, `pause`, `ended`, `timeupdate`, `volumechange`, `buffering`, `buffered`, `error` |
| **Twitch** (`twitch`) | ✅ | Official SDK (`loadTwitchSdk`) | `play`, `pause`, `stop`, `setCurrentTime` *(VOD only)*, `seekToLive`, `getCurrentTime`, `getDuration`, `getVolume`, `setVolume`, `getMuted`, `setMuted`, `paused`, `getState` | `play`, `pause`, `ended`, `seeking`, `seeked`, `volumechange` |
| **PeerTube** (`peertube`) | ✅ | Official SDK (`loadPeerTubeSdk`) | `play`, `pause`, `stop`, `setCurrentTime`, `getCurrentTime`, `getDuration`, `getVolume`, `setVolume`, `getMuted`, `setMuted`, `getPlaybackRate`, `setPlaybackRate`, `paused`, `getState` | `play`, `pause`, `ended`, `timeupdate`, `seeking`, `seeked`, `volumechange`, `ratechange` |
| **SoundCloud** (`soundcloud`) | ✅ | Official SDK (`SC.Widget`) | `play`, `pause`, `stop`, `setCurrentTime`, `getCurrentTime`, `getDuration`, `getVolume`, `setVolume`, `paused`, `getState` | `play`, `pause`, `ended`, `timeupdate`, `seeking`, `seeked`, `volumechange` |
| **Mixcloud** (`mixcloud`) | ✅ | Official SDK (`loadMixcloudSdk`) | `play`, `pause`, `stop`, `setCurrentTime`, `getCurrentTime`, `getDuration`, `paused`, `getState` | `play`, `pause`, `ended`, `timeupdate` |
| **Spotify** (`spotify`) | ✅ | Official SDK (`loadSpotifySdk`) | `play`, `pause`, `stop`, `setCurrentTime`, `getCurrentTime`, `getDuration`, `paused`, `getState` | `play`, `pause`, `timeupdate`, `seeking`, `seeked` |
| **Apple MusicKit** (`musickit` / `applemusickit`) | ✅ | Official SDK (`MusicKit JS v3`) | `play`, `pause`, `stop`, `setCurrentTime`, `getCurrentTime`, `getDuration`, `getVolume`, `setVolume`, `getMuted`, `setMuted`, `paused`, `getState` | `play`, `pause`, `timeupdate`, `seeking`, `seeked`, `volumechange`, `durationchange`, `trackchange` |
| **Wistia** (`wistia`) | 🧪 | Official SDK (`E-v1.js` / `window._wq`) | `play`, `pause`, `stop`, `setCurrentTime`, `getCurrentTime`, `getDuration`, `getVolume`, `setVolume`, `getMuted`, `setMuted`, `getPlaybackRate`, `setPlaybackRate`, `paused`, `getState` | `play`, `pause`, `ended`, `timeupdate`, `seeking`, `seeked`, `volumechange`, `ratechange` |
| **Kinescope** (`kinescope`) | 🧪 | Official SDK (`iframe.player.js`) | `play`, `pause`, `stop`, `setCurrentTime`, `getCurrentTime`, `getDuration`, `getVolume`, `setVolume`, `getMuted`, `setMuted`, `getPlaybackRate`, `setPlaybackRate`, `paused`, `getState` | `play`, `pause`, `ended`, `timeupdate`, `seeking`, `seeked`, `volumechange`, `ratechange` |
| **VdoCipher** (`vdocipher`) | 🧪 | Official SDK (`v2/api.js` / `VdoPlayer`) | `play`, `pause`, `stop`, `setCurrentTime`, `getCurrentTime`, `getDuration`, `getVolume`, `setVolume`, `getMuted`, `setMuted`, `getPlaybackRate`, `setPlaybackRate`, `paused`, `getState` | `play`, `pause`, `ended`, `timeupdate`, `seeking`, `seeked`, `volumechange`, `ratechange` |
| **Vidyard** (`vidyard`) | 🧪 | Official SDK (`embed/v4.js`) | `play`, `pause`, `stop`, `setCurrentTime`, `getCurrentTime`, `getDuration`, `getVolume`, `setVolume`, `getMuted`, `setMuted`, `paused`, `getState` | `play`, `pause`, `ended`, `timeupdate`, `seeking`, `seeked`, `volumechange` |
| **api.video** (`apivideo` / `api.video`) | 🧪 | Official SDK (`@api.video/player-sdk`) | `play`, `pause`, `stop`, `setCurrentTime`, `getCurrentTime`, `getDuration`, `getVolume`, `setVolume`, `getMuted`, `setMuted`, `paused`, `getState` | `play`, `pause`, `ended`, `timeupdate`, `seeking`, `seeked`, `volumechange` |
| **SproutVideo** (`sproutvideo`) | 🧪 | Official SDK (`player_api.js` / `SV.Player`) | `play`, `pause`, `stop`, `setCurrentTime`, `getCurrentTime`, `getDuration`, `getVolume`, `setVolume`, `getMuted`, `setMuted`, `paused`, `getState` | `play`, `pause`, `ended`, `timeupdate`, `seeking`, `seeked`, `volumechange` |
| **Mux** (`mux`) | 🧪 | Player.js (`postMessage` helper) | `play`, `pause`, `stop`, `setCurrentTime`, `getCurrentTime`, `getDuration`, `getVolume`, `setVolume`, `getMuted`, `setMuted`, `paused`, `getState` | `ready`, `play`, `pause`, `ended`, `timeupdate`, `seeking`, `seeked`, `volumechange`, `error` |
| **Gumlet** (`gumlet`) | 🧪 | Player.js (`postMessage` helper) | `play`, `pause`, `stop`, `setCurrentTime`, `getCurrentTime`, `getDuration`, `getVolume`, `setVolume`, `getMuted`, `setMuted`, `paused`, `getState` | `ready`, `play`, `pause`, `ended`, `timeupdate`, `seeking`, `seeked`, `volumechange`, `error` |
| **Bunny Stream** (`bunnystream` / `bunny`) | 🧪 | Player.js (`postMessage` helper) | `play`, `pause`, `stop`, `setCurrentTime`, `getCurrentTime`, `getDuration`, `getVolume`, `setVolume`, `getMuted`, `setMuted`, `paused`, `getState` | `ready`, `play`, `pause`, `ended`, `timeupdate`, `seeking`, `seeked`, `volumechange`, `error` |
| **Loom** (`loom`) | 🧪 | Player.js (`postMessage` helper) | `play`, `pause`, `stop`, `setCurrentTime`, `getCurrentTime`, `getDuration`, `getVolume`, `setVolume`, `getMuted`, `setMuted`, `paused`, `getState` | `ready`, `play`, `pause`, `ended`, `timeupdate`, `seeking`, `seeked`, `volumechange`, `error` |
| **TikTok** (`tiktok`) | ✅ | Native `postMessage` | `play`, `pause`, `stop`, `setCurrentTime`, `getCurrentTime`, `getDuration`, `getVolume`, `setVolume`, `getMuted`, `setMuted`, `paused`, `getState` | `play`, `pause`, `ended`, `timeupdate`, `volumechange` |
| **NicoNico** (`niconico`) | ✅ | Native `postMessage` | `play`, `pause`, `stop`, `setCurrentTime`, `getCurrentTime`, `getDuration`, `getVolume`, `setVolume`, `setMuted`, `paused`, `getState` | `play`, `pause`, `ended`, `timeupdate` |
| **Apple Music (Web)** (`applemusic`) | 🔌 | Embed iframe (`adapter: null`) | — | — |
| **Bandcamp** (`bandcamp`) | 🔌 | Simple iframe (`adapter: null`) | — | — |
| **Bilibili** (`bilibili`) | 🔌 | Embed iframe (`adapter: null`) | — | — |
| **Kick** (`kick`) | 🔌 | Simple iframe (`adapter: null`) | — | — |
| **Odysee** (`odysee`) | 🔌 | Simple iframe (`adapter: null`) | — | — |
| **Rumble** (`rumble`) | 🔌 | Simple iframe (`adapter: null`) | — | — |
| **Streamable** (`streamable`) | 🔌 | Simple iframe (`adapter: null`) | — | — |
| **Instagram** (`instagram`) | 🔌 | Embed SDK (`adapter: null`) | — | — |
| **Threads** (`threads`) | 🔌 | Embed SDK (`adapter: null`) | — | — |
| **Twitter / X** (`twitter`) | 🔌 | Embed SDK (`adapter: null`) | — | — |

---

## Technical Notes

- **Player.js group (`mux`, `gumlet`, `bunnystream`, `loom`)**: All four support the standard `player.js` `postMessage` protocol, so they share the same callbacks and events. *(Volume is automatically converted between `0..100` and `0..1`.)*
- **Loom**: `player.js` support is unofficial (community-tested), so test it live before shipping.
- **Setup requirements**:
  - **SproutVideo** requires **HTTPS** (will not run on `file://`).
  - **VdoCipher** requires server-generated `otp` and `playbackInfo` (DRM).
  - **Apple MusicKit** requires an Apple `developerToken`.
- **Platform API limits**:
  - **Twitch**: seeking only works on VODs, not live streams.
  - **Nested iframes (iframe-inside-iframe)**: Not supported. If a video hosting service or platform relies on nested iframes, we strongly recommend dropping it altogether—services built that way inevitably cause headaches for web developers (fullscreen, focus, CSP, and layout issues).
  - **Spotify & Mixcloud**: no volume or mute control.
  - **SoundCloud**: supports volume, no separate mute toggle.
  - **NicoNico**: supports `setMuted`, no `getMuted`.
- **No built-in adapter (`adapter: null`)**: Media iframes (`bandcamp`, `bilibili`, `kick`, `odysee`, `rumble`, `streamable`, `applemusic`) can still be controlled when the user installs the SRemote Userscript. Social embeds (`instagram`, `threads`, `twitter`) are display-only.
- **Experimental B2B providers (`🧪`)**: Built from official docs and not live-tested yet—feedback and PRs are welcome.

---

## Next Steps
- See [Use-case 1: In-Page Control](../use-cases/01-in-page-control.md) to mount any provider quickly.
- See [Use-case 3: Cross-Origin Iframes (Userscript)](../use-cases/03-cross-origin-userscript.md) for `adapter: null` platforms.
