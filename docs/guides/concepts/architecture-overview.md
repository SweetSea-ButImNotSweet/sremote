# Architecture Overview

**SRemote** is an open-source ecosystem designed to solve a fundamental challenge: **How can your web application securely and consistently communicate with, control, and synchronize any media player (video/audio) nested inside an `<iframe>` or mounted on the page?**

---

## 1. The Core Problem: "Why SRemote?"

If you have ever integrated and controlled third-party video or audio players, you know the frustration:

> *"Imagine you need to build a web application that embeds **YouTube, SoundCloud, NicoNico, and Bilibili** side-by-side:  
> - **YouTube** requires loading their `iframe_api` script and calling `player.seekTo()`.  
> - **SoundCloud** requires the Widget API with its own unique event protocol.  
> - **NicoNico** communicates via Japanese postMessage schemas.  
> - The final blow: **Bilibili provides no player SDK whatsoever** for external web controllers!  
> 
> Each provider has its own distinct API, the Same-Origin Policy blocks direct DOM access, and audio streams collide uncontrollably. Eliminating these headaches is exactly why SRemote was created."*

### Key Obstacles Every Frontend Developer Faces:
1. **Severely Fragmented APIs**: Every platform requires a distinct SDK. One calls it `seekTo()`, another `setCurrentTime()`, and another `seek()`.
2. **The Same-Origin Policy (CORS) Wall**: Modern browsers strictly block any attempt from the parent page to access or inspect the DOM inside cross-origin `<iframe>` elements:
   ```
   ❌ DOMException: Blocked a frame with origin "https://my-app.com" from accessing a cross-origin frame.
   ```
3. **Lack of Centralized Orchestration**: No built-in mechanism exists to automatically coordinate multiple players (e.g., pausing background music when a hero video plays, or muting a feed group at once).
4. **Helplessness with View-Only Embeds**: Platforms like Bilibili and many embed-only players only provide iframes for visual playback, offering no remote Play/Pause API for external sites.

---

## 2. v5.0.0 Monorepo & Dual-Engine Architecture

SRemote v5.0.0 is structured as a modular monorepo with strict package boundaries and a **Dual-Engine** runtime:

```mermaid
flowchart TD
    subgraph ParentApp["Your Web Application (Parent Web App)"]
        App["React / Vue / Svelte / Next.js / Vanilla JS"]
        SDK["@sremote/sdk (SRemoteClient + Drivers + Fluent API)"]
        Ready2Use["@sremote/ready2use (22 Provider Presets)"]
        Shared["@sremote/shared (ACTION_REGISTRY, API_SPEC, Protocol, FSM, TagManager)"]
        App --> SDK
        App --> Ready2Use
        Ready2Use -.->|Registers Adapter| SDK
        SDK --> Shared
    end

    subgraph BrowserContext["User's Browser Context"]
        UserscriptParent["Userscript Parent Transport"]
        SDK -.->|Driver Handshake + PACKET_TYPE Envelopes| UserscriptParent
    end

    subgraph ThirdPartyIframes["Third-Party Iframes (Cross-Origin)"]
        subgraph IframeA["Iframe A (e.g. YouTube)"]
            AgentA["Userscript Iframe Controller A"]
            VideoA["HTML5 Video / YT.Player"]
            AgentA --> VideoA
        end
        subgraph IframeB["Iframe B (e.g. Spotify)"]
            AgentB["Userscript Iframe Controller B"]
            AudioB["HTML5 Audio / Spotify Player"]
            AgentB --> AudioB
        end
    end

    UserscriptParent -->|Dedicated 1-to-1 MessagePort| AgentA
    UserscriptParent -->|Dedicated 1-to-1 MessagePort| AgentB
```

### Package Responsibilities:
1. **Shared Core Contracts (`@sremote/shared`)**:
   - Split cleanly into **`@sremote/shared/public`** (stable contracts: `ACTION_REGISTRY`, `API_SPEC`, `PACKET_TYPE`, `packet`, `ERROR_CODE`, `ok`, `fail`, `isActionResult`, `SREMOTE_ACTIONS`, `SREMOTE_EVENTS`, `MEDIA_EVENTS`) and **`@sremote/shared/internal`** (monorepo internals: `actions`, `createCanonicalEventBus`, `EventNormalizer`, `createTagManager`, `InstanceManager`, `createFSM`).
   - `API_SPEC` + `installApiCommands()` act as the single source of truth generating root playback methods across `SRemoteClient`, `FluentInstance`, and `FluentGroupInstance`.
2. **Universal Client SDK (`@sremote/sdk`)**:
   - Unified `_interact()` / `execute()` pipeline routing commands through `AdapterDriver`, `BridgeDriver`, `DomDriver`, and `MediaSessionDriver`.
   - Every command settles with a strict **`ActionResult<T>`** (`{ ok, data, error }`) instead of throwing or returning inconsistent shapes (only `FluentInstance` strict mode throws on `res.ok === false`).
   - Provides 1-to-N tagging via `TagManager` (`sremote(target).tag()`, `data-sremote-tag`), fluent chaining (`sremote('#hero').play().volume(0.8)`), and group broadcasting (`sremote.all()`).
3. **Userscript Engine (`@sremote/userscript`)**:
   - Installed in the user's browser (Tampermonkey, Violentmonkey, etc.) and discovered via `Symbol.for('__sremote_native_driver__')` and `sremote:driver:ready` without overwriting `window.sremote`.
   - Bridges cross-origin iframes over dedicated 1-to-1 `MessagePort` channels using immutable `PACKET_TYPE` envelopes.
4. **Ready2Use Presets (`@sremote/ready2use`)**:
   - Tree-shakeable subpath presets (`@sremote/ready2use/youtube`, `@sremote/ready2use/vimeo`, etc.) defined as plain `{ name, setup }` descriptors and mounted via `mount()` / `create()`.

---

## 3. Three Automatic Operating Modes (`client.mode`)

Upon initialization, `@sremote/sdk` probes the environment and engages one of three operating modes:

```javascript
import { createSRemote, sremote } from '@sremote/sdk';

// Approach 1: Directly use the sremote singleton (Recommended)
await sremote.ready();
console.log('Current Operating Mode:', sremote.mode);

// Approach 2: Customize configuration via createSRemote
const client = createSRemote({
  timeout: 3000,
  fallbackToDom: true,
  eventDialect: 'sremote', // 'html5' | 'sremote' | 'vivid'
});
await client.ready();
```

| Mode (`client.mode`) | Trigger Condition | Control Mechanism |
| :--- | :--- | :--- |
| **`'userscript'`** | The browser has the SRemote Userscript installed | Bypasses all cross-origin barriers with full control over all cross-domain iframes. |
| **`'dom-direct'`** | Same-origin iframes or `<video>` / `<audio>` elements hosted directly on the main page | Controls media directly through `DomDriver` / `AdapterDriver` without requiring users to install a Userscript. |
| **`'unsupported'`** | Cross-origin iframe and no Userscript is present in the browser | Direct control is restricted by CORS. Call `client.showInstallModal()` to display a customizable install prompt. |

---

## 4. Four Progressive Implementation Levels

To guide your implementation based on exact application needs, the guides are organized into 4 practical use cases:

1. **Use-case 1 (Recommended for most apps)**: Use **`@sremote/ready2use`** to embed 22 popular platforms (YouTube, Vimeo, Spotify...). Runs immediately via third-party official SDKs without requiring a Userscript.
2. **Use-case 2**: Write a **Custom Adapter** or plain `{ name, setup }` provider descriptor for an in-house or specialized player.
3. **Use-case 3**: Use SRemote to orchestrate native `<video>` / `<audio>` elements directly on your site (**Same-Origin Direct Media**).
4. **Use-case 4**: Control complex, cross-origin iframes by combining with the **Userscript Engine**.

---

## ⏭️ Next Steps
- Read [Adapter Standardization & Event Lifecycle](./adapter-and-lifecycle.md) to understand how SRemote normalizes playback operations and event dialects.
- Explore [FSM Architecture](../fsm-architecture.md) and [Protocol Envelope Architecture](../protocol-envelope-architecture.md).
