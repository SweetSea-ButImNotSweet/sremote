# Use-case 2: Custom Player Adapters

When you use an in-house video player, an open-source player (Video.js, Plyr, etc.), or a service not bundled in `@sremote/ready2use`, wrap it behind a **Custom Adapter** so the rest of your app keeps using the exact same `sremote()` fluent API.

---

## 1. Two Ways to Integrate

| Approach | Best For | Packages Needed |
| :--- | :--- | :--- |
| **`sremote.adapters.register()`** | You already have a player instance on the page and just want to map its methods. | `@sremote/sdk` |
| **Provider Descriptor (`{ name, setup }`)** | You want a reusable module that injects scripts, creates DOM/iframes, and works with `mount()` / `create()`. | `@sremote/ready2use` |

---

## 2. Quick Adapter via `sremote.adapters.register()`

```javascript
import { sremote } from '@sremote/sdk';

const myPlayer = new CustomVideoPlayer('#player');

sremote.adapters.register(
  {
    play: () => myPlayer.start(),
    pause: () => myPlayer.halt(),
    setCurrentTime: seconds => myPlayer.jumpTo(seconds),
    getCurrentTime: () => myPlayer.position,
    getDuration: () => myPlayer.length,
    getVolume: () => myPlayer.audioLevel,
    setVolume: vol => myPlayer.setAudioLevel(vol),
    getMuted: () => myPlayer.isMuted,
    setMuted: muted => myPlayer.setMuted(muted),
    paused: () => !myPlayer.isPlaying,
    getState: () => ({
      paused: !myPlayer.isPlaying,
      currentTime: myPlayer.position,
      duration: myPlayer.length,
      volume: myPlayer.audioLevel,
      muted: myPlayer.isMuted,
    }),
  },
  'my-custom-player'
);

// Control it like any other player
await sremote('my-custom-player').play();
await sremote('my-custom-player').seekTo(45);
```

---

## 3. Reusable Provider Descriptor (`{ name, setup }`)

In v5.0.0+, providers are plain objects with `{ name, setup(options, ctx) }`—no base class required:

```javascript
import { mount, registerProvider } from '@sremote/ready2use';

export const myProvider = {
  name: 'my-provider',
  async setup(options, { domKey }) {
    const video = document.createElement('video');
    video.dataset.domKey = domKey || '';
    video.src = options.url || options.src;
    video.controls = true;

    const adapter = {
      play: () => video.play(),
      pause: () => video.pause(),
      setCurrentTime: s => {
        video.currentTime = s;
      },
      getCurrentTime: () => video.currentTime,
      getDuration: () => video.duration || 0,
      getVolume: () => video.volume,
      setVolume: v => {
        video.volume = v;
      },
      getMuted: () => video.muted,
      setMuted: m => {
        video.muted = m;
      },
      paused: () => video.paused,
      getState: () => ({
        paused: video.paused,
        currentTime: video.currentTime,
        duration: video.duration || 0,
        volume: video.volume,
        muted: video.muted,
      }),
    };

    return {
      element: video,
      adapter,
      destroy: () => video.remove(),
    };
  },
};

registerProvider(myProvider);
const handle = await mount('#slot', 'my-provider', { url: 'https://example.com/video.mp4' });
await handle.remote.play();
```

---

## Next Steps
- See [Adapter & Event Lifecycle](../concepts/adapter-and-lifecycle.md) for the full adapter method and event contract.
- Need to control cross-origin iframes without a public SDK? See [Use-case 3: Cross-Origin Iframes (Userscript)](./03-cross-origin-userscript.md).
