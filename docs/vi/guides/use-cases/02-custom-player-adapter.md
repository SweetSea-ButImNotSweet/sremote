# Use-case 2: Tự viết Custom Player Adapter

Khi bạn dùng trình phát video nội bộ, player mã nguồn mở (Video.js, Plyr...), hoặc dịch vụ chưa có trong `@sremote/ready2use`, hãy bọc nó bằng **Custom Adapter** để phần còn lại của ứng dụng vẫn dùng chung đúng fluent API `sremote()`.

---

## 1. Hai cách tích hợp

| Cách tiếp cận | Phù hợp khi | Gói cần cài |
| :--- | :--- | :--- |
| **`sremote.adapters.register()`** | Đã có sẵn instance player trên trang và chỉ cần map hàm nhanh. | `@sremote/sdk` |
| **Provider Descriptor (`{ name, setup }`)** | Muốn đóng gói module tái sử dụng (tự nạp script, tạo DOM/iframe) dùng được với `mount()` / `create()`. | `@sremote/ready2use` |

---

## 2. Cách nhanh qua `sremote.adapters.register()`

```javascript
import { sremote } from '@sremote/sdk';

const myPlayer = new CustomVideoPlayer('#player');

sremote.adapters.register(
  {
    play: () => myPlayer.start(),
    pause: () => myPlayer.halt(),
    setCurrentTime: seconds => myPlayer.jumpTo(seconds),
    getCurrentTime: () => myPlayer.position,
    getDuration: () => myPlayer.length,
    getVolume: () => myPlayer.audioLevel,
    setVolume: vol => myPlayer.setAudioLevel(vol),
    getMuted: () => myPlayer.isMuted,
    setMuted: muted => myPlayer.setMuted(muted),
    paused: () => !myPlayer.isPlaying,
    getState: () => ({
      paused: !myPlayer.isPlaying,
      currentTime: myPlayer.position,
      duration: myPlayer.length,
      volume: myPlayer.audioLevel,
      muted: myPlayer.isMuted,
    }),
  },
  'my-custom-player'
);

// Điều khiển giống mọi player khác
await sremote('my-custom-player').play();
await sremote('my-custom-player').seekTo(45);
```

---

## 3. Đóng gói Provider Descriptor (`{ name, setup }`)

Từ v5.0.0+, provider chỉ là plain object `{ name, setup(options, ctx) }` — không cần kế thừa class:

```javascript
import { mount, registerProvider } from '@sremote/ready2use';

export const myProvider = {
  name: 'my-provider',
  async setup(options, { domKey }) {
    const video = document.createElement('video');
    video.dataset.domKey = domKey || '';
    video.src = options.url || options.src;
    video.controls = true;

    const adapter = {
      play: () => video.play(),
      pause: () => video.pause(),
      setCurrentTime: s => {
        video.currentTime = s;
      },
      getCurrentTime: () => video.currentTime,
      getDuration: () => video.duration || 0,
      getVolume: () => video.volume,
      setVolume: v => {
        video.volume = v;
      },
      getMuted: () => video.muted,
      setMuted: m => {
        video.muted = m;
      },
      paused: () => video.paused,
      getState: () => ({
        paused: video.paused,
        currentTime: video.currentTime,
        duration: video.duration || 0,
        volume: video.volume,
        muted: video.muted,
      }),
    };

    return {
      element: video,
      adapter,
      destroy: () => video.remove(),
    };
  },
};

registerProvider(myProvider);
const handle = await mount('#slot', 'my-provider', { url: 'https://example.com/video.mp4' });
await handle.remote.play();
```

---

## Bước tiếp theo
- Xem [Adapter & Vòng đời sự kiện](../concepts/adapter-and-lifecycle.md) để nắm đầy đủ hợp đồng method và event.
- Cần điều khiển iframe cross-origin không có SDK? Xem [Use-case 3: Iframe Cross-Origin với Userscript](./03-cross-origin-userscript.md).
