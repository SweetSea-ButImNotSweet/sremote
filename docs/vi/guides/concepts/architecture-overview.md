# Kiến trúc tổng quan (Architecture Overview)

**SRemote** là một hệ sinh thái mã nguồn mở được thiết kế nhằm giải quyết bài toán: **Làm sao để trang web của bạn có thể giao tiếp, điều khiển và đồng bộ hóa mọi trình phát media (video/audio) nằm bên trong thẻ `<iframe>` hoặc trực tiếp trên trang một cách an toàn và đồng nhất?**

---

## 1. Nỗi đau thực tế: "Tại sao SRemote ra đời?"

Nếu bạn từng nghĩ việc nhúng và điều khiển một hay hai trình phát video/audio đã đủ mệt mỏi, thì hãy nhìn vào bài toán thực tế này:

> *"Hãy thử tưởng tượng bạn cần xây dựng một trang web nhúng đồng thời **YouTube, SoundCloud, NicoNico và Bilibili**.  
> - **YouTube** bắt nạp script `iframe_api` và gọi `player.seekTo()`.  
> - **SoundCloud** yêu cầu Widget API với giao thức riêng.  
> - **NicoNico** lại giao tiếp qua postMessage kiểu Nhật.  
> - Cú chốt hạ cay đắng nhất: **Bilibili hoàn toàn không có SDK** cho trang ngoài điều khiển!  
> 
> Mỗi ông một phách, API manh mún, chính sách Same-Origin chặn họng, âm thanh thì đè nhau hỗn loạn. Dẹp những rắc rối đó chính là lý do SRemote ra đời."*

### Những rào cản kinh điển mà mọi frontend dev đều gặp phải:
1. **API bị phân mảnh nghiêm trọng**: Mỗi nhà cung cấp bắt nạp một thư viện riêng, hàm thì đặt là `seekTo()`, hàm thì `setCurrentTime()`, hàm thì lại là `seek()`.
2. **Bức tường Same-Origin Policy (Cross-Origin)**: Trình duyệt chặn đứng mọi nỗ lực can thiệp từ trang cha vào DOM bên trong thẻ `<iframe>`:
   ```
   ❌ DOMException: Blocked a frame with origin "https://my-app.com" from accessing a cross-origin frame.
   ```
3. **Thiếu cơ chế điều phối tập trung**: Khó đồng bộ nhiều trình phát cùng lúc (ví dụ: tạm dừng nhạc nền khi video chính phát, hoặc tắt tiếng cả nhóm feed).
4. **Bất lực với các dịch vụ không cung cấp Player SDK**: Điển hình như Bilibili và nhiều trang video khác — chỉ cho nhúng iframe để xem chứ không cung cấp API điều khiển từ xa.

---

## 2. Kiến trúc Monorepo & Dual-Engine (v5.0.0)

SRemote v5.0.0 được tổ chức thành monorepo phân tầng rõ ràng với ranh giới package nghiêm ngặt và kiến trúc **Dual-Engine**:

```mermaid
flowchart TD
    subgraph ParentApp["Trang Web của bạn (Parent Web App)"]
        App["React / Vue / Svelte / Next.js / Vanilla JS"]
        SDK["@sremote/sdk (SRemoteClient + Drivers + Fluent API)"]
        Ready2Use["@sremote/ready2use (22 Provider Presets)"]
        Shared["@sremote/shared (ACTION_REGISTRY, API_SPEC, Protocol, FSM, TagManager)"]
        App --> SDK
        App --> Ready2Use
        Ready2Use -.->|Đăng ký Adapter| SDK
        SDK --> Shared
    end

    subgraph BrowserContext["Trình duyệt người dùng (Browser Context)"]
        UserscriptParent["Userscript Parent Transport"]
        SDK -.->|Driver Handshake + PACKET_TYPE Envelopes| UserscriptParent
    end

    subgraph ThirdPartyIframes["Các Iframe bên thứ 3 (Cross-Origin)"]
        subgraph IframeA["Iframe A (e.g. YouTube)"]
            AgentA["Userscript Iframe Controller A"]
            VideoA["HTML5 Video / YT.Player"]
            AgentA --> VideoA
        end
        subgraph IframeB["Iframe B (e.g. Spotify)"]
            AgentB["Userscript Iframe Controller B"]
            AudioB["HTML5 Audio / Spotify Player"]
            AgentB --> AudioB
        end
    end

    UserscriptParent -->|Kênh MessagePort 1-1 chuyên biệt| AgentA
    UserscriptParent -->|Kênh MessagePort 1-1 chuyên biệt| AgentB
```

### Phân chia vai trò các package:
1. **Lõi hợp đồng dùng chung (`@sremote/shared`)**:
   - Tách bạch **`@sremote/shared/public`** (hợp đồng công khai ổn định: `ACTION_REGISTRY`, `API_SPEC`, `PACKET_TYPE`, `packet`, `ERROR_CODE`, `ok`, `fail`, `isActionResult`, `SREMOTE_ACTIONS`, `SREMOTE_EVENTS`, `MEDIA_EVENTS`) và **`@sremote/shared/internal`** (nội bộ monorepo: `actions`, `createCanonicalEventBus`, `EventNormalizer`, `createTagManager`, `InstanceManager`, `createFSM`).
   - `API_SPEC` + `installApiCommands()` đóng vai trò nguồn chân lý duy nhất (Single Source of Truth) sinh các hàm playback trên `SRemoteClient`, `FluentInstance` và `FluentGroupInstance`.
2. **Universal Client SDK (`@sremote/sdk`)**:
   - Pipeline thống nhất `_interact()` / `execute()` điều phối lệnh qua `AdapterDriver`, `BridgeDriver`, `DomDriver` và `MediaSessionDriver`.
   - Mọi lệnh đều trả về chuẩn **`ActionResult<T>`** (`{ ok, data, error }`) thay vì ném lỗi hoặc trả kiểu không đồng nhất (chỉ `FluentInstance` chế độ strict mới ném lỗi khi `res.ok === false`).
   - Hỗ trợ gắn thẻ 1-nhiều qua `TagManager` (`sremote(target).tag()`, `data-sremote-tag`), fluent chaining (`sremote('#hero').play().volume(0.8)`) và phát lệnh nhóm (`sremote.all()`).
3. **Userscript Engine (`@sremote/userscript`)**:
   - Cài trên trình duyệt người dùng (Tampermonkey, Violentmonkey...) và được SDK phát hiện qua `Symbol.for('__sremote_native_driver__')` cùng sự kiện `sremote:driver:ready` (không ghi đè `window.sremote`).
   - Làm cầu nối xuyên miền qua các kênh `MessagePort` 1-1 sử dụng gói tin `PACKET_TYPE` bất biến.
4. **Ready2Use Presets (`@sremote/ready2use`)**:
   - Các preset hỗ trợ tree-shaking theo subpath (`@sremote/ready2use/youtube`, `@sremote/ready2use/vimeo`...) dưới dạng plain `{ name, setup }` descriptor và khởi tạo qua `mount()` / `create()`.

---

## 3. Ba chế độ hoạt động tự động (`client.mode`)

Khi khởi tạo `@sremote/sdk`, SDK sẽ tự động thăm dò và kích hoạt một trong ba chế độ phù hợp:

```javascript
import { createSRemote, sremote } from '@sremote/sdk';

// Cách 1: Dùng trực tiếp sremote singleton (Khuyên dùng)
await sremote.ready();
console.log('Chế độ hoạt động hiện tại:', sremote.mode);

// Cách 2: Tùy biến cấu hình qua createSRemote
const client = createSRemote({
  timeout: 3000,
  fallbackToDom: true,
  eventDialect: 'sremote', // 'html5' | 'sremote' | 'vivid'
});
await client.ready();
```

| Chế độ (`client.mode`) | Điều kiện kích hoạt | Cơ chế điều khiển |
| :--- | :--- | :--- |
| **`'userscript'`** | Trình duyệt đã cài SRemote Userscript | Vượt qua mọi rào cản Cross-Origin, toàn quyền điều khiển mọi iframe xuyên domain. |
| **`'dom-direct'`** | Iframe cùng domain hoặc thẻ `<video>`/`<audio>` nằm ngay trên trang chính | Điều khiển trực tiếp qua `DomDriver` / `AdapterDriver` mà **không cần** cài Userscript. |
| **`'unsupported'`** | Iframe khác domain và trình duyệt chưa cài Userscript | Giới hạn điều khiển trực tiếp. Gọi `client.showInstallModal()` để hiển thị modal hướng dẫn cài đặt. |

---

## 4. Bốn nấc tiếp cận trong thực tế

Để giúp bạn áp dụng SRemote đúng nhu cầu, tài liệu hướng dẫn được chia thành 4 use-case từ đơn giản đến chuyên sâu:

1. **Use-case 1 (Khuyên dùng cho hầu hết ứng dụng)**: Dùng **`@sremote/ready2use`** để nhúng 22 nền tảng phổ biến (YouTube, Vimeo, Spotify...). Chạy ngay qua SDK bên thứ 3 mà không cần Userscript.
2. **Use-case 2**: Tự viết **Custom Adapter** hoặc plain `{ name, setup }` provider descriptor cho một Player chuyên biệt.
3. **Use-case 3**: Sử dụng SRemote để quản lý các thẻ `<video>` / `<audio>` ngay trên trang chính (**Same-Origin Direct Media**).
4. **Use-case 4**: Điều khiển các Iframe phức tạp khác domain bằng cách kết hợp **Userscript Engine**.

---

## ⏭️ Bước tiếp theo
- Xem [Chuẩn hóa Adapter & Vòng đời sự kiện](./adapter-and-lifecycle.md) để hiểu cách SRemote chuẩn hóa thao tác playback và event dialect.
- Tìm hiểu thêm về [Kiến trúc FSM](../fsm-architecture.md) và [Kiến trúc Protocol Envelope](../protocol-envelope-architecture.md).
