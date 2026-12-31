# Use-case 3: Iframe Cross-Origin với Userscript

Khi một nền tảng chỉ cung cấp `<iframe>` **mà không có JavaScript SDK công khai** (ví dụ Bilibili, Rumble, Kick...), trình duyệt sẽ chặn truy cập DOM trực tiếp do Same-Origin Policy (CORS).

Cài đặt **SRemote Userscript** (`sremote.user.js` trên Tampermonkey hoặc Violentmonkey) sẽ mở cầu nối an toàn qua kênh `MessagePort` riêng biệt.

---

## 1. Cơ chế hoạt động

1. Userscript tự chạy bên trong `<iframe>` được nhúng.
2. Khi trang cha gọi `sremote.hello()`, một kênh `MessageChannel` 1-1 riêng được thiết lập.
3. Các lệnh (`play()`, `pause()`, `seekTo()`, `volume()`) từ ứng dụng của bạn được chuyển xuyên origin và thực thi trực tiếp trên thẻ `<video>` / `<audio>` hoặc MediaSession handler bên trong iframe.

---

## 2. Kết nối & xử lý khi chưa cài Userscript

Luôn kiểm tra `ActionResult<T>` (hoặc dùng `.lenient()`) để ứng dụng xuống cấp êm ái nếu người dùng chưa cài Userscript:

```javascript
import { sremote } from '@sremote/sdk';

await sremote.ready();

const helloRes = await sremote.hello({ timeout: 2500 });
if (!helloRes.ok) {
  // Hiển thị hộp thoại hướng dẫn cài Userscript có sẵn
  sremote.showInstallModal();
} else {
  const res = await sremote('#bilibili-iframe').lenient().play();
  if (!res.ok) {
    console.warn('Không phát được:', res.error);
  }
}
```

---

## 3. Lắng nghe sự kiện Cross-Origin

Sau khi kết nối, cách đăng ký sự kiện giống hệt player trong trang:

```javascript
sremote.on('play', ({ instanceId, state }) => {
  console.log(`Player ${instanceId} bắt đầu phát tại ${state?.currentTime}s`);
});

sremote.on('timeupdate', ({ instanceId, state }) => {
  console.log(instanceId, state?.currentTime, state?.duration);
});
```

---

## 4. Kết hợp với `@sremote/ready2use`

Với các nền tảng không có SDK như Bilibili, Rumble, Kick, hay Streamable, `@sremote/ready2use` vẫn hỗ trợ dựng iframe sẵn (`adapter: null`), và Userscript sẽ tự động đảm nhận phần điều khiển từ xa khi được cài.

---

## Bước tiếp theo
- Xem nền tảng nào cần Userscript tại [Ma trận tương thích](../advanced/compatibility-matrix.md).
- Tìm hiểu cách điều phối nhiều player tại [Quản lý đa Instance](../advanced/multi-instance-management.md).
