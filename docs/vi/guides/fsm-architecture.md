# Tài liệu Thiết kế Kiến trúc: Zero-Dependency Hierarchical FSM Engine

> **Trạng thái:** Bản thảo Đề xuất Kiến trúc (Architecture Design Document)  
> **Áp dụng cho:** `@sremote/shared`, `@sremote/sdk`, `@sremote/userscript` (v4.0+)  
> **Mục tiêu:** Loại bỏ triệt để race conditions, ghost states, rò rỉ listener và các vòng lặp timer polling khi quản lý vòng đời Media xuyên nguồn (Cross-Origin).

---

## 1. Bối cảnh & Vấn đề Cốt lõi (Background & Problem Statement)

Trong các phiên bản v3.x trở về trước của SRemote:
- **Heuristics & Flag-based State**: Trạng thái kết nối và trạng thái video được theo dõi rời rạc qua các biến cờ boolean (`isReady`, `connected`, `hasMedia`) và các hàm kiểm tra `setInterval` lặp lại vô tận.
- **Race Condition khi Swap Video**: Khi một iframe đổi video (như Single Page App trên YouTube đổi bài hát trong cùng một thẻ `<video>` hoặc hủy thẻ cũ tạo thẻ mới), các sự kiện `pause`, `play`, `loadstart` bắn đè lên nhau khiến SDK client bị kẹt ở trạng thái cũ hoặc nhầm lẫn giữa việc iframe bị mất kết nối (`DISCONNECTED`) với việc video tạm thời bị gỡ khỏi DOM (`NO_MEDIA`).
- **Thiếu tính tiền định (Non-deterministic)**: Không có quy tắc chuyển trạng thái hợp lệ, dẫn đến việc SDK có thể bắn lệnh `play()` ngay khi kết nối vật lý `MessagePort` còn chưa kịp bắt tay xong.

---

## 2. Kiến trúc Phân cấp (Hierarchical State Architecture)

Hệ thống FSM được tổ chức theo **mô hình phân cấp 2 tầng (Two-Level Hierarchy)**:

```mermaid
stateDiagram-v2
    [*] --> DISCONNECTED

    state "Root Transport State (Toàn cục)" as Transport {
        DISCONNECTED --> CONNECTING : connect()
        CONNECTING --> CONNECTED : handshake_ack
        CONNECTING --> DISCONNECTED : timeout / abort
        CONNECTED --> DISCONNECTED : port_closed / page_unload
        CONNECTED --> TERMINATED : destroy()
        DISCONNECTED --> TERMINATED : destroy()
    }

    state "Nested Media State (Per-Instance, chỉ active khi CONNECTED)" as Media {
        [*] --> NO_MEDIA
        NO_MEDIA --> READY : video_detected / rVFC
        READY --> PLAYING : play
        PLAYING --> PAUSED : pause
        PAUSED --> PLAYING : resume
        PLAYING --> ENDED : ended
        PAUSED --> READY : seek / reset
        ENDED --> READY : replay
        READY --> NO_MEDIA : element_detached / swap
        PLAYING --> NO_MEDIA : element_detached
        PAUSED --> NO_MEDIA : element_detached
    }

    Transport --> Media : Transport = CONNECTED
```

### 2.1. Tầng 1: Root Transport State (Toàn cục)
Quản lý trạng thái kênh truyền vật lý (Window Event, MessagePort, Bridge).
- **`DISCONNECTED`**: Chưa thiết lập kênh truyền.
- **`CONNECTING`**: Đang trong quá trình bắt tay handshake (chờ announce event hoặc challenge response).
- **`CONNECTED`**: Kênh truyền hai chiều đã thông suốt, sẵn sàng vận chuyển RPC envelope.
- **`TERMINATED`**: Kênh truyền bị hủy vĩnh viễn (unmount, destroy).

### 2.2. Tầng 2: Nested Media State (Theo từng Instance)
Chỉ kích hoạt khi Root Transport đang ở trạng thái `CONNECTED`. Nếu Transport rơi về `DISCONNECTED`, Media State lập tức reset về `NONE`.
- **`NO_MEDIA`**: Kênh truyền kết nối tốt, nhưng trong frame chưa tìm thấy thẻ `<video>`/`<audio>` hoặc thẻ cũ vừa bị gỡ khỏi DOM.
- **`READY`**: Thẻ media đã mount vào DOM, nạp xong metadata cơ bản (`readyState >= 2`), sẵn sàng nhận lệnh.
- **`PLAYING`**: Media đang thực sự phát frame/audio.
- **`PAUSED`**: Media đang tạm dừng.
- **`ENDED`**: Media đã phát hết thời lượng.

---

## 3. Cơ chế Đồng bộ & Phân chia Thực thể (Sync & Topology)

Dựa trên các quyết định kiến trúc đã thống nhất:

```mermaid
sequenceDiagram
    participant App as Web Host (SDK Client)
    participant SDK_FSM as SDK Client FSM (Mirror)
    participant Channel as MessagePort Transport
    participant US_FSM as Userscript FSM (Source of Truth)
    participant DOM as Native HTMLMediaElement

    App->>SDK_FSM: client.play(targetId)
    Note over SDK_FSM: pendingAction = 'play'<br/>FSM giữ nguyên PAUSED/READY
    SDK_FSM->>Channel: RPC Envelope { action: 'play' }
    Channel->>DOM: videoElement.play()
    DOM-->>US_FSM: Event 'playing'
    US_FSM->>US_FSM: transitionMedia(PLAYING)
    US_FSM->>Channel: Event Envelope { type: 'STATE_CHANGE', state: 'PLAYING' }
    Channel-->>SDK_FSM: Synchronize Event
    Note over SDK_FSM: transitionMedia(PLAYING)<br/>pendingAction = null
    SDK_FSM-->>App: UI phản hồi trạng thái thực
```

### 3.1. Userscript là Nguồn Sự Thật (Source of Truth)
- Userscript (nơi trực tiếp gắn `MutationObserver` và event listeners lên `<video>`) là **Master FSM**.
- SDK Client chỉ sở hữu một **Mirror FSM** phản chiếu. Trạng thái của Mirror FSM hoàn toàn do sự kiện từ Master FSM kích hoạt, tránh việc client "ảo tưởng" trạng thái khi trình duyệt chặn chính sách Autoplay.

### 3.2. Cờ `pendingAction` (Tránh UI Flicker)
- Khi SDK phát lệnh (ví dụ `play()`), FSM không tự ý nhảy cóc sang `PLAYING` (không dùng optimistic thuần túy).
- Thay vào đó, FSM ghi nhận `pendingAction: 'play'`.
- Thuộc tính `fsm.state` sẽ bộc lộ:
  ```javascript
  {
    transport: 'CONNECTED',
    media: 'PAUSED',
    pendingAction: 'play', // Giao diện có thể hiển thị spinner loading nhẹ
    isReady: true
  }
  ```
- Khi Userscript xác nhận sự kiện `playing`, FSM chính thức chuyển sang `PLAYING` và xóa cờ `pendingAction`.

### 3.3. Cấu trúc Multi-Instance
- **1 Global Transport FSM**: Quản lý trạng thái kết nối tổng thể của trang mẹ với Userscript host.
- **Map<instanceId, InstanceMediaFSM>**: Mỗi iframe/player instance giữ một Media Sub-FSM độc lập. Player A có thể đang `PLAYING` trong khi Player B đang `PAUSED` hoặc `NO_MEDIA`.

---

## 4. Đặc tả Kỹ thuật của FSM Engine (`@sremote/shared`)

`HierarchicalFSM` (`packages/shared/src/state/fsm.js`) được thiết kế gọn nhẹ (~115 dòng code, không dependencies):

### 4.1. Trạng thái & Transition API
- **`TransportState`**: `DISCONNECTED`, `CONNECTING`, `CONNECTED`, `TERMINATED`
- **`MediaState`**: `NONE` (khi transport chưa `CONNECTED`), `NO_MEDIA`, `READY`, `PLAYING`, `PAUSED`, `ENDED`

```javascript
const fsm = createFSM({ transportState: TransportState.DISCONNECTED });

fsm.transitionTransport(TransportState.CONNECTING, { reason: 'connect' });
fsm.transitionTransport(TransportState.CONNECTED, { mode: 'userscript' });
fsm.transitionMedia(MediaState.READY);

const unbind = fsm.onChange((state, changeEvent) => {
  // changeEvent: { type: 'transport' | 'media', from, to, meta }
});

fsm.destroy(); // Chuyển sang TERMINATED, reset mediaState về NONE, notify listeners và dọn dẹp
```

---

## 5. Bảng Điều Phối Lệnh An toàn (`canExecute(action)`)

`fsm.canExecute(action)` kiểm tra `TransportState.CONNECTED` và đọc trực tiếp `ACTION_REGISTRY[action].category`:

| Trạng thái FSM hiện tại | Lệnh Hợp lệ (Cho phép thực thi) | Lệnh Bị Chặn / Đệm vào Auto-Queue |
| :--- | :--- | :--- |
| **`DISCONNECTED` / `CONNECTING`** | Không (`canExecute` trả về `false`; `SRemoteClient` đệm vào Auto-Queue) | Toàn bộ action commands |
| **`CONNECTED` + `NO_MEDIA`** | Các action không cần media (`viewport`, `source`, vd: `load`, `fullscreen`) | Các action cần media (`playback`, `timeline`, `audio`, `tracks`, `playlist`) |
| **`CONNECTED` + `READY` / `PLAYING` / `PAUSED` / `ENDED`** | Toàn bộ action trong `ACTION_REGISTRY` | Không có |
| **`TERMINATED`** | Không cho phép lệnh nào (`canExecute` trả về `false`) | Toàn bộ |
