# Kiến trúc Protocol Envelope & Giao tiếp BridgeDriver - Userscript

> **Trạng thái:** Đã triển khai chính thức trong SRemote v5.0.0  
> **Áp dụng cho:** `@sremote/sdk` (`BridgeDriver`), `@sremote/shared` (`protocol/envelope.js`, `protocol/result.js`), `@sremote/userscript` (Parent Transport & Iframe Controller)  
> **Mục tiêu:** Thay thế hoàn toàn cơ chế `postMessage` chuỗi thô (`sremote:${action}`) bằng **Micro-Kernel Protocol Envelope** bất biến (`PACKET_TYPE`), chuẩn hóa kết quả **`ActionResult<T>`**, loại bỏ quét DOM đệ quy và thống nhất luồng thực thi driver hai chiều.

---

## 1. Bối cảnh & Động lực thiết kế

Trước đây, giao tiếp liên ngữ cảnh giữa **BridgeDriver** (SDK), **Parent Userscript Transport** và **Iframe Userscript Controller** gặp 3 hạn chế:

1. **Gói tin chuỗi thiếu chuẩn (`sremote:${action}`)**: Dữ liệu phân tán giữa `data.value`, `data.params`, `data.payload`.
2. **Quét DOM đệ quy (`querySelectorAll('iframe')`)**: Gây giật khung hình và cảnh báo Cross-Origin khi trang có nhiều iframe.
3. **Kết quả trả về không đồng nhất**: Trộn lẫn `{ success, result }`, boolean và exception thô giữa các driver.

Từ **v5.0.0**, toàn bộ shim tương thích ngược v4.x (gói tin `sremote:*` phẳng và ép kiểu `{ success, result }`) đã bị loại bỏ hoàn toàn.

---

## 2. Chuẩn giao tiếp: `PACKET_TYPE` & Envelope bất biến

Mọi gói tin truyền qua `MessagePort` hoặc `window.postMessage` đều sử dụng cấu trúc envelope bất biến định nghĩa tại `packages/shared/src/protocol/envelope.js`:

```typescript
export interface SRemoteEnvelope<T = any> {
  /** Packet ID duy nhất (vd: pkt_<timestamp36>_<counter36>) để đối soát request/response */
  id: string;

  /** Thành viên của enum PACKET_TYPE */
  type:
    | 'RPC_REQUEST'
    | 'RPC_RESPONSE'
    | 'COMMAND'
    | 'COMMAND_ACK'
    | 'EVENT'
    | 'HANDSHAKE'
    | 'HEARTBEAT'
    | 'CONTROL';

  /** ID action chuẩn hóa (qua ACTION_REGISTRY đối với COMMAND) hoặc tên sự kiện */
  action: string;

  /** Payload chuẩn hóa (COMMAND_ACK & RPC_RESPONSE luôn mang ActionResult<T>) */
  payload: T;

  /** Metadata đóng băng (Object.freeze) */
  meta: {
    timestamp: number;
    source: string;
    instanceId: string | null;
    passkey?: string | null;
    isProgrammatic?: boolean;
  };
}
```

### Phân loại các nhóm `PACKET_TYPE`:

| `PACKET_TYPE` | Mục đích | Hàm tạo (`packet.*`) | Quy chuẩn Payload |
| :--- | :--- | :--- | :--- |
| **`HANDSHAKE`** | Bắt tay 3 bước & cấp phát `MessagePort` | `packet.create(...)` | Thông tin handshake & capabilities |
| **`COMMAND`** | Lệnh điều khiển playback từ Host/SDK sang Iframe | `packet.cmd(action, value, meta)` | `{ value }` (action chuẩn hóa qua `resolveActionId`) |
| **`COMMAND_ACK`** | Kết quả thực thi nghiêm ngặt cho `COMMAND` | `packet.ack(cmdId, result, meta)` | `ActionResult<T>` (`{ ok, data, error }`) |
| **`RPC_REQUEST`** | Lời gọi RPC tùy chỉnh từ Host sang Iframe | `packet.rpcReq(action, params, meta)` | Tham số `params` tùy ý |
| **`RPC_RESPONSE`** | Kết quả thực thi nghiêm ngặt cho `RPC_REQUEST` | `packet.rpcRes(rpcId, result, meta)` | `ActionResult<T>` (`{ ok, data, error }`) |
| **`EVENT`** | Luồng sự kiện media hoặc thay đổi trạng thái FSM | `packet.event(eventName, payload, meta)` | Snapshot / payload sự kiện |
| **`CONTROL`** | Tín hiệu điều phối tầng điều khiển (CSS, metadata, sync) | `packet.control(action, payload, meta)` | Payload điều khiển |
| **`HEARTBEAT`** | Kiểm tra trạng thái sống của kênh truyền | `packet.create(...)` | `ping` / `pong` |

---

## 3. Chuẩn kết quả `ActionResult<T>` (`protocol/result.js`)

Mọi gói `COMMAND_ACK`, `RPC_RESPONSE` và lời gọi `SRemoteClient.execute()` đều trả về đúng cấu trúc `ActionResult<T>`:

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
    Note over Parent: Tra bảng O(1) portMap.get(instanceId)<br/>Không quét DOM querySelectorAll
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
- `packet.create({ type, action, payload, id, meta, freeze })`: Tạo envelope đóng băng và tự động chuẩn hóa action ID cho `PACKET_TYPE.COMMAND`.
- `packet.parse(raw)`: Xác thực và giải mã envelope đến, loại bỏ gói tin sai cấu trúc.
- `packet.cmd`, `packet.ack`, `packet.rpcReq`, `packet.rpcRes`, `packet.control`, `packet.event`: Các hàm tạo nhanh đảm bảo schema đồng nhất.

### 5.2. `BridgeDriver` (`packages/sdk/src/drivers/bridge.js`)
- Điều phối toàn bộ lệnh playback qua `SRemoteClient._interact()` → `execute()` không còn bảng `switch` ánh xạ cục bộ.
- Chuẩn hóa mọi phản hồi từ host qua `ensureActionResult()`, đảm bảo `SRemoteClient` không làm rò rỉ exception thô hay object `{ success, result }` cũ.

### 5.3. Lập chỉ mục Port-to-Instance O(1) (`packages/userscript/src/parent/transport.js`)
- Parent Transport ánh xạ trực tiếp `instanceId` sang `MessagePort` ngay khi hoàn tất bắt tay, đạt độ phức tạp **O(1)** và loại bỏ hoàn toàn việc quét DOM đệ quy.
