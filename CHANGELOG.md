# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

---

## [5.0.0] - 2026-12-16

### ⚠️ Migration Notice (v4.x → v5.0.0)
v5.0.0 **drops all v4.x backward-compatibility shims** and moves to a **100% Fluent Public API** with strict Public/Internal encapsulation. Code migrated from v4.x without updating will break at runtime if it relies on:

1. **Root Playback, Inspection, CSS, RPC & Scoped Instance Methods Removed**:
   - All root playback & inspection methods on `SRemoteClient` / `sremote` (`play`, `pause`, `toggle`, `stop`, `seek`, `seekTo`, `seekToLive`, `volume`, `mute`, `speed`, `quality`, `getQualities`, `subtitle`, `getSubtitles`, `shuffle`, `repeat`, `next`, `previous`, `pip`, `fullscreen`, `requestFullscreen`, `exitFullscreen`, `isFullscreen`, `bufferedRanges`, `seekableRanges`, `isLive`, `load`, `swap`, `status`, `capabilities`, `bindMetadata`) are **removed**.
   - `sremote.css.*` (`set`, `get`, `remove`), `sremote.rpc.call()`, and `sremote.instances.{get, capabilities, getIframe, tag, untag, remove}` are **removed** from root.
   - `sremote.instance(...)` alias is **removed** (use `sremote.select(...)` or `sremote(...)`).
   - **Migration mapping**:
     | v4.x (Removed) | v5.0.0 (100% Fluent) |
     | :--- | :--- |
     | `await sremote.play(id, key)` | `await sremote(id, { key }).play()` (or `await sremote().play()`) |
     | `sremote.status(id, key)` | `sremote(id, { key }).status()` (or `.state`) |
     | `sremote.capabilities(id, key)` | `sremote(id, { key }).capabilities()` |
     | `await sremote.getQualities()` | `await sremote().getQualities()` |
     | `await sremote.css.set(css, id, key)` | `await sremote(id, { key }).css(css)` |
     | `await sremote.css.get(id, key)` | `await sremote(id, { key }).getCss()` |
     | `await sremote.css.remove(id, key)` | `await sremote(id, { key }).removeCss()` |
     | `await sremote.rpc.call(act, p, id, key)` | `await sremote(id, { key }).rpc(act, p)` |
     | `sremote.instances.tag(t, tag, key)` | `sremote(t, { key }).tag(tag)` |
     | `sremote.instances.untag(tag, t, key)` | `sremote(t, { key }).untag(tag)` |
     | `sremote.instances.getIframe(t, key)` | `sremote(t, { key }).getIframe()` |
     | `sremote.instances.remove(id, key)` | `await sremote(id, { key }).destroy()` |
     | `sremote.bindMetadata(meta, id, key)` | `await sremote(id, { key }).bindMetadata(meta)` |

2. **`key` (Passkey) Removed from Method Signatures**:
   - Trailing `key` parameters are removed from `hello(options)`, `lock()`, `on(event, handler, options)`, `instances.list()`, `instances.query()`, `instances.getByTag(tag)`, `instances.note(dict)`, and `rpc.postMessage(msg, origin, from)` / `rpc.onMessage(handler)`.
   - Configure passkey via `createSRemote({ passkey })`, `sremote(target, { key })`, `sremote.all(selector, { key })`, or `.key(passkey)` on any fluent chain.
   - `FluentInstance.off()` and `FluentInstance.bindMetadata()` now return `this` for chaining (`on()` still returns the `unbind()` function).

3. **Encapsulated Internals & Narrowed Package Exports**:
   - `@sremote/sdk` root entrypoint no longer exports `BaseDriver`, `BridgeDriver`, `DomDriver`, `AdapterDriver`, `MediaSessionDriver`, `FluentInstance`, or `FluentGroupInstance` (only `sremote`, `createSRemote`, `SRemoteClient`, `showInstallModal`, and shared constants/types).
   - `@sremote/ready2use` removes `BaseProvider` and `defineProvider`: providers are plain `{ name, setup }` objects passed to `mount(container, provider, opts)` / `create(provider, opts)` (replacing `youtube.mount(...)` / `youtube.create(...)`), and `setup()` may return `adapter: null` for SDK-less iframes.
   - `SRemoteClient` internal drivers, `fsm`, `connectionManager`, `execute()`, and sync helpers are encapsulated under `Symbol.for('__sremote_internals__')` and are no longer public properties on `sremote` (`DriverCache` has been removed).
   - `@sremote/userscript` acts strictly as a headless internal bridge via `Symbol.for('__sremote_native_driver__')` (no longer exposing `window.SRemote`), `sremote:driver:ready` only dispatches `{ version, isSremoteNative: true }` (without leaking `driver`/`api`), and `buildSRemoteApi` is removed from `@sremote/shared`.
   - `@sremote/ready2use` `res.remote` (`createRemoteProxy(adapter, instanceId?, swapper?)`) now wraps `res.adapter` directly in `FluentRemoteProxy` without delegating to `sremoteClient.select()`, while `res.adapter` still registers automatically with `@sremote/sdk`.

4. **Strict `ActionResult<T>`, Wire Handshake v5 & Removed v4.x APIs**:
   - **`res.success` / `res.result` or `try/catch` on commands**: All actions and RPCs strictly return `ActionResult<T>` (`{ ok, data, error }`); `FluentInstance` strict mode throws on `res.ok === false` unless `.lenient()` or `.catch()` is used.
   - **Wire Handshake v5 & Envelope**: `HANDSHAKE_VERSION` is bumped to `5` (`SRemote Handshake v5`), flat `sremote:*` `MessagePort` packets and `{ success, result }` ACK payloads are rejected/not coerced, and `ConnectionManager` listens solely to `sremote:driver:ready` (removing legacy `sremote:ready` / `sremote:bridge:announce`).
   - **Other removed APIs**: `sremote.debug`, `pip()` / `enterPip` / `exitPip` / `enterpictureinpicture` / `exitpictureinpicture` (removed because the browser Picture-in-Picture API is unreliable for programmatic cross-origin control), `instances.multiMode()`, `instances.exclusive()`, `instances.assign()`, `instances.getCapabilities()`, `getEventDialect()` / `setEventDialect()` (use `eventDialect(dialect?)`), and `SREMOTE_STORAGE_KEYS`.

5. **`@sremote/ready2use` Plain Object Providers & `res.remote` Decoupling**:
   - **Removed `BaseProvider` & `defineProvider`**: Providers are now plain `{ name, setup(options, ctx) }` descriptor objects. `setup()` returns `{ adapter, element?, destroy? }`, and may return `adapter: null` (or omit methods) for SDK-less iframe embeds.
   - **Centralized `mount()` / `create()`**: Per-provider `.mount()` / `.create()` methods are removed; pass the provider descriptor to `mount(container, provider, options)` or `create(provider, options)`.
   - **Decoupled `res.remote`**: `res.remote` (`FluentRemoteProxy`) wraps `res.adapter` directly instead of delegating to `sremoteClient.select()`, while `res.adapter` still registers automatically with `@sremote/sdk` when present.
   - **Migration mapping (`@sremote/ready2use`)**:
     | v4.x (Removed) | v5.0.0 |
     | :--- | :--- |
     | `youtube.mount('#el', opts)` | `mount('#el', youtube, opts)` |
     | `youtube.create(opts)` | `create(youtube, opts)` |
     | `class Custom extends BaseProvider` / `defineProvider(...)` | `const custom = { name: 'custom', setup(opts, ctx) { ... } }` |
     | `registerProvider('custom', CustomClass)` | `registerProvider(custom)` (or `registerProvider('custom', custom)`) |

### 💥 Breaking Changes & Unified Interaction Architecture
- **Canonical Action Registry & Strict Validation (`@sremote/shared`)**:
  - Added `ACTION_REGISTRY` (`packages/shared/src/actions/registry.js`) as the Single Source of Truth for canonical SRemote action IDs, `aliases`, `html5Aliases`, data-driven `adapterMethods` / `polyfillRequires`, and strict `validate()` rules returning `INVALID_ARGUMENT` on invalid inputs.
  - Derived `SREMOTE_ACTIONS` directly from `ACTION_REGISTRY`, removed obsolete `SREMOTE_STORAGE_KEYS`, and aligned `API_SPEC` / `buildSRemoteApi` onto canonical action IDs.
  - Consolidated `action-engine.js` exports onto the `actions` namespace (`{ run, can, resolve, validate, safePlay, safePause, wrapAdapter, isAdapter }`).
- **Strict `ActionResult<T>` & Unified Protocol Envelope (`@sremote/shared`, `@sremote/userscript`, `@sremote/sdk`)**:
  - Introduced `ERROR_CODE`, `ok()`, `fail()`, `isActionResult()`, and internal `ensureActionResult()` (`packages/shared/src/protocol/result.js`), strictly enforcing `{ ok, data, error: { code, message } | null, ... }` across all drivers, `SRemoteClient.execute()`, and `@sremote/userscript` RPC handlers (removing legacy `{ success, result }` coercion, `toActionResult()`, and raw `throw`/`reject` command failures).
  - Consolidated `envelope.js` onto 5 orthogonal `PACKET_TYPE` primitives (`COMMAND`, `ACK`, `EVENT`, `CONTROL`, `HANDSHAKE`) and the `packet` namespace (`{ parse, cmd, ack, control, event }`), merging `RPC_REQUEST`/`RPC_RESPONSE` into `COMMAND`/`ACK` and `HEARTBEAT` (`ping`/`pong`) into `CONTROL`, and removing legacy `sremote:*` flat MessagePort packets.
  - Added unified `_interact()` pipeline in `SRemoteClient`, removed local action-mapping switches in `AdapterDriver` / `DomDriver`, and fixed `BridgeDriver` routing (`speed` instead of nonexistent `rate`) with `ensureActionResult()` normalization.
- **Public vs. Internal Entrypoints, Export Hygiene & `API_SPEC` Codegen (`@sremote/shared`, `@sremote/sdk`, `@sremote/ready2use`, `@sremote/userscript`)**:
  - Separated `@sremote/shared/public` and `@sremote/shared/internal` subpath exports (removing wildcard `./src/*` and `./*` leaks), replaced `internal.js` wildcard re-exports with explicit named exports, and synced `@sremote/sdk` runtime/type constant exports (`SREMOTE_EVENTS`, `SREMOTE_ACTIONS`, `MEDIA_EVENTS`, `ERROR_CODE`).
  - Synced `@sremote/ready2use` `peerDependencies`/`devDependencies` to `@sremote/sdk` `^5.0.0`, removed dead namespace properties (`state.*`, `actions.safePlay`/`safePause`/`isAdapter`, `events.attach`/`SAFE_FALLBACK_EVENTS`, `dom.query`), removed unused internal exports (`UserscriptDriver`, `clientSingleton`, etc.), and added `npm run check:dead` (`scripts/check-dead-code.mjs`).
  - Added `installApiCommands()` (`packages/shared/src/api/builder.js`) so `SRemoteClient`, `FluentInstance`, and `FluentGroupInstance` derive root playback methods from `API_SPEC.rootMethods` as a single source of truth.
- **Code Reorganization, Import Sorting & DRY Deduplication (`@sremote/shared`, `@sremote/sdk`, `@sremote/userscript`, `@sremote/ready2use`)**:
  - Enabled Biome `organizeImports` (`biome.json`) across all packages, scripts, and tests, and extended `npm run check:dead` to catch unreferenced private top-level functions.
  - Extracted `FluentChainBase` (`packages/sdk/src/fluent/base.js`), `executeResolvedTarget()` (`packages/sdk/src/drivers/exec-helper.js`), unified `dom` fullscreen helpers (`requestFullscreen`, `exitFullscreen`, `getFullscreenElement`, `isElementFullscreen` in `packages/shared/src/dom/dom-hunter.js`), `tryAdapterMethods()` (`action-matrix.js`), and `parseRawEvent()` (`event-bus.js`).
  - Added `BaseProvider.initSimpleIframe()` / `createSimpleIframeAdapter()` for non-SDK iframe providers (`bandcamp`, `kick`, `streamable`, `odysee`, `rumble`) and broke the `base-provider -> media-swapper -> provider-registry` circular ESM import (`2.1%` duplication, `0` ESLint errors/warnings).
- **Minimal Internal Host Bridge, Handshake v5 & Public/Internal Encapsulation (`@sremote/shared`, `@sremote/sdk`, `@sremote/userscript`, `@sremote/ready2use`)**:
  - Replaced `exportedApi` (~20 hierarchical methods) and 13+ `BridgeDriver` wrappers with a minimal 6-member Host Bridge (`execute`, `request`, `on`, `off`, `destroy`, `logLevel`) on `Symbol.for('__sremote_native_driver__')`, removing `window.SRemote` global exposure and stripping `driver`/`api` from `sremote:driver:ready` `detail`.
  - Fixed `DomDriver.status()` and `DomDriver.capabilities()` to return synchronous values matching `SRemoteClient`, removed redundant 1-property wrappers (`state.get`, `capabilities.get`, `parseHandshakePacket`), consolidated userscript native media access onto `getNativeMediaProp`/`setNativeMediaProp`, and hardened `pendingCommandQueue` with per-item timeouts and `cmdId` propagation.
  - Bumped `HANDSHAKE_VERSION` to `5`, removed legacy `sremote:ready` / `sremote:bridge:announce` listeners in `ConnectionManager`, and preserved `RPC_REQUEST` action casing in `parseEnvelope()`.
  - Encapsulated `SRemoteClient` internal drivers, `fsm`, `connectionManager`, `execute()`, and sync helpers under `Symbol.for('__sremote_internals__')`, removed `DriverCache` (`packages/sdk/src/driver-cache.js`) in favor of direct `#getDriverForTarget()` resolution (eliminating stale driver caches and `tagName` collisions), removed the duplicate `client.instance()` alias (use `client.select()`), and narrowed `@sremote/sdk` root exports to `sremote`, `createSRemote`, `SRemoteClient`, `showInstallModal`, and shared constants/types.
  - Removed `BaseProvider` and `defineProvider` from `@sremote/ready2use`, converting all 22 providers to plain `{ name, setup }` descriptors invoked via `mount(container, provider, opts)` / `create(provider, opts)` in `packages/ready2use/src/index.js` (supporting `adapter: null` for SDK-less iframe embeds) and replacing `initSimpleIframe()` with `createSimpleIframe()` / `annotateElement()` in `dom-utils.js`.
  - Decoupled `@sremote/ready2use` `createRemoteProxy(adapter, instanceId?, swapper?)` (`res.remote`) to wrap `res.adapter` directly (with `.on()` / `.off()`) instead of delegating to `sremoteClient.select()`, while still registering `res.adapter` with `@sremote/sdk`.
- **100% Fluent Public API & `buildSRemoteApi` Removal (`@sremote/sdk`, `@sremote/shared`, `@sremote/userscript`, `@sremote/ready2use`)**:
  - Removed all root playback/inspection methods (`play`, `pause`, `status`, `capabilities`, `fullscreen`, `isFullscreen`, `bufferedRanges`, `seekableRanges`, `isLive`, `seekToLive`, `getQualities`, `getSubtitles`, `css.*`, `rpc.call()`, and `instances.{get, capabilities, getIframe, tag, untag, remove}`) from `SRemoteClient`; all media control now goes exclusively through `sremote()` / `sremote(target)` / `sremote.all(selector)`.
  - Removed trailing `instanceId` and `key` arguments from all chainable, lifecycle, and namespace methods (`hello()`, `lock()`, `on()`, `instances.list/query/getByTag/note`); `key` is configured via `createSRemote({ passkey })`, `sremote(target, { key })`, or `.key(passkey)` on the fluent chain.
  - Added `.key()`, `.rpc()`, `.css()`, `.getCss()`, `.removeCss()`, `.getQualities()`, `.getSubtitles()`, `.getIframe()`, and `.destroy()` to `FluentInstance` (and `.css()`, `.removeCss()`, `.bindMetadata()`, `.requestFullscreen()` to `FluentGroupInstance`), making `bindMetadata()`, `off()`, `getQualities()`, `getSubtitles()`, and `getCss()` 100% chainable (`return this`) and updating `.tap(fn)` to pass `(state, lastResult)` while preserving the previous step result.
  - Removed `buildSRemoteApi` from `@sremote/shared` (`builder.js`, `internal.js`, `index.d.ts`); `@sremote/userscript` now constructs its internal bridge object directly in `packages/userscript/src/parent/api.js`, and `@sremote/ready2use` `FluentRemoteProxy` is synced to the v5 fluent contract.
- **Public API Simplification & `.debug` Removal**:
  - Consolidated `get/set` dialect methods into `eventDialect(dialect?)` and removed duplicate `instances.getCapabilities()`.
  - Removed the `sremote.debug` namespace, `ENABLE_DEBUG_API` / `__DEBUG_BYPASS__`, and `parent-debug.js` / `iframe-debug.js` across `@sremote/userscript`, `@sremote/sdk`, `@sremote/shared`, and API docs (retaining `sremote.logLevel`).
- **Unified Multi-Instance Management & 1-to-N `TagManager`**:
  - Removed `instances.multiMode()`, `instances.exclusive()`, `instances.assign()`, and `hello({ multiMode })` across `@sremote/shared`, `@sremote/userscript`, `@sremote/sdk`, and docs; SRemote now manages `0..N` instances uniformly without mode switches.
  - Added standalone `createTagManager()` (`packages/shared/src/tag-manager.js`) supporting 1-to-N tagging via `instances.tag(target, tagName, key?)`, `instances.untag(tagName, target?, key?)`, `instances.getByTag(tagName, key?)`, `FluentInstance.tag()` / `.untag()`, and declarative `data-sremote-tag` attributes.
  - Commands and `sremote(target)` now resolve 1-to-N targets directly from tags, CSS selectors, DOM elements, or `'all'` without requiring users to manage generated `instanceId` strings.
  - Removed the obsolete Blob URL MessagePort cloning note from `bindMetadata` documentation.

### 🛠️ Providers & Documentation
- **Ready2Use Provider Alignment (`@sremote/ready2use`)**:
  - Aligned provider APIs, standardized `setCurrentTime`, deduplicated core helpers, and required explicit source options with YouTube/Bilibili defaults.
  - Separated top-level `load(source)` from `adapter` for SDK-less iframe providers (`adapter: null` or load-only `adapter` is normalized to `null` while preserving in-place `swap()`), and updated the VitePress Playground runtime (`useSRemoteRuntime.js`) & navbar (`SDK-less Demo` link).
- **Docs & Roadmap**:
  - Modularized `RecipesPlayground` with Shiki highlighting, cleaned up home page, removed deprecated Polyfills docs, restored compatibility matrix markup, and shifted `FUTURE.md` milestones `+1` following v5.0.0.
  - Overhauled EN/VI documentation for v5.0.0: removed `sremote.debug`, `instances.assign()`, `instances.exclusive()`, and `pip` remnants; migrated the 6-slot SDK-less Sandbox Demo into VitePress (`SdklessSandbox.vue`, `/sdkless-demo`, `/vi/sdkless-demo`) and removed the legacy static webpage (`assets/`, `demo/`, `scripts/dev.js`); added a VitePress navbar `Install Userscript` button (`showInstallModal()`); updated architecture, protocol envelope (`PACKET_TYPE`, `packet.*`, `ActionResult<T>`), FSM, troubleshooting (`sremote.logLevel`, `ERROR_CODE`), and `@sremote/shared` guides; and added missing playback API docs (`seekToLive`, `isLive`, `fullscreen`, `requestFullscreen`, `exitFullscreen`, `isFullscreen`, `bufferedRanges`, `seekableRanges`, `swap`).
  - Fixed `SdklessSandbox.vue` relative URL input (`type="text"`), VitePress local userscript dist path (`packages/userscript/dist`), `useSRemoteRuntime.js` instance-scoped event filtering, and `transport.js` heartbeat `DEAD_TIMEOUT` handling on background-tab resume (`visibilitychange`) and top-DOM media.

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
