# Troubleshooting & Debugging Guide

This guide outlines diagnostic techniques, runtime logging controls, `ActionResult` inspection, and solutions for the most common issues encountered when integrating SRemote v6.

---

## 1. Runtime Diagnostics (`sremote.logLevel` & `ActionResult`)

SRemote v6 provides lightweight, zero-overhead runtime diagnostics via `sremote.logLevel`, `sremote.instances`, and strict `ActionResult<T>` responses:

```javascript
import { sremote } from '@sremote/sdk';

// 1. Enable verbose logging (0 = silent, 1 = error, 2 = warn, 3 = info, 4 = debug):
sremote.logLevel = 4;

// 2. Inspect all connected instances and their current media state:
const activeInstances = sremote.instances.list();
console.table(activeInstances);

// 3. Check a specific target's state or tags:
console.log(sremote('hero').state);
console.log(sremote.instances.getByTag('feed'));

// 4. Inspect structured ActionResult responses from commands:
const res = await sremote().lenient().play();
if (!res.ok) {
  console.warn(`[${res.error.code}] ${res.error.message}`);
}
```

> [!TIP]
> You can also subscribe to all normalized lifecycle and media events using `sremote.on('*', (eventName, payload) => console.log(eventName, payload))`.

---

## 2. Common Issues & Solutions

### Issue 1: Autoplay Policy Restriction (`NOT_ALLOWED_ERROR`)
- **Symptom**: Calling `sremote().lenient().play()` returns `{ ok: false, error: { code: 'NOT_ALLOWED_ERROR', message: '...' } }` (or throws if using a strict `FluentInstance` chain).
- **Cause**: Modern web browsers strictly restrict unmuted automatic playback until the user performs at least one physical gesture (click or tap) on the document.
- **Remedy**:
  1. Ensure your `<iframe>` includes `allow="autoplay"`.
  2. Avoid invoking `sremote().play()` immediately on page load. Instead, bind playback triggers to an interactive UI button clicked by the user, or start muted (`await sremote('#player').mute(true).play()`).

### Issue 2: Iframe Does Not Respond to `hello()`
- **Symptom**: The `accept` event is never triggered and commands settle with `TIMEOUT` or `DISCONNECTED`.
- **Cause**:
  1. For cross-origin iframes: The end user has not installed the companion Userscript, or the userscript is disabled for that domain.
  2. The `<iframe>` contains a restrictive `sandbox` attribute missing `allow-scripts` or `allow-same-origin`.
  3. `hello()` was called prematurely before the iframe finished loading its HTML markup.
- **Remedy**: Trigger `sremote.hello()` inside `iframe.onload` or after `DOMContentLoaded`, and verify bridge availability via `sremote.isUserscriptAvailable()` and per-command `ActionResult<T>`.

### Issue 3: `NO_MEDIA_FOUND` Error
- **Symptom**: A command returns `{ ok: false, error: { code: 'NO_MEDIA_FOUND', message: '...' } }`.
- **Cause**: Some player embeds mount an empty `<video>` tag and defer loading the actual media `src` until the user first interacts with the player skin, or no `<video>`/`<audio>` element is mounted yet.
- **Remedy**: Prompt the user to click the iframe once to start the stream, or utilize `@sremote/ready2use` which leverages vendor SDKs to initialize media sources eagerly.

---

## 3. Error Codes Reference (`ERROR_CODE`)

All `SRemoteClient` commands and RPC calls settle with a strict `ActionResult<T>` (`{ ok, data, error }`). When `ok` is `false`, `error.code` is one of the canonical `ERROR_CODE` constants exported from `@sremote/sdk` and `@sremote/shared/public`:

| Error Code | Meaning | Recommended Action |
| :--- | :--- | :--- |
| `INVALID_ARGUMENT` | Input failed `ACTION_REGISTRY` validation, or target is ambiguous when multiple instances exist | Check argument types/ranges or pass an explicit selector, tag, or DOM element |
| `UNKNOWN_ACTION` | Action ID is not registered in `ACTION_REGISTRY` | Verify the action name or alias |
| `UNSUPPORTED_ACTION` | Target player/adapter does not support this action | Check `sremote().capabilities()` before invoking |
| `NO_MEDIA_FOUND` | No `<video>`/`<audio>` element found in target | Wait for media mount or use `@sremote/ready2use` |
| `NO_MEDIA_SOURCE` | `<video>`/`<audio>` element exists but has an empty `src` | Load a valid media source before invoking playback |
| `NOT_ALLOWED_ERROR` | Blocked by browser autoplay or permission policy | Ensure `allow="autoplay"` and trigger from a user gesture |
| `METHOD_NOT_FOUND` | Target RPC method does not exist in iframe handler | Verify the action name passed to `sremote().rpc()` |
| `RPC_ERROR` | Custom RPC handler threw or returned a failure | Inspect `error.message` from the iframe handler |
| `TIMEOUT` | Command or handshake timed out waiting for connection/response | Check `sremote.isUserscriptAvailable()` and `timeout` option |
| `DISCONNECTED` | Transport channel is disconnected or terminated | Re-establish connection via `sremote.ready()` / `hello()` |
| `AUTH_FAILED` | Domain lock or passkey verification failed | Provide the matching `key` via `sremote.lock()` or target options |
| `INSTANCE_NOT_FOUND` | No matching media instance found for the target/tag | Verify selector, `data-sremote-tag`, or `sremote.instances.list()` |
| `COMMAND_FAILED` | General execution failure at the driver/adapter boundary | Enable `sremote.logLevel = 4` to inspect the underlying cause |

---

## ⏭️ Next Steps
- Verify supported features in the [Compatibility Matrix](./compatibility-matrix.md).
