# Use-case 2: Custom Player Adapters

When you use an in-house company video player, an open-source web player (such as Video.js, Plyr, JWPlayer), or a third-party service not bundled in `@sremote/ready2use`, you can create a **Custom Adapter** to seamlessly integrate into the SRemote ecosystem.

---

## 1. Two Architectural Approaches: `sremote.adapters.register` vs Ready2Use Provider (`{ name, setup }`)

Depending on project scope, SRemote provides two straightforward options:

| Criteria | Using `sremote.adapters.register()` | Writing a Ready2Use Provider (`{ name, setup }`) |
| :--- | :--- | :--- |
| **When to use?** | You already have an existing iframe or player element on your page and need a quick mapping object. | You want to package a reusable module that manages SDK injection, offering both `mount()` and `create()`. |
| **Complexity** | Very low (plain JavaScript object). | Low (plain JavaScript object `{ name, setup }`). |
| **Packages Needed** | Only `@sremote/sdk`. | Uses `@sremote/ready2use`. |

---

## 2. Approach 1: Quick Adapter via `sremote.adapters.register()`

Suppose you have an existing custom player instance with bespoke method names:

```javascript
import { sremote } from '@sremote/sdk';

// Assume myPlayer is your custom player instance:
const myPlayer = new CustomPlayerSDK('#my-video');

// Create an adapter conforming to the HTML5 Media Element standard:
const myAdapter = {
  play: () => myPlayer.start(),
  pause: () => myPlayer.stop(),
  getCurrentTime: () => myPlayer.getPositionSeconds(),
  getDuration: () => myPlayer.getTotalDuration(),
  setCurrentTime: (sec) => myPlayer.jumpTo(sec),
  seekTo: (sec) => myPlayer.jumpTo(sec),
  seek: (delta) => myPlayer.jumpTo(myPlayer.getPositionSeconds() + delta),
  toggle: () => (myPlayer.isPlaying() ? myPlayer.stop() : myPlayer.start()),
  getState: () => ({
    paused: !myPlayer.isPlaying(),
    currentTime: myPlayer.getPositionSeconds(),
    duration: myPlayer.getTotalDuration()
  })
};

// Register adapter into SRemote with a custom instance identifier:
sremote.adapters.register(myAdapter, 'my-custom-player');

// Now control it consistently via SRemote (or fluent chaining):
await sremote('my-custom-player').play();
await sremote('my-custom-player').seek(15);
```

---

## 3. Approach 2: Plain Object Provider `{ name, setup }` (Recommended)

`@sremote/ready2use` lets you define a custom provider as a plain `{ name, setup }` object. `mount()` and `create()` automatically handle container mounting, event bus attachment (`emit`), `remote` proxy creation, and adapter registration.

### Complete Custom Provider Implementation:

```javascript
import { mount, registerProvider } from '@sremote/ready2use';

export const myCustomProvider = {
  name: 'custom-player',
  async setup(options, { instanceId, emit }) {
    const SDK = window.MySDK;

    const iframe = document.createElement('iframe');
    iframe.src = `https://my-service.com/embed/${options.videoId}`;
    iframe.style.width = options.width || '100%';
    iframe.style.height = options.height || '400px';

    const player = new SDK.Player(iframe);
    let lastVolume = 1;

    const adapter = {
      play: () => player.play(),
      pause: () => player.pause(),
      toggle: () => (player.isPaused() ? player.play() : player.pause()),
      getCurrentTime: () => player.currentTime || 0,
      setCurrentTime: (sec) => player.seek(sec),
      seekTo: (sec) => player.seek(sec),
      seek: (delta) => player.seek((player.currentTime || 0) + delta),
      getDuration: () => player.duration || 0,
      paused: () => player.isPaused(),
      getVolume: () => (player.getSoundLevel?.() ?? 100) / 100,
      setVolume: (v) => {
        lastVolume = v;
        player.setSoundLevel(v * 100);
      },
      getMuted: () => Boolean(player.isSilent?.()),
      setMuted: (m) => {
        player.setSilent(m);
        if (!m) player.setSoundLevel(lastVolume * 100);
      },
      load: (src) => player.changeSource(src),
      getState: () => ({
        paused: player.isPaused(),
        currentTime: player.currentTime || 0,
        duration: player.duration || 0
      })
    };

    player.on?.('timeupdate', () => {
      emit('timeupdate', { state: adapter.getState() });
    });

    return {
      player,
      element: iframe,
      iframe,
      adapter, // Set to null or omit if the embed has no JS SDK
      destroy: () => player.destroy?.()
    };
  }
};

registerProvider(myCustomProvider);
```

Usage:
```javascript
const myVideo = await mount('#container', myCustomProvider, { videoId: '12345' });
await myVideo.remote.play().seek(10);
```

> [!TIP]
> If your custom iframe has **no JS SDK**, return `adapter: null` and an optional top-level `load(source)` for in-place `swap()`:
> ```javascript
> const sdklessEmbed = {
>   name: 'my-embed',
>   async setup(options) {
>     const iframe = document.createElement('iframe');
>     iframe.src = `https://example.com/embed/${options.videoId}`;
>     return { element: iframe, adapter: null, load(src) { iframe.src = `https://example.com/embed/${src}`; } };
>   },
> };
> ```

---

## ⏭️ Next Steps
- Managing native HTML5 video/audio elements on your own domain without iframes? See [Use-case 3: Same-Origin Direct Media Control](./03-same-origin-direct-media.md).
