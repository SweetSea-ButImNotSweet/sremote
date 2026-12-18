# @sremote/sdk

[![npm version](https://img.shields.io/npm/v/@sremote/sdk.svg)](https://www.npmjs.com/package/@sremote/sdk)
[![license](https://img.shields.io/npm/l/@sremote/sdk.svg)](https://github.com/SweetSea-ButImNotSweet/sremote)

A client-side library for controlling embedded media players via [SRemote](https://sweetsea-butimnotsweet.github.io/sremote) or custom adapters. Can also be used standalone as a unified abstraction layer across different player SDKs without requiring the SRemote bridge.

- **Standalone**: Controls same-origin media elements via DOM or registered adapters.
- **With Userscript**: Bridges cross-origin iframes (YouTube, Bilibili, SoundCloud, etc.) across the Same-Origin Policy boundary.

> **Script Order**: Load `@sremote/sdk` before untrusted third-party scripts or iframes. When the userscript is absent, `@sremote/sdk` guards `window.sremote` with a non-writable Proxy to prevent tampering.

---

## 📖 Documentation & Links

- 📘 **Technical Documentation:** [API Guide](https://github.com/SweetSea-ButImNotSweet/sremote/blob/main/README.md)
- 🍳 **Cookbook / Embed Recipes:** [Code Samples](https://sweetsea-butimnotsweet.github.io/sremote/docs/code-samples.html)
- 🎮 **Developer Test Harness:** [Live Demo](https://sweetsea-butimnotsweet.github.io/sremote/demo/index.html)

---

## 📦 Installation

```bash
# npm
npm install @sremote/sdk

# yarn
yarn add @sremote/sdk

# pnpm
pnpm add @sremote/sdk
```

---

## 🚀 Quick Start

### 1. Basic Usage

```javascript
import { createSRemote } from '@sremote/sdk';

// Initialize the client
const remote = createSRemote({
  timeout: 2000,        // Handshake wait time (ms)
  fallbackToDom: true   // Fallback to local DOM inspection if same-origin
});

// Wait for SRemote detection
await remote.ready();

// Case A: Userscript is available (Controls cross-domain third-party iframes automatically)
if (remote.isUserscriptAvailable()) {
  await remote().play().seek(10).volume(0.8);
} else {
  // Case B: Standalone mode (Without userscript)
  // You can register custom adapters for official SDKs (YouTube, SoundCloud, Spotify, etc.)
  remote.adapters.register({
    play() { myPlayer.playVideo(); },
    pause() { myPlayer.pauseVideo(); },
    seekTo(sec) { myPlayer.seekTo(sec); }
  }, 'my_slot');

  // Control through the unified fluent interface
  await remote('my_slot').play();
}
```

### 2. Multi-Iframe Slots

When managing multiple iframes on the same page, target specific instances by passing the selector, DOM element, tag, or instance ID to `remote(target)`:

```html
<iframe id="slot-1" src="https://player.bilibili.com/..." data-sremote-id="slot_1"></iframe>
<iframe id="slot-2" src="https://www.youtube.com/..." data-sremote-id="slot_2"></iframe>
```

```javascript
// Control specific slot via Fluent API
await remote('#slot-1').play().volume(0.8);
await remote('#slot-2').pause();

// Or broadcast to multiple players at once
await remote.all('iframe').pause();
```

### 3. Listening to Playback Events

```javascript
// Listen to events from any instance
remote.on('*', (payload) => {
  console.log('Event:', payload.event, 'from instance:', payload.instanceId);
});

// Specific event listener
remote.on('timeupdate', (data) => {
  console.log(`Playback time: ${data.state.currentTime} / ${data.state.duration}`);
});
```

> **Automatic Event Deduplication & Selective Fallback**:
> When a media element is managed by an adapter (e.g. via `@sremote/ready2use` or custom adapters), `@sremote/sdk` coordinates via SRemote's **Selective Handled Events Fallback**. Events handled natively by the adapter are suppressed on the DOM listener, while unhandled natural events (such as `timeupdate`) are safely forwarded without duplicates.

---

### 4. Userscript Installation Modal
 
 Displays a modal prompting users to install the userscript if cross-origin bridging is needed:

```javascript
import { createSRemote, showInstallModal } from '@sremote/sdk';

const remote = createSRemote();
await remote.ready();

// Check if userscript is missing and show install prompt
if (!remote.isUserscriptAvailable()) {
  remote.showInstallModal({
    userscriptUrl: 'https://raw.githubusercontent.com/SweetSea-ButImNotSweet/sremote/main/dist/sremote.user.js',
    onClose: ({ success }) => console.log('Modal closed, activated:', success),
    onSuccess: () => console.log('Userscript detected!')
  });
}
```

---

## 🛠️ API Overview

### Core Functions

- **`createSRemote(options?)`**: Initializes a new `SRemoteClient` instance (supports `timeout`, `fallbackToDom`, `passkey`).
- **`showInstallModal(options?)` / `promptUserscript(options?)`**: Displays the interactive companion userscript installer guide modal.

### Client Methods Summary

| Category | Key Methods |
| :--- | :--- |
| **Lifecycle & Status** | `.ready()`, `.isUserscriptAvailable()`, `.status(id?)`, `.list()` |
| **Playback Controls** | `.play(id?)`, `.pause(id?)`, `.toggle(id?)`, `.stop(id?)` |
| **Track & Audio** | `.seek(offset, id?)`, `.seekTo(time, id?)`, `.volume(val, id?)`, `.mute(state?, id?)`, `.speed(rate, id?)` |
| **Adapters & Custom Drivers** | `.adapters.register(adapter, id?)`, `.adapters.get(id?)`, `.adapters.unregister(id?)` |
| **Events** | `.on(event, handler)`, `.off(event, handler)` |

> 📖 **Full API Reference & TypeScript Definitions:**  
> For detailed parameters, return types, payload schemas, and advanced configuration options, see the [SRemote Technical Documentation](../../docs/content/api/en/README.md) or explore the [Cookbook Recipes](https://sweetsea-butimnotsweet.github.io/sremote/docs/code-samples.html).

---

## 📄 License

LGPL-3.0 © [SweetSea-ButImNotSweet](https://github.com/SweetSea-ButImNotSweet)