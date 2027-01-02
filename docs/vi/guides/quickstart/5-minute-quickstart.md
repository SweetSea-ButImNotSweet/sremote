# Bắt đầu nhanh với SRemote trong 5 phút

Chào mừng bạn đến với **SRemote**! Hướng dẫn này sẽ giúp bạn hiểu rõ cách thức tích hợp SRemote vào ứng dụng web của mình một cách nhanh chóng và chuẩn xác nhất.



## 1. Bản chất & Cơ chế Tích hợp

> [!NOTE]
> **Yêu cầu Trình duyệt Tối thiểu**
> - **Khuyến nghị (theo build Vite 8)**: **Chrome / Edge 107+**, **Firefox 104+**, **Safari 16.0+** *(ngưỡng chạy tối thiểu theo cú pháp JS: Chrome/Edge 84+, Firefox 90+, Safari 15.0+)*.
> - **Userscript Bridge** *(tùy chọn)*: Cần trình quản lý hỗ trợ `@run-at document-start` và `GM_*` APIs (Tampermonkey, Violentmonkey, hoặc Userscripts trên Safari).
> - **Node.js** *(nếu chạy dev/test local)*: **18+** (khuyên dùng **20+ LTS**).

SRemote được thiết kế nhằm thống nhất việc điều khiển mọi loại media player trên web:

```mermaid
flowchart LR
    subgraph WebApp["Ứng dụng Web của bạn"]
        App["Giao diện Web / Frontend"]
        SDK["@sremote/sdk (Unified Controller)"]
        App --> SDK
    end

    subgraph Players["Trình phát Media mục tiêu"]
        R2U["32 Nền tảng (YouTube, Spotify...)"]
        DOM["HTML5 &lt;video&gt; / &lt;audio&gt; cùng trang"]
        Cross["Iframe Cross-Origin (Bilibili, Kick...)"]
    end

    SDK -->|"@sremote/ready2use"| R2U
    SDK -->|"DomDriver"| DOM
    SDK -.->|"Userscript HostBridge"| Cross
```

---

## 2. Quy trình Tích hợp 3 Bước Chuẩn

### Bước 1: Chuẩn bị Container hoặc Thẻ Iframe

#### A. Nền tảng phổ biến (YouTube, Vimeo, Spotify... qua `@sremote/ready2use`):
Chỉ cần tạo một thẻ `<div>` trống làm vùng chứa (container):
```html
<div id="player-box" style="width: 100%; max-width: 720px; aspect-ratio: 16/9;"></div>
```

#### B. Thẻ Iframe Cross-Origin không có SDK (Bilibili, Kick, Rumble...):
Thẻ iframe bắt buộc phải được cấp quyền qua thuộc tính `allow`:
```html
<iframe
  id="video-frame"
  src="https://player.bilibili.com/player.html?bvid=BV1xx411c7mD"
  allow="autoplay; encrypted-media; fullscreen"
  style="width: 100%; height: 450px; border: none;">
</iframe>
```

---

### Bước 2: Cài đặt Gói Thư viện

Tùy vào kịch bản sử dụng:

```bash
# 1. Nhúng các nền tảng phổ biến (Khuyên dùng cho 90% nhu cầu)
npm install @sremote/sdk @sremote/ready2use

# 2. Hoặc chỉ điều khiển media nội bộ / phối hợp Userscript
npm install @sremote/sdk
```

Hoặc sử dụng trực tiếp qua CDN (ES Modules):
```html
<script type="module">
  import { sremote } from 'https://cdn.jsdelivr.net/npm/@sremote/sdk/+esm';
  import { youtube } from 'https://cdn.jsdelivr.net/npm/@sremote/ready2use/+esm';
</script>
```

---

### Bước 3: Khởi tạo & Điều khiển

#### Triển khai với `@sremote/ready2use` (YouTube):
```javascript
import { sremote } from '@sremote/sdk';
import { mount, youtube } from '@sremote/ready2use';

// 1. Gắn player vào container
await mount('#player-box', youtube, {
  id: 'dQw4w9WgXcQ',
  controls: true,
  autoplay: false
});

// 2. Điều khiển fluent thông qua sremote:
await sremote().play().seek(15).volume(0.8);

// 3. Lắng nghe tiến độ phát
sremote.on('timeupdate', ({ state }) => {
  console.log(`⏱️ Thời gian: ${Math.round(state.currentTime)}s / ${Math.round(state.duration)}s`);
});
```

> [!TIP]
> **Nhúng siêu tốc từ URL (Smart URL Creator):** Thay vì nạp từng provider, bạn có thể truyền thẳng đường link video bất kỳ:
> ```javascript
> import * as ready2use from '@sremote/ready2use';
> const player = await ready2use.mount('#player-box', 'https://www.youtube.com/watch?v=dQw4w9WgXcQ');
> await player.remote.play().seek(15).volume(0.8);
> ```

#### Quản lý Lifecycle an toàn trong React:
```jsx
import React, { useEffect, useRef } from 'react';
import { mount, youtube } from '@sremote/ready2use';

export function VideoPlayer({ id }) {
  const containerRef = useRef(null);

  useEffect(() => {
    let instance = null;

    async function init() {
      // mount() trả về đối tượng { element, adapter, remote, swap, destroy }
      instance = await mount(containerRef.current, youtube, { id });
    }

    init();

    // Dọn dẹp thẻ iframe và listeners khi component unmount
    return () => {
      if (instance) instance.destroy();
    };
  }, [id]);

  return <div ref={containerRef} style={{ width: '100%', aspectRatio: '16/9' }} />;
}
```

---

## 3. Các Bước Tiếp Theo

- **Tra cứu nền tảng**: Xem [Ma trận tương thích 32 dịch vụ](../advanced/compatibility-matrix.md).
- **Tra cứu hàm & sự kiện**: Mở [Tài liệu API Reference](../../api/index.md).
