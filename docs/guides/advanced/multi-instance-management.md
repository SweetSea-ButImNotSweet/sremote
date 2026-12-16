# Multi-Instance Management & Tagging

In complex web applications (such as multi-screen e-learning platforms, media aggregator dashboards, or e-commerce feeds with product videos), multiple media players frequently coexist on a single page.

The **`sremote.instances`** namespace provides comprehensive tools to inspect, address, and synchronize playback across all active players.

---

## 1. Retrieve Active Connected Instances

To inspect which players are currently registered and online:

```javascript
import { sremote } from '@sremote/sdk';

// Returns an array of all connected instance IDs
const activeInstances = sremote.instances.list();
console.log('Connected players:', activeInstances);
// Output: ['sv_youtube_1', 'sv_vimeo_2', 'slot_course_intro']
```

---

## 2. Tagging & Group Control (1-to-N)

Instead of memorizing generated IDs, assign human-readable tags to any selector, element, or group of players:

```javascript
// Tag multiple elements under one group name:
sremote.instances.tag('.feed-video', 'feed');

// Pause all players tagged 'feed' at once:
await sremote('feed').pause();
```

If you need exclusive playback (pausing other players when one starts), you can implement it in a few lines with `sremote.on('play', ...)`:

```javascript
sremote.on('play', ({ instanceId }) => {
  for (const inst of sremote.instances.list()) {
    if (inst.instanceId !== instanceId) {
      sremote.pause(inst.instanceId);
    }
  }
});
```

---

## 3. Declarative Tagging via `data-sremote-tag`

By default, players receive generated instance IDs (e.g. `sv_youtube_1a2b3c`). For cleaner application architecture and tests, attach semantic tags directly in HTML or via `sremote.instances.tag()`:

```html
<iframe src="..." data-sremote-tag="hero-player featured"></iframe>
<audio src="..." data-sremote-tag="podcast-player"></audio>
```

```javascript
// Or tag dynamically via JavaScript:
sremote.instances.tag('#video-header', 'hero-player');
sremote.instances.tag('#sidebar-podcast', 'podcast-player');

// Target directly via tag or CSS selector:
await sremote('hero-player').play();
await sremote('podcast-player').volume(0.5);

// Or chain directly with a DOM selector:
await sremote('#video-header').play().seek(10);
```

---

## 4. Inspecting Individual Instance State

You can inspect the latest state snapshot of any specific instance:

```javascript
const state = sremote.instances.get('hero-player')?.state;

if (state) {
  console.log('Player state snapshot:', {
    paused: state.paused,
    currentTime: state.currentTime,
    duration: state.duration,
    volume: state.volume
  });
}
```

---

## 5. Multi-Instance Broadcasting (`sremote.all`)

Introduced in SRemote 4.0, `sremote.all(selector?)` lets you dispatch commands simultaneously across multiple players (e.g. global "Pause All", "Mute All" dashboard actions, or batch-controlling a subset of players sharing a CSS class):

```javascript
// 1. Pause every player on the page and lower volume to 0.3:
await sremote.all()
  .pause()
  .volume(0.3)
  .tap(states => console.log(`Simultaneously controlled ${states.length} players`));

// 2. Or broadcast only to players matching a CSS selector:
await sremote.all('.course-video').mute(true);

// 3. Read snapshot states across the entire group:
const allStates = sremote.all().state; // Array of SRemoteMediaState[]
```

`sremote.all()` returns a `FluentGroupInstance` executing commands in parallel via `Promise.allSettled`, supporting intermediate inspection via `.tap(states => ...)`, snapshot array `.state`, and bulk lifecycle cleanup via `.destroy()`.

---

## 💡 Comparing the 3 Coordination Models

| Paradigm | Signature | When to Use? |
| :--- | :--- | :--- |
| **Scoped** | `sremote('#player-1').play()` | Precise control of a single targeted player. |
| **Exclusive (Event-driven)** | `sremote.on('play', ...)` | Prevents audio overlap: playing A pauses other active instances. |
| **Broadcasting** | `sremote.all('.videos').pause()` | Batch actions executed across multiple players in one fluent call. |

---

## ⏭️ Next Steps
- Learn how to diagnose connection issues in [Troubleshooting & Debugging Guide](./troubleshooting-and-debugging.md).
- See the full [Compatibility Matrix](./compatibility-matrix.md) across all 22 supported services.
