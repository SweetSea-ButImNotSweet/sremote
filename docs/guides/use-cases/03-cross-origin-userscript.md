# Use-case 3: Cross-Origin Iframes (Userscript)

When a platform provides an `<iframe>` embed **without any public JavaScript SDK** (such as Bilibili, Rumble, or Kick), browsers block direct DOM access via the Same-Origin Policy (CORS).

Installing the **SRemote Userscript** (`sremote.user.js` in Tampermonkey or Violentmonkey) bridges that gap securely via dedicated `MessagePort` channels.

---

## 1. How It Works

1. The userscript injects a lightweight agent inside the embedded `<iframe>`.
2. When your parent page calls `sremote.hello()`, a private 1-to-1 `MessageChannel` handshake is established.
3. Commands (`play()`, `pause()`, `seekTo()`, `volume()`) from your app are forwarded across origins and executed directly on the target `<video>` / `<audio>` element or MediaSession handler.

---

## 2. Connecting & Handling Missing Userscript

Always inspect `ActionResult<T>` (or use `.lenient()`) so your app degrades gracefully when a visitor has not installed the Userscript:

```javascript
import { sremote } from '@sremote/sdk';

await sremote.ready();

const helloRes = await sremote.hello({ timeout: 2500 });
if (!helloRes.ok) {
  // Show a built-in, customizable install prompt
  sremote.showInstallModal();
} else {
  const res = await sremote('#bilibili-iframe').lenient().play();
  if (!res.ok) {
    console.warn('Playback failed:', res.error);
  }
}
```

---

## 3. Listening to Cross-Origin Events

Once connected, subscribe to playback events the same way as in-page players:

```javascript
sremote.on('play', ({ instanceId, state }) => {
  console.log(`Player ${instanceId} started at ${state?.currentTime}s`);
});

sremote.on('timeupdate', ({ instanceId, state }) => {
  console.log(instanceId, state?.currentTime, state?.duration);
});
```

---

## 4. Pairing with `@sremote/ready2use`

For SDK-less platforms like Bilibili, Rumble, Kick, or Streamable, `@sremote/ready2use` can still mount the iframe cleanly (`adapter: null`), and the Userscript takes over remote control automatically once installed.

---

## Next Steps
- Check which platforms need the Userscript in the [Compatibility Matrix](../advanced/compatibility-matrix.md).
- Learn how to coordinate multiple players in [Multi-Instance Management](../advanced/multi-instance-management.md).
