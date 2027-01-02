# Use-case 1: In-Page Control (Ready2Use & Same-Origin Media)

Use this path whenever players run directly on your page—either through **`@sremote/ready2use`** presets (YouTube, Vimeo, Spotify, B2B hosts, etc.) or as native **`<video>` / `<audio>`** tags and same-origin iframes. **End users do not need to install a Userscript.**

---

## 1. Installation

```bash
npm install @sremote/sdk @sremote/ready2use
```

*(If you only control native `<video>` / `<audio>` tags, `@sremote/sdk` alone is enough.)*

---

## 2. Third-Party Embeds with `@sremote/ready2use`

`@sremote/ready2use` provides **30+ provider presets** as plain `{ name, setup }` descriptors (including consumer/social players and an experimental, unverified B2B video group marked with `experimental: true`).

> See the [Compatibility Matrix](../advanced/compatibility-matrix.md) for the full list of supported providers and capabilities.

### A. `mount(container, provider, options)` (Recommended)
Creates the player element inside `container`, registers its adapter with `sremote`, and returns a handle with `destroy()`.

```javascript
import { sremote } from '@sremote/sdk';
import { mount, youtube } from '@sremote/ready2use';

const yt = await mount('#player', youtube, { id: 'dQw4w9WgXcQ' });

await sremote(yt.element).play();
await sremote(yt.element).volume(0.8);
await sremote(yt.element).seekTo(30);

// Clean up on unmount
yt.destroy();
```

### B. `create(provider, options)`
Use when you want to mount the element yourself (e.g. inside a framework ref or custom layout).

```javascript
import { create, vimeo } from '@sremote/ready2use';

const vm = await create(vimeo, { id: '76979871' });
document.querySelector('#slot').appendChild(vm.element);
await vm.remote.play();
```

### C. Auto-Detect by URL
Pass a URL string directly and `@sremote/ready2use` picks the matching provider automatically:

```javascript
import { mount } from '@sremote/ready2use';

const player = await mount('#player', 'https://www.youtube.com/watch?v=dQw4w9WgXcQ');
```

---

## 3. Native HTML5 `<video>` / `<audio>` & Same-Origin Iframes

When media lives directly on your origin, `@sremote/sdk` controls it without any adapter boilerplate or Userscript:

```javascript
import { sremote } from '@sremote/sdk';

// Control a single element
await sremote('#hero-video').play();
await sremote('#hero-video').volume(0.5);

// Tag and orchestrate multiple players together
sremote('#hero-video').tag('bgm');
sremote('#podcast-audio').tag('bgm');

await sremote.all('bgm').pause();
```

### Why Use SRemote for Native Media?
- **Consistent `ActionResult<T>`**: Commands resolve with `{ ok, data, error }` instead of unhandled autoplay Promise rejections.
- **Unified App Code**: Mix self-hosted MP4/HLS `<video>` tags with YouTube/Vimeo embeds behind one fluent API.
- **Multi-Instance Orchestration**: Group, tag, pause, or mute multiple players together with `sremote.all()`.

---

## Next Steps
- Need to wrap an in-house or unlisted player? See [Use-case 2: Custom Player Adapters](./02-custom-player-adapter.md).
- Need to automate cross-origin iframes without a public SDK? See [Use-case 3: Cross-Origin Iframes (Userscript)](./03-cross-origin-userscript.md).
