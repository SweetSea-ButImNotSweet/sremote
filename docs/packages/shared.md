# @sremote/shared

`@sremote/shared` is the internal monorepo core package (`private: true`) shared across `@sremote/sdk`, `@sremote/ready2use`, and `@sremote/userscript`.

## Entrypoints (Root `.` Locked)

The root `.` entrypoint is intentionally locked; consumers must import explicit subpaths:

- **`@sremote/shared/public`**: Stable public contracts — `ACTION_REGISTRY`, `actions`, `API_SPEC`, `CONTROL_ACTIONS`, `DEFAULT_TIMEOUTS`, `EVENT_CATALOG`, `HOST_BRIDGE_KEY`, `HOST_EVENTS`, `SREMOTE_ACTIONS`, `SREMOTE_EVENTS`, `MEDIA_EVENTS`, `PACKET_TYPE`, `packet`, `toCommand`, `ERROR_CODE`, `ok`, `fail`, `isActionResult`, and handshake contracts.
- **`@sremote/shared/internal`**: Monorepo-only runtime helpers — `ConnectionStateMachine`, `MediaState`, `TransportState`, `EventBus`, `TagManager`, `InstanceManager`, `DomDriver`, `normalizeTarget`, `resolveTarget`, `ACTION_MATRIX`, `dom`, `logger`, `toEvent`, `withCause`, `getCause`, `wrapAdapter`, `readSnapshot`, and `evaluateCapabilities`.
- **`@sremote/shared/dom`**: DOM discovery, fullscreen helpers, and native `HTMLMediaElement` property/method accessors.
- **`@sremote/shared/css/*`**: Shared stylesheet assets for UI modals and overlays.

## Core Modules

- **Actions & Registry (`src/actions/`)**: `registry.js` (`ACTION_REGISTRY`), `action-engine.js`, `action-matrix.js` — canonical action IDs, aliases, `ActionResult` validation, and capability-aware dispatch.
- **Protocol & Contracts (`src/protocol/`)**: `schema.js` (`API_SPEC`), `envelope.js` (`PACKET_TYPE`, `packet`, `toCommand`), `result.js` (`ERROR_CODE`, `ok`, `fail`, `isActionResult`), `handshake-contract.js`.
- **Drivers (`src/drivers/`)**: `dom-driver.js` (`DomDriver`) — shared DOM execution and inspection driver.
- **DOM & Media (`src/dom/`)**: `dom-hunter.js`, `native-media.js` — native HTML5 `<video>` / `<audio>` discovery and prototype-safe property/method access.
- **Events & Normalization (`src/events/`)**: `event-bus.js` (`EventBus`), `normalizer.js`, `dialect.js`, `snapshot.js`, `validator.js` — event bus, state snapshots, and tri-dialect translation (`'html5' | 'sremote' | 'vivid'`).
- **State Machine (`src/fsm.js`)**: `ConnectionStateMachine` — hierarchical connection and playback finite state machine (`TransportState` + `MediaState`).
- **Target, Instance, Tag & Logger (`src/target-resolver.js`, `src/instance-manager.js`, `src/tag-manager.js`, `src/logger.js`)**: unified target resolution, `WeakMap`-backed instance tracking, 1-to-N `TagManager`, and scoped colored logging.
