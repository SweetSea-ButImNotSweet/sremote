# SRemote API Reference

All methods are available on the global `window.sremote` object (or the client instance created from `@sremote/sdk`).

> [!NOTE]
> **v5.0.0 Return Contract**: All async `SRemoteClient` playback commands and `rpc.call()` settle with a strict `ActionResult<T>` (`{ ok, data, error }`). See [Troubleshooting & Debugging](/guides/advanced/troubleshooting-and-debugging) for the canonical `ERROR_CODE` reference.

---

## 0. Extended Preset Package: SRemote Ready2use (`@sremote/ready2use`)

👉 **See Full API Documentation:** **[SRemote Ready2use API Guide](./ready2use.md)**

Player presets and adapters for YouTube, Vimeo, Spotify, SoundCloud, Twitch, Dailymotion, TikTok, Mixcloud, NicoNico, Bilibili, Facebook.

```javascript
import { youtube } from '@sremote/ready2use';

const { remote } = await youtube.mount('#player-container', { videoId: 'dQw4w9WgXcQ' });
await remote.play();
```

---

## 1. API Methods by Domain


### 📡 A. Lifecycle, Events & Security
Initiate handshake connection, manage event listeners, sync metadata, and enforce domain lock:

| API Method | Signature | Description |
| :--- | :--- | :--- |
| **Broadcast Hello** | `hello(options?, target?)` | Broadcasts handshake discovery to child frames |
| **Listen to Events** | `on(event, handler, keyOrOptions?)` | Subscribes to events from frames/adapters (supports `'*'`, `{ dialect, signal }`) |
| **Unsubscribe** | `off(event, handler)` | Removes an event listener |
| **Event Dialect** | `eventDialect(dialect?)` | Gets or sets the active event dialect (`'html5' \| 'sremote' \| 'vivid'`) |
| **Log Level** | `logLevel` | Gets or sets runtime log verbosity (`0` = silent .. `4` = debug) |
| **Session Lock** | `lock(passkey?)` | Locks SRemote execution on the current page |
| **Metadata** | `bindMetadata(meta, instanceId?, key?)` | Sets track title, artist, album, and artwork |

---

### 🎮 B. Quick Playback Controls (Root)
Target the active instance or a specifically designated `instanceId`:

| API Method | Signature | Description |
| :--- | :--- | :--- |
| **Play** | `play(instanceId?, key?)` | Requests media playback |
| **Pause** | `pause(instanceId?, key?)` | Pauses media playback |
| **Toggle Play/Pause** | `toggle(instanceId?, key?)` | Toggles between play and pause |
| **Stop** | `stop(instanceId?, key?)` | Pauses playback and resets currentTime to 0 |
| **Relative Seek** | `seek(offset, instanceId?, key?)` | Seeks forward (+) or backward (-) by seconds |
| **Absolute Seek** | `seekTo(time, instanceId?, key?)` | Jumps to a specific timestamp in seconds |
| **Volume** | `volume(vol, instanceId?, key?)` | Sets volume level from `0.0` to `1.0` |
| **Mute / Unmute** | `mute(muted?, instanceId?, key?)` | Sets or toggles muted state |
| **Playback Rate** | `speed(rate, targetOrId?, key?)` | Changes playback speed (0.25 - 4.0) |
| **Load New Source** | `load(source, instanceId?, key?)` | Loads a new media source (Video ID, URL string, or config object) |
| **Quality / Resolution** | `quality(level, instanceId?, key?)`<br>`getQualities(instanceId?, key?)` | Sets or retrieves available video resolution qualities (`'1080p'`, `'720p'`, `'auto'`) |
| **Subtitle / Captions** | `subtitle(track, instanceId?, key?)`<br>`getSubtitles(instanceId?, key?)` | Sets or disables subtitle (`'vi'`, `'en'`, `null`) or retrieves available subtitle tracks |
| **Shuffle** | `shuffle(enable?, instanceId?, key?)` | Sets or toggles playlist shuffle state |
| **Repeat** | `repeat(mode?, instanceId?, key?)` | Sets playlist repeat mode (`'off'`, `'all'`, `'one'`) |
| **Next Track** | `next(instanceId?, key?)` | Advances to the next track/video in playlist |
| **Previous Track** | `previous(instanceId?, key?)` | Returns to the previous track/video in playlist |
| **Picture-in-Picture** | `pip(enable?, instanceId?, key?)` | Requests or toggles Picture-in-Picture mode |
| **Fullscreen** | `fullscreen(enable?, targetOrId?)`<br>`requestFullscreen(targetOrId?)` / `exitFullscreen(targetOrId?)`<br>`isFullscreen(targetOrId?)` | Enters, exits, toggles, or checks fullscreen state |
| **Live Stream** | `isLive(targetOrId?)`<br>`seekToLive(targetOrId?, key?)` | Checks live stream status or catches up to live edge |
| **Media Ranges** | `bufferedRanges(targetOrId?)`<br>`seekableRanges(targetOrId?)` | Reads buffered and seekable time ranges (`{ start, end }[]`) |
| **Hot-Swap Source** | `swap(source, targetOrId?, key?)` | Hot-swaps the active media source or provider |
| **Media Status** | `status(instanceId?, key?)` | Retrieves the current state snapshot of a media instance |
| **Capabilities** | `capabilities(instanceId?, key?)` | Retrieves the supported capabilities map of a player or adapter |

---

### 🗂️ C. Instance Management (`sremote.instances`)

| API Method | Signature | Description |
| :--- | :--- | :--- |
| **Tag Target (1-N)** | `instances.tag(target, tagName, key?)` | Assigns a 1-to-N tag to a selector, element, or instance |
| **Untag Target** | `instances.untag(tagName, target?, key?)` | Removes a tag from a target or clears the tag |
| **Get By Tag** | `instances.getByTag(tagName, key?)` | Lists all connected instances matching a tag |
| **Get Iframe Node** | `instances.getIframe(target?, key?)` | Retrieves the `HTMLIFrameElement` in the parent DOM |
| **Get State Info** | `instances.get(target?, key?)` | Returns full instance media status details |
| **Get Capabilities**| `instances.capabilities(target?, key?)` | Retrieves supported feature matrix of an instance/adapter |
| **List Instances** | `instances.list(key?)` | Enumerates all connected media instances & adapters |
| **Active GM Query** | `instances.query(key?)` | Proactively discovers background frames via GM storage |
| **Annotate Instance**| `instances.note(dict, key?)` | Assigns semantic labels/notes to instances |
| **Remove Instance** | `instances.remove(instanceId, key?)` | Removes and cleans up an instance from SRemote |

---

### 🔌 D. Custom Adapter Subsystem (`sremote.adapters`)

| API Method | Signature | Description |
| :--- | :--- | :--- |
| **Register Adapter** | `adapters.register(adapter, instanceId?, key?)` | Registers a custom adapter for proprietary embeds |
| **Unregister Adapter**| `adapters.unregister(instanceId?, key?)` | Removes a registered custom adapter |
| **Get Adapter** | `adapters.get(instanceId?, key?)` | Retrieves an active custom adapter instance |

---

### ⚡ E. RPC & Cross-Frame Messaging (`sremote.rpc`)

| API Method | Signature | Description |
| :--- | :--- | :--- |
| **Invoke RPC** | `rpc.call(action, params?, instanceId?, key?)` | Invokes a custom RPC action inside an iframe |
| **Post Window Message** | `rpc.postMessage(message, targetOrigin?, instanceId?, from?, key?)` | Bridges postMessage directly into an iframe's window context |
| **Listen to Frame Msg** | `rpc.onMessage(handler, key?)` | Listens to arbitrary messages sent from child iframes |

---

### 🎨 F. Dynamic Iframe CSS (`sremote.css`)

| API Method | Signature | Description |
| :--- | :--- | :--- |
| **Apply CSS** | `css.set(cssText, instanceId?, key?)` | Injects dynamic CSS rules into an iframe |
| **Get Current CSS** | `css.get(instanceId?, key?)` | Retrieves applied custom CSS |
| **Remove CSS** | `css.remove(instanceId?, key?)` | Clears custom injected CSS |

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
