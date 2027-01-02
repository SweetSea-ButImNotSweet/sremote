# Kiến trúc Protocol Envelope & Giao tiếp BridgeDriver - Userscript

> **Trạng thái:** Cập nhật cho SRemote v6.0.0 (Unreleased)  
> **Áp dụng cho:** `@sremote/sdk` (`BridgeDriver`), `@sremote/shared` (`protocol/envelope.js`, `protocol/result.js`, `events/event-factory.js`), `@sremote/userscript` (Parent Transport & Iframe Controller)  
> **Mục tiêu:** Dùng **`WirePacket` phẳng (`{ type, data }`)** trên `MessagePort` và `window.postMessage`, truyền **`SRemoteCommand`** thuần vào `actions.run(target, cmd, logger)`, phát **`SRemoteEvent`** canonical kèm `causedBy: string | null`, và chuẩn hóa kết quả **`ActionResult<T>`**.

---

## 1. Bối cảnh & Động lực thiết kế

Trước đây, giao tiếp liên ngữ cảnh giữa **BridgeDriver** (SDK), **Parent Userscript Transport** và **Iframe Userscript Controller** gặp 3 hạn chế:

1. **Gói tin chuỗi thiếu chuẩn (`sremote:${action}`)**: Dữ liệu phân tán giữa `data.value`, `data.params`, `data.payload`.
2. **Quét DOM đệ quy (`querySelectorAll('iframe')`)**: Gây giật khung hình và cảnh báo Cross-Origin khi trang có nhiều iframe.
3. **Kết quả trả về không đồng nhất**: Trộn lẫn `{ success, result }`, boolean và exception thô giữa các driver.

Từ **v6.0.0**, envelope `{ id, type, action, payload, meta }` cũ, field `protocol`/`version` trong Handshake, cờ `isProgrammatic` và ép kiểu `{ success, result }` đều đã bị loại bỏ hoàn toàn.

---

## 2. Chuẩn giao tiếp: `WirePacket` phẳng (`{ type, data }`)

Mọi gói tin truyền qua `MessagePort` hoặc `window.postMessage` đều dùng cấu trúc `WirePacket` phẳng định nghĩa tại `packages/shared/src/protocol/envelope.js`:

```typescript
export interface SRemoteCommand<T = any> {
  id: string | null;
  action: string; // canonical action ID
  value?: T;
  target: string | null;
  source: string; // 'sdk' | 'parent' | 'userscript' | 'programmatic'
}

export interface SRemoteEvent<T = any> {
  eventId: number;
  event: string; // luôn là canonical ở tầng nội bộ
  target?: any;
  element?: Element | null;
  source: string;
  causedBy: string | null; // 'sdk' | 'parent' | 'userscript' | null (external)
  mediaType: string;
  state?: SRemoteMediaState | null;
  value?: T;
}

export type WirePacket =
  | { type: 'COMMAND'; data: SRemoteCommand }
  | { type: 'ACK'; data: ActionResult }
  | { type: 'EVENT'; data: SRemoteEvent }
  | { type: 'CONTROL'; data: { action: string; payload?: any; instanceId?: string | null } }
  | { type: 'HANDSHAKE'; data: { step: string; sessionId: string; instanceId?: string; payload?: any } };
```

### Phân loại các nhóm `PACKET_TYPE`:

| `PACKET_TYPE` | Mục đích | Hàm tạo (`packet.*`) | Quy chuẩn `data` |
| :--- | :--- | :--- | :--- |
| **`HANDSHAKE`** | Bắt tay 3 bước & cấp phát `MessagePort` | `createHandshakePacket({ step, sessionId, instanceId?, payload? })` | `{ step, sessionId, instanceId?, payload? }` (không có `protocol`/`version`) |
| **`COMMAND`** | Lệnh điều khiển playback, CSS và inspection từ Host/SDK sang Iframe | `packet.cmd(actionOrCmd, value?, opts?)` | `SRemoteCommand` |
| **`ACK`** | Kết quả thực thi nghiêm ngặt cho `COMMAND` | `packet.ack(cmdId, result, extra?)` | `ActionResult<T>` kèm `id` |
| **`EVENT`** | Luồng sự kiện canonical (media hoặc lifecycle) | `packet.event(ev)` | `SRemoteEvent` tạo từ `toEvent()` |
| **`CONTROL`** | Tín hiệu điều phối tầng kênh 1 chiều (`ping`, `pong`, `disconnect`, `bridge_post`, `bridge_message`) | `packet.control(action, payload?, instanceId?)` | `{ action, payload?, instanceId? }` |

---

## 3. Chuẩn kết quả `ActionResult<T>` (`protocol/result.js`)

Mọi gói `ACK` và lời gọi `SRemoteClient.execute()` đều trả về đúng cấu trúc `ActionResult<T>`:

```typescript
export interface ActionResult<T = any> {
  ok: boolean;
  data: T | null;
  error: {
    code: ERROR_CODE;
    message: string;
  } | null;
}
```

- Các hàm tạo export từ `@sremote/shared/public`: `ok(data?, extra?)`, `fail(code, message, extra?)`, `isActionResult(value)` và bộ mã lỗi `ERROR_CODE`.
- Helper nội bộ `ensureActionResult(raw)` chuẩn hóa đầu ra tại ranh giới driver/handler mà không ép kiểu `{ success, result }` cũ.

---

## 4. Kiến trúc luồng dữ liệu (End-to-End)

```mermaid
sequenceDiagram
    autonumber
    participant Client as SDK (SRemoteClient)
    participant Bridge as BridgeDriver (@sremote/sdk)
    participant Parent as Parent Transport (@sremote/userscript)
    participant Port as MessagePort 1-1 chuyên biệt
    participant Iframe as Iframe Dispatcher (@sremote/userscript)
    participant Player as Native Video / MediaSession

    Client->>Bridge: execute('play', undefined, context)
    Bridge->>Parent: dispatchCommand(packet.cmd('play', undefined, meta))
    Note over Parent: Tra bảng O(1) portMap.get(target)<br/>Không quét DOM querySelectorAll
    Parent->>Port: port.postMessage(envelope)
    Port->>Iframe: onmessage(envelope)
    Note over Iframe: packet.parse() + ACTION_REGISTRY + kiểm tra FSM
    Iframe->>Player: video.play()
    Iframe->>Port: port.postMessage(packet.ack(cmd.id, ok(...)))
    Port-->>Parent: Đối soát theo packet.id
    Parent-->>Bridge: Trả về ActionResult<T>
    Player-->>Iframe: Sự kiện 'playing'
    Iframe->>Port: port.postMessage(packet.event('playing', snapshot))
    Port-->>Parent: Chuyển tiếp tới listener của instance
    Parent-->>Bridge: Kích hoạt callback sự kiện
    Bridge-->>Client: Cập nhật Client Mirror FSM & phát dialect event
```

---

## 5. Điểm nhấn triển khai

### 5.1. Namespace `packet` (`packages/shared/src/protocol/envelope.js`)
- `packet.parse(raw)`: Xác thực và giải mã envelope đến, loại bỏ gói tin sai cấu trúc.
- `packet.cmd`, `packet.ack`, `packet.control`, `packet.event`: Các hàm tạo nhanh đảm bảo schema đồng nhất và tự động chuẩn hóa action ID cho `PACKET_TYPE.COMMAND`.

### 5.2. `BridgeDriver` (`packages/sdk/src/drivers/bridge.js`)
- Điều phối toàn bộ lệnh playback qua `SRemoteClient._interact()` → `execute()` không còn bảng `switch` ánh xạ cục bộ.
- Chuẩn hóa mọi phản hồi từ host qua `ensureActionResult()`, đảm bảo `SRemoteClient` không làm rò rỉ exception thô hay object `{ success, result }` cũ.

### 5.3. Lập chỉ mục Port-to-Instance O(1) (`packages/userscript/src/parent/transport.js`)
- Parent Transport ánh xạ trực tiếp target đã xác thực (`HTMLIFrameElement` / `channelToken` nội bộ) sang `MessagePort` ngay khi hoàn tất bắt tay, đạt độ phức tạp **O(1)** và loại bỏ hoàn toàn việc quét DOM đệ quy.
