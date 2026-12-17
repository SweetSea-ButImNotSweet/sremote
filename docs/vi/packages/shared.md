# @sremote/shared

`@sremote/shared` là gói lõi nội bộ của monorepo (`private: true`), được dùng chung bởi `@sremote/sdk`, `@sremote/ready2use`, và `@sremote/userscript`.

## Điểm vào (`public` vs `internal`)

- **`@sremote/shared/public`**: Hợp đồng công khai ổn định — `ACTION_REGISTRY`, `ACTION_MATRIX`, `actions`, `API_SPEC`, `SREMOTE_ACTIONS`, `SREMOTE_EVENTS`, `MEDIA_EVENTS`, `PACKET_TYPE`, `packet`, handshake contracts, và bộ tạo `ActionResult` (`ERROR_CODE`, `ok`, `fail`, `isActionResult`).
- **`@sremote/shared/internal`**: Tiện ích runtime nội bộ monorepo — `createFSM`, `createCanonicalEventBus`, `EventNormalizer`, `createTagManager`, `InstanceManager`, `ConnectionManager`, `dom`, và `logger`.

## Các module chính

- **Actions & Registry (`src/actions/`)**: `registry.js` (`ACTION_REGISTRY`), `action-engine.js`, `action-matrix.js` — danh mục action chuẩn, alias, quy tắc kiểm tra tham số và điều phối theo capability.
- **API Builder & Schema (`src/api/`)**: `schema.js` (`API_SPEC`), `builder.js` (`installApiCommands()`) — nguồn chân lý duy nhất sinh các phương thức playback fluent và namespace.
- **Connection & Protocol (`src/connection/`, `src/protocol/`)**: `envelope.js` (`PACKET_TYPE`, `packet`), `result.js` (`ERROR_CODE`, `ok`, `fail`, `isActionResult`, `ensureActionResult`), `handshake-contract.js`.
- **DOM & Media (`src/dom/`)**: `dom-hunter.js`, `native-media.js` — phát hiện `<video>` / `<audio>` HTML5 và truy cập thuộc tính/phương thức an toàn qua prototype gốc.
- **Events & Normalization (`src/events/`)**: `event-bus.js`, `normalizer.js`, `dialect.js`, `snapshot.js`, `validator.js` — canonical event bus, snapshot trạng thái và chuẩn hóa 3 dialect (`'html5' | 'sremote' | 'vivid'`).
- **State Machine (`src/state/`)**: `fsm.js` — máy trạng thái hữu hạn phân tầng cho kết nối và playback.
- **Instance, Tag & Logger (`src/instance-manager.js`, `src/tag-manager.js`, `src/logger.js`)**: quản lý đa instance, `TagManager` 1-nhiều và hệ thống log phân cấp.
