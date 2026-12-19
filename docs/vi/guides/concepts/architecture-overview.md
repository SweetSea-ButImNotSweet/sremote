# Tổng quan kiến trúc

**SRemote** cung cấp một API thống nhất, an toàn để ứng dụng web điều khiển và đồng bộ mọi trình phát media — dù chúng nằm trực tiếp trên trang, trong `<iframe>` cùng domain, hay trong `<iframe>` khác domain (cross-origin).

---

## 1. Bài toán SRemote giải quyết

Khi nhúng nhiều trình phát bên thứ ba vào cùng một ứng dụng web, developer thường gặp 4 trở ngại lớn:

1. **API phân mảnh**: Mỗi nền tảng dùng một SDK, tên hàm khác nhau (`seekTo()`, `setCurrentTime()`, `seek()`) và định dạng sự kiện riêng.
2. **Rào cản Same-Origin Policy (CORS)**: Trình duyệt chặn hoàn toàn việc trang cha truy cập DOM bên trong `<iframe>` khác domain.
3. **Thiếu điều phối tập trung**: Muốn đồng bộ nhiều player (ví dụ tự tắt nhạc nền khi phát video chính, mute cả nhóm cùng lúc) phải tự viết nhiều code chắp vá.
4. **Embed không có SDK**: Một số nền tảng chỉ cung cấp `<iframe>` để xem, không mở API điều khiển Play/Pause cho trang ngoài.

SRemote gom tất cả về một fluent API duy nhất (`sremote('#player').play().volume(0.8)`) và luôn trả kết quả nhất quán dạng `{ ok, data, error }` (`ActionResult<T>`).

---

## 2. Cách các thành phần phối hợp

Phần lớn ứng dụng chỉ làm việc trực tiếp với **`@sremote/sdk`** (và **`@sremote/ready2use`** nếu dùng preset sẵn), còn **Userscript** đóng vai trò cầu nối khi cần vượt rào cross-origin.

```mermaid
flowchart TD
    subgraph AppLayer["1. Ứng dụng Web của bạn"]
        App["React / Vue / Svelte / Next.js / Vanilla JS"]
        SDK["@sremote/sdk (Unified Fluent API)"]
        Ready2Use["@sremote/ready2use (30+ Provider Presets)"]
        App --> SDK
        App --> Ready2Use
        Ready2Use -.->|Đăng ký Adapter| SDK
    end

    subgraph ControlLayer["2. Luồng điều khiển"]
        Direct["DOM trực tiếp / Provider SDK Adapter"]
        Bridge["SRemote Userscript (Cầu nối Cross-Origin)"]
        SDK --> Direct
        SDK -.->|MessagePort riêng biệt| Bridge
    end

    subgraph PlayersLayer["3. Trình phát Media"]
        Native["&lt;video&gt; / &lt;audio&gt; / Iframe cùng domain"]
        Embeds["Embed có SDK (YouTube, Vimeo, B2B...)"]
        CrossOrigin["Iframe cross-origin không có SDK"]
        Direct --> Native
        Direct --> Embeds
        Bridge --> CrossOrigin
    end
```

### Các khối chính
- **`@sremote/sdk`**: Client SDK dùng chung. Hỗ trợ fluent chaining (`sremote(target)`), điều khiển nhóm (`sremote.all()`), gắn tag 1-nhiều, chuẩn hóa sự kiện và trả kết quả chặt chẽ `ActionResult<T>`.
- **`@sremote/ready2use`**: Bộ **30+ provider presets** có sẵn, hỗ trợ tree-shaking (bao gồm các nền tảng phổ biến, mạng xã hội và nhóm B2B thử nghiệm), khởi tạo bằng `mount()` hoặc `create()` — chạy ngay không cần Userscript.
- **`@sremote/userscript`**: Thành phần mở rộng tùy chọn cài qua Tampermonkey / Violentmonkey, mở khóa quyền điều khiển đầy đủ với các iframe cross-origin không có SDK.

---

## 3. Định tuyến theo từng target (Per-Target Routing)

SRemote **không** khoá cả trang vào một chế độ toàn cục duy nhất. Trên cùng một trang, một player có thể chạy qua SDK adapter, player khác điều khiển DOM trực tiếp, còn player thứ ba đi qua cầu nối Userscript.

Với từng target bạn điều khiển, `@sremote/sdk` tự chọn đường đi phù hợp nhất:

| Ưu tiên | Đường đi | Phù hợp cho |
| :---: | :--- | :--- |
| **1** | **Adapter đã đăng ký** (`@sremote/ready2use` hoặc custom) | Player có SDK bên thứ ba (YouTube, Vimeo, Spotify, các nền tảng B2B...). Không cần Userscript. |
| **2** | **Cầu nối Userscript** | Iframe cross-origin bị CORS chặn và không có SDK công khai. |
| **3** | **DOM trực tiếp** *(khi `fallbackToDom: true`, mặc định)* | Thẻ `<video>` / `<audio>` và iframe cùng domain trên trang của bạn. |

```javascript
import { createSRemote, sremote } from '@sremote/sdk';

await sremote.ready();

// Xử lý lỗi theo từng lệnh thông qua ActionResult
const res = await sremote('#external-iframe').lenient().play();
if (!res.ok) {
  console.warn('Không điều khiển được target:', res.error);
  sremote.showInstallModal();
}

// Hoặc tuỳ chỉnh cấu hình client
const client = createSRemote({
  timeout: 3000,
  fallbackToDom: true,
  eventDialect: 'sremote', // 'html5' | 'sremote' | 'vivid'
});
```

> **Lưu ý về `client.mode`:** Ở bản v5.0.0, `client.mode` (`'detecting' | 'userscript' | 'dom-direct' | 'unsupported'`) vẫn còn để tiện debug nhanh, nhưng **không nên dùng để rẽ nhánh logic ứng dụng** — giá trị này chỉ phản ánh khả năng môi trường ở mức tổng quát (ví dụ `'dom-direct'` vẫn được trả về khi `fallbackToDom: true` kể cả khi target cụ thể là iframe cross-origin). Hãy kiểm tra kết quả `ActionResult<T>` của từng lệnh thay vì dựa vào `client.mode`.

---

## 4. Ba mức độ triển khai tăng dần

Chọn mức đơn giản nhất phù hợp với nhu cầu của bạn:

1. **Điều khiển trong trang (In-Page Control)**: Nhúng **30+ provider presets** qua `@sremote/ready2use` hoặc điều phối thẳng thẻ `<video>` / `<audio>` trên trang — không cần Userscript.
2. **Custom Adapter**: Tự gói trình phát nội bộ hoặc đặc thù bằng plain object `{ name, setup }`.
3. **Cross-Origin Userscript**: Kết hợp `@sremote/sdk` với Userscript Engine để điều khiển các iframe bên thứ ba không mở API công khai.

---

## Bước tiếp theo
- Đọc [Adapter & Vòng đời sự kiện](./adapter-and-lifecycle.md) để hiểu cách SRemote chuẩn hóa lệnh và sự kiện.
