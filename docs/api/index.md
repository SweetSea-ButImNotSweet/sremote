# SRemote API Reference

All methods are available on the global `window.sremote` object (or the client instance created from `@sremote/sdk`).

> [!NOTE]
> **v5.0.0 100% Fluent API**: All playback, inspection, CSS, RPC, and tag operations are scoped via `sremote(target, { key })` or `sremote.all(selector, { key })`. Root `sremote` only exposes global lifecycle, event, and registry APIs (`hello`, `lock`, `on`, `off`, `instances`, `adapters`, `rpc.postMessage`/`onMessage`). See [Troubleshooting & Debugging](/guides/advanced/troubleshooting-and-debugging) for the canonical `ERROR_CODE` reference.

---

## 0. Extended Preset Package: SRemote Ready2use (`@sremote/ready2use`)

👉 **See Full API Documentation:** **[SRemote Ready2use API Guide](./ready2use.md)**

Player presets and adapters for YouTube, Vimeo, Spotify, SoundCloud, Twitch, Dailymotion, TikTok, Mixcloud, NicoNico, Bilibili, Facebook.

```javascript
import { mount, youtube } from '@sremote/ready2use';

const { remote } = await mount('#player-container', youtube, { videoId: 'dQw4w9WgXcQ' });
await remote.play();
```

---

## 1. API Methods by Domain


### 📡 A. Lifecycle, Events & Security
Initiate handshake connection, manage event listeners, sync metadata, and enforce domain lock:

| API Method | Signature | Description |
| :--- | :--- | :--- |
| **Broadcast Hello** | `hello(options?)` | Broadcasts handshake discovery to child frames |
| **Listen to Events** | `on(event, handler, options?)` | Subscribes to events from frames/adapters (supports `'*'`, `{ dialect, signal }`) |
| **Unsubscribe** | `off(event, handler?)` | Removes an event listener |
| **Event Dialect** | `eventDialect(dialect?)` | Gets or sets the active event dialect (`'html5' \| 'sremote' \| 'vivid'`) |
| **Log Level** | `logLevel` | Gets or sets runtime log verbosity (`0` = silent .. `4` = debug) |
| **Session Lock** | `lock()` | Locks SRemote execution on the current page (uses `passkey` option) |

---

### 🎮 B. Fluent Playback, Inspection, CSS & RPC (`sremote(target)` / `sremote.all(selector)`)
Select a target (`selector`, `HTMLElement`, `tag`, or `instanceId`) via `sremote(target, { key })` (or `sremote()` for default) to chain commands:

| API Method | Signature | Description |
| :--- | :--- | :--- |
| **Chain Key** | `key(passkey)` | Sets/overrides passkey for this fluent chain (chainable) |
| **Play / Pause / Toggle / Stop** | `play()` / `pause()` / `toggle()` / `stop()` | Playback controls (chainable) |
| **Seek** | `seek(offset)` / `seekTo(time)` | Relative or absolute seek in seconds (chainable) |
| **Volume / Mute / Speed** | `volume(vol)` / `mute(muted?)` / `speed(rate)` | Audio & playback rate controls (chainable) |
| **Load / Swap** | `load(source)` / `swap(source)` | Loads or hot-swaps media source (chainable) |
| **Quality / Subtitle** | `quality(level)` / `subtitle(track)`<br>`getQualities()` / `getSubtitles()` | Sets or queries available qualities/subtitles (chainable; read via `await` or `.tap((state, res) => ...)`) |
| **Shuffle / Repeat / Track** | `shuffle(enable?)` / `repeat(mode?)` / `next()` / `previous()` | Playlist controls (chainable) |
| **Picture-in-Picture** | `pip(enable?)` | Requests or toggles PiP mode (chainable) |
| **Fullscreen** | `fullscreen(enable?)` / `requestFullscreen()` / `exitFullscreen()`<br>`isFullscreen()` | Enters, exits, toggles, or checks fullscreen state |
| **Live Stream** | `isLive()` / `seekToLive()` | Checks live stream status or catches up to live edge |
| **Media Ranges** | `bufferedRanges()` / `seekableRanges()` | Reads buffered and seekable time ranges (`{ start, end }[]`) |
| **Status & Capabilities** | `status()` / `capabilities()` / `state` | Reads current media state snapshot or capabilities |
| **Metadata & Tags** | `bindMetadata(meta)` / `tag(tagName)` / `untag(tagName)` | Sets media metadata or manages 1-to-N tags (chainable) |
| **Dynamic Iframe CSS** | `css(cssText)` / `removeCss()` / `getCss()` | Injects, removes, or reads custom CSS (chainable; read via `await` or `.tap((state, res) => ...)`) |
| **Inspect & Error** | `tap((state, lastResult) => ...)` / `lenient()` / `strict()` | Inspects state & previous result mid-chain or toggles error handling |
| **Scoped RPC & Iframe** | `rpc(action, params?)` / `getIframe()` / `destroy()` | Invokes custom RPC, retrieves iframe node, or destroys instance |

---

### 🗂️ C. Global Instance Registry (`sremote.instances`)

| API Method | Signature | Description |
| :--- | :--- | :--- |
| **Get By Tag** | `instances.getByTag(tagName)` | Lists all connected instances matching a tag |
| **List Instances** | `instances.list()` | Enumerates all connected media instances & adapters |
| **Active GM Query** | `instances.query()` | Proactively discovers background frames via GM storage |
| **Annotate Instance**| `instances.note(dict)` | Assigns semantic labels/notes to instances |

---

### 🔌 D. Custom Adapter Subsystem (`sremote.adapters`)

| API Method | Signature | Description |
| :--- | :--- | :--- |
| **Register Adapter** | `adapters.register(adapter, instanceId?, options?)` | Registers a custom adapter for proprietary embeds |
| **Unregister Adapter**| `adapters.unregister(instanceId)` | Removes a registered custom adapter |
| **Get Adapter** | `adapters.get(instanceId?)` | Retrieves an active custom adapter instance |

---

### ⚡ E. Global Cross-Frame Messaging (`sremote.rpc`)

| API Method | Signature | Description |
| :--- | :--- | :--- |
| **Post Window Message** | `rpc.postMessage(message, targetOrigin?, from?)` | Bridges postMessage directly into an iframe's window context |
| **Listen to Frame Msg** | `rpc.onMessage(handler)` | Listens to arbitrary messages sent from child iframes |

---

## 2. Event Reference

Events emitted from child frames/adapters can be intercepted using `sremote.on(event, handler)`:

| Category | Event Name | Description |
| :--- | :--- | :--- |
| **Lifecycle & Connection** | `accept` | Handshake completed successfully and ready for commands. |
| | `disconnect` | Iframe navigated away, closed, or disconnected. |
| | `mediadisconnected` | Media element detached from iframe DOM. |
| **Frame Bridge** | `iframe:message` / `message` | Arbitrary window message forwarded from iframe. |
| **Playback State** | `play` | Media play requested. |
| | `pause` | Media transitioned to paused state. |
| | `playing` | Media actually playing after buffering/starting. |
| | `almostend` | Near media completion (~0.8s remaining). |
| | `ended` | Media finished playing to the end. |
| | `timeupdate` | Progress update during playback. |
| | `durationchange` | Total media duration updated. |
| | `volumechange` | Volume level or muted state modified. |
| | `ratechange` | Playback speed rate altered. |
| | `seeking` | Seeking operation initiated. |
| | `seeked` | Seeking operation completed. |
| **Buffering & Loading** | `loadstart` | Browser starts loading media data. |
| | `loadedmetadata` | Dimensions, duration, and track metadata ready. |
| | `loadeddata` | First media frame rendered. |
| | `canplay` | Media can begin playback. |
| | `canplaythrough` | Sufficient buffer to play without interruption. |
| | `progress` | Ongoing buffer download progress. |
| | `waiting` | Playback stalled waiting for more buffer data. |
| | `stalled` | Network data fetch stalled. |
| | `suspend` | Buffer download intentionally paused. |
| | `emptied` | Media element source reset. |
| | `abort` | Media loading aborted. |
| | `error` | Media decoding or network error encountered. |
| | `encrypted` | Encrypted media stream (DRM) handshake. |
| **Picture-in-Picture** | `enterpictureinpicture` | Media entered PiP mode. |
| | `exitpictureinpicture` | Media exited PiP mode. |
| **Multi-Media & Warning** | `singleMediaDetected` | Exactly 1 media instance detected. |
| | `multipleMediaDetected` | Multiple media instances detected concurrently. |
| | `whereIsInstanceID` | Command sent without target instanceId when multiple medias exist. |
