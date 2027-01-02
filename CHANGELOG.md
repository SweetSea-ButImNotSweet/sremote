# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

---

## [6.0.0] - 2027-01-01

### ⚠️ Migration Guide (v5.x → v6.0.0 Element-First)
v6.0.0 replaces public string `instanceId` and `data-sremote-id` with **Element / Object reference** identity (`WeakMap` + `FluentInstance` handles). See [MIGRATION.md](./MIGRATION.md) for full before/after upgrade tables.

### ⚠️ Breaking Changes
- **Element-First Identity (Removed Public `instanceId` & `data-sremote-id`)**:
  - Replaced public `instanceId` and auto-generated `sv_...` / `dom_media_...` IDs across `@sremote/shared`, `@sremote/sdk`, `@sremote/userscript`, and `@sremote/ready2use` with **Element / Object reference** identity (`WeakMap` + internal ephemeral `channelToken` strictly for IPC transport).
  - Updated `@sremote/userscript` Parent ↔ Cross-origin Iframe handshake (`handshake.js`) to pair via `event.source === iframe.contentWindow` directly against `HTMLIFrameElement` without `data-sremote-id` or `window.name` `sremote_id=` attributes, and dropped nested-iframe (iframe-inside-iframe) support.
  - Migrated `@sremote/ready2use` (`index.js`, `dom-utils.js`, `media-swapper.js`, and all providers) to drop `instanceId` from `create()`/`mount()` results, lifecycle events, and `setup(options, { domKey, container, ... })`, while allowing `name` (in `Ready2Use` options and `adapters.register(adapter, { name })`) to auto-register as a `TagManager` tag (`tag` takes precedence when both are provided).
- **Unified Private Driver Contract & Simplified Public-to-Driver Pipeline (`@sremote/sdk`, `@sremote/shared`)**:
  - Standardized the 3 private SDK drivers (`AdapterDriver`, `DomDriver`, `BridgeDriver`) on thin execution/inspection (`name`, `execute(command)`, `inspect(target)`, `destroy()`), removing `exec-helper.js` and `installApiCommands` (`packages/shared/src/api/builder.js`).
  - Added unified `resolveTarget()` & `normalizeTarget()` (`@sremote/shared/internal`) enforcing `adapter` → `tag` → `getElementById` → `element` / `querySelector` → `default` (only-one) priority once at the boundary, lifted `SRemoteCommand` normalization and local `inspect()` into `SRemoteClient`, and removed `FluentInstance.resolveTarget()`.
  - Rewrote `FluentChainBase`, `FluentInstance`, and `FluentGroupInstance` with `#private` fields, constructor callback injection, and a single module-local `ENQUEUE_STEP` symbol (zero `_` internals); extracted shared `SRemoteFluentActions` TypeScript interface and removed redundant fluent/Ready2Use APIs (`status()`, `requestFullscreen()`, `exitFullscreen()`, `isFullscreen()`, `removeCss()`, `bufferedRanges()`, `seekableRanges()`, `isLive()`, `getQualities()`, `getSubtitles()`, and Ready2Use `autoRegister`) in favor of `state` snapshots (including `fullscreen`, `qualities`, `subtitles`), `fullscreen(enable?)`, `css(null)`, and `register`, as well as removing the `'all'` magic target string.
  - Moved `DomDriver` and shared `MediaSession` hook helpers (`createMediaSessionHook`, `getMediaSessionCapabilities`) into `@sremote/shared/internal`, kept `MediaSession` fallback exclusively in `@sremote/userscript` for cross-origin iframes (with SDK routing `adapter` → `bridge` → `dom`), and made `scanDOM: false` a strict adapter-only mode disabling both `DomDriver` and `BridgeDriver`.
- **Cross-Platform Host-SDK Bridge & Two-Phase Parent Kernel (`@sremote/userscript`, `@sremote/sdk`, `@sremote/shared`)**:
  - Replaced `Symbol.for('__sremote_native_driver__')` + `createExportedApi()` (`api.js` and `handlers/{instances,lifecycle,rpc}.js`) and `sremote:driver:ready` / `sremote:client:ping` with `HOST_BRIDGE_KEY` (`'__SREMOTE_HOST__'`), `HOST_EVENTS` (`sremote:host:ready` / `sremote:host:ping`), and a unified 3-method async `SRemoteHostBridge` contract (`getCapabilities`, `invoke`, `subscribe`) compatible with Userscript, Electron `contextBridge`, and Tauri IPC.
  - Rebuilt `initParentController()` around `ParentKernel` (`standby` -> `active` -> `destroyed` lifecycle, lazy `topMediaTracker`, centralized teardown) and `host-bridge.js` (`instances.list`, `instances.remove`, `lifecycle.hello`, `lifecycle.lock`, `window.postMessage`, plus `dispatchCommand`) with centralized `validateDomainAccess` enforcement.
- **Unified Signal Protocol (`WirePacket` / `SRemoteCommand` / `SRemoteEvent`)**:
  - Replaced legacy `{ id, type, action, payload, meta }` envelopes with flat `{ type, data }` `WirePacket` across `MessagePort` and `postMessage` (`packet.parse()` strictly rejects legacy envelopes), and updated `createHandshakePacket()` / `isHandshakePacket()` to flat `{ type: 'HANDSHAKE', data: { step, sessionId, instanceId?, payload? } }`.
  - Changed `actions.run(target, command, logger)` to accept a serializable `SRemoteCommand` (`{ id, action, value?, target, source }`, normalized via `toCommand()`), replaced `normalizeIngressEvent` + `buildEventPayload` with `toEvent(rawEvent, options)`, and unified `isProgrammatic`/`causedBy` into `causedBy: string | null` backed by `withCause()` / `getCause()`.
  - Isolated `eventDialect` translation strictly to the public SDK `eventBus` boundary and adapter ingress via `toCanonical()`, removing `canonicalEvent`, `runInActionScope`, `isProgrammatic()`, and `ACTION_METHODS` proxy wrapping.
- **Removed Legacy Shims & Deprecated APIs**:
  - Removed `SRemoteClient.mode` (`'userscript'` stub), `'userscript'` driver priority alias (use `'bridge'`), `createRemoteProxy` (`remote-proxy.js` in `@sremote/ready2use`), Handshake v4 / `sremote:syn` / `synChallenge` / `assignedInstanceId` shims, `rawAdapter.strict` (use `mode: 'raw'`), and redundant URL resolver aliases.
  - Standardized `@sremote/ready2use` providers: missing `source` (`id`/`url`) throws explicitly in `youtube`, `tiktok`, `bilibili`, and `niconico`; `volume` is strictly normalized to `0..1`.
  - **Unified `@sremote/ready2use` Input Contract (`Ready2UseOptions`)**: Replaced 32 fragmented `*PlayerOptions` interfaces and 40+ duplicate option keys with a single flat `Ready2UseOptions` contract (`url`, `id`, `channel`, `playlist`, `album`, `track`, `autoplay`, `muted`, `loop`, `startTime`, `controls`, `isLive`, `theme`, `color`, `hideCover`, ...), flattened nested option bags (`playerVars`, `playerOptions`, `controllerOptions`, `tweetOptions`, `params`, `musicKitOptions`) into `<provider>_*` top-level options via `extractPrefixedOptions()` (`core/options-utils.js`), updated `url-resolver.js` and all 32 providers (clean cut, no legacy aliases), and propagated `isLive` to `remote.state.isLive` in `youtube`, `twitch`, and `apivideo`.
  - Enforced `@sremote/shared/public`, `@sremote/shared/internal`, `@sremote/shared/dom`, and `@sremote/shared/css/*` subpath boundaries and pruned unused internal exports.
  - Removed `treatAlmostEndAsEnd` (across `@sremote/shared`, `@sremote/sdk`, and `@sremote/userscript`; listen to `'almostend'` directly instead) and removed handshake-time `css` injection from `hello()` (use `sremote(target).css(...)` / `sremote.all().css(...)` via RPC after connection).

### Changed
- **Project Structure & Monorepo Cleanup**:
  - Moved userscript `vite.config.js` into `packages/userscript/vite.config.js` and updated root `package.json` scripts.
  - Standardized bilingual READMEs to `README.vi.md` (root and `packages/userscript/`) and moved internal architecture guides (`fsm-architecture.md`, `protocol-envelope-architecture.md`) into `docs/guides/concepts/` (EN & VI).
  - Cleaned up `@sremote/sdk` (`drivers/dom.js` & `guard.js` removed/inlined), `@sremote/userscript` (`parent/transport/index.js`, merged `exporter.js` into `host-bridge.js`, renamed `constants.js`, `dispatcher.js`, `media-session-core.js`, removed unreferenced `globals.d.ts`), and `@sremote/ready2use` (renamed `applemusickit.js`, added `src/providers/index.js` barrel, synced `package.json` B2B subpath exports).
  - Relocated package-specific unit tests (`two-way-channel.test.js`, `tag-manager.test.js`, `playerjs-providers.test.js`) into their respective `packages/*/test/` directories and pruned unused `dom.isValid` and duplicate `events/` validator re-exports.
- **Architecture Boundary & API Cleanup (`@sremote/shared`, `@sremote/sdk`, `@sremote/userscript`, `@sremote/ready2use`)**:
  - Unified `@sremote/shared` exports to remove duplicate short aliases and abbreviations (`toCommand`, `packet.command`, `toActionResult`, `readSnapshot`, `createEventBus`, `getNativeProperty`, `setNativeProperty`), locked the root `.` entrypoint (removed `src/index.js` and `src/index.d.ts`; require explicit `@sremote/shared/public`, `@sremote/shared/internal`, or `@sremote/shared/dom` subpaths), and synchronized `public.d.ts`, `internal.d.ts`, `dom.d.ts`, and `API_SPEC` (`protocol/schema.js`) 1:1 with the v6 runtime.
  - Broke the `events ↔ dom` circular dependency by moving `hasMediaSource` and `isValidMedia` into `dom/dom-hunter.js`, centralized `requiresSource` validation in `ACTION_REGISTRY` + `action-engine.js` (eliminating duplicate `hasSource` checks in `DomDriver` and `userscript`), and updated `load` (`validate` + `executeNative`) to accept both `string` and source option objects.
  - Converted `InstanceManager`, `EventBus`, `TagManager`, `ParentKernel`, and `MediaSwapper` into ES6 classes (`new InstanceManager(...)`, `new EventBus(...)`, `new TagManager(...)`, `new ParentKernel()`, `new MediaSwapper(...)`), removing `Object.defineProperties` shims, unused `options.tagManager`/`options.eventBus` fallbacks, and `getLatestActiveInstanceId()`, while replacing `setCurrentActiveInstanceId()` with `set currentActiveInstanceId`.
  - Consolidated `top-media.js` onto shared `DomDriver` (with `dom.watch` `onMediaRemoved` cleanup), extracted host fullscreen/iframe helpers from `SRemoteClient` into `packages/sdk/src/host-fullscreen.js`, inlined `classifyTarget` into `normalizeTarget`, and routed `FluentGroupInstance` / `FluentInstance` target matching through `resolveTarget(..., { multiple: true })` and `normalizeTarget()`.
  - Moved `ConnectionManager` from `@sremote/shared` to `@sremote/sdk/src/connection-manager.js` and removed the unimplemented `instances.query()` declaration from `@sremote/sdk/src/index.d.ts`.
  - Extracted session lock management out of `InstanceManager` into `SessionManager` (`packages/userscript/src/parent/session.js`), moved `mediasession-core.js` to `packages/userscript/src/iframe/mediasession-core.js`, and fixed `packages/userscript/src/parent/globals.d.ts`.
  - Fixed `PlayerRemoteControl` in `@sremote/ready2use/src/index.d.ts` (`capabilities()` method, `Promise` return type for `swap()`, and `SRemoteFluentInstance` inheritance), exposed `result.swap` as a callable function matching `index.d.ts` in `packages/ready2use/src/index.js`, and moved `load` onto `adapter.load` in `mux.js`.

- **Core Contract Unification (`@sremote/shared`, `@sremote/sdk`, `@sremote/userscript`)**:
  - Split `@sremote/shared` TypeScript declarations into `public.d.ts` and `internal.d.ts`, renamed `HierarchicalFSM` to `ConnectionStateMachine`, and added `CONTROL_ACTIONS`, `DEFAULT_TIMEOUTS`, and `EVENT_CATALOG` to `@sremote/shared/public`.
  - Added `bindMetadata` to `ACTION_REGISTRY`, `ACTION_MATRIX`, and `SREMOTE_ACTIONS`; standardized `ACTION_REGISTRY.*.validate()` and `actions.validate()` to return `ActionResult<T>`, and unified `ACTION_MATRIX.mute` via `resolveAdapterMuted()`.
  - Consolidated `adapter`, `dom`, and `iframe` tracking into `instanceManager` (`register()`, `has()`, `setNote()`, `toInfo()`, `list(filter?)`, `resolve()`, `dispose` hook, `destroy()`), deriving `AdapterDriver.adaptersMap` from `instanceManager.instances`.
  - Standardized multi-target fan-out in `userscript/src/parent/dispatch.js` (`summarizeBatchResults`) and enforced `INVALID_ARGUMENT` when no target is given with multiple active players across `AdapterDriver`, `DomDriver`, and `userscript`.
  - Split `userscript/src/parent/transport.js` into callback-driven `handshake.js`, `port-channel.js`, `heartbeat.js`, and `dom-lifecycle.js` (skipping idle `MutationObserver` scans and heartbeat ticks); flattened `iframe/dispatcher.js` and `iframe/controller.js`; unified `iframe/event-emitter.js` onto `events.bind({ useRVFC: true })`.
- **`@sremote/shared` & `@sremote/ready2use`**:
  - Broke the `dom-hunter.js` ↔ `action-matrix.js` circular dependency, added `actions.runMediaSession()`, deduplicated `captureMediaSnapshot()`, and simplified `origin-detector.js` (`withCause` / `getCause`).
  - Extracted shared `resolveProviderTarget()` (`url-resolver.js`), fixed `bunnystream`/`sproutvideo` query parameter drops, wired `startTime` in `dailymotion`/`niconico`, fixed `peertube` listener leak, and removed unreachable `hiddenWrapper` checks across 12 providers.
  - Updated root `npm test` to run all workspace unit tests (`tests/*.test.mjs`, `packages/*/test/*.test.js`).
- **Docs**:
  - Synced root/package READMEs (`README.md`, `README/vi.md`, `packages/sdk/README.md`, `packages/ready2use/README.md`), EN/VI API references, guides, and `docs/packages/shared.md` with v6.0.0 Element-First identity, `Ready2UseOptions`, `state.*` snapshots, and 32-provider counts.
  - Removed 10 deprecated API doc pages (20 EN/VI files) from `docs/api/` and `docs/.vitepress/config.mjs`, and updated Playground presets (`docs/.vitepress/playground/recipesData.js`) and `scripts/check-api-docs.js`.
  - Rewrote the VitePress SDK-less Sandbox and Recipes Playground core (`sremoteSession.js`, `useSandboxRuntime.js`, `useSRemoteRuntime.js`, `SdklessSandbox.vue`, `RecipesPlayground.vue`) on v6-native Element-First targeting, `ActionResult` error surfacing, real `.tag()`/`destroy()` slot lifecycles, and unified `mediaState` synchronization.

### Fixed
- **Transport, Lifecycle & Teardown**:
  - Fixed `instances.js` `getCapabilities` shadowing recursion, getter-only `transportState` `TypeError` in `terminateInstance()`, Handshake ACK vs Command ACK collision in `port-channel.js`, and pre-ACK dispatch / queue promise leaks (`executeSingleTarget`, `failPendingCommandsForInstance`, `failQueuedCommands`, `flushPendingCommands`).
  - Added `ERROR_CODE.NO_MEDIA_SOURCE` for `<video>`/`<audio>` elements with empty `src`, prevented `DataCloneError` when posting `HTMLIFrameElement` keys over `MessagePort`, prevented false-positive `noMedia` transitions on unsupported `MediaSession` actions, and hooked `MediaSession.prototype.playbackState`/`metadata` setters to sync external changes automatically.
  - Completed teardown symmetry across `AdapterDriver`, `DomDriver`, `MediaSessionDriver`, `SRemoteClient`, `ConnectionManager`, `top-media.js` (`untrackElement`), `iframe/index.js`, and `FluentInstance.off()`.
  - Fixed `ACTION_MATRIX.fullscreen.eventsToEmit` emitting `fullscreen: false` on exit, `BridgeDriver.resolve()` prioritizing resolved DOM elements for CSS selectors (`#id`, `.class`) over raw selector strings, `playerjs-adapter.js` `readyTimeout` deadlock and `supports()` false positives, `url-resolver.js` `parseTimeParam()` invalid-string handling, `FluentInstance._enqueue()` lenient retry `try/catch`, and UI/bootstrap edge cases (`modal.js`, `permission-dialog.js`, `indicator-badge.js`, `storage.js` `logLevel: 0`).
- **Provider Hardening (`@sremote/ready2use`)**:
  - Added `Number.isFinite` guards in `setVolume` / `setCurrentTime` across 13 providers, fixed `spotify` `isSeeking` guard, guarded `SC?.Widget?.Events` in `soundcloud`, fixed TDZ declarations in `facebook`/`mixcloud`/`dailymotion`/`vimeo`, added `iframe.contentWindow` source verification in `waitForIframeHandshake()`, and ensured top-level `destroy()` invokes `adapter.destroy()`.
- **Pre-6.0 Final Audit Stabilization (`@sremote/shared`, `@sremote/sdk`, `@sremote/ready2use`, `@sremote/userscript`)**:
  - Added `ERROR_CODE.NOT_CONNECTED` and updated `SRemoteClient` (`connection-manager.js`, `client.js`) to fail queued/subsequent commands immediately when `scanDOM: false` times out (`TransportState.TERMINATED`), avoided duplicate `target` normalization and repeated `lifecycle.hello` on `.on()`, and synced `packages/sdk/src/index.d.ts` (removed unused `driverPriority` and catch-all index signatures; added `queueTimeout`, `fsm`, `learnMoreUrl`, `learnMoreText`).
  - Replayed `ready2use` `earlyEvents` after `adapters.register()` so setup-time events reach listeners, suppressed duplicate `provider:ready` during Hot DOM Swap (firing once with `swap: true`, and never on in-place `load()`), and removed redundant `adapter.destroy()` calls when `customDestroy()` is defined.
  - Fixed `userscript` `iframe/index.js` `pagehide` teardown to emit `'disconnect'` before closing `mediaPort`, routed `bindMetadata` through `ActionResult<T>`, migrated `iframe/transport.js` onto `ConnectionStateMachine`, aligned `parent/dispatcher.js` & `host-bridge.js` onto `resolveTarget` and `CONTROL_ACTIONS`, and removed the dead `bridge_message` handler.

---

## [5.1.0] - 2026-12-20

### Deprecated
- **`@sremote/sdk` — `SRemoteClient.mode` / `SRemoteClientMode`**:
  - Deprecated `client.mode` (`SRemoteClientMode`) ahead of full removal in **v6.0**.
  - Removed all internal mode detection/mutation logic from `client.js` (including `adapters.register()`, `ready()`, and routing checks now using `bridgeDriver.isAvailable()` / `options.fallbackToDom` directly).
  - Kept `this.mode = 'userscript'` as a frozen constant stub during v5.x; rely on per-action `ActionResult<T>` (`res.ok` / `res.error`) instead.

### Added
- **`@sremote/ready2use` — Experimental B2B Video Providers (Unverified)**:
  - Added `playerjs-adapter.js` (zero-dependency `postMessage` helper for the Embedly `player.js` protocol) and 10 experimental, docs-based (`experimental: true`) B2B video providers: `mux`, `gumlet`, `bunnystream` (alias `bunny`), `loom`, `wistia`, `vidyard`, `apivideo` (alias `api.video`), `sproutvideo`, `vdocipher`, and `kinescope`.

### Fixed
- **`@sremote/ready2use` — `soundcloud` provider**:
  - Added `normalizeSoundCloudTrackUrl()` to normalize VocaDB-style `<id> <path>` strings and numeric track IDs into valid SoundCloud URLs / `api.soundcloud.com/tracks/<id>` endpoints in both `setup()` and `load()`.
  - Mounted the SoundCloud `iframe` into `options.container` before calling `SC.Widget(iframe)` so the widget binds cleanly to a connected DOM element.

### Changed
- **Docs**:
  - Rewrote `architecture-overview.md` (EN + VI) around per-target routing and `30+ provider presets` (replacing the old global `client.mode` section).
  - Updated `adapter-and-lifecycle.md` (EN + VI): aligned `isPaused()` → `paused()` and `22` → `30+` platforms.
  - Streamlined **Use Cases** (EN + VI) from 4 pages down to 3 (`01-in-page-control.md`, `02-custom-player-adapter.md`, `03-cross-origin-userscript.md`), removing obsolete `client.mode` / `'dom-direct'` wording and updating all sidebar/cross links.
  - Hidden internal architecture docs (`fsm-architecture.md`, `protocol-envelope-architecture.md`) from the public VitePress sidebar while keeping the files in repo for reference.

---

## [5.0.0] - 2026-12-18

### ⚠️ Migration Notice (v4.x → v5.0.0)
v5.0.0 **drops all v4.x backward-compatibility shims** and moves to a **100% Fluent Public API** with strict Public/Internal encapsulation. See [MIGRATION.md](./MIGRATION.md#v4x--v500) for full before/after mapping tables.

1. **Root Playback, Inspection, CSS, RPC & Scoped Instance Methods Removed**:
   - All root playback/inspection methods on `SRemoteClient` / `sremote` (`play`, `pause`, `toggle`, `stop`, `seek`, `seekTo`, `seekToLive`, `volume`, `mute`, `speed`, `quality`, `getQualities`, `subtitle`, `getSubtitles`, `shuffle`, `repeat`, `next`, `previous`, `pip`, `fullscreen`, `requestFullscreen`, `exitFullscreen`, `isFullscreen`, `bufferedRanges`, `seekableRanges`, `isLive`, `load`, `swap`, `status`, `capabilities`, `bindMetadata`), `sremote.css.*`, `sremote.rpc.call()`, `sremote.instances.{get, capabilities, getIframe, tag, untag, remove}`, and `sremote.instance(...)` are **removed** (use `sremote()`, `sremote(target)`, `sremote.select()`, or `sremote.all()`).

2. **`key` (Passkey) Removed from Method Signatures**:
   - Trailing `key` parameters are removed from `hello(options)`, `lock()`, `on(event, handler, options)`, `instances.list()`, `instances.query()`, `instances.getByTag(tag)`, `instances.note(dict)`, and `rpc.postMessage(msg, origin, from)` / `rpc.onMessage(handler)`.
   - Configure passkey via `createSRemote({ passkey })`, `sremote(target, { key })`, `sremote.all(selector, { key })`, or `.key(passkey)` on any fluent chain.
   - `FluentInstance.off()`, `.bindMetadata()`, `.getQualities()`, `.getSubtitles()`, and `.getCss()` are 100% chainable (`return this`); `.tap(fn)` passes `(state, lastResult)` while preserving the previous step result.

3. **Encapsulated Internals, Strict `ActionResult<T>` & Handshake v5**:
   - `@sremote/sdk` root entrypoint exports only `sremote`, `createSRemote`, `SRemoteClient`, `showInstallModal`, and shared constants/types (`BaseDriver`, `BridgeDriver`, `DomDriver`, `AdapterDriver`, `MediaSessionDriver`, `FluentInstance`, `FluentGroupInstance`, and `DriverCache` are internal/removed).
   - `SRemoteClient` internal drivers, `fsm`, `connectionManager`, `execute()`, and sync helpers live under `Symbol.for('__sremote_internals__')`.
   - `@sremote/userscript` acts strictly as a headless internal bridge via `Symbol.for('__sremote_native_driver__')` (no `window.SRemote` global); `sremote:driver:ready` dispatches `{ version, isSremoteNative: true }`; `buildSRemoteApi` is removed from `@sremote/shared`.
   - All actions and RPCs strictly return `ActionResult<T>` (`{ ok, data, error }`); `FluentInstance` strict mode throws on `res.ok === false` unless `.lenient()` or `.catch()` is used (and `lenient?: boolean` can now be configured directly in `createSRemote({ lenient })`, `sremote(target, { lenient })` / `select()` / `all()`, and `mount()` / `create()` / `createRemoteProxy()` options).
   - `HANDSHAKE_VERSION` is bumped to `5`, flat `sremote:*` `MessagePort` packets and `{ success, result }` ACK payloads are rejected/not coerced, and `ConnectionManager` listens solely to `sremote:driver:ready` (removing `sremote:ready` / `sremote:bridge:announce`).
   - **Other removed APIs**: `sremote.debug`, `pip()` / `enterPip` / `exitPip` / `enterpictureinpicture` / `exitpictureinpicture` (unreliable cross-origin), `instances.multiMode()`, `instances.exclusive()`, `instances.assign()`, `instances.getCapabilities()`, `getEventDialect()` / `setEventDialect()` (use `eventDialect(dialect?)`), `SREMOTE_STORAGE_KEYS`, legacy no-op signals (`singleMediaDetected`, `multipleMediaDetected`, `whereIsInstanceID`), and `ERROR_CODE.WHERE_IS_INSTANCE_ID` (merged into `ERROR_CODE.INVALID_ARGUMENT`).

4. **`@sremote/ready2use` Plain Object Providers & `res.remote` Decoupling**:
   - Removed `BaseProvider` and `defineProvider`: providers are plain `{ name, setup(options, ctx) }` descriptors passed to `mount(container, provider, opts)` / `create(provider, opts)` (supporting `adapter: null` for SDK-less iframe embeds).
   - `res.remote` (`FluentRemoteProxy`) wraps `res.adapter` directly (with `.on()` / `.off()`) instead of delegating to `sremoteClient.select()`, while `res.adapter` still registers automatically with `@sremote/sdk`.

### 💥 Breaking Changes & Core Architecture
- **Canonical Action Registry & `ActionResult<T>` (`@sremote/shared`, `@sremote/sdk`)**:
  - Added `ACTION_REGISTRY` (`packages/shared/src/actions/registry.js`) as the Single Source of Truth for canonical SRemote action IDs (derived into `SREMOTE_ACTIONS`), aliases, `adapterMethods` / `polyfillRequires`, and strict `validate()` rules (`INVALID_ARGUMENT`).
  - Introduced `ERROR_CODE`, `ok()`, `fail()`, `isActionResult()`, and `ensureActionResult()` (`packages/shared/src/protocol/result.js`), plus unified `_interact()` routing in `SRemoteClient` (fixing `BridgeDriver` `speed` routing) and `installApiCommands()` (`packages/shared/src/api/builder.js`) for `FluentInstance` & `FluentGroupInstance`.
- **Unified Protocol Envelope & Minimal Host Bridge (`@sremote/shared`, `@sremote/userscript`, `@sremote/sdk`)**:
  - Consolidated `envelope.js` onto 5 orthogonal `PACKET_TYPE` primitives (`COMMAND`, `ACK`, `EVENT`, `CONTROL`, `HANDSHAKE`) and `packet` (`{ parse, cmd, ack, control, event }`), merging `RPC_REQUEST`/`RPC_RESPONSE` into `COMMAND`/`ACK` and `HEARTBEAT` (`ping`/`pong`) into `CONTROL`.
  - Replaced `exportedApi` (~20 hierarchical methods) and 13+ `BridgeDriver` wrappers with a minimal 6-member Host Bridge (`execute`, `request`, `on`, `off`, `destroy`, `logLevel`) on `Symbol.for('__sremote_native_driver__')`.
  - Hardened `pendingCommandQueue` with per-item timeouts and `cmdId` propagation, removed the unacknowledged `window.postMessage` fallback in `trackCmd()`, and fixed `transport.js` heartbeat `DEAD_TIMEOUT` on background-tab resume (`visibilitychange`) and top-DOM media.
- **Public/Internal Entrypoints, DRY Deduplication & 1-to-N `TagManager`**:
  - Split `@sremote/shared/public` and `@sremote/shared/internal` (explicit named exports), enabled Biome `organizeImports` (`biome.json`), and added `npm run check:dead` (`scripts/check-dead-code.mjs`) to catch unused exports, namespace properties, and private functions.
  - Extracted `FluentChainBase`, `executeResolvedTarget()`, unified `dom` fullscreen helpers (`requestFullscreen`, `exitFullscreen`, `getFullscreenElement`, `isElementFullscreen`), `tryAdapterMethods()`, and `parseRawEvent()`.
  - Fixed `DomDriver.status()` and `DomDriver.capabilities()` to return synchronous values matching `SRemoteClient`, removed redundant wrappers (`state.get`, `capabilities.get`, `parseHandshakePacket`), and consolidated userscript native media access onto `getNativeMediaProp` / `setNativeMediaProp`.
  - Added standalone `createTagManager()` (`packages/shared/src/tag-manager.js`) for 1-to-N tagging (`instances.tag/untag/getByTag`, `FluentInstance.tag/untag`, `data-sremote-tag`) across `0..N` instances without mode switches.

### 🛠️ Providers, Docs & Fixes
- **Ready2Use (`@sremote/ready2use`)**: Converted all 22 providers to plain `{ name, setup }` descriptors (replacing `initSimpleIframe()` with `createSimpleIframe()` / `annotateElement()`), required explicit source options with YouTube/Bilibili defaults, separated top-level `load(source)` from `adapter`, and synced `peerDependencies`/`devDependencies` to `@sremote/sdk` `^5.0.0`.
- **VitePress Docs, Playground & Sandbox**:
  - Overhauled EN/VI docs for v5.0.0 (`sremote.logLevel`, `ERROR_CODE`, `PACKET_TYPE`, `ActionResult<T>`, FSM, `@sremote/shared`, `seekToLive`, `isLive`, `fullscreen`, `bufferedRanges`, `seekableRanges`, `swap`), aligned `adapters.register`, `load`, `shuffle`, and `repeat` API docs with v5.0.0 Fluent signatures, modularized `RecipesPlayground` with Shiki + `useSRemoteRuntime.js`, migrated the 6-slot SDK-less Sandbox Demo into VitePress (`SdklessSandbox.vue`, `/sdkless-demo`, `/vi/sdkless-demo`), removed the legacy static webpage (`assets/`, `demo/`, `scripts/dev.js`), added navbar `Install Userscript` (`showInstallModal()`), and shifted `FUTURE.md` milestones `+1`.
  - Fixed `SdklessSandbox.vue` relative URL input (`type="text"`), VitePress local userscript dist path (`../../dist`), and `useSRemoteRuntime.js` instance-scoped event filtering.
- **Bilibili, Cross-Origin Iframe Routing & rVFC `timeupdate` Fixes**:
  - Updated `url-resolver.js` and `bilibili.js` to parse numeric `/video/<aid>` and `?aid=` URLs without requiring an `av` prefix.
  - Updated `SRemoteClient` (`#getDriverForTarget()` and `#execute()`) to skip `DomDriver` for cross-origin `<iframe>` targets and allow fallback to `BridgeDriver`.
  - Fixed `Date.now()` vs `DOMHighResTimeStamp` mismatch in `@sremote/userscript` `event-emitter.js` (`emitFrameUpdate`) that caused `rVFC` and native `timeupdate` progress updates to be dropped.
  - Removed legacy no-op `singleMediaDetected` / `multipleMediaDetected` / `whereIsInstanceID` signals (`notifyMediaCountChange()`, `emitWhereIsInstanceIdError()`) and merged `ERROR_CODE.WHERE_IS_INSTANCE_ID` into `ERROR_CODE.INVALID_ARGUMENT` (plus fixed `domDriver` destructuring in `SRemoteClient.#execute()`).

## [4.3.0] - 2026-12-05

### 🎨 Tri-Dialect Event System & Live Stream Synchronization
- **Canonical-Inside, Dialect-at-Edges Event Engine (`@sremote/shared`, `@sremote/sdk`, `@sremote/userscript`)**:
  - Separated unambiguous internal `CANONICAL_EVENTS` (isolating `'buffer:progress'` from `'timeupdate'`) from public dialect labels (`'html5'`, `'sremote'`, `'vivid'`) in `packages/shared/src/events/dialect.js`.
  - Added `EventNormalizer` (`packages/shared/src/events/normalizer.js`) with `sourceDialect` context and monotonic `eventId` provenance, normalizing adapter/DOM/lifecycle events at ingress (fixing YouTube `'buffering'` → `'waiting'` so `STATE_CHANGING_EVENTS` and dialect listeners trigger reliably).
  - Created `createCanonicalEventBus()` (`packages/shared/src/events/event-bus.js`) with per-subscription dialect snapshots (safe runtime `setEventDialect()`), `AbortSignal` (`{ signal }`) cleanup, bounded `eventId` provenance deduplication, and re-entrant safe dispatch.
  - Unified `InstanceManager`, `DomDriver`, `SRemoteClient`, and `@sremote/userscript` `lifecycle.js` onto `createCanonicalEventBus`.
  - Added `createSRemote({ eventDialect })`, `getEventDialect()`, `setEventDialect()`, and `on(event, handler, { key, dialect, signal })`.
- **Live Stream Detection & Live-Edge Catchup (`isLive()`, `seekToLive()`)**:
  - Updated `captureMediaSnapshot()` and `normalizeMediaSnapshot()` to detect `duration === Infinity` and explicit `adapter.isLive()` flags, exposing `state.isLive` and preventing false `ended: true` states on live streams.
  - Added `SREMOTE_ACTIONS.SEEK_TO_LIVE` (`'seekToLive'`) to `ACTION_MATRIX` (supporting native `seekable`/`buffered` edge fallback and adapter hooks) and `MEDIA_COMMANDS` in `@sremote/userscript`.
  - Exposed `isLive()` and `seekToLive()` across `SRemoteClient`, `FluentInstance`, `FluentGroupInstance`, `@sremote/ready2use` (`remote-proxy.js`, `youtube.js`, `twitch.js`), and `@sremote/userscript`.

### 🌐 Web Hub, Docs & Live Demo Rebuild
- **Ink & Emerald Light-Only Design System**:
  - Unified all web pages (`index.html`, `changelog.html`, `docs/`, `demo/sdkless-sandbox/`) onto shared `assets/css/tokens.css` with dark code blocks (`github-dark.min.css`), removing the legacy dark theme and Bootstrap 3/Flat 2.0 color remnants.
  - Added copy-to-clipboard buttons for Markdown code blocks, reorganized the Code Samples Live Preview playback toolbar into two clean rows, and removed legacy/orphaned files and placeholder tables.

## [4.0.0-alpha.1] - Unreleased

### 🚀 Fluent Multi-Instance & Developer Ergonomics
- **Callable Singleton & Polymorphic Selector Syntax (`sremote(...)`)**:
  - `sremote` is now both a singleton client with static namespaces and a callable function.
  - Accepts CSS selectors (`sremote('#hero-video')`), direct DOM elements (`sremote(iframeElement)`), instance IDs (`sremote('youtube_1')`), or no argument (`sremote()`) targeting active/default player.
  - Scoped options support domain passkey isolation: `sremote('#player', { key: 'secret_key' })`.
- **Promise-like Pipeline Queue (Fluent Chaining / Thenable)**:
  - `FluentInstance` implements Thenable contract (`then`, `catch`, `finally`), allowing chainable calls with a single `await`:
    ```javascript
    await sremote('#hero-video').play().seek(10).volume(0.8);
    ```
- **Multi-Instance Broadcasting (`sremote.all`)**:
  - Added `sremote.all(selector?)` returning `FluentGroupInstance` executing commands across matching or all active instances in parallel via `Promise.allSettled`.
  - Supports `.tap(states => ...)`, group snapshot reading `.state`, and teardown via `.destroy()`.
- **Dropped Legacy Trailing Arguments (`instanceId`, `key`)**:
  - Eliminated trailing target and passkey parameters from root playback functions (`play()`, `pause()`, `seek(offset)`, `volume(val)`...). All playback methods are now pure and focused solely on their functional action.

### ⚡ Events Subsystem Modularization & Architecture Overhaul (`@sremote/shared`)
- **Modularized Monolithic `events.js`**:
  - Decomposed 660+ lines monolith into dedicated single-responsibility submodules under `packages/shared/src/events/`:
    - `constants.js`: Frozen event sets, throttling intervals, and activity thresholds.
    - `snapshot.js`: Frame snapshot extraction (`captureMediaSnapshot`).
    - `envelope.js`: Structured cross-origin event packaging (`buildEventEnvelope`).
    - `validator.js`: DOM node assertions & capability evaluation (`assertValidMediaElement`, `evaluateCapabilities`).
    - `origin-detector.js`: Programmatic origin classification (`detectProgrammaticOrigin`).
    - `dom-binder.js`: Scoped DOM event binding & selective fallback orchestration (`attachDomMediaListeners`).
    - `adapter-decorator.js`: Custom adapter event interception & re-entrancy protection (`decorateCustomAdapter`).
    - `index.js`: Canonical exports, namespace objects (`capabilities`, `events`), and full backward-compatible aliases.
  - Converted root `packages/shared/src/events.js` into a lightweight, non-breaking bridge.
- **Automated Monorepo AST Codemod (`scripts/refactor-events-ast.js`)**:
  - Built an AST codemod tool using TypeScript Compiler API to systematically standardize internal function names across consumers (`action-engine.js`, `dom-hunter.js`, `fsm.js`) with zero false positives.
- **Infinite Event Loop & Echo Storm Elimination**:
  - Added re-entrancy flags (`isEmitting`) in `decorateCustomAdapter` preventing mutual event echoes between wrapped adapters and `rawAdapter.on('*')`.
  - Added safe Symbol recursion guards `Symbol.for('__sremote_global_log_level__')` eliminating recursive getter loops at `logLevel >= 3`.
- **Centralized Native HTMLMediaElement Accessors (`native-media.js`)**:
  - Eliminated duplicate prototype descriptor caching and repetitive try/catch boilerplate across `action-engine.js` and `events/snapshot.js`.
  - Created `packages/shared/src/dom/native-media.js` providing `getNativeMediaProp`, `setNativeMediaProp`, and `callNativeMediaMethod` to reliably bypass third-party player prototype monkey-patching (e.g. Bilibili Dash/Nano) cleanly.

### 🔄 Architecture & Public API Refactoring
- **Userscript decoupled from `window.sremote`**: Userscript no longer claims or overwrites `window.sremote`. The global `window.sremote` is now 100% created and managed exclusively by `@sremote/sdk`.
- **Standardized Driver Handshake Protocol**:
  - Replaced ad-hoc global pollution with internal symbol discovery `Symbol.for('__sremote_native_driver__')`.
  - Added reactive lifecycle CustomEvent `sremote:driver:ready`, allowing the SDK to connect instantaneously when userscript injects after page load without polling timers.
  - Eliminated mock `adapters` registry and fake client proxies in Userscript.
  - Removed defensive dummy proxy wrappers and overwrite traps in `@sremote/sdk/guard.js`.
- **Purged Internal Legacy Aliases & Redundant Proxy Modules**:
  - Removed legacy function export aliases across `@sremote/shared` submodules (deprecated camelCase/PascalCase duplicates in `events/`, `validator.js`, `envelope.js`, and `transaction-tracker.js`).
  - Purged re-export proxies in `@sremote/ready2use` in favor of explicit tree-shakeable subpath exports (`@sremote/ready2use/youtube`, `@sremote/ready2use/vimeo`, etc.).
  - Standardized call sites across `@sremote/userscript` and `@sremote/sdk` to target canonical shared APIs directly, trimming bundle overhead.
- **Khai tử `sremote_debug` & Quy hoạch Debug Namespace**:
  - Completely eliminated `window.sremote_debug` in child iframes.
  - Consolidated debugging under `sremote.debug` on the SDK (`scan()`, `inspect()`, `getMediaElement()`, `getState()`, `dump()`, `setSource()`, `logLevel()`).
- **Zero-Dependency Hierarchical FSM Engine (`@sremote/shared`)**:
  - Implemented lightweight, deterministic FSM with two-level hierarchy: Root Transport (`DISCONNECTED` -> `CONNECTING` -> `CONNECTED` -> `TERMINATED`) and Nested Media (`NO_MEDIA` <-> `HAS_MEDIA` [`READY`, `PLAYING`, `PAUSED`, `ENDED`]).
  - Added deterministic transitions, transition event listeners, and `canExecute(action)` state guards.
- **Standalone Connection Manager (`@sremote/shared`)**:
  - Decoupled physical handshake and connection detection logic into independent `ConnectionManager` class.
- **Unified Driver Pipeline & Driver Interface (`@sremote/sdk`)**:
  - Renamed legacy `strategies/` directory to `drivers/` (`AdapterDriver`, `BridgeDriver`, `DomDriver`, `MediaSessionDriver`).
  - Standardized all drivers to a single unified execution contract: `driver.execute(actionName, payload, context)`.
  - Added new `client.execute(actionName, payload, context)` method on SRemoteClient.
- **Platform-Aware JIT Driver Caching & Micro Auto-Queue**:
  - Implemented JIT (On-Demand per Action) dispatch table caching per target instance (`DriverCache`) for 0ms subsequent command dispatching.
  - Added automatic cache invalidation upon DOM detach (`!element.isConnected`).
  - Added micro Auto-Queue to safely buffer commands when FSM connection is still in progress.
- **Zero-Polling MutationObserver & rVFC Media Liveness**:
  - Eliminated battery-draining `setInterval` polling loops (`huntTimer`, `checkActiveMediaLiveness`, fake `timeupdateTimer`).
  - Implemented scoped `MutationObserver` for instant, event-driven video discovery and replacement.
  - Leveraged `requestVideoFrameCallback()` (rVFC) for rock-solid 60fps tracking without CPU overhead.
- **Purged `universal-adapter`**:
  - Completely eliminated `universal-adapter.js` factory (~300 LoC), trimming bundle footprint. Custom adapters now plug straight into `sremote.adapters.register(adapter)` without unnecessary wrapper overhead.

### 🎨 Modernized Minimalist / Flat Modal UI & Permission Revamp
- **Permission Dialog Overhaul (`@sremote/userscript`)**:
  - Fixed "Always Allow" cross-origin logic bug by cleanly separating session vs. persistent permission scopes.
  - Redesigned with a **Minimalist / Flat UI** (zero gradients, zero bevels, 1px crisp borders, automatic Dark/Light mode support).
  - Adaptive Single/Multi-Item Layout: Displays a concise, high-visibility single-card view when only 1 iframe requests access (>90% of cases), dynamically switching to a clean flat table for multi-iframe scenarios.
  - Streamlined Action Footer: Replaced the cluttered 4-button footer with standard 2-button actions (`[Allow]` / `[Deny]`) and a clean *"Remember my decision for this site"* checkbox.
- **Install Userscript Modal Overhaul (`@sremote/sdk`)**:
  - Re-engineered the installation guide into an intuitive 2-column horizontal stepper grid (Browser Extension Manager + 1-Click Script Installer).
  - Added real-time Userscript detection badge with automatic 1.2s auto-close upon successful activation.

## [3.0.1] - 2026/08/17

### 📝 Documentation & Chores
- **`@sremote/sdk` & `@sremote/ready2use`**: Update documentation, recipes, and package metadata to reference `@sremote/sdk` instead of the legacy `@sremote/wrapper` name.
- Fix package repository URL and sync version parity across monorepo packages.

## [3.0.0] - 2026/08/17

SRemote v3.0.0 is a major architecture overhaul, unification, and feature release. This release introduces a unified API schema and factory builder across the entire monorepo (`@sremote/shared`), massively expands platform compatibility in `@sremote/ready2use` up to **22 supported platforms**, transitions completely to modern Pure ESM, revamps the Facebook/Instagram/Threads/Apple Music pipelines, provides full seeking/seeked event coverage, replaces crude DOM ownership claiming with selective handled events fallback for 100% reliable event emission without duplicates, and delivers centralized parent adapter logging along with critical runtime fixes.

### 🚀 Added & Enhanced

- **Complete Transport Layer Overhaul & Handshake Resiliency (`@sremote/userscript`, `@sremote/wrapper`)**:
  - **Clean Architectural Separation of Transport vs Media Layers**: Fully decoupled the physical communication channel (`MessagePort` transport connection) from media lifecycle events. Detaching a `<video>` element or changing a video stream (e.g., YouTube in-place video swaps) now emits a state change (`noMedia` / `hasMedia: false`) rather than killing the `MessagePort`.
  - **Dedicated Independent Transport Modules**:
    - Created `packages/userscript/src/parent/transport.js` (`createParentTransportManager`) to encapsulate FSM states (`DISCONNECTED`, `CONNECTING`, `CONNECTED`, `TERMINATED`), heartbeat sweepers, command queues, and channel teardown.
    - Created `packages/userscript/src/iframe/transport.js` (`createIframeTransportManager`) to handle autonomous `MessageChannel` initialization, handshake negotiation, and transparent reconnects.
    - Purged deprecated legacy files (`parent/handshake.js`, `iframe/handshake.js`, `parent/liveness.js`).
  - **One-Time Challenge & Anti-Abuse Blacklist (WeakSet / WeakMap)**:
    - If an authorized iframe submits an `accept` signal without credentials (e.g., cross-origin isolation or partitioned GM storage), Parent issues a one-time dynamic credentials challenge via targeted `hello`.
    - If an iframe repeatedly fails authentication after challenge, it is immediately registered into a non-leaking memory `WeakSet` blacklist, dropping further spoofed signals with 0% runtime overhead.
  - **React Strict Mode & Framework Remount Resiliency**:
    - Introduced a 300ms **DOM Detach Grace Period** in Parent transport: Rapid unmount -> remount cycles (React Strict Mode, Suspense, or client-side tab routing) no longer kill active instances or drop MessagePorts.
    - Added call coalescing to `sremote.hello()`: Successive rapid calls within 150ms safely reuse active handshake secrets instead of generating sequence churn.
  - **Instant Userscript Discovery (`sremote:ready`)**: Userscript immediately dispatches a `sremote:ready` custom event upon injection, eliminating the previous 2-second polling timeout in `@sremote/wrapper`'s `ready()` promise.
  - **Lifecycle Cleanup & Awaitable Hello**: Added `sremote.destroy()` and `domDriver.destroy()` in `@sremote/wrapper` to clean up event listeners and DOM MutationObservers when front-end components unmount. `sremote.hello()` now returns a Promise resolving after connection readiness.
  - **Strict Control Priority Enforcement**: Hardened command dispatching to strictly guarantee: **Adapter > Top DOM Media > MediaSession > Iframe Port**. Prevents commands from mistakenly falling through to wait on iframe ports when a registered adapter is active.

- **Unified Adapter Event Logging to Parent / Top Window (`@sremote/shared`, `@sremote/userscript`)**:
  - **Parent Context Event Visibility**: Shifted adapter event debug logging from isolated iframe contexts directly to the `parent` (`top`) window. Developers can now view all incoming adapter events directly in the main browser console under `[SRemote:event]` (`Adapter emit [instanceId] (source) -> <event>`) when log level is set to `3` (`DEBUG`).
  - **Enhanced Message Relay**: Enriched transport port relay (`packages/userscript/src/parent/transport.js`) to attach `source` and `mediaType` metadata on all forwarded adapter events.


- **Unified Hierarchical Logging System (`@sremote/shared`, `@sremote/wrapper`, `@sremote/userscript`)**:
  - **Logger Factory & Scoped Channels (`createLogger`)**: Standardized scoped loggers with colored namespace headers (`[SRemote:wrapper]`, `[SRemote:userscript]`, etc.) and zero runtime performance cost via short-circuited no-op functions when logging levels are not met.
  - **Hierarchical Log Level Resolution (`LOG_LEVELS`)**: Supports `-1` (Inherit), `0` (Silent), `1` (Error/Warn), `2` (Info), and `3` (Debug). Global overrides from developer console (`window.__sremote_log_level__`, `globalThis[Symbol.for('__sremote_log_level__')]`) or persistent storage (`sremote:log_level`) seamlessly take precedence over web application options if set to anything other than `-1`.
  - **Client Configuration Options**: Added `logLevel` (`number`) and `debug` (`boolean`) options to `createSRemote()` / `SRemoteClient` in `@sremote/wrapper`.
  - **Dynamic Level Checking**: Logger dynamically evaluates effective log levels at runtime so adjustments in browser DevTools or storage take effect immediately without requiring a page refresh.

- **Event Seeking & Seeked Ecosystem (`@sremote/ready2use`)**:
  - **YouTube Provider**: Added complete support for `seeking` and `seeked` events across both programmatic seek calls (`seek()`, `seekTo()`) and native player UI scrubbing (automatic scrubber jump detection `> 1.5s`).
  - Added missing lifecycle and state change events to YouTube provider: `buffering` (`onStateChange === 3`), `ratechange` (`onPlaybackRateChange`), and `volumechange` (`setVolume()`, `setMuted()`).
  - **Vimeo Provider**: Added `player.on('seeking')` event forwarding, `playbackratechange` (`ratechange`), and `bufferstart`/`bufferend` (`buffering`/`buffered`).
  - **SoundCloud Provider**: Added `seeking` event emission on `seek()`/`seekTo()` and `volumechange` on volume/mute adjustments.
  - **Dailymotion Provider**: Added `seeking` event emission, support for `events.PLAYER_SEEKING`, and `events.PLAYER_BUFFERING` (`buffering`).
  - **Spotify Provider**: Added seek tracking with `seeking` and `seeked` emission on playback position updates.
  - **Twitch Provider**: Added `seeking`, `seeked`, and `volumechange` event emissions.
  - **Apple MusicKit JS & PeerTube Providers**: Added `seeking`, `seeked`, `volumechange`, and `ratechange` event emissions.
- **Selective Event Fallback & Handled Events Deduplication (`@sremote/ready2use`, `@sremote/shared`, `@sremote/wrapper`, `@sremote/userscript`)**:
  - **Replaced Crude DOM Ownership Claiming**: Completely eliminated crude blocking attributes `data-sremote-claimed`, `data-sremote-ignore-events`, and internal symbols `__sremote_claimed__` & `__sremote_ignore_events__`. Removed hard-block guards from `bindMediaEvents` (`@sremote/shared`), `DomDriver.trackMediaElement` (`@sremote/wrapper`), and `isElementClaimed` (`@sremote/userscript`).
  - **Selective Deduplication via `handledEvents`**: Player elements created by `@sremote/ready2use` or custom adapters no longer blindly suppress all DOM events. SRemote inspects `handledEvents` and dynamic adapter emissions (`adapter.emit`), allowing natural media events (such as `timeupdate`, `volumechange`, `seeking`) to fall through smoothly without duplicate emissions.
  - **Selective Fallback for Native Media Wrappers**: `wrapCustomAdapter` automatically inspects if an adapter wraps a native `HTMLMediaElement` (`mediaElement` or `element`), binding a non-intrusive fallback DOM listener (`allowFallback: true`) only for events not explicitly handled by the adapter, and dynamically suppressing fallback when the adapter emits events.
  - Attached `mediaElement` reference in `createUniversalAdapter` to natively benefit from selective fallback.
  - **Auto-Registration in `create()`**: `BaseProvider.create()` now automatically resolves and registers newly instantiated adapters with SRemote (`remote.adapters.register`) unless explicitly disabled via `opts.register = false` / `opts.autoRegister = false`.

- **Unified API Architecture (`@sremote/shared`)**:
  - **`API_SPEC` (`packages/shared/src/api/schema.js`)**: Single source of truth for all root playback methods, argument schemas, action dispatch mappings, and sub-namespaces (`instances`, `adapters`, `rpc`, `css`).
  - **`buildSRemoteApi` (`packages/shared/src/api/builder.js`)**: Universal API factory generating standardized, immutable (`Object.freeze`) SRemote API objects with automated argument parsing, action forwarding, event manager hookup, and lifecycle binding.
- **Consolidated Action Engine & Execution Pipeline (`@sremote/shared`)**:
  - Extracted and centralized playback action execution logic across all adapter environments into `executeAdapterAction` (`packages/shared/src/adapter/action-engine.js`).
  - Standardized action dispatching, argument validation, capability verification, and normalized returns across both DOM, Userscript, and custom SDK adapters.
- **Transaction Tracking & State Synchronization (`@sremote/shared`, `@sremote/wrapper`)**:
  - Introduced transaction tracking (`pendingTransactions`) to associate asynchronous dispatch commands with incoming adapter state transitions and events.
  - Mitigates race conditions between rapid external control invocations and asynchronous underlying media state updates.
- **Centralized Custom Adapter Management in Wrapper (`@sremote/wrapper`, `@sremote/userscript`, `@sremote/shared`)**:
  - **Single Source of Truth in Wrapper**: Relocated all custom adapter management (`adaptersMap`, `register`, `unregister`, `get`) exclusively to `@sremote/wrapper` (`DomDriver`). Userscript now acts strictly as an Iframe Cross-Origin SOP Bridge without retaining duplicate adapter state.
  - **Purged `parentAdaptersMap` Architecture**: Completely eliminated `parentAdaptersMap` from `@sremote/userscript` and `@sremote/shared`. Userscript's `window.sremote.adapters` now acts as a dynamic forwarding proxy to the wrapper instance via `globalThis[Symbol.for('__sremote_client__')]`.
  - **Implemented `domDriver.getStatus()`**: Added missing `getStatus()` implementation to `DomDriver` to resolve runtime `TypeError: this.domDriver.getStatus is not a function` during playback queries.
  - **YouTube Provider Readiness Deferred**: Refactored `initPlayer()` in `@sremote/ready2use`'s YouTube provider to return an awaitable Promise that only resolves when the video is cued / duration is loaded, keeping the adapter contract clean without exposing arbitrary properties.
- **Shared Instance Manager Architecture (`@sremote/shared`)**:
  - Extracted core instance management and lifecycle tracking into `@sremote/shared` via `createInstanceManager`.
  - Enables unified instance state tracking, adapter registration (`wrapCustomAdapter`), active instance detection, exclusivity management (`exclusiveMode: 'auto'`), and custom signal notifications across both `@sremote/userscript` and `@sremote/wrapper`.
  - Added lightweight top-level DOM media tracking in Userscript (`setupTopMediaTracker`), with zero native prototype overrides, controlled via `hello({ trackParent: true })` (defaults to `false`). Includes `timeupdate` throttling, microtask batching for `MutationObserver`, and non-blocking initial scans.
  - Added centralized media validation utilities in `@sremote/shared`: `isValidMediaElement` (filters detached DOM and tracking/beacon video elements `< 32x32`) and `hasMediaSource` (verifies media attachment), applied across both top-level parent tracker and iframe media hunter.
  - Refactored `@sremote/wrapper`'s `DomDriver` to directly leverage `createInstanceManager` from `@sremote/shared`, eliminating duplicate adapter state storage, event busses, and exclusivity logic.
  - Enhanced `createInstanceManager` with unified `on` / `off` event subscriptions, `getCustomAdapter` query helper, and automatic adapter-level pause coordination in `pauseOthersExcept` (including direct pause execution for top-level DOM media elements).
- **Public API Documentation & Types Auditor**:
  - Introduced `scripts/check-api-docs.js` (`npm run check:docs`) to automatically audit public API surface methods, namespaces, action constants, and configuration options against `.d.ts` type definitions and documentation files.
- **Unified Playback Speed Naming Cleanup**:
  - Standardized `SREMOTE_ACTIONS.SPEED = 'speed'` and cleaned up all internal legacy `rate` / `playbackRate` action switch branches in `controller.js` and `adapter-runner.js`.
- **New Platform Providers (`@sremote/ready2use`)**:
  - **Apple MusicKit JS (`applemusickit`)**: Full-featured player and SRemote adapter powered by Apple's official MusicKit JS v3 SDK (`play`, `pause`, `toggle`, `seek`, `seekTo`, `volume`, `mute`, `next`, `previous`, `setQueue`, and real-time event tracking).
  - **Apple Music Embed (`applemusic`)**: Zero-token Iframe widget embed (`embed.music.apple.com/...`) for quick preview playback of songs, albums, and playlists.
  - **Instagram (`instagram`)**: View-only embed provider for Instagram Posts and Reels via `instagram.com/embed.js`.
  - **Threads (`threads`)**: View-only embed provider for Threads posts and video embeds via `threads.net/embed.js`.
  - **Twitter / X (`twitter`)**: Programmatically render and control embedded tweet videos using the official Twitter Widgets JS SDK (`platform.twitter.com/widgets.js`).
  - **PeerTube (`peertube`)**: Added native two-way remote control support for decentralized PeerTube instances via `@peertube/embed-api` (`play`, `pause`, `seek`, `volume`, `rate`, and state synchronization).
  - **Rumble (`rumble`)**: Zero-config auto-discovery and playback integration for embedded HTML5 videos (`rumble.com/embed/...`).
  - **Kick (`kick`)**: Native out-of-the-box live stream player support (`player.kick.com/...`).
  - **Streamable (`streamable`)**: Seamless HTML5 playback control for embedded video clips (`streamable.com/e/...`).
  - **Odysee / LBRY (`odysee`)**: Integrated playback control for decentralized video embeds (`odysee.com/$/embed/...`).
  - **Bandcamp (`bandcamp`)**: Support for Bandcamp embedded music player widgets with dynamic album and track loading capabilities.
- **Non-Mutating Adapter Pipeline (`@sremote/shared`)**:
  - Introduced `wrapCustomAdapter` in `@sremote/shared` to standardize custom adapter registration across Userscript, Wrapper (`DomDriver`), and Ready2use ecosystems.
  - Safely wraps user-provided adapter objects via `Object.create` without mutating original instances or overwriting native `emit` methods, while automatically injecting fallback `toggle()` implementations and evaluating capabilities.
- **Architectural Upgrades (`BaseProvider`)**:
  - **Unified Pipeline (`_instantiate`)**: Consolidated player creation and mounting logic to prevent DOM desynchronization.
  - **Automatic Capabilities & Fallbacks**: Adapters now automatically derive fallback `toggle()` methods (if `play` and `pause` exist) and auto-detect capability flags.
  - **Automatic Remote Teardown**: Teardown handlers (`destroy()`) now cleanly unregister the adapter from the active SRemote instance registry (`remote.adapters.unregister`).
  - **DOM Readiness Utility**: Added `waitForIframeLoad` helper with configurable timeout handling to ensure embedded frames are ready before handshake negotiation.
- **Documentation & Recipes**:
  - Interactive recipes showcase for all newly added platforms (Vanilla JS and `@sremote/wrapper` SDK).
  - Bilingual localization (i18n) for recipe comments, tooltips, and platform descriptions.
  - Reorganized documentation structure: separated end-user userscript guide into `packages/userscript/README.md` and streamlined root `README.md` for web developers.
  - Enhanced shared navigation `<sremote-header>` with quick access to userscript docs and NPM packages (`@sremote/wrapper`, `@sremote/ready2use`).

### 🔄 Changed

- **Userscript Parent API Refactoring (`@sremote/userscript`)**:
  - Refactored `createExportedApi` in `packages/userscript/src/parent/api.js` to build `window.sremote` directly via `buildSRemoteApi`, removing redundant manual method declarations.
  - Aligned API method aliases (`rate`, `playbackRate`, `speed`) across environments.
- **Pure ESM Transition (Dropped CommonJS / CJS)**:
  - Dropped legacy CommonJS build targets (`.cjs`) across `@sremote/wrapper` and `@sremote/ready2use` packages in favor of modern **Pure ESM (`.mjs`)** and standalone browser bundles (`.global.js`).
  - Streamlined `package.json` export maps (`"exports": { ".": { "import": "./dist/index.mjs" } }`), reducing published package footprints and preventing dual-package hazard.
- **Facebook Video, Reels & Watch Revamp**:
  - Replaced static iframe embedding with full **Facebook JavaScript SDK (`connect.facebook.net/en_US/sdk.js`)** integration.
  - Added URL normalization supporting standard videos, Facebook Watch (`/watch/?v=...`), Facebook Reels (`/reel/...`), and `fb.watch` shortlinks.
  - Subscribes to `xfbml.ready` events to bind the underlying player controller to SRemote Adapter interfaces (`play`, `pause`, `seek`, `volume`, `mute`, and real-time playback state updates).
- **Dailymotion SDK URL Migration**: Updated Dailymotion embed recipes to load the new SDK CDN endpoint at `https://geo.dailymotion.com/libs/player.js`.
- **Tooling, Types & Dependencies**:
  - **Module-First TypeScript Definitions**: Cleaned up all `.d.ts` files across published packages (`@sremote/wrapper`, `@sremote/ready2use`, `@sremote/shared`) to only export explicit ESM types without polluting the global `Window` interface.
  - Monorepo package versions synchronized to `v3.0.0`.
  - ESLint Flat Config updated to ignore `tarballs/**` and `**/dist/**`.
  - Cleaned up unused variables, parameters, and imports.
  - Bumped dependencies: RollDown (`1.2.7`), Knip (`6.34.0`), Zod (`4.5.4`).

### 🗑️ Removed

- **CommonJS Support (`index.cjs`)**: Completely dropped legacy CJS output bundles across all published NPM packages. All consumers must use ES Modules (`import`) or direct script inclusion.

### 🐛 Fixed

- **Early MutationObserver & Closed Shadow DOM Media Hunting**:
  - Initialized `MutationObserver` and constructor hooks (`attachShadow`, `new Audio()`, `Document.prototype.createElement`) immediately on early script execution (`document-start`) instead of deferring until `DOMContentLoaded` or handshake negotiation.
  - Hooked `Element.prototype.attachShadow` to capture both open and closed ShadowRoots, enabling recursive hunting of dynamically rendered and web-component-encapsulated media elements (e.g., Apple Music Player, Custom Web Players).
- **Mute State & Previous Volume Retention**:
  - Fixed an issue in `createUniversalAdapter`, `executeAdapterAction`, and `BaseMediaProvider` where muting failed to store the previous volume level, preventing audio from being properly restored upon un-muting.
  - Automatically discard mute state (`muted: false`) whenever a new non-zero volume is explicitly set across all adapter runners and HTML5 controller drivers.
- **Spotify Provider `ReferenceError`**: Fixed a critical bug in `playback_update` event listener where an undeclared `currentTime` variable was referenced directly, causing runtime crashes.
- **Dummy Instance Guard in `resolveSRemote`**: Fixed an issue where providers could bind to placeholder dummy objects by verifying `!window.sremote.isDummy`, checking `!globalThis.sremote.isDummy`, and prioritizing `Symbol.for('__sremote_client__')`.
- **Memory Leaks on Teardown**: Added dedicated `destroy()` hooks to **TikTok**, **NicoNico**, and **YouTube** adapters to properly detach `window` message listeners (`removeEventListener`) and clear active `timeupdate` intervals.
- **Bilibili Video ID Extraction**: Resolved regex edge-cases when passing nested option objects, raw `BV`/`av` strings, or full `bilibili.com` URLs to ensure proper parameter serialization.
- **Vimeo oEmbed Restrictions**: Replaced implicit SDK DOM wrapping with direct `<iframe>` element generation (`autoplay`, `muted`, `loop`, `api=1`) alongside timeout race conditions to prevent mounting hangs.
- **Defensive SoundCloud Teardown**: Added safety checks for `SC.Widget.Events` before unbinding widget listeners on `destroy()`, avoiding uncaught errors during early component unmounting.
- **Top DOM Media Tracking Performance & Race Condition Fixes**:
  - Throttled high-frequency `timeupdate` events (~250ms) in `setupTopMediaTracker` to prevent layout thrashing and event flood.
  - Batched `MutationObserver` callbacks into microtasks (`Promise.resolve`) and guarded subtree queries with `childElementCount > 0` to eliminate main-thread stutter on dynamic pages.
  - Resolved active instance shadowing race condition by properly calling `setCurrentActiveInstanceId()` rather than mutating the getter.
  - Fixed exclusive mode (`exclusiveMode: 'auto'`) to properly pause top-level media elements without ports via `mediaElement.pause()`.
  - Filtered detached and miniature tracking/beacon elements (`< 32x32`), and guarded against commands dispatched to elements without media sources attached.
- **Single Mode Active Instance Routing & Custom Adapter Dispatching**:
  - **Prioritized Custom Adapters in Single Mode (`@sremote/wrapper`)**: Ensured that when Single Mode is active (`multiMode = false`), registered custom adapters in wrapper strictly take precedence over other instances and background DOM media.
  - **Iframe Message Port & Top Media Active Instance Hijacking Protection**: Prevented incoming iframe heartbeat/message events and top-level DOM media elements from stealing the active instance ID away when a custom adapter is actively registered and controlled.
  - **Command Dispatch & Action Fallback**: Hardened command dispatching to reliably route to the active custom adapter when no explicit `instanceId` is supplied in Single Mode, preventing lost or misrouted playback commands.
  - **State & Capability Queries Resolution**: Updated status and capability queries to immediately prioritize registered custom adapters in Single Mode rather than querying empty or wrong iframe instances.
- **Single Mode Instance Identity Preservation & Conflict Prevention (`@sremote/userscript`)**:
  - **Shared Element/Container Protection**: Guarded Single Mode cleanup in `setupPortForInstance` (`transport.js`) and `setupTopMediaTracker` (`top-media.js`) against prematurely destroying older instances when the incoming iframe or media element shares or is contained within the same DOM container. Eliminates the critical bug where incoming iframe handshake `accept` destroyed the active Custom Adapter instance.
  - **DOM Container Hierarchy Pre-Assignment**: Enhanced `findIframeElementBySource` and `preAssignedId` resolution in `transport.js` to inspect `iframe.closest('[data-sremote-id]')` and check `window.frames`. Ensures that dynamically rendered iframes without explicit IDs seamlessly inherit the parent container's pre-assigned instance ID.
- **Provider Readiness & Wrapper Registration Resiliency (`@sremote/ready2use`)**:
  - **Eliminated `window.name` ID Pollution**: Removed intrusive `window.name` / `iframe.name` assignments in YouTube provider, relying exclusively on standardized `data-sremote-id` attributes and DOM hierarchy.
  - **Retry-Resilient Wrapper Resolution**: Added a microtask retry loop in `resolveSRemote()` (`base-provider.js`) to guarantee resolving wrapper client with `.adapters` even during rapid initialization races between userscript injection and client instantiation.
- **Custom Container Mounting**: Fixed element detachment and duplication issues when providing custom `container` targets in **YouTube**, **Dailymotion**, and **Spotify** providers.

### ⚠️ Removed & Breaking API Cleanups

To streamline the API surface, eliminate redundant aliases, and improve TypeScript type safety, several legacy and duplicate APIs have been removed:

- **Redundant Aliases on `SRemoteClient` / `sremote`**:
  - `sremote.rate()` and `sremote.playbackRate()` (standardized to `sremote.speed()`).
  - `sremote.getCapabilities()` (standardized to `sremote.capabilities()` and `sremote.instances.capabilities()`).
  - `sremote.useAdapter()` / `sremote.removeAdapter()` / `sremote.getCustomAdapter()` (standardized under `sremote.adapters.*`: `register`, `unregister`, `get`).
  - `sremote.promptUserscript()` (standardized to `sremote.showInstallModal()`).
  - `sremote.adapters.set()` (standardized to `sremote.adapters.register()`).
- **Factory & Module Export Cleanups**:
  - Deprecated `createSRemoteClient` alias (standardized to `createSRemote`).
  - Removed re-export of `lockGlobalSRemoteIfAbsent` and `promptUserscript` from `@sremote/wrapper`.
- **Removed Experimental Features**:
  - `sremote.bindMediaSession`: The manual `bindMediaSession()` method has been removed because SRemote now **automatically binds and manages the native `navigator.mediaSession`** whenever supported. Developers only need to use `bindMetadata()` to feed custom track metadata.
  - Internal unused `getMediaPort` from iframe handshake agent.

---

## [2.0.0] - 2026-08-20

- Initial major release of SRemote monorepo architecture.
- Core userscript frame controller & `@sremote/wrapper` SDK.
- Ready2Use providers for YouTube, Spotify, Soundcloud, Vimeo, Bilibili, TikTok, Twitch, Dailymotion, Niconico.
