# Architecture Overview

**SRemote** gives your web application one consistent, safe API to control and synchronize media players—whether they live directly on your page, inside a same-origin `<iframe>`, or inside a cross-origin `<iframe>`.

---

## 1. The Problem SRemote Solves

Controlling multiple embedded players from a single web app typically runs into four friction points:

1. **Fragmented APIs**: Every platform ships its own SDK and method names (`seekTo()`, `setCurrentTime()`, `seek()`) and its own event format.
2. **Same-Origin Policy (CORS)**: Browsers block your page from touching the DOM inside cross-origin `<iframe>` embeds.
3. **No Built-in Orchestration**: Coordinating multiple players (pause background audio when a hero video plays, mute a group at once) requires ad-hoc glue code.
4. **Embed-Only Players**: Some platforms provide an `<iframe>` for viewing without exposing any public JavaScript control API.

SRemote wraps all of these behind a unified fluent API (`sremote('#player').play().volume(0.8)`) with consistent `{ ok, data, error }` results (`ActionResult<T>`).

---

## 2. How the Pieces Fit Together

Most applications only interact with two packages—**`@sremote/sdk`** and optionally **`@sremote/ready2use`**—while the **Userscript** acts as a browser-side bridge when cross-origin access is needed.

```mermaid
flowchart TD
    subgraph AppLayer["1. Your Web App"]
        App["React / Vue / Svelte / Next.js / Vanilla JS"]
        SDK["@sremote/sdk (Unified Fluent API)"]
        Ready2Use["@sremote/ready2use (30+ Provider Presets)"]
        App --> SDK
        App --> Ready2Use
        Ready2Use -.->|Registers Adapter| SDK
    end

    subgraph ControlLayer["2. Control Path"]
        Direct["Direct DOM / Provider SDK Adapter"]
        Bridge["SRemote Userscript (Cross-Origin Bridge)"]
        SDK --> Direct
        SDK -.->|Dedicated MessagePort| Bridge
    end

    subgraph PlayersLayer["3. Media Players"]
        Native["Native &lt;video&gt; / &lt;audio&gt; / Same-Origin Iframes"]
        Embeds["Third-Party SDK Embeds (YouTube, Vimeo, B2B...)"]
        CrossOrigin["Cross-Origin Iframes without Public SDK"]
        Direct --> Native
        Direct --> Embeds
        Bridge --> CrossOrigin
    end
```

### Key Building Blocks
- **`@sremote/sdk`**: The universal client SDK. Provides fluent chaining (`sremote(target)`), group controls (`sremote.all()`), 1-to-N tagging, normalized events, and strict `ActionResult<T>` outcomes.
- **`@sremote/ready2use`**: Ready-to-use, tree-shakeable presets for **30+ provider presets** (consumer, social, and experimental B2B video hosts) mounted via `mount()` or `create()`. Works right away without requiring users to install a Userscript.
- **`@sremote/userscript`**: Optional browser extension-style companion (Tampermonkey / Violentmonkey). Unlocks full control over cross-origin iframes that block direct DOM access or expose no SDK.

---

## 3. Per-Target Routing (How Commands Find Their Player)

SRemote does **not** lock your whole page into a single global mode. On the same page, one player can use a third-party SDK adapter, another can use direct DOM control, and a third can go through the Userscript bridge.

For each target you control, `@sremote/sdk` picks the best available path:

| Priority | Path | Best For |
| :---: | :--- | :--- |
| **1** | **Registered Adapter** (`@sremote/ready2use` or custom) | Third-party SDK players (YouTube, Vimeo, Spotify, B2B hosts, etc.). Works without a Userscript. |
| **2** | **Userscript Bridge** | Cross-origin iframes that block DOM access and expose no public SDK. |
| **3** | **Direct DOM** *(when `fallbackToDom: true`, the default)* | Native `<video>` / `<audio>` tags and same-origin iframes on your page. |

```javascript
import { createSRemote, sremote } from '@sremote/sdk';

await sremote.ready();

// Handle unsupported / blocked targets per action via ActionResult
const res = await sremote('#external-iframe').lenient().play();
if (!res.ok) {
  console.warn('Could not control target:', res.error);
  sremote.showInstallModal();
}

// Or customize client behavior
const client = createSRemote({
  timeout: 3000,
  fallbackToDom: true,
  eventDialect: 'sremote', // 'html5' | 'sremote' | 'vivid'
});
```

> **Note on `client.mode`:** For quick manual debugging, `client.mode` still exists in v5.0.0 (`'detecting' | 'userscript' | 'dom-direct' | 'unsupported'`), but do **not** rely on it for application branching—it only reflects high-level environment availability (for example, `'dom-direct'` is reported whenever `fallbackToDom` is `true`, even if a specific target is a cross-origin iframe). Always check per-action `ActionResult<T>` instead.

---

## 4. Three Progressive Use Cases

Start with the simplest tier that fits your app:

1. **In-Page Control**: Mount **30+ provider presets** via `@sremote/ready2use` or orchestrate native `<video>` / `<audio>` tags directly on your page—no Userscript needed.
2. **Custom Adapter**: Wrap your own or a niche player behind a plain `{ name, setup }` descriptor.
3. **Cross-Origin Userscript**: Pair `@sremote/sdk` with the Userscript Engine to control third-party iframes that offer no public API.

---

## Next Steps
- Read [Adapter & Event Lifecycle](./adapter-and-lifecycle.md) to learn how commands and events are normalized.
