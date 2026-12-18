# @sremote/shared

`@sremote/shared` is the internal monorepo core package (`private: true`) shared across `@sremote/sdk`, `@sremote/ready2use`, and `@sremote/userscript`.

## Entrypoints (`public` vs `internal`)

- **`@sremote/shared/public`**: Stable public contracts — `ACTION_REGISTRY`, `ACTION_MATRIX`, `actions`, `API_SPEC`, `SREMOTE_ACTIONS`, `SREMOTE_EVENTS`, `MEDIA_EVENTS`, `PACKET_TYPE`, `packet`, handshake contracts, and `ActionResult` helpers (`ERROR_CODE`, `ok`, `fail`, `isActionResult`).
- **`@sremote/shared/internal`**: Monorepo-only runtime helpers — `createFSM`, `createCanonicalEventBus`, `EventNormalizer`, `createTagManager`, `InstanceManager`, `ConnectionManager`, `dom`, and `logger`.

## Core Modules

- **Actions & Registry (`src/actions/`)**: `registry.js` (`ACTION_REGISTRY`), `action-engine.js`, `action-matrix.js` — canonical action IDs, aliases, validation rules, and capability-aware dispatch.
- **API Builder & Schema (`src/api/`)**: `schema.js` (`API_SPEC`), `builder.js` (`installApiCommands()`) — single source of truth for fluent playback methods and namespaces.
- **Connection & Protocol (`src/connection/`, `src/protocol/`)**: `envelope.js` (`PACKET_TYPE`, `packet`), `result.js` (`ERROR_CODE`, `ok`, `fail`, `isActionResult`, `ensureActionResult`), `handshake-contract.js`.
- **DOM & Media (`src/dom/`)**: `dom-hunter.js`, `native-media.js` — native HTML5 `<video>` / `<audio>` discovery and prototype-safe property/method access.
- **Events & Normalization (`src/events/`)**: `event-bus.js`, `normalizer.js`, `dialect.js`, `snapshot.js`, `validator.js` — canonical event bus, state snapshots, and tri-dialect normalization (`'html5' | 'sremote' | 'vivid'`).
- **State Machine (`src/state/`)**: `fsm.js` — hierarchical connection and playback finite state machine.
- **Instance, Tag & Logger (`src/instance-manager.js`, `src/tag-manager.js`, `src/logger.js`)**: multi-instance tracking, 1-to-N `TagManager`, and scoped colored logging.
