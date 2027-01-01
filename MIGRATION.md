# SRemote Migration Guide

## v5.x → v6.0.0

v6.0.0 replaces public string `instanceId` and `data-sremote-id` with **Element / Object reference** identity (`WeakMap` + `FluentInstance` handles), streamlines the Fluent API, and isolates `MediaSession` fallback inside `@sremote/userscript`.

---

## 1. Identity, Registration & Iframes
| Area | v5.x (Removed) | v6.0.0 (Element-First) |
| :--- | :--- | :--- |
| **Adapter Registration** | `const id = sremote.adapters.register(adapter, 'hero_id'); await sremote(id).play();` | `const handle = sremote.adapters.register(adapter, 'hero'); await handle.play();` *(accepts `'hero'`, `{ tag: 'hero' }`, or `{ name: 'hero' }` as a `tag` alias)* |
| **Adapter Lookup / Removal** | `sremote.adapters.get(id)` / `unregister(id)` | `sremote.adapters.get(adapterOrTag)` / `unregister(adapterOrTag)` |
| **Cross-Origin Iframes** | `<iframe data-sremote-id="slot_1">` + `sremote('slot_1').play()` | `<iframe id="slot-1">` + `sremote('#slot-1').play()` *(or `sremote(iframeEl).play()`; userscript pairs via `event.source === iframe.contentWindow`)* |
| **Instance Notes** | `sremote.instances.note({ [id]: 'Main Video' })` | `sremote('#slot-1').note('Main Video')` *(or `sremote.instances.note({ '#slot-1': 'Main Video' })`)* |
| **Events & `instances.list()`** | `payload.instanceId` / `info.instanceId` | `payload.target` / `payload.element` and `info.target` / `info.element` |

---

## 2. Targeting, Drivers & Ready2Use
| Area | v5.x (Removed) | v6.0.0 |
| :--- | :--- | :--- |
| **Broadcast / All Targets** | `await sremote('all').play()` | `await sremote.all().play()` *(`'all'` is no longer a reserved magic target string)* |
| **Ready2Use** | `const { instanceId, remote } = await ready2use.mount(el, url, { instanceId: 'slot_1', autoRegister: true })` | `const { element, adapter, remote } = await ready2use.mount(el, url, { name: 'slot_1', register: true })` *(or `{ tag: 'slot_1' }`; `autoRegister` merged into `register`)* |
| **`scanDOM: false` Mode** | Only disabled `DomDriver` | Strict adapter-only mode: disables both `DomDriver` and `BridgeDriver` |
| **SDK `driverPriority`** | Included `'mediasession'` & `'userscript'` alias | Defaults to `['adapter', 'dom', 'bridge']` (`MediaSession` fallback lives exclusively in `@sremote/userscript`) |

---

## 3. Fluent API, State & Config
| Area | v5.x (Removed) | v6.0.0 |
| :--- | :--- | :--- |
| **Reactive State** | `handle.status()` | `handle.state` *(getter)* |
| **Fullscreen** | `handle.requestFullscreen()` / `handle.exitFullscreen()` / `handle.isFullscreen()` | `handle.fullscreen(true)` / `handle.fullscreen(false)` / `handle.state.fullscreen` |
| **Remove Iframe CSS** | `handle.removeCss()` | `handle.css(null)` |
| **Buffered Ranges** | `handle.bufferedRanges()` | `handle.state.bufferedRanges` |
| **Seekable Ranges** | `handle.seekableRanges()` | `handle.state.seekableRanges` |
| **Live Stream Flag** | `handle.isLive()` | `handle.state.isLive` |
| **Quality Levels** | `await handle.getQualities()` | `handle.state.qualities` |
| **Subtitle Tracks** | `await handle.getSubtitles()` | `handle.state.subtitles` |
| **Almost-End & Handshake CSS** | `sremote({ treatAlmostEndAsEnd: true })` / `sremote.hello({ css })` | `sremote.on('almostend', ...)` and `sremote(target).css(cssString)` *(post-connect RPC)* |

---

## 4. `@sremote/ready2use` Unified Input Contract (`Ready2UseOptions`)

v6.0.0 consolidates all 32 `*PlayerOptions` interfaces into a single flat `Ready2UseOptions` contract (clean cut, no legacy option aliases):

### Common Options
| v5.x (Removed) | v6.0.0 (`Ready2UseOptions`) | Applies To |
| :--- | :--- | :--- |
| `videoUrl`, `trackUrl`, `postUrl`, `embedUrl`, `src` | `url` | All providers |
| `videoId`, `video`, `watchId`, `playbackId`, `assetId`, `guid`, `hashedId`, `uuid`, `shortcode`, `code`, `tweetId`, `claim`, `uri`, `feed` | `id` | All ID-based providers *(for Bilibili, `id: 'BV...'` or `id: 'av...'` auto-detects; `bilibili_bvid`/`bilibili_aid` also accepted)* |
| `user`, `username` | `channel` | `twitch`, `kick` |
| `playlistId`, `list` | `playlist` | `youtube`, `applemusic`, `applemusickit` |
| `albumId` | `album` | `bandcamp`, `applemusic`, `applemusickit` |
| `trackId`, `song`, `songId` | `track` | `bandcamp`, `applemusic`, `applemusickit` |
| `auto_play` | `autoplay` | `soundcloud`, `mixcloud`, and all providers |
| `mute` | `muted` | `dailymotion`, `vimeo`, and all providers |
| `repeat` | `loop` | `vimeo`, and all providers |
| `t` | `startTime` | `bilibili`, and all providers |
| `live` | `isLive` | `apivideo`, `twitch`, `youtube` *(also propagates to `remote.state.isLive`)* |
| `light` | `theme: 'light' \| 'dark'` | `twitter`, `mixcloud`, `spotify` |
| `linkcol` | `color` | `soundcloud`, `vimeo`, `youtube`, `bandcamp` |

### Flattened Provider-Exclusive Options (`<provider>_*`)
Nested option bags (`playerVars`, `playerOptions`, `controllerOptions`, `tweetOptions`, `params`, `musicKitOptions`) are removed. Pass provider-specific flags flat at the top level with `<provider>_`:

| v5.x (Removed) | v6.0.0 (`Ready2UseOptions`) |
| :--- | :--- |
| `playerVars: { playsinline: 1, rel: 0 }` | `youtube_playsinline: 1, youtube_rel: 0` *(common `autoplay`, `muted`, `loop`, `controls`, `startTime`, `playlist`, `color` are auto-mapped)* |
| `bvid`, `aid`, `avid`, `cid`, `page`, `danmaku`, `highQuality`, `high_quality`, `sandbox` | `bilibili_bvid`, `bilibili_aid`, `bilibili_cid`, `bilibili_page`, `bilibili_danmaku`, `bilibili_highQuality`, `bilibili_sandbox` |
| `collection`, `parent` | `twitch_collection`, `twitch_parent` |
| `libraryId` | `bunnystream_libraryId` |
| `securityToken`, `token` | `sproutvideo_securityToken` |
| `otp`, `playbackInfo` | `vdocipher_otp`, `vdocipher_playbackInfo` |
| `storefront`, `country` | `applemusic_storefront` |
| `developerToken`, `appName`, `appBuild` | `musickit_developerToken`, `musickit_appName`, `musickit_appBuild` |
| `appId`, `showText` | `facebook_appId`, `facebook_showText` |
| `musicInfo`, `description` | `tiktok_musicInfo`, `tiktok_description` |
| `align`, `conversation`, `cards` | `twitter_align`, `twitter_conversation`, `twitter_cards` |
| `captioned` | `instagram_captioned` |
| `username` *(Threads)* | `threads_username` |
| `visual`, `showTeaser` | `soundcloud_visual`, `soundcloud_showTeaser` |
| `mini` | `mixcloud_mini` |
| `size`, `artwork`, `bgcol` | `bandcamp_size`, `bandcamp_artwork`, `bandcamp_bgcol` |
| `type` *(Vidyard)* | `vidyard_type` |

```js
// v5.x
await mount('#player', youtube, { videoId: 'dQw4w9WgXcQ', playerVars: { autoplay: 1, mute: 1, playsinline: 1 } });

// v6.0.0
await mount('#player', youtube, { id: 'dQw4w9WgXcQ', autoplay: true, muted: true, youtube_playsinline: 1 });
```

---

## v4.x → v5.0.0

v5.0.0 drops all v4.x backward-compatibility shims and moves to a **100% Fluent Public API** with strict Public/Internal encapsulation. *(Items struck through below were later superseded/removed in [v6.0.0](#v5x--v600)).*

### `@sremote/sdk`
| v4.x (Removed) | v5.0.0 (100% Fluent) |
| :--- | :--- |
| `await sremote.play(id, key)` | `await sremote(`~~`id`~~`, { key }).play()` *(or `await sremote().play()`; v6.0 uses tag/selector/element instead of `id`)* |
| `sremote.status(id, key)` | `sremote(`~~`id`~~`, { key }).`~~`status()`~~ *(removed in v6.0 → `.state`)* |
| `sremote.capabilities(id, key)` | `sremote(`~~`id`~~`, { key }).capabilities()` |
| `await sremote.getQualities()` | ~~`await sremote().getQualities()`~~ *(removed in v6.0 → `.state.qualities`)* |
| `await sremote.css.set(css, id, key)` | `await sremote(`~~`id`~~`, { key }).css(css)` |
| `await sremote.css.get(id, key)` | `await sremote(`~~`id`~~`, { key }).getCss()` |
| `await sremote.css.remove(id, key)` | `await sremote(`~~`id`~~`, { key }).`~~`removeCss()`~~ *(removed in v6.0 → `.css(null)`)* |
| `await sremote.rpc.call(act, p, id, key)` | `await sremote(`~~`id`~~`, { key }).rpc(act, p)` |
| `sremote.instances.tag(t, tag, key)` | `sremote(t, { key }).tag(tag)` |
| `sremote.instances.untag(tag, t, key)` | `sremote(t, { key }).untag(tag)` |
| `sremote.instances.getIframe(t, key)` | `sremote(t, { key }).getIframe()` |
| `sremote.instances.remove(id, key)` | `await sremote(`~~`id`~~`, { key }).destroy()` |
| `sremote.bindMetadata(meta, id, key)` | `await sremote(`~~`id`~~`, { key }).bindMetadata(meta)` |

### `@sremote/ready2use`
| v4.x (Removed) | v5.0.0 |
| :--- | :--- |
| `youtube.mount('#el', opts)` | `mount('#el', youtube, opts)` |
| `youtube.create(opts)` | `create(youtube, opts)` |
| `class Custom extends BaseProvider` / `defineProvider(...)` | `const custom = { name: 'custom', setup(opts, ctx) { ... } }` |
| `registerProvider('custom', CustomClass)` | `registerProvider(custom)` *(or `registerProvider('custom', custom)`)* |
