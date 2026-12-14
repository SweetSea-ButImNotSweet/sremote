# @sremote/shared

`@sremote/shared` is the internal monorepo core package (`private: true`) shared across `@sremote/sdk`, `@sremote/ready2use`, and `@sremote/userscript`.

## Core Modules

- **Actions & Capabilities (`src/actions/`)**: `action-engine.js`, `action-matrix.js` — capability matrices and normalized playback action dispatch.
- **API Builder & Schema (`src/api/`)**: `builder.js`, `schema.js` — fluent API surface and validation schema.
- **Connection & Protocol (`src/connection/`, `src/protocol/`)**: `envelope.js`, `handshake-contract.js` — versioned cross-frame message envelopes and handshake contracts.
- **DOM & Media (`src/dom/`)**: `dom-hunter.js`, `native-media.js` — native HTML5 `<video>` / `<audio>` discovery and control.
- **Events & Normalization (`src/events/`)**: `event-bus.js`, `normalizer.js`, `dialect.js`, `snapshot.js`, `validator.js` — unified event bus, state snapshots, and dialect normalization.
- **State Machine (`src/state/`)**: `fsm.js` — connection and playback finite state machine.
- **Instance Manager & Logger (`src/instance-manager.js`, `src/logger.js`)**: multi-instance tracking, exclusivity, and scoped colored logging.
