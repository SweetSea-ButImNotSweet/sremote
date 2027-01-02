# 🔮 Future of SRemote

This document outlines the evolutionary ideas, architectural vision, and roadmap milestones for the SRemote monorepo ecosystem (`@sremote/sdk`, `@sremote/ready2use`, `@sremote/userscript`, and future packages).

> 💡 **Core Philosophy**: Prioritize developer ergonomics (DX), bulletproof cross-origin security & UX clarity, broad B2B/B2C & social provider coverage, rigorous real-world end-to-end testing, and progressive desktop webview unification before stepping into competitive enterprise showcases.

---

## 🔧 Version 6.1 — Internal Structural Refactors (11 Class Encapsulation Candidates)

Non-breaking internal cleanups deferred from v6.0 to avoid pre-release regression risk.

> [!NOTE]
> When converting the stateful factories below to ES6 `class`es, methods detached and passed as callbacks (marked with **`this`-scope note**) must use arrow class fields (`method = () => {}`) or `.bind(this)` to avoid losing `this`:
> - `packages/userscript/src/parent/transport/handshake.js` (`onDiscover: handshake.discover` in `parent/transport/index.js`)
> - `packages/userscript/src/iframe/transport.js` & `iframe/dispatcher.js` (`sendSyn`, `handleSynAck`, `dispatchPortMessage`, `dispatchWindowMessage` passed via `ctx` / `window.addEventListener` in `iframe/index.js`)
> - `packages/userscript/src/parent/kernel.js` (`dispatchCommand` / `triggerPendingWakeup` passed to `HostBridge` & `createCommandDispatcher`)
> - `packages/ready2use/src/index.js` (`mountContext.load` / `loadFn.call(loadOwner, ...)` in `core/media-swapper.js`)

- [ ] **`CommandQueue` (`packages/userscript/src/parent/queue.js`)**: Replace module-level `pendingCommandQueue` and `pendingCmds` globals with an instance-scoped class owned by `ParentKernel` so `ParentKernel.destroy()` cleanly fails and clears all pending commands.
- [ ] **`IframeAgent` (`packages/userscript/src/iframe/index.js`)**: Consolidate `initIframeAgent` closure state (`mediaPort`, `observer`, `instanceId`, `livenessScheduled`) and the `ctx` getter/setter bag into an `IframeAgent` class mirroring `ParentKernel`.
- [ ] **`MountedProvider` (`packages/ready2use/src/index.js`)**: Unify `mountContext`, `destroyInstance`, and `MediaSwapper` ownership into a single lifecycle class instead of syncing `mountContext.currentResult` manually.
- [ ] **`IframeTransport` (`packages/userscript/src/iframe/transport.js`)**: Convert `createIframeTransport` (`fsm`, `currentSessionId`, `synTimer`, `synRetryCount`) to a class.
- [ ] **`MediaResolver` (`packages/userscript/src/iframe/media-hunter.js`)**: Convert `createMediaResolver` (active media element/type & pool) to a class.
- [ ] **`RpcRegistry` (`packages/userscript/src/iframe/rpc.js`)**: Convert `createRpcRegistry` (`customRpcActions` map) to a class.
- [ ] **`MediaEventEmitter` (`packages/userscript/src/iframe/event-emitter.js`)**: Convert `createMediaEventEmitter` (`WeakSet` & teardown listeners) to a class.
- [ ] **`ParentTransport` (`packages/userscript/src/parent/transport/index.js`)**: Convert `createParentTransport` (orchestrating handshake, DOM lifecycle, and heartbeat) to a class.
- [ ] **`HandshakeHandler` (`packages/userscript/src/parent/transport/handshake.js`)**: Convert `createHandshakeHandler` (`pendingSynQueue`) to a class.
- [ ] **`DomLifecycle` (`packages/userscript/src/parent/transport/dom-lifecycle.js`)**: Convert `createDomLifecycle` (`MutationObserver` & reap timers) to a class.
- [ ] **`PlayerJsAdapter` (`packages/ready2use/src/core/playerjs-adapter.js`)**: Convert `createPlayerJsAdapter` (ready state, volume normalization, listeners, and `destroy()`) to a class.

---

## 🌐 Version 7.0 — B2B / B2C Video Services & Full Social Media Sweep

Expand `@sremote/ready2use` across B2B/B2C video hosting platforms and remaining media/social embeds before locking everything down with E2E testing.

- [ ] **B2B / B2C Video Services**:
  - **Free-Tier / No-Card Trial Verified Providers**: Integrate and verify platforms with free tiers or no-credit-card dev sandboxes/trials:
    - *Free Tier (no card)*: **Mux**, **Gumlet**, **Wistia**, **Loom**, **Vidyard**, plus candidates **Cloudinary**, **Kinescope**, **FastPix**.
    - *No-Card Trial / Limited Sandbox*: **Bunny Stream** (14-day trial, no card), **SproutVideo** (30-day trial, no card), **VdoCipher** (30-day trial, no card, DRM), **api.video** (sandbox: 30s max, watermark, 24h retention).
  - **Docs-Based (As-Is) Paid Providers**: Implement adapters strictly from official documentation for paid-only / card-required / sales-gated enterprise platforms (e.g., **Cloudflare Stream**, **JW Player**, **Brightcove**, **Kaltura**, **Cincopa**), clearly labeled *"Written based on the given docs as-is"* until live verification is possible.
- [ ] **Remaining Social & Media Platforms**:
  - Sweep and integrate remaining niche streaming services, podcast networks, and regional video hosts.
- [ ] **B2B & White-label Integration Tooling**:
  - Enhanced compliance, enterprise custom branding hooks for permission prompts, and headless configurations for business embeds.

---

## 🧪 Version 7.x — Real-World E2E Test Suite & Comprehensive Documentation Audit

Ensure rock-solid stability across core cross-origin bridging and live B2B/B2C embeds before venturing onto desktop platforms.

- [ ] **Playwright Cross-Origin E2E Test Suite**:
  - **Core Offline E2E**: Real browser automation running distinct local origins (e.g. `http://localhost:3000` parenting `http://127.0.0.1:8080`) for `postMessage` handshakes, `MessagePort` lifecycle, disconnect recovery, permission persistence, and event emission without brittle mocks.
  - **Real-Provider Smoke Suite**: Automated E2E verification against live B2B/B2C & public embeds (prioritizing embed-friendly services less prone to anti-bot/CAPTCHA gates).
- [ ] **Provider Regression Suite**:
  - Periodic smoke testing against third-party player embeds to catch DOM/API changes from platforms early.
- [ ] **Full Documentation Audit & Polish**:
  - Systematically review, update, and align all multilingual guides, API references, recipes, and live demo sandboxes.

---

## 🖥️ Version 8.0 — Dedicated Desktop Environment (`@sremote/desktop`)

Expand SRemote beyond browser tabs into hybrid desktop applications.

- [ ] **`@sremote/desktop` Package**:
  - Dedicated helpers and adapters for desktop webview containers:
    - **Electron**: Interceptors and preload scripts leveraging `webContents.executeJavaScript` / `session.webRequest` to bypass CORS and iframe barriers natively (needs dedicated handling for PiP and Fullscreen cases later).
    - **Tauri**: IPC bridge leveraging custom Webview windows and native event emitters (needs dedicated handling for PiP and Fullscreen cases later).
- [ ] **Starter Templates & Recipes**:
  - Ready-to-use desktop dashboard examples managing multi-stream media playback.

---

## 🛠️ Version 9.0 — Real-Life Mock Use-Cases & Vertical Showcase Suite

Build a comprehensive suite of real-world end-user application mockups demonstrating SRemote as the core media coordination engine across distinct industries:

- [ ] **EduSync LMS (EdTech Showcase)**:
  - Mock interactive e-learning platform embedding YouTube/Vimeo lecture streams.
  - SRemote enforces study discipline: auto-pauses when students switch tabs to answer quizzes, synchronizes note timestamps, and prevents forward scrubbing until checkpoints are passed.
- [ ] **SyncTheater (Social & Watch Party Showcase)**:
  - Virtual cinema room synchronizing cross-origin player playback among multiple users via WebSockets/WebRTC.
  - SRemote captures frame-accurate playback events and rebroadcasts sub-100ms sync commands across viewer iframes.
- [ ] **LyricalFlow (Karaoke & Language Learning Showcase)**:
  - Real-time lyrics scrolling and singing coach app driven by Spotify, SoundCloud, or YouTube embeds.
  - SRemote provides frame-accurate `timeupdate` callbacks without cross-origin blockage to render word-by-word karaoke highlights.
- [ ] **FocusDeck (Productivity & Ambient Audio Showcase)**:
  - Desktop-style Pomodoro productivity dashboard with embedded Lo-fi streaming widgets.
  - Automatic audio ducking and auto-pause when timers expire without requiring focus on the source tab.
- [ ] **VoiceMedia / A11y Controller (Accessibility Showcase)**:
  - Hands-free, voice/shortcut-driven media controller designed for visually impaired or motor-disabled users.
  - Seamlessly translates global accessibility triggers into unified commands across any video provider on page.

---

## 🏆 Version 9.1 — Innovation Contests (Cuộc thi Sáng tạo KHCN), Commercial Outreach & Monetization

Once the platform is battle-tested, fully documented, and backed by the real-world mock showcases in v9.0:

- [ ] **Science & Tech Innovation Competitions (Cuộc thi Sáng tạo KHCN)**:
  - Prepare technical solution dossier & live presentation leveraging the v9.0 vertical showcases as living proof of concept (SOP handling, FSM MessagePort transport, Selective Event Fallback, accessibility & educational impact).
  - Submit SRemote to regional and national Science & Technology Innovation competitions.
- [ ] **Outreach & Client Acquisition**:
  - Actively pitch and onboard prospective enterprise clients, e-learning platforms, and accessibility software creators.
- [ ] **Open Source Sponsorship & Donation Channels**:
  - **Individual Backers**: GitHub Sponsors, Buy Me a Coffee, Ko-fi, and local payment methods (Momo / VNPay).
  - **Corporate & Open Collective**: Open Collective and Polar.sh for organizational grants and sponsorships.

---

## 🚀 Version 10.0 — Official Web Extension Companion

Graduate from userscript-only bridging to an official, store-distributed browser extension.

- [ ] **Manifest V3 Extension Package (Chrome Web Store & Firefox Add-ons)**:
  - One-click install for mainstream users without requiring Tampermonkey or Violentmonkey.
  - Native communication bridge using `externally_connectable` / extension messaging for enhanced security and tighter browser integration.

---

## 🎮 Side Quest / Satellite Projects

Independent applications and demo vessels in the ecosystem that fuel SRemote's development and serve as real-world origin stories:

- [ ] **Flagship Showcase & Origin Backstory (PJSK Music Player)**:
  - **Algorithm & Asset Adapter Update**: Refresh indexing and parser algorithms to adapt to the new `sekai.best` filesystem structure.
  - **Copyright & Compliance Hardening**: Strip proprietary internal assets and hide sensitive audio extraction/playback features to ensure strict copyright compliance for public competitions and showcases.
  - **Live Proof of Concept**: Serve as the flagship demonstration app proving SRemote's real-world power to sync and control third-party media embeds seamlessly.
