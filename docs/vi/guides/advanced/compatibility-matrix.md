# Ma trận tương thích

Bảng này được đối chiếu trực tiếp từ mã nguồn của từng provider trong `packages/ready2use/src/providers/`, gom toàn bộ **32 provider** (22 phổ thông + 10 B2B thử nghiệm) theo đúng cơ chế điều khiển.

**Ký hiệu trạng thái:**
- ✅ **Standard**: Có sẵn trong `@sremote/ready2use` (không gắn cờ `experimental`).
- 🧪 **Experimental**: Viết theo tài liệu chính thức (hoặc hành vi thực tế); gắn cờ `experimental: true` và **chưa kiểm thử live**.
- 🔌 **Userscript / View-only**: Trả về `adapter: null`. Cần SRemote Userscript để điều khiển cross-origin, hoặc chỉ để hiển thị.

---

## Bảng ma trận tổng hợp

| Platform | Status | Mechanism | Supported Callbacks | Events |
| :--- | :---: | :--- | :--- | :--- |
| **YouTube** (`youtube`) | ✅ | Official SDK (`YT.Player`) | `play`, `pause`, `stop`, `setCurrentTime`, `getCurrentTime`, `getDuration`, `getVolume`, `setVolume`, `getMuted`, `setMuted`, `getPlaybackRate`, `setPlaybackRate`, `paused`, `getState` | `play`, `pause`, `ended`, `timeupdate`, `seeking`, `seeked`, `volumechange`, `ratechange`, `buffering` |
| **Vimeo** (`vimeo`) | ✅ | Official SDK (`@vimeo/player`) | `play`, `pause`, `stop`, `setCurrentTime`, `getCurrentTime`, `getDuration`, `getVolume`, `setVolume`, `getMuted`, `setMuted`, `getPlaybackRate`, `setPlaybackRate`, `paused`, `getState` | `play`, `pause`, `ended`, `timeupdate`, `seeking`, `seeked`, `volumechange`, `ratechange`, `buffering`, `buffered` |
| **Dailymotion** (`dailymotion`) | ✅ | Official SDK (`loadDailymotionSdk`) | `play`, `pause`, `stop`, `setCurrentTime`, `getCurrentTime`, `getDuration`, `getVolume`, `setVolume`, `getMuted`, `setMuted`, `paused`, `getState` | `play`, `pause`, `ended`, `timeupdate`, `seeking`, `seeked`, `volumechange`, `buffering` |
| **Facebook** (`facebook`) | ✅ | Official SDK (`loadFacebookSdk`) | `play`, `pause`, `stop`, `setCurrentTime`, `getCurrentTime`, `getDuration`, `getVolume`, `setVolume`, `getMuted`, `setMuted`, `paused`, `getState` | `play`, `pause`, `ended`, `timeupdate`, `volumechange`, `buffering`, `buffered`, `error` |
| **Twitch** (`twitch`) | ✅ | Official SDK (`loadTwitchSdk`) | `play`, `pause`, `stop`, `setCurrentTime` *(chỉ VOD)*, `seekToLive`, `getCurrentTime`, `getDuration`, `getVolume`, `setVolume`, `getMuted`, `setMuted`, `paused`, `getState` | `play`, `pause`, `ended`, `seeking`, `seeked`, `volumechange` |
| **PeerTube** (`peertube`) | ✅ | Official SDK (`loadPeerTubeSdk`) | `play`, `pause`, `stop`, `setCurrentTime`, `getCurrentTime`, `getDuration`, `getVolume`, `setVolume`, `getMuted`, `setMuted`, `getPlaybackRate`, `setPlaybackRate`, `paused`, `getState` | `play`, `pause`, `ended`, `timeupdate`, `seeking`, `seeked`, `volumechange`, `ratechange` |
| **SoundCloud** (`soundcloud`) | ✅ | Official SDK (`SC.Widget`) | `play`, `pause`, `stop`, `setCurrentTime`, `getCurrentTime`, `getDuration`, `getVolume`, `setVolume`, `paused`, `getState` | `play`, `pause`, `ended`, `timeupdate`, `seeking`, `seeked`, `volumechange` |
| **Mixcloud** (`mixcloud`) | ✅ | Official SDK (`loadMixcloudSdk`) | `play`, `pause`, `stop`, `setCurrentTime`, `getCurrentTime`, `getDuration`, `paused`, `getState` | `play`, `pause`, `ended`, `timeupdate` |
| **Spotify** (`spotify`) | ✅ | Official SDK (`loadSpotifySdk`) | `play`, `pause`, `stop`, `setCurrentTime`, `getCurrentTime`, `getDuration`, `paused`, `getState` | `play`, `pause`, `timeupdate`, `seeking`, `seeked` |
| **Apple MusicKit** (`musickit` / `applemusickit`) | ✅ | Official SDK (`MusicKit JS v3`) | `play`, `pause`, `stop`, `setCurrentTime`, `getCurrentTime`, `getDuration`, `getVolume`, `setVolume`, `getMuted`, `setMuted`, `paused`, `getState` | `play`, `pause`, `timeupdate`, `seeking`, `seeked`, `volumechange`, `durationchange`, `trackchange` |
| **Wistia** (`wistia`) | 🧪 | Official SDK (`E-v1.js` / `window._wq`) | `play`, `pause`, `stop`, `setCurrentTime`, `getCurrentTime`, `getDuration`, `getVolume`, `setVolume`, `getMuted`, `setMuted`, `getPlaybackRate`, `setPlaybackRate`, `paused`, `getState` | `play`, `pause`, `ended`, `timeupdate`, `seeking`, `seeked`, `volumechange`, `ratechange` |
| **Kinescope** (`kinescope`) | 🧪 | Official SDK (`iframe.player.js`) | `play`, `pause`, `stop`, `setCurrentTime`, `getCurrentTime`, `getDuration`, `getVolume`, `setVolume`, `getMuted`, `setMuted`, `getPlaybackRate`, `setPlaybackRate`, `paused`, `getState` | `play`, `pause`, `ended`, `timeupdate`, `seeking`, `seeked`, `volumechange`, `ratechange` |
| **VdoCipher** (`vdocipher`) | 🧪 | Official SDK (`v2/api.js` / `VdoPlayer`) | `play`, `pause`, `stop`, `setCurrentTime`, `getCurrentTime`, `getDuration`, `getVolume`, `setVolume`, `getMuted`, `setMuted`, `getPlaybackRate`, `setPlaybackRate`, `paused`, `getState` | `play`, `pause`, `ended`, `timeupdate`, `seeking`, `seeked`, `volumechange`, `ratechange` |
| **Vidyard** (`vidyard`) | 🧪 | Official SDK (`embed/v4.js`) | `play`, `pause`, `stop`, `setCurrentTime`, `getCurrentTime`, `getDuration`, `getVolume`, `setVolume`, `getMuted`, `setMuted`, `paused`, `getState` | `play`, `pause`, `ended`, `timeupdate`, `seeking`, `seeked`, `volumechange` |
| **api.video** (`apivideo` / `api.video`) | 🧪 | Official SDK (`@api.video/player-sdk`) | `play`, `pause`, `stop`, `setCurrentTime`, `getCurrentTime`, `getDuration`, `getVolume`, `setVolume`, `getMuted`, `setMuted`, `paused`, `getState` | `play`, `pause`, `ended`, `timeupdate`, `seeking`, `seeked`, `volumechange` |
| **SproutVideo** (`sproutvideo`) | 🧪 | Official SDK (`player_api.js` / `SV.Player`) | `play`, `pause`, `stop`, `setCurrentTime`, `getCurrentTime`, `getDuration`, `getVolume`, `setVolume`, `getMuted`, `setMuted`, `paused`, `getState` | `play`, `pause`, `ended`, `timeupdate`, `seeking`, `seeked`, `volumechange` |
| **Mux** (`mux`) | 🧪 | Player.js (`postMessage` helper) | `play`, `pause`, `stop`, `setCurrentTime`, `getCurrentTime`, `getDuration`, `getVolume`, `setVolume`, `getMuted`, `setMuted`, `paused`, `getState` | `ready`, `play`, `pause`, `ended`, `timeupdate`, `seeking`, `seeked`, `volumechange`, `error` |
| **Gumlet** (`gumlet`) | 🧪 | Player.js (`postMessage` helper) | `play`, `pause`, `stop`, `setCurrentTime`, `getCurrentTime`, `getDuration`, `getVolume`, `setVolume`, `getMuted`, `setMuted`, `paused`, `getState` | `ready`, `play`, `pause`, `ended`, `timeupdate`, `seeking`, `seeked`, `volumechange`, `error` |
| **Bunny Stream** (`bunnystream` / `bunny`) | 🧪 | Player.js (`postMessage` helper) | `play`, `pause`, `stop`, `setCurrentTime`, `getCurrentTime`, `getDuration`, `getVolume`, `setVolume`, `getMuted`, `setMuted`, `paused`, `getState` | `ready`, `play`, `pause`, `ended`, `timeupdate`, `seeking`, `seeked`, `volumechange`, `error` |
| **Loom** (`loom`) | 🧪 | Player.js (`postMessage` helper) | `play`, `pause`, `stop`, `setCurrentTime`, `getCurrentTime`, `getDuration`, `getVolume`, `setVolume`, `getMuted`, `setMuted`, `paused`, `getState` | `ready`, `play`, `pause`, `ended`, `timeupdate`, `seeking`, `seeked`, `volumechange`, `error` |
| **TikTok** (`tiktok`) | ✅ | Native `postMessage` | `play`, `pause`, `stop`, `setCurrentTime`, `getCurrentTime`, `getDuration`, `getVolume`, `setVolume`, `getMuted`, `setMuted`, `paused`, `getState` | `play`, `pause`, `ended`, `timeupdate`, `volumechange` |
| **NicoNico** (`niconico`) | ✅ | Native `postMessage` | `play`, `pause`, `stop`, `setCurrentTime`, `getCurrentTime`, `getDuration`, `getVolume`, `setVolume`, `setMuted`, `paused`, `getState` | `play`, `pause`, `ended`, `timeupdate` |
| **Apple Music (Web)** (`applemusic`) | 🔌 | Embed iframe (`adapter: null`) | — | — |
| **Bandcamp** (`bandcamp`) | 🔌 | Simple iframe (`adapter: null`) | — | — |
| **Bilibili** (`bilibili`) | 🔌 | Embed iframe (`adapter: null`) | — | — |
| **Kick** (`kick`) | 🔌 | Simple iframe (`adapter: null`) | — | — |
| **Odysee** (`odysee`) | 🔌 | Simple iframe (`adapter: null`) | — | — |
| **Rumble** (`rumble`) | 🔌 | Simple iframe (`adapter: null`) | — | — |
| **Streamable** (`streamable`) | 🔌 | Simple iframe (`adapter: null`) | — | — |
| **Instagram** (`instagram`) | 🔌 | Embed SDK (`adapter: null`) | — | — |
| **Threads** (`threads`) | 🔌 | Embed SDK (`adapter: null`) | — | — |
| **Twitter / X** (`twitter`) | 🔌 | Embed SDK (`adapter: null`) | — | — |

---

## Ghi chú kỹ thuật

- **Nhóm Player.js (`mux`, `gumlet`, `bunnystream`, `loom`)**: Cả 4 dịch vụ đều hỗ trợ giao thức `player.js` qua `postMessage`, nên có chung danh sách callback và event. *(Âm lượng được tự động quy đổi giữa `0..100` và `0..1`.)*
- **Loom**: Hỗ trợ `player.js` chưa phải API public chính thức của Loom, nên nên test live trước khi dùng thật.
- **Yêu cầu cấu hình riêng**:
  - **SproutVideo**: bắt buộc chạy trên **HTTPS** (không chạy qua `file://`).
  - **VdoCipher**: cần `otp` và `playbackInfo` tạo từ server (DRM).
  - **Apple MusicKit**: cần Apple `developerToken`.
- **Giới hạn API của nền tảng**:
  - **Twitch**: chỉ tua (`seek`) được với video VOD, không tua được livestream.
  - **Iframe lồng iframe (nested iframes)**: Không hỗ trợ. Nếu một dịch vụ video hosting hoặc nền tảng video nào chơi kiểu iframe lồng iframe, tốt nhất nên bỏ luôn khỏi dự án — mấy trang làm kiểu đó trước sau gì cũng hành người làm web (từ fullscreen, focus, CSP cho tới layout).
  - **Spotify & Mixcloud**: không hỗ trợ chỉnh âm lượng / mute.
  - **SoundCloud**: chỉnh được âm lượng, không có hàm mute riêng.
  - **NicoNico**: có `setMuted`, không có `getMuted`.
- **Không có adapter sẵn (`adapter: null`)**: Các iframe media (`bandcamp`, `bilibili`, `kick`, `odysee`, `rumble`, `streamable`, `applemusic`) vẫn điều khiển được nếu người dùng cài SRemote Userscript. Các embed mạng xã hội (`instagram`, `threads`, `twitter`) chỉ để hiển thị.
- **Nhóm B2B thử nghiệm (`🧪`)**: Được viết theo tài liệu chính thức, chưa test live với tài khoản thật — rất hoan nghênh góp ý và báo lỗi thực tế.

---

## Bước tiếp theo
- Xem [Use-case 1: Điều khiển trực tiếp trong trang](../use-cases/01-in-page-control.md) để bắt đầu mount nhanh bất kỳ provider nào.
- Xem [Use-case 3: Iframe Cross-Origin với Userscript](../use-cases/03-cross-origin-userscript.md) cho các nền tảng `adapter: null`.
