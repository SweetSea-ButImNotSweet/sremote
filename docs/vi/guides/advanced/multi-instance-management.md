# Quản lý đa Instance & Tagging

Trong các ứng dụng web phức tạp (như nền tảng học online nhiều màn hình, trang tin tức tổng hợp, hoặc sàn thương mại điện tử với nhiều video sản phẩm), trên một trang web có thể xuất hiện nhiều trình phát media đồng thời.

Namespace **`sremote.instances`** cung cấp bộ công cụ toàn diện để quản lý danh sách, điều hướng và tự động hóa trạng thái giữa các player.

---

## 1. Lấy danh sách các Instance đang kết nối

Để biết hiện tại đang có những trình phát nào đang hoạt động trên trang:

```javascript
import { sremote } from '@sremote/sdk';

// Lấy mảng chứa toàn bộ instance ID đang kết nối
const activeInstances = sremote.instances.list();
console.log('Các player đang online:', activeInstances);
// Kết quả: ['sv_youtube_1', 'sv_vimeo_2', 'slot_course_intro']
```

---

## 2. Gắn Tag & Điều khiển theo nhóm (1-N)

Thay vì phải nhớ ID tự sinh, bạn có thể gắn tag cho bất kỳ selector, element hoặc nhóm player nào:

```javascript
// Gắn tag 'feed' cho nhiều video cùng lúc:
sremote.instances.tag('.feed-video', 'feed');

// Pause toàn bộ video mang tag 'feed' chỉ với 1 lệnh:
await sremote('feed').pause();
```

Nếu cần phát độc quyền (tự pause các player khác khi có 1 player phát), bạn có thể viết gọn trong vài dòng với `sremote.on('play', ...)`:

```javascript
sremote.on('play', ({ instanceId }) => {
  for (const inst of sremote.instances.list()) {
    if (inst.instanceId !== instanceId) {
      sremote.pause(inst.instanceId);
    }
  }
});
```

---

## 3. Gắn Tag khai báo qua `data-sremote-tag`

Mặc định, các instance sẽ được cấp mã định danh ngẫu nhiên (ví dụ `sv_youtube_1a2b3c`). Để code dễ đọc và bảo trì, bạn có thể gắn tag trực tiếp trong HTML hoặc qua `sremote.instances.tag()`:

```html
<iframe src="..." data-sremote-tag="hero-player featured"></iframe>
<audio src="..." data-sremote-tag="podcast-player"></audio>
```

```javascript
// Hoặc gắn tag động bằng JavaScript:
sremote.instances.tag('#video-header', 'hero-player');
sremote.instances.tag('#sidebar-podcast', 'podcast-player');

// Điều khiển trực tiếp bằng tag hoặc CSS selector:
await sremote('hero-player').play();
await sremote('podcast-player').volume(0.5);

// Hoặc gọi trực tiếp bằng DOM selector & method chaining:
await sremote('#video-header').play().seek(10);
```

---

## 4. Kiểm tra trạng thái chi tiết của từng Instance

Bạn có thể tra cứu nhanh trạng thái của một instance cụ thể:

```javascript
const state = sremote.instances.get('hero-player')?.state;

if (state) {
  console.log('Trạng thái player:', {
    paused: state.paused,
    currentTime: state.currentTime,
    duration: state.duration,
    volume: state.volume
  });
}
```

---

## 5. Phát sóng hàng loạt với `sremote.all()` (Multi-Instance Broadcasting)

Kể từ SRemote 4.0, bạn có thể gửi lệnh đồng loạt tới tất cả các player trên trang (ví dụ: nút "Dừng tất cả", "Tắt tiếng tất cả" trên Dashboard, hoặc điều phối một nhóm player theo CSS class) bằng cú pháp Fluent cực kỳ tiện lợi:

```javascript
// 1. Tạm dừng toàn bộ video trên trang và giảm âm lượng về 0.3:
await sremote.all()
  .pause()
  .volume(0.3)
  .tap(states => console.log(`Đã điều khiển đồng thời ${states.length} player`));

// 2. Hoặc chỉ broadcast tới các phần tử khớp CSS selector:
await sremote.all('.course-video').mute(true);

// 3. Đọc snapshot trạng thái của toàn bộ group:
const allStates = sremote.all().state; // Mảng SRemoteMediaState[]
```

`sremote.all()` trả về đối tượng `FluentGroupInstance`, điều phối lệnh song song qua `Promise.allSettled`, hỗ trợ hook `.tap(states => ...)`, snapshot `.state`, và hủy dọn dẹp hàng loạt qua `.destroy()`.

---

## 💡 Bảng so sánh 3 mô hình điều phối

| Mô hình | Cú pháp | Khi nào nên dùng? |
| :--- | :--- | :--- |
| **Đích danh (Scoped)** | `sremote('#player-1').play()` | Điều khiển chính xác một player cụ thể. |
| **Độc quyền (Event-driven)** | `sremote.on('play', ...)` | Tránh chồng chéo âm thanh: phát A thì tự động dừng các player khác. |
| **Phát sóng (Broadcasting)** | `sremote.all('.videos').pause()` | Tác động đồng loạt lên nhiều player trong 1 lệnh duy nhất. |

---

## ⏭️ Bước tiếp theo
- Tra cứu các mã lỗi và kỹ thuật kiểm thử tại [Chẩn đoán & Xử lý sự cố](./troubleshooting-and-debugging.md).
