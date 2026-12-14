# @sremote/shared

`@sremote/shared` là gói lõi nội bộ của monorepo (`private: true`), được dùng chung bởi `@sremote/sdk`, `@sremote/ready2use`, và `@sremote/userscript`.

## Các module chính

- **Actions & Capabilities (`src/actions/`)**: `action-engine.js`, `action-matrix.js` — ma trận tính năng và chuẩn hóa lệnh điều khiển phát.
- **API Builder & Schema (`src/api/`)**: `builder.js`, `schema.js` — dựng bề mặt API và schema kiểm tra.
- **Connection & Protocol (`src/connection/`, `src/protocol/`)**: `envelope.js`, `handshake-contract.js` — phong bì thông điệp đa frame và giao thức bắt tay.
- **DOM & Media (`src/dom/`)**: `dom-hunter.js`, `native-media.js` — tự động phát hiện và điều khiển `<video>` / `<audio>` HTML5.
- **Events & Normalization (`src/events/`)**: `event-bus.js`, `normalizer.js`, `dialect.js`, `snapshot.js`, `validator.js` — event bus thống nhất, snapshot trạng thái và chuẩn hóa dialect.
- **State Machine (`src/state/`)**: `fsm.js` — máy trạng thái hữu hạn cho kết nối và playback.
- **Instance Manager & Logger (`src/instance-manager.js`, `src/logger.js`)**: quản lý đa instance, chế độ độc quyền và hệ thống log phân cấp.
