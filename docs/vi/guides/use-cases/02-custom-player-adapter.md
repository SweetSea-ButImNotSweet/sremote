# Use-case 2: Tự viết Custom Adapter cho Player riêng

Khi bạn sử dụng một trình phát video nội bộ của công ty (in-house player), một player mã nguồn mở (như Video.js, Plyr, JWPlayer) hoặc một dịch vụ bên thứ ba chưa có sẵn trong `@sremote/ready2use`, bạn hoàn toàn có thể tự tạo **Custom Adapter** để tích hợp mượt mà vào hệ sinh thái SRemote.

---

## 1. Hai cách tiếp cận: `sremote.adapters.register` vs Ready2Use Provider (`{ name, setup }`)

Tùy vào quy mô dự án, SRemote cung cấp 2 giải pháp:

| Tiêu chí | Dùng `sremote.adapters.register()` | Viết Ready2Use Provider (`{ name, setup }`) |
| :--- | :--- | :--- |
| **Khi nào nên dùng?** | Khi bạn đã có sẵn thẻ iframe/player trên trang và chỉ cần viết 1 adapter object ánh xạ nhanh. | Khi muốn đóng gói thành module tái sử dụng, tự động nạp SDK và cung cấp cả `mount()` lẫn `create()`. |
| **Độ phức tạp** | Rất thấp (chỉ cần viết 1 object đơn giản). | Thấp (chỉ cần plain object `{ name, setup }`). |
| **Gói thư viện** | Chỉ cần `@sremote/sdk`. | Dùng `@sremote/ready2use`. |

---

## 2. Cách 1: Viết Adapter nhanh với `sremote.adapters.register()`

Giả sử bạn có một player SDK tùy biến với các hàm riêng:

```javascript
import { sremote } from '@sremote/sdk';

// Giả sử myPlayerInstance là đối tượng player của bạn:
const myPlayer = new CustomPlayerSDK('#my-video');

// Tạo adapter object tuân theo chuẩn HTML5 Media Element:
const myAdapter = {
  play: () => myPlayer.start(),
  pause: () => myPlayer.stop(),
  getCurrentTime: () => myPlayer.getPositionSeconds(),
  getDuration: () => myPlayer.getTotalDuration(),
  setCurrentTime: (sec) => myPlayer.jumpTo(sec),
  seekTo: (sec) => myPlayer.jumpTo(sec),
  seek: (delta) => myPlayer.jumpTo(myPlayer.getPositionSeconds() + delta),
  toggle: () => (myPlayer.isPlaying() ? myPlayer.stop() : myPlayer.start()),
  getState: () => ({
    paused: !myPlayer.isPlaying(),
    currentTime: myPlayer.getPositionSeconds(),
    duration: myPlayer.getTotalDuration()
  })
};

// Đăng ký adapter vào SRemote với một ID tùy ý:
sremote.adapters.register(myAdapter, 'my-custom-player');

// Bây giờ bạn có thể điều khiển xuyên suốt qua SRemote (hoặc chuỗi lệnh fluent):
await sremote('my-custom-player').play();
await sremote('my-custom-player').seek(15);
```

---

## 3. Cách 2: Viết Plain Object Provider `{ name, setup }` (Khuyên dùng)

`@sremote/ready2use` hỗ trợ định nghĩa custom provider dưới dạng plain object `{ name, setup }`. Các hàm `mount()` và `create()` sẽ tự động xử lý mount DOM, gắn event bus (`emit`), tạo `remote` proxy và đăng ký adapter.

### Ví dụ triển khai hoàn chỉnh một Custom Provider:

```javascript
import { mount, registerProvider } from '@sremote/ready2use';

export const myCustomProvider = {
  name: 'custom-player',
  async setup(options, { instanceId, emit }) {
    const SDK = window.MySDK;

    const iframe = document.createElement('iframe');
    iframe.src = `https://my-service.com/embed/${options.videoId}`;
    iframe.style.width = options.width || '100%';
    iframe.style.height = options.height || '400px';

    const player = new SDK.Player(iframe);
    let lastVolume = 1;

    const adapter = {
      play: () => player.play(),
      pause: () => player.pause(),
      toggle: () => (player.isPaused() ? player.play() : player.pause()),
      getCurrentTime: () => player.currentTime || 0,
      setCurrentTime: (sec) => player.seek(sec),
      seekTo: (sec) => player.seek(sec),
      seek: (delta) => player.seek((player.currentTime || 0) + delta),
      getDuration: () => player.duration || 0,
      paused: () => player.isPaused(),
      getVolume: () => (player.getSoundLevel?.() ?? 100) / 100,
      setVolume: (v) => {
        lastVolume = v;
        player.setSoundLevel(v * 100);
      },
      getMuted: () => Boolean(player.isSilent?.()),
      setMuted: (m) => {
        player.setSilent(m);
        if (!m) player.setSoundLevel(lastVolume * 100);
      },
      load: (src) => player.changeSource(src),
      getState: () => ({
        paused: player.isPaused(),
        currentTime: player.currentTime || 0,
        duration: player.duration || 0
      })
    };

    player.on?.('timeupdate', () => {
      emit('timeupdate', { state: adapter.getState() });
    });

    return {
      player,
      element: iframe,
      iframe,
      adapter, // Đặt null hoặc bỏ qua nếu embed không có JS SDK
      destroy: () => player.destroy?.()
    };
  }
};

registerProvider(myCustomProvider);
```

Sử dụng Provider vừa tạo:
```javascript
const myVideo = await mount('#container', myCustomProvider, { videoId: '12345' });
await myVideo.remote.play().seek(10);
```

> [!TIP]
> Nếu iframe nhúng **không có JS SDK**, trả về `adapter: null` kèm `load(source)` ở top-level (tuỳ chọn) để hỗ trợ `swap()` in-place:
> ```javascript
> const sdklessEmbed = {
>   name: 'my-embed',
>   async setup(options) {
>     const iframe = document.createElement('iframe');
>     iframe.src = `https://example.com/embed/${options.videoId}`;
>     return { element: iframe, adapter: null, load(src) { iframe.src = `https://example.com/embed/${src}`; } };
>   },
> };
> ```

---

## ⏭️ Bước tiếp theo
- Nếu bạn có các video nằm trực tiếp trên trang web của mình mà không dùng iframe, hãy xem [Use-case 3: Điều khiển Media trực tiếp trên cùng trang](./03-same-origin-direct-media.md).
