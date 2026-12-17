# SRemote Ready2use API (`@sremote/ready2use`)

Gói tiện ích mở rộng cung cấp các **trình phát định sẵn (Ready-to-use Providers)** cho các nền tảng video/audio/embed phổ biến.

`@sremote/ready2use` tự động hóa toàn bộ các bước:
1. Nạp SDK bên thứ 3 (YouTube IFrame API, Vimeo Player SDK, Spotify IFrame SDK, Apple MusicKit...).
2. Tạo và cấu hình thẻ `<iframe>` hoặc DOM container chuẩn.
3. Đóng gói sẵn **Adapter chuẩn HTML5 Media Element** tương thích SRemote.
4. Cung cấp bộ điều khiển độc lập **`remote` (Remote Controller)** điều khiển trực tiếp tức thì.
5. Đăng ký và kết nối trực tiếp vào `sremote` chỉ với 1 dòng lệnh.

---

## 1. Cài đặt

```bash
# npm
npm install @sremote/ready2use @sremote/sdk

# pnpm
pnpm add @sremote/ready2use @sremote/sdk
```

---

## 2. Danh sách 22 Provider có sẵn

Tất cả các provider xuất ra đều là plain object descriptor `{ name, setup }` dùng với `mount(container, provider, options)` và `create(provider, options)`:

| Provider | Import | Adapter SRemote | Nền tảng & Cơ chế |
| :--- | :--- | :---: | :--- |
| **YouTube** | `import { youtube } from '@sremote/ready2use'` | ✅ Chuẩn | YouTube IFrame Player API (`YT.Player`) |
| **Vimeo** | `import { vimeo } from '@sremote/ready2use'` | ✅ Chuẩn | Vimeo Player SDK (`@vimeo/player`) |
| **SoundCloud** | `import { soundcloud } from '@sremote/ready2use'` | ✅ Chuẩn | SoundCloud Widget API (`SC.Widget`) |
| **Dailymotion** | `import { dailymotion } from '@sremote/ready2use'` | ✅ Chuẩn | Dailymotion Player SDK |
| **Twitch** | `import { twitch } from '@sremote/ready2use'` | ✅ Chuẩn | Twitch Interactive Player SDK |
| **Mixcloud** | `import { mixcloud } from '@sremote/ready2use'` | ✅ Chuẩn | Mixcloud Widget API |
| **Spotify** | `import { spotify } from '@sremote/ready2use'` | ✅ Chuẩn | Spotify IFrame API (`EmbedController`) |
| **Apple MusicKit** | `import { applemusickit } from '@sremote/ready2use'` | ✅ Chuẩn | Apple MusicKit JS v3 SDK |
| **PeerTube** | `import { peertube } from '@sremote/ready2use'` | ✅ Chuẩn | PeerTube Embed API |
| **TikTok** | `import { tiktok } from '@sremote/ready2use'` | ✅ Chuẩn | TikTok Official Embed Player (v1) qua 2-way postMessage |
| **NicoNico** | `import { niconico } from '@sremote/ready2use'` | ✅ Chuẩn | NicoNico Player PostMessage Protocol |
| **Facebook** | `import { facebook } from '@sremote/ready2use'` | ✅ Chuẩn | Facebook Embedded Video SDK |
| **Apple Music (Embed)** | `import { applemusic } from '@sremote/ready2use'` | ⚠️ Fallback | Apple Music Web Player Embed |
| **Rumble** | `import { rumble } from '@sremote/ready2use'` | ⚠️ Fallback | Rumble Embed Player |
| **Kick** | `import { kick } from '@sremote/ready2use'` | ⚠️ Fallback | Kick Interactive Player Embed |
| **Streamable** | `import { streamable } from '@sremote/ready2use'` | ⚠️ Fallback | Streamable Embed Player |
| **Odysee / LBRY** | `import { odysee } from '@sremote/ready2use'` | ⚠️ Fallback | Odysee Embed Player |
| **Bandcamp** | `import { bandcamp } from '@sremote/ready2use'` | ⚠️ Fallback | Bandcamp Embed Widget |
| **Twitter / X** | `import { twitter } from '@sremote/ready2use'` | ❌ Không (`null`) | Twitter Embed Widget (chỉ hiển thị embed view-only) |
| **Instagram** | `import { instagram } from '@sremote/ready2use'` | ❌ Không (`null`) | Instagram Embed Frame (chỉ hiển thị embed view-only) |
| **Threads** | `import { threads } from '@sremote/ready2use'` | ❌ Không (`null`) | Threads Post/Reel Frame (chỉ hiển thị embed view-only) |
| **Bilibili** | `import { bilibili } from '@sremote/ready2use'` | ❌ Không (`null`) | Bilibili Player Embed (chỉ hiển thị iframe embed) |

> [!NOTE]
> Các widget mạng xã hội và embed tĩnh (`twitter`, `threads`, `bilibili`, `instagram`) chỉ phục vụ việc nhúng hiển thị mà không có Interactive Player API 2 chiều. Vì vậy, `createAdapter()` của chúng trả về `null` một cách có chủ đích để SRemote không đăng ký adapter ảo/rỗng vào hệ thống.

---

## 3. Cú pháp sử dụng cơ bản

### A. Phương thức `mount(container, options)` (Khuyên dùng)
Tạo phần tử iframe/container, gắn trực tiếp vào DOM container, trả về bộ điều khiển `remote` và tự động đăng ký adapter vào SRemote.

```javascript
import { mount, youtube, vimeo } from '@sremote/ready2use';
import { sremote } from '@sremote/sdk';

// Gắn YouTube Player vào thẻ có id="player-box"
const yt = await mount('#player-box', youtube, {
  videoId: 'dQw4w9WgXcQ',
  playerVars: {
    autoplay: 0,
    controls: 1
  }
});

// 1. Cách 1: Điều khiển trực tiếp bằng `remote` (Không cần qua sremote):
await yt.remote.play();
await yt.remote.seekTo(30);   // Nhảy tuyệt đối đến giây 30
await yt.remote.seek(10);     // Nhảy tương đối: tới 10 giây
await yt.remote.setVolume(0.8);
await yt.remote.toggle();     // Đảo trạng thái Play / Pause

// 2. Cách 2: Điều khiển qua SRemote wrapper instance (Fluent selector):
await sremote(yt.instanceId).play();
await sremote(yt.instanceId).seek(45);
// Hoặc chaining: await sremote(yt.instanceId).play().seek(45);

// Lắng nghe sự kiện phát theo thời gian thực (timeupdate, play, pause, ended...):
sremote.on('timeupdate', (data) => {
  if (data.instanceId === yt.instanceId) {
    console.log(`⏱️ Thời gian: ${Math.round(data.state.currentTime)}s / ${Math.round(data.state.duration)}s`);
  }
});

sremote.on('ended', (data) => {
  if (data.instanceId === yt.instanceId) {
    console.log('🎉 Video đã phát xong!');
  }
});

// Dọn dẹp player khi unmount component:
// yt.destroy();
```

### B. Phương thức `create(options)` (Dành cho React / Vue / Svelte)
Tạo DOM iframe, adapter và controller mà **không** tự động gắn vào DOM. Thích hợp khi bạn muốn quản lý lifecycle mount qua framework UI.

```javascript
import { create, soundcloud } from '@sremote/ready2use';

const { iframe, remote, instanceId, destroy } = await create(soundcloud, {
  trackUrl: 'https://api.soundcloud.com/tracks/293',
  color: '#ff5500'
});

// 1. Bạn tự chèn iframe vào nơi bạn muốn:
document.getElementById('my-music-wrapper').appendChild(iframe);

// 2. Điều khiển trực tiếp qua remote:
await remote.play();
```

---

## 4. Cấu trúc kết quả trả về (`ProviderMountResult` / `ProviderCreateResult`)

Cả `mount()` và `create()` trả về một Promise chứa object đầy đủ context:

```typescript
interface ProviderMountResult {
  element: HTMLElement;         // DOM element được tạo ra (thường là iframe hoặc div wrapper)
  iframe?: HTMLIFrameElement;   // Thẻ iframe (nếu provider tạo iframe)
  remote: RemoteController;     // Trình điều khiển trực tiếp độc lập (standalone Promise-based)
  adapter: SRemoteCustomAdapter | null; // SRemote Custom Adapter (null với provider không có SDK hoặc chỉ có load)
  player: any;                  // Native Player instance từ SDK bên thứ 3 (YT.Player, Vimeo.Player...)
  instanceId: string;           // Mã định danh instance duy nhất
  capabilities: SRemoteCapabilities; // Ma trận tính năng hỗ trợ
  destroy: () => void;          // Hàm hủy player, gỡ listener và xóa DOM an toàn
}
```

> [!NOTE]
> Với iframe không có JS SDK, `setup()` có thể trả về `{ element: iframe, adapter: null, load(source) { ... } }` (hoặc `adapter` chỉ chứa mỗi `load`). `mount()` sẽ giữ `adapter: null` để `@sremote/sdk` điều khiển playback qua Userscript, trong khi `res.swap()` vẫn nạp nguồn in-place qua `load()`.

---

## 5. Trình điều khiển Fluent độc lập (`remote` / `FluentRemoteProxy`)

Đối tượng `remote` trả về từ `mount()` và `create()` hỗ trợ cú pháp Fluent chaining chuẩn Clean API của SRemote, cho phép bạn gọi chuỗi async mượt mà mà không cần truyền `instanceId`:

| Phương thức / Thuộc tính | Cú pháp | Mô tả |
| :--- | :--- | :--- |
| `play()` | `remote.play()` | Bắt đầu phát media. |
| `pause()` | `remote.pause()` | Tạm dừng media. |
| `toggle()` | `remote.toggle()` | Đảo trạng thái phát / tạm dừng. |
| `stop()` | `remote.stop()` | Dừng phát và đưa currentTime về 0. |
| `seek()` | `remote.seek(seconds)` | Tua tương đối tiến (+) hoặc lùi (-). |
| `seekTo()` | `remote.seekTo(seconds)` | Tua trực tiếp đến mốc thời gian (giây). |
| `volume()` | `remote.volume(val)` | Đặt âm lượng (`0.0` đến `1.0`). |
| `mute()` | `remote.mute(muted?)` | Bật hoặc tắt tiếng. |
| `speed()` | `remote.speed(rate)` | Thay đổi tốc độ phát. |
| `swap()` | `remote.swap(urlOrOptions)` | Đổi nguồn/URL media in-place mà không làm mất instanceId hay event listener. |
| `tap()` | `remote.tap((state, lastResult) => ...)` | Đọc snapshot trạng thái và kết quả bước trước giữa chừng trong chuỗi lệnh fluent. |
| `getQualities()` / `getSubtitles()` | `remote.getQualities()` / `remote.getSubtitles()` | Truy vấn danh sách chất lượng/phụ đề (chainable; đọc qua `await` hoặc `.tap((_s, res) => ...)`). |
| `state` | `remote.state` | Getter đồng bộ đọc tức thì snapshot trạng thái (`currentTime`, `paused`, `volume`...). |
| `next()` | `remote.next()` | Chuyển sang bài tiếp theo trong danh sách. |
| `previous()` | `remote.previous()` | Quay lại bài trước đó trong danh sách. |
| `load()` | `remote.load(source)` | Tải bài hát, video ID hoặc nguồn mới. |

---

## 6. Chuẩn hóa Adapter theo `HTML5MediaElement`

Toàn bộ adapter của `@sremote/ready2use` được chuẩn hóa theo mô hình `HTML5MediaElement`:

- **Playback**: `play()`, `pause()`, `toggle()`, `stop()`
- **Vị trí & Tua (Seeking)**:
  - `getCurrentTime()`: Lấy vị trí thời gian hiện tại (giây).
  - `setCurrentTime(seconds)`: Phương thức cốt lõi đặt vị trí phát tuyệt đối (chuẩn HTML5).
  - `seekTo(seconds)`: Alias tiêu chuẩn trỏ tới `setCurrentTime(seconds)`.
  - `seek(deltaSeconds)`: Tua tương đối so với vị trí hiện tại (`currentTime + delta`).
- **Âm lượng (Volume)**: `getVolume()`, `setVolume(0..1)`, `getMuted()`, `setMuted(boolean)`, `toggleMuted()`
- **Trạng thái**: `getState()`, `getDuration()`, `isPaused()`
- **Sự kiện**: Bắn qua `adapter.emit(eventName, payload)` (`play`, `pause`, `timeupdate`, `ended`, `seeking`, `seeked`, `volumechange`).

---

## 7. Smart URL Creator & Provider Registry (v4.1+)

`@sremote/ready2use` cung cấp bộ nhận diện URL thông minh giúp tự động chọn đúng provider mà không cần gọi từng đối tượng thủ công:

### A. Tự động nhận diện URL với `ready2use.create` & `ready2use.mount`
```javascript
import * as ready2use from '@sremote/ready2use';

// Nhúng trực tiếp từ bất kỳ URL nào của 22 nền tảng:
const player = await ready2use.mount('#player-box', 'https://www.youtube.com/watch?v=dQw4w9WgXcQ');
await player.remote.play().seek(15).volume(0.9);

// Đổi sang bài hát khác trên cùng nền tảng hoặc nền tảng khác:
await player.remote.swap('https://soundcloud.com/artist/track-name');
```

### B. Tra cứu và quản lý Provider
- `ready2use.getProvider(name)`: Lấy provider descriptor theo tên định danh (`'youtube'`, `'spotify'`).
- `ready2use.registerProvider(provider)` hoặc `ready2use.registerProvider(name, provider)`: Đăng ký một custom provider mới vào hệ thống.
- `ready2use.listProviders()`: Liệt kê danh sách toàn bộ các provider hiện có.
- `ready2use.resolveProviderFromUrl(url)`: Phân tích URL và trả về metadata provider phù hợp.

---

## 8. Xây dựng Custom Provider (`{ name, setup }`)

Nếu bạn muốn tạo một provider mới cho player chuyên biệt hoặc private player nội bộ:

> [!TIP]
> **So sánh `registerProvider({ name, setup })` và `sremote.adapters.register`:**
> - Dùng **`sremote.adapters.register()`**: Khi bạn đã có sẵn thẻ iframe trên trang và chỉ cần viết một adapter object để điều khiển.
> - Dùng **`{ name, setup }` + `mount()` / `create()`**: Khi bạn muốn đóng gói một module tái sử dụng, tự tải SDK bên thứ 3, tự sinh thẻ iframe/DOM, tích hợp sẵn `remote` controller và quản lý vòng đời `destroy()`.

### Mẫu triển khai Provider mở rộng:

```javascript
import { mount, registerProvider } from '@sremote/ready2use';

export const myCustomVideo = {
  name: 'my-custom-video',
  async setup(options, { instanceId, emit }) {
    const SDK = window.MySDK;

    const iframe = document.createElement('iframe');
    iframe.src = `https://example.com/embed/${options.videoId}`;
    iframe.style.width = options.width || '100%';
    iframe.style.height = options.height || '400px';

    const player = new SDK.Player(iframe);
    let currentVolume = 1;
    let isMuted = false;

    const adapter = {
      play: () => player.play(),
      pause: () => player.pause(),
      getCurrentTime: () => player.currentTime || 0,
      setCurrentTime: (sec) => player.seek(sec),
      seekTo: (sec) => player.seek(sec),
      seek: (delta) => player.seek((player.currentTime || 0) + delta),
      getDuration: () => player.duration || 0,
      paused: () => player.isPaused(),
      getVolume: () => currentVolume,
      setVolume: (vol) => {
        currentVolume = vol;
        player.setVolume(vol * 100);
      },
      getMuted: () => isMuted,
      setMuted: (muted) => {
        isMuted = muted;
        player.setMuted(muted);
      },
      toggle: () => (player.isPaused() ? player.play() : player.pause()),
      load: (source) => player.load(source),
      getState: () => ({
        paused: player.isPaused(),
        currentTime: player.currentTime || 0,
        duration: player.duration || 0,
        volume: currentVolume,
        muted: isMuted
      })
    };

    if (player && typeof player.on === 'function') {
      player.on('play', () => emit('play', { state: adapter.getState() }));
      player.on('pause', () => emit('pause', { state: adapter.getState() }));
      player.on('timeupdate', () => emit('timeupdate', { state: adapter.getState() }));
      player.on('ended', () => emit('ended', { state: { ...adapter.getState(), paused: true, ended: true } }));
    }

    return {
      player,
      element: iframe,
      iframe,
      adapter, // Đặt null hoặc bỏ qua nếu embed không có JS SDK
      destroy: () => player.destroy?.()
    };
  }
};

registerProvider(myCustomVideo);
const { remote } = await mount('#player-box', myCustomVideo, { videoId: '123' });
```
