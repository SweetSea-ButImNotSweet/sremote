# @sremote/shared

`@sremote/shared` là gói lõi nội bộ của monorepo (`private: true`), được dùng chung bởi `@sremote/sdk`, `@sremote/ready2use`, và `@sremote/userscript`.

## Entrypoints (Khóa Root `.`)

Entrypoint gốc `.` đã được khóa; các package bắt buộc import qua subpath tường minh:

- **`@sremote/shared/public`**: Các contract công khai ổn định — `ACTION_REGISTRY`, `actions`, `API_SPEC`, `CONTROL_ACTIONS`, `DEFAULT_TIMEOUTS`, `EVENT_CATALOG`, `HOST_BRIDGE_KEY`, `HOST_EVENTS`, `SREMOTE_ACTIONS`, `SREMOTE_EVENTS`, `MEDIA_EVENTS`, `PACKET_TYPE`, `packet`, `toCommand`, `ERROR_CODE`, `ok`, `fail`, `isActionResult`, và các handshake contract.
- **`@sremote/shared/internal`**: Tiện ích runtime nội bộ monorepo — `ConnectionStateMachine`, `MediaState`, `TransportState`, `EventBus`, `TagManager`, `InstanceManager`, `DomDriver`, `normalizeTarget`, `resolveTarget`, `ACTION_MATRIX`, `dom`, `logger`, `toEvent`, `withCause`, `getCause`, `wrapAdapter`, `readSnapshot`, và `evaluateCapabilities`.
- **`@sremote/shared/dom`**: Tiện ích quét DOM, fullscreen helper và truy cập thuộc tính/phương thức `HTMLMediaElement` gốc.
- **`@sremote/shared/css/*`**: Tài nguyên CSS dùng chung cho modal và overlay UI.

## Các Module Cốt lõi

- **Actions & Registry (`src/actions/`)**: `registry.js` (`ACTION_REGISTRY`), `action-engine.js`, `action-matrix.js` — mã action chuẩn, alias, kiểm tra hợp lệ trả về `ActionResult`, và điều phối theo capability.
- **Protocol & Contracts (`src/protocol/`)**: `schema.js` (`API_SPEC`), `envelope.js` (`PACKET_TYPE`, `packet`, `toCommand`), `result.js` (`ERROR_CODE`, `ok`, `fail`, `isActionResult`), `handshake-contract.js`.
- **Drivers (`src/drivers/`)**: `dom-driver.js` (`DomDriver`) — driver thực thi và kiểm tra trạng thái DOM dùng chung.
- **DOM & Media (`src/dom/`)**: `dom-hunter.js`, `native-media.js` — tìm kiếm thẻ `<video>` / `<audio>` HTML5 và truy cập thuộc tính an toàn không bị monkey-patch.
- **Events & Normalization (`src/events/`)**: `event-bus.js` (`EventBus`), `normalizer.js`, `dialect.js`, `snapshot.js`, `validator.js` — event bus, snapshot trạng thái và chuyển đổi tri-dialect (`'html5' | 'sremote' | 'vivid'`).
- **State Machine (`src/fsm.js`)**: `ConnectionStateMachine` — máy trạng thái phân cấp cho kết nối và phát media (`TransportState` + `MediaState`).
- **Target, Instance, Tag & Logger (`src/target-resolver.js`, `src/instance-manager.js`, `src/tag-manager.js`, `src/logger.js`)**: chuẩn hóa/phân giải target thống nhất, theo dõi instance bằng `WeakMap`, `TagManager` 1-to-N và hệ thống log có màu.
