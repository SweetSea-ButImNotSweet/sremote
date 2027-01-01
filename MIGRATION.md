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
