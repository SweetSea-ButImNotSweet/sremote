[ English ] | [ Tiếng Việt ](README.vi.md)

# SRemote

> **Universal Cross-Origin Embedded Media Remote Control Framework & SDK**

[![License: LGPL v3](https://img.shields.io/badge/License-LGPL_v3-blue.svg)](LICENSE)
[![npm version](https://img.shields.io/npm/v/@sremote/sdk.svg)](https://www.npmjs.com/package/@sremote/sdk)

> [!WARNING]
> **Active Development & Experimental Notice**
> SRemote is under active development with a significant backlog of pending work (detailed in [FUTURE.md](FUTURE.md)). Given the inherent complexity of cross-origin media bridging, the library **still contains various bugs** and breaking changes are expected.
> 
> Installation and usage in **production environments are strictly not recommended** at this stage.

**SRemote** provides a unified control interface for embedded web media (HTML5 video/audio, YouTube, Spotify, Vimeo, SoundCloud, Bilibili, and 20+ other platforms). It solves cross-domain limitations (Same-Origin Policy) through an optional companion userscript bridge and provides rich client-side SDKs for web developers.

> [!NOTE]
> **Minimum Browser Requirements:** **Chrome / Edge 107+**, **Firefox 104+**, **Safari 16.0+** *(Vite 8 build baseline; JS runtime floor: Chrome/Edge 84+, Firefox 90+, Safari 15.0+)*. Userscript bridge requires Tampermonkey, Violentmonkey, or Userscripts (Safari) with `@run-at document-start`.

---

## 💡 Why SRemote? (Situations & Comparison)

### 1. Incompatible SDKs vs Unified API
Managing multiple players usually requires loading heavy proprietary SDKs and juggling conflicting method names.

<table width="100%">
<tr>
<th width="50%">❌ Without SRemote</th>
<th width="50%">✅ With SRemote</th>
</tr>
<tr>
<td width="50%" valign="top">

```javascript
// Juggling 4 different SDKs & APIs
if (type === 'youtube') {
  ytPlayer.pauseVideo();
  ytPlayer.seekTo(
    ytPlayer.getCurrentTime() + 10
  );
} else if (type === 'vimeo') {
  await vimeoPlayer.pause();
  const t = await vimeoPlayer.getCurrentTime();
  await vimeoPlayer.setCurrentTime(t + 10);
} else if (type === 'spotify') {
  spotifyEmbed.togglePlay();
} else if (type === 'html5') {
  videoElement.pause();
  videoElement.currentTime += 10;
}
```

</td>
<td width="50%" valign="top">

```javascript
import { createSRemote } from '@sremote/sdk';

const remote = createSRemote();
await remote.ready();

// Unified API for ALL players:
await remote.pause();
await remote.seek(10);
```

</td>
</tr>
</table>

### 2. The Cross-Origin (Same-Origin Policy) Dead End
Embedding platforms without official JS APIs (Bilibili, Kick, Bandcamp) makes the iframe a completely unreadable "black box".

<table width="100%">
<tr>
<th width="50%">❌ Without SRemote</th>
<th width="50%">✅ With SRemote</th>
</tr>
<tr>
<td width="50%" valign="top">

```javascript
// Accessing cross-origin iframe:
const iframe = document.querySelector('iframe');
iframe.contentWindow.document...
// 💥 DOMException: Blocked a frame
// with origin "..." from accessing
// a cross-origin frame.
// Cannot detect 'ended' or trigger seek!
```

</td>
<td width="50%" valign="top">

```javascript
// Companion Userscript bridges iframe:
remote.on('timeupdate', ({ state }) => {
  if (state.currentTime >= state.duration) {
    playNextTrack();
  }
});

// Control third-party iframes seamlessly:
await remote.seek(15);
```

</td>
</tr>
</table>

### 3. State Synchronization (Watch Party / Global Media Bar)
Co-watching rooms and dashboard widgets require standardized playback events across heterogeneous sources.

<table width="100%">
<tr>
<th width="50%">❌ Without SRemote</th>
<th width="50%">✅ With SRemote</th>
</tr>
<tr>
<td width="50%" valign="top">

```javascript
// Normalizing events manually:
ytPlayer.addEventListener('onStateChange', (e) => {
  if (e.data === 1) {
    socket.emit('play', ytPlayer.getCurrentTime());
  }
});
vimeoPlayer.on('play', (d) => {
  socket.emit('play', d.seconds);
});
spotify.addListener('playback_update', ...);
```

</td>
<td width="50%" valign="top">

```javascript
// Unified schema across all providers:
remote.on('play', ({ state, target }) => {
  socket.emit('sync_play', {
    currentTime: state.currentTime,
    target
  });
});
```

</td>
</tr>
</table>

---

## 📦 Packages in this Monorepo

| Package | Purpose | Documentation |
| :--- | :--- | :--- |
| **`@sremote/sdk`** | Client-side SDK to auto-discover, connect, control players, and show install prompts | [SDK README](packages/sdk/README.md) |
| **`@sremote/ready2use`** | Pre-configured player presets & official SDK adapters (YouTube, Spotify, Apple Music, etc.) | [Ready2Use README](packages/ready2use/README.md) |
| **`@sremote/userscript`** | The companion Userscript bridging cross-origin iframes without native APIs | [Userscript Guide](packages/userscript/README.md) |

---

## 🚀 Quick Start

### 1. Using `@sremote/sdk` (Universal Client SDK)

```bash
npm install @sremote/sdk
```

```javascript
import { createSRemote } from '@sremote/sdk';

const remote = createSRemote();
await remote.ready();

// Prompt user if userscript is required for cross-domain iframes
if (!remote.isUserscriptAvailable()) {
  remote.showInstallModal();
}

// Control playback across same-origin and bridged cross-origin players (100% Fluent API)
await remote().play().seek(10).volume(0.8);

// Or target a specific iframe/element/tag
await remote('#hero-video').play().seek(10);
```

### 2. Using `@sremote/ready2use` (Pre-configured Player Presets)

```bash
npm install @sremote/ready2use @sremote/sdk
```

```javascript
import { mount, youtube } from '@sremote/ready2use';

// Mount YouTube player and auto-bind to SRemote
const yt = await mount('#player-container', youtube, {
  id: 'dQw4w9WgXcQ'
});

await yt.remote.play();
await yt.remote.seek(15);
```

### 3. Direct HTML / Global Script (`window.sremote`)

```html
<script src="https://cdn.jsdelivr.net/npm/@sremote/sdk/dist/index.global.js"></script>
<script>
  window.sremote.hello();
  window.sremote.on('accept', ({ target, element }) => console.log('Connected:', target || element));
  window.sremote().play();
</script>
```

---

## 🎯 Supported Providers & Compatibility

| Platform / Service | Support Mechanism | Integration Notes |
| :--- | :---: | :--- |
| **Pure HTML5 (Plyr, VideoJS, etc.)** | ✅ Native | Direct DOM/event control, no adapter needed |
| **Bilibili / Rumble / Kick / Bandcamp** | ✅ Userscript Discovery | Auto-discovered via the companion userscript |
| **YouTube** | ⚡ Adapter / Ready2Use | Via IFrame Player API |
| **Spotify** | ⚡ Adapter / Ready2Use | Via Spotify IFrame API |
| **Apple Music (MusicKit)** | ⚡ Adapter / Ready2Use | Via MusicKit JS |
| **SoundCloud** | ⚡ Adapter / Ready2Use | Via SoundCloud Widget API |
| **Vimeo / Dailymotion / Twitch / Mixcloud** | ⚡ Adapter / Ready2Use | Via Official Player SDKs |
| **NicoNico Douga** | ⚡ PostMessage Mode | Connected via 2-way postMessage protocol |

---

## 👤 End-User / Userscript Installation

If a website redirected you here to install the SRemote Userscript:
- 👉 Read the [Userscript Guide](packages/userscript/README.md) to understand why the hosting site needs this bridge.
- Direct script URL: [`dist/sremote.user.js`](https://raw.githubusercontent.com/SweetSea-ButImNotSweet/sremote/main/dist/sremote.user.js)

---

## 📖 Documentation & Links

- 📘 **Technical Documentation:** [SRemote Documentation](https://sweetsea-butimnotsweet.github.io/sremote/)
- 🍳 **Cookbook / Embed Recipes:** [Playground & Recipes](https://sweetsea-butimnotsweet.github.io/sremote/playground)
- 🎮 **SDK-less Cross-Origin Demo:** [Sandbox Demo](https://sweetsea-butimnotsweet.github.io/sremote/sdkless-demo)

---

## 🛠️ Monorepo Development & Build

```bash
# Install dependencies
npm install

# Start development server with live reload
npm run dev

# Build all packages (Userscript, Wrapper, Ready2Use)
npm run build

# Format codebase
npm run format
```

---

## 📄 License

This project is licensed under the **GNU Lesser General Public License v3.0 (LGPL-3.0)** - see the [LICENSE](LICENSE) file for details.
