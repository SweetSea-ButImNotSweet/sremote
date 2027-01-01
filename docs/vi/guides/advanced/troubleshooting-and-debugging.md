# Chẩn đoán & Xử lý sự cố (Troubleshooting & Debugging)

Tài liệu này tổng hợp các kỹ thuật kiểm thử, cấu hình log runtime, cách đọc `ActionResult` và hướng dẫn xử lý các vấn đề phổ biến nhất khi tích hợp SRemote v6.

---

## 1. Công cụ chẩn đoán Runtime (`sremote.logLevel` & `ActionResult`)

SRemote v6 cung cấp cơ chế chẩn đoán gọn nhẹ thông qua `sremote.logLevel`, `sremote.instances` và chuẩn kết quả `ActionResult<T>`:

```javascript
import { sremote } from '@sremote/sdk';

// 1. Bật log chi tiết (0 = tắt, 1 = error, 2 = warn, 3 = info, 4 = debug):
sremote.logLevel = 4;

// 2. Kiểm tra danh sách instance đang kết nối và trạng thái media hiện tại:
const activeInstances = sremote.instances.list();
console.table(activeInstances);

// 3. Kiểm tra trạng thái hoặc tag của một target cụ thể:
console.log(sremote('hero').state);
console.log(sremote.instances.getByTag('feed'));

// 4. Kiểm tra kết quả ActionResult trả về từ các lệnh:
const res = await sremote().lenient().play();
if (!res.ok) {
  console.warn(`[${res.error.code}] ${res.error.message}`);
}
```

> [!TIP]
> Bạn cũng có thể lắng nghe toàn bộ sự kiện lifecycle và media đã được chuẩn hóa bằng `sremote.on('*', (eventName, payload) => console.log(eventName, payload))`.

---

## 2. Các sự cố phổ biến & Cách xử lý

### Sự cố 1: Lỗi chính sách Autoplay (`NOT_ALLOWED_ERROR`)
- **Hiện tượng**: Gọi `sremote().lenient().play()` trả về `{ ok: false, error: { code: 'NOT_ALLOWED_ERROR', message: '...' } }` (hoặc ném lỗi nếu dùng chuỗi `FluentInstance` ở chế độ strict).
- **Nguyên nhân**: Trình duyệt hiện đại (Chrome, Edge, Safari, Firefox) cấm phát âm thanh tự động nếu người dùng chưa có ít nhất 1 tương tác (click/tap) trên trang.
- **Cách khắc phục**:
  1. Đảm bảo thẻ `<iframe>` đã có quyền `allow="autoplay"`.
  2. Không gọi `sremote().play()` ngay khi nạp trang. Hãy gắn lệnh `play()` vào nút bấm do người dùng kích hoạt, hoặc phát ở chế độ tắt tiếng (`await sremote('#player').mute(true).play()`).

### Sự cố 2: Iframe không phản hồi sau khi gọi `hello()`
- **Hiện tượng**: Không nhận được sự kiện `accept` và lệnh trả về lỗi `TIMEOUT` hoặc `DISCONNECTED`.
- **Nguyên nhân**:
  1. Nếu là Iframe khác domain: Người dùng chưa cài Userscript hoặc script chưa bật quyền chạy trên domain của iframe.
  2. Thẻ `<iframe>` bị chặn bởi thuộc tính `sandbox` thiếu cờ `allow-scripts` hoặc `allow-same-origin`.
  3. Gọi `hello()` quá sớm khi iframe chưa kịp tải xong HTML.
- **Cách khắc phục**: Gọi `sremote.hello()` bên trong sự kiện `iframe.onload` hoặc `DOMContentLoaded`, đồng thời kiểm tra `sremote.isUserscriptAvailable()` và kết quả `ActionResult<T>` trả về từ từng lệnh.

### Sự cố 3: Lỗi `NO_MEDIA_FOUND`
- **Hiện tượng**: Lệnh trả về `{ ok: false, error: { code: 'NO_MEDIA_FOUND', message: '...' } }`.
- **Nguyên nhân**: Trình phát trong iframe tạo sẵn thẻ `<video>` rỗng và chỉ nạp `src` sau khi người dùng bấm vào player lần đầu tiên, hoặc chưa có thẻ `<video>`/`<audio>` nào được gắn vào DOM.
- **Cách khắc phục**: Hướng dẫn người dùng click vào iframe một lần để kích hoạt nạp media, hoặc dùng `@sremote/ready2use` để tự động hóa việc khởi tạo nguồn phát.

---

## 3. Bảng tra cứu mã lỗi chuẩn (`ERROR_CODE`)

Mọi lệnh trên `FluentInstance` và `.rpc()` đều trả về `ActionResult<T>` (`{ ok, data, error }`). Khi `ok` là `false`, `error.code` sẽ thuộc bộ hằng số `ERROR_CODE` được export từ `@sremote/sdk` và `@sremote/shared/public`:

| Mã lỗi | Ý nghĩa | Hướng xử lý |
| :--- | :--- | :--- |
| `INVALID_ARGUMENT` | Tham số đầu vào không hợp lệ theo `ACTION_REGISTRY`, hoặc không xác định được target duy nhất khi có nhiều instance | Kiểm tra kiểu dữ liệu/giới hạn hoặc truyền rõ selector, tag, phần tử DOM |
| `UNKNOWN_ACTION` | Tên action chưa được đăng ký trong `ACTION_REGISTRY` | Kiểm tra lại tên action hoặc alias |
| `UNSUPPORTED_ACTION` | Player/adapter mục tiêu không hỗ trợ hành động này | Kiểm tra `sremote().capabilities()` trước khi gọi |
| `NO_MEDIA_FOUND` | Không tìm thấy thẻ `<video>`/`<audio>` trong target | Đợi media mount hoặc dùng `@sremote/ready2use` |
| `NO_MEDIA_SOURCE` | Thẻ `<video>`/`<audio>` tồn tại nhưng chưa có `src` | Nạp nguồn phát hợp lệ trước khi gọi lệnh |
| `NOT_ALLOWED_ERROR` | Bị trình duyệt chặn quyền Autoplay hoặc quyền hệ thống | Thêm `allow="autoplay"` và gọi từ thao tác người dùng |
| `METHOD_NOT_FOUND` | Không tìm thấy hàm RPC tương ứng trong iframe | Kiểm tra lại tên action truyền vào `sremote().rpc()` |
| `RPC_ERROR` | Hàm RPC phía iframe gặp lỗi khi thực thi | Kiểm tra `error.message` trả về từ handler |
| `TIMEOUT` | Quá thời gian chờ bắt tay hoặc phản hồi lệnh | Kiểm tra `sremote.isUserscriptAvailable()` và tùy chọn `timeout` |
| `DISCONNECTED` | Kênh truyền đã ngắt kết nối hoặc bị hủy | Khởi tạo lại kết nối qua `sremote.ready()` / `hello()` |
| `AUTH_FAILED` | Sai passkey hoặc bị khóa xác thực domain | Truyền đúng `key` qua `sremote.lock()` hoặc tùy chọn target |
| `INSTANCE_NOT_FOUND` | Không tìm thấy instance tương ứng với target/tag | Kiểm tra selector, `data-sremote-tag` hoặc `sremote.instances.list()` |
| `COMMAND_FAILED` | Lỗi thực thi chung ở tầng driver/adapter | Bật `sremote.logLevel = 4` để xem chi tiết nguyên nhân |

---

## ⏭️ Bước tiếp theo
- Tra cứu danh sách 32 nền tảng tại [Bảng ma trận tương thích](./compatibility-matrix.md).
