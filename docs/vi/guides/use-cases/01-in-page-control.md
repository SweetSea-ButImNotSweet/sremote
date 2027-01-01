# Use-case 1: Điều khiển trực tiếp trong trang (Ready2Use & Same-Origin Media)

Dùng hướng này khi trình phát chạy ngay trên trang của bạn — qua **`@sremote/ready2use`** presets (YouTube, Vimeo, Spotify, các nền tảng B2B...) hoặc qua thẻ **`<video>` / `<audio>`** và iframe cùng domain. **Người dùng cuối không cần cài Userscript.**

---

## 1. Cài đặt

```bash
npm install @sremote/sdk @sremote/ready2use
```

*(Nếu chỉ điều khiển thẻ `<video>` / `<audio>` có sẵn, chỉ cần cài `@sremote/sdk`.)*

---

## 2. Nhúng nền tảng bên thứ ba với `@sremote/ready2use`

`@sremote/ready2use` cung cấp **30+ provider presets** dạng plain object `{ name, setup }` (gồm các nền tảng phổ biến/mạng xã hội và nhóm B2B video thử nghiệm gắn cờ `experimental: true`).

> Xem danh sách đầy đủ và khả năng hỗ trợ tại [Ma trận tương thích](../advanced/compatibility-matrix.md).

### A. `mount(container, provider, options)` (Khuyên dùng)
Tự tạo player bên trong `container`, đăng ký adapter với `sremote`, và trả về handle kèm hàm `destroy()`.

```javascript
import { sremote } from '@sremote/sdk';
import { mount, youtube } from '@sremote/ready2use';

const yt = await mount('#player', youtube, { id: 'dQw4w9WgXcQ' });

await sremote(yt.element).play();
await sremote(yt.element).volume(0.8);
await sremote(yt.element).seekTo(30);

// Dọn dẹp khi unmount
yt.destroy();
```

### B. `create(provider, options)`
Dùng khi bạn muốn tự gắn element vào DOM (ví dụ trong framework ref hoặc layout tuỳ biến).

```javascript
import { create, vimeo } from '@sremote/ready2use';

const vm = await create(vimeo, { id: '76979871' });
document.querySelector('#slot').appendChild(vm.element);
await vm.remote.play();
```

### C. Tự nhận diện theo URL
Truyền thẳng chuỗi URL để `@sremote/ready2use` tự chọn đúng provider:

```javascript
import { mount } from '@sremote/ready2use';

const player = await mount('#player', 'https://www.youtube.com/watch?v=dQw4w9WgXcQ');
```

---

## 3. Thẻ HTML5 `<video>` / `<audio>` & Iframe cùng domain

Khi media nằm trực tiếp trên domain của bạn, `@sremote/sdk` điều khiển thẳng mà không cần adapter hay Userscript:

```javascript
import { sremote } from '@sremote/sdk';

// Điều khiển 1 element
await sremote('#hero-video').play();
await sremote('#hero-video').volume(0.5);

// Gắn tag và điều phối nhiều player cùng lúc
sremote('#hero-video').tag('bgm');
sremote('#podcast-audio').tag('bgm');

await sremote.all('bgm').pause();
```

### Vì sao vẫn nên dùng SRemote cho media nội bộ?
- **`ActionResult<T>` nhất quán**: Lệnh luôn trả `{ ok, data, error }` thay vì văng lỗi autoplay Promise chưa bắt.
- **Một bộ code thống nhất**: Trộn lẫn video tự host (MP4/HLS) với YouTube/Vimeo qua cùng một fluent API.
- **Điều phối đa instance**: Gom nhóm, gắn tag, pause/mute hàng loạt bằng `sremote.all()`.

---

## Bước tiếp theo
- Cần gói trình phát nội bộ hoặc dịch vụ chưa có sẵn? Xem [Use-case 2: Tự viết Custom Player Adapter](./02-custom-player-adapter.md).
- Cần điều khiển iframe cross-origin không có SDK? Xem [Use-case 3: Iframe Cross-Origin với Userscript](./03-cross-origin-userscript.md).
