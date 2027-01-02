# 5-Minute Quickstart with SRemote

Welcome to **SRemote**! This guide will get you embedding and controlling third-party media players (video/audio) on your webpage in under 5 minutes.

---

## 1. Install Required Packages

> [!NOTE]
> **Minimum Browser Requirements**
> - **Recommended (Vite 8 build baseline)**: **Chrome / Edge 107+**, **Firefox 104+**, **Safari 16.0+** *(minimum runtime JS floor: Chrome/Edge 84+, Firefox 90+, Safari 15.0+)*.
> - **Userscript Bridge** *(optional)*: Requires a userscript manager supporting `@run-at document-start` and `GM_*` APIs (e.g. Tampermonkey, Violentmonkey, or Userscripts on Safari).
> - **Node.js** *(for local dev/tests)*: **18+** (`20+ LTS` recommended).

SRemote provides two complementary packages designed for modern frontend stacks:
- **`@sremote/sdk`**: Universal Client SDK to control media, manage events, and handle cross-frame communication.
- **`@sremote/ready2use`**: Ready-made presets for 32 platforms (22 standard + 10 experimental B2B: YouTube, Vimeo, Spotify, SoundCloud, Twitch, TikTok, etc.).

Install using your preferred package manager:

```bash
# npm
npm install @sremote/sdk @sremote/ready2use

# pnpm
pnpm add @sremote/sdk @sremote/ready2use

# yarn
yarn add @sremote/sdk @sremote/ready2use
```

---

## 2. Embed and Control Your First Player

Let's embed a YouTube video into your page and control it via `sremote`:

### HTML:
Create a container for the player in your HTML:
```html
<div id="player-box" style="width: 100%; max-width: 720px; aspect-ratio: 16/9;"></div>

<div style="margin-top: 12px; display: flex; gap: 8px;">
  <button id="btn-play">▶ Play</button>
  <button id="btn-pause">⏸ Pause</button>
  <button id="btn-seek">⏩ +10s</button>
  <button id="btn-mute">🔇 Mute</button>
</div>
```

### JavaScript / TypeScript:
```javascript
import { sremote } from '@sremote/sdk';
import { mount, youtube } from '@sremote/ready2use';

// 1. Mount YouTube Player directly into the container
await mount('#player-box', youtube, {
  id: 'dQw4w9WgXcQ',
  width: '100%',
  height: '100%'
});

// 2. Control fluently via sremote:
document.getElementById('btn-play').onclick = () => sremote().play();
document.getElementById('btn-pause').onclick = () => sremote().pause();
document.getElementById('btn-seek').onclick = () => sremote().seek(10);
document.getElementById('btn-mute').onclick = () => sremote().mute();

// 3. Listen to unified media events
sremote.on('timeupdate', ({ target, state }) => {
  console.log(`[${target}] Current Time:`, state.currentTime);
});

sremote.on('statechange', ({ state }) => {
  console.log('Playback state changed:', state.paused ? 'Paused' : 'Playing');
});
```

> [!TIP]
> **Zero-Config URL Embedding (Smart URL Creator):** Instead of importing provider modules manually, pass raw media URLs directly:
> ```javascript
> import * as ready2use from '@sremote/ready2use';
> const player = await ready2use.mount('#player-box', 'https://www.youtube.com/watch?v=dQw4w9WgXcQ');
> await player.remote.play().seek(15).volume(0.8);
> ```

---

## 3. How It Works

1. **`mount('#player-box', youtube, ...)`**: Automatically injects the necessary player SDK or iframe, initializes the player instance, and registers its adapter with `sremote`.
2. **`sremote()`**: Acts as a fluent controller. Commands such as `play()`, `pause()`, and `seek()` are automatically dispatched to the active media instance without needing to manage platform-specific API differences manually.
3. **No Userscript Required for Presets**: Platforms with official embed APIs (like YouTube, Vimeo, Spotify, SoundCloud) work out-of-the-box in normal browsers.

---

## 4. Next Steps

- 💡 Read [Architecture Overview](../concepts/architecture-overview.md) to understand the Dual-Engine design.
- 🛠️ Explore [Use-case 1: In-Page Control (Ready2Use & Same-Origin Media)](../use-cases/01-in-page-control.md).
- 🔌 Need an in-house or custom player? Check [Use-case 2: Custom Player Adapters](../use-cases/02-custom-player-adapter.md).
- 📊 See the full [Compatibility Matrix](../advanced/compatibility-matrix.md) across all 32 supported services.
