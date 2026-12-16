# Use-case 3: Điều khiển Media trực tiếp trên cùng trang (Không Iframe)

Không chỉ giải quyết bài toán iframe xuyên domain, **SRemote SDK** còn hoạt động như một thư viện điều phối media cực mạnh cho các thẻ `<video>` và `<audio>` chuẩn HTML5 nằm trực tiếp trên trang chính (**Same-Origin / Local Media**).

Trong kịch bản này, SRemote hoạt động ở chế độ **`'dom-direct'`** — hoàn toàn độc lập và **không đòi hỏi người dùng phải cài đặt Userscript**.

---

## 1. Khi nào nên dùng SRemote cho Media nội bộ?

Nếu trang web của bạn đã có thẻ `<video src="...">`, tại sao lại nên dùng SRemote thay vì gọi trực tiếp `videoElement.play()`?

1. **API đồng bộ và an toàn**: Tự động bọc lỗi Promise (tránh lỗi Uncaught Promise Rejection khi dính chính sách Autoplay).
2. **Quản lý đa phương tiện (Multi-instance)**: Điều phối nhiều video cùng lúc bằng tag (1-N), CSS selector hoặc phần tử DOM.
3. **Thống nhất logic ứng dụng**: Dù ứng dụng của bạn vừa có video tự host (MP4/HLS) vừa có video nhúng YouTube, code giao diện của bạn chỉ cần gọi một hàm `sremote.play()` duy nhất.

---

## 2. Cách triển khai cực kỳ đơn giản

Chỉ cần cài đặt `@sremote/sdk`:

```bash
npm install @sremote/sdk
```

### HTML:
```html
<video id="hero-video" src="/videos/intro.mp4" controls width="640"></video>
```

### JavaScript:
```javascript
import { sremote } from '@sremote/sdk';

// SRemote tự động phát hiện và chuyển sang chế độ 'dom-direct' khi có media trên DOM
await sremote.ready();
console.log('Chế độ hoạt động:', sremote.mode); // Sẽ in ra: 'dom-direct'

// Điều khiển thẻ video trực tiếp:
await sremote.play();
await sremote.seek(15);      // Tua tới 15s
await sremote.volume(0.8);   // Âm lượng 80%

// Lắng nghe sự kiện phát
sremote.on('timeupdate', ({ state }) => {
  console.log(`Tiến độ video nội bộ: ${state.currentTime}s / ${state.duration}s`);
});
```

> [!TIP]
> Bạn cũng có thể khởi tạo instance tùy biến qua `createSRemote({ fallbackToDom: true })` nếu cần cấu hình passkey hoặc thời gian timeout riêng.

---

## 3. Quản lý nhiều thẻ Media bằng Tag & Selector

Nếu trang của bạn có nhiều video (ví dụ: video bài giảng và video phụ góc phải màn hình):

```html
<video id="lecture-video" src="/lecture.mp4" data-sremote-tag="lecture"></video>
<video id="pip-video" src="/companion.mp4" data-sremote-tag="companion"></video>
```

Bạn có thể gắn tag khai báo hoặc nhắm trực tiếp qua CSS selector:

```javascript
import { sremote } from '@sremote/sdk';

// Điều khiển trực tiếp theo tag đã gắn trong HTML:
await sremote('lecture').play();
await sremote('companion').pause();

// Hoặc gọi trực tiếp qua CSS Selector:
await sremote('#lecture-video').play();

// Hoặc gắn tag 1-N cho nhiều video cùng lúc:
sremote.instances.tag('.course-clip', 'clips');
await sremote('clips').pause();
```

---

## ⏭️ Bước tiếp theo
- Khi bạn cần nhúng các iframe phức tạp khác domain mà không có sẵn SDK chính thức, hãy tìm hiểu [Use-case 4: Vượt rào cản Cross-Origin Iframe với Userscript](./04-cross-origin-userscript.md).
