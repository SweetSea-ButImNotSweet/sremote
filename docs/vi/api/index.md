# Danh sách API SRemote

Tất cả các hàm được cung cấp qua đối tượng toàn cục `window.sremote` (hoặc instance client từ `@sremote/sdk`).

> [!NOTE]
> **v5.0.0 100% Fluent API**: Mọi thao tác playback, kiểm tra trạng thái, CSS, RPC và gắn tag đều được scope qua `sremote(target, { key })` hoặc `sremote.all(selector, { key })`. Đối tượng root `sremote` chỉ giữ các API vòng đời, sự kiện và registry toàn cục (`hello`, `lock`, `on`, `off`, `instances`, `adapters`, `rpc.postMessage`/`onMessage`). Xem [Chẩn đoán & Xử lý sự cố](/vi/guides/advanced/troubleshooting-and-debugging) để tra cứu bảng mã lỗi `ERROR_CODE`.

---

## 0. Gói mở rộng: SRemote Ready2use (`@sremote/ready2use`)

👉 **Xem chi tiết tài liệu API:** **[SRemote Ready2use API Guide](./ready2use.md)**

Bộ Preset và Adapter dựng sẵn cho YouTube, Vimeo, Spotify, SoundCloud, Twitch, Dailymotion, TikTok, Mixcloud, NicoNico, Bilibili, Facebook.

```javascript
import { mount, youtube } from '@sremote/ready2use';

const { remote } = await mount('#player-container', youtube, { videoId: 'dQw4w9WgXcQ' });
await remote.play();
```

---

## 1. Bảng các hàm API theo Domain


### 📡 A. Vòng đời, Sự kiện & Bảo mật
Khởi tạo bắt tay kết nối, quản lý lắng nghe sự kiện, đồng bộ metadata và bảo mật phiên:

| Hàm API | Cú pháp | Mô tả |
| :--- | :--- | :--- |
| **Phát lệnh chào** | `hello(options?)` | Phát tín hiệu bắt tay tìm kiếm các frame con trong trang |
| **Lắng nghe sự kiện** | `on(event, handler, options?)` | Đăng ký lắng nghe sự kiện từ iframe/adapter (hỗ trợ `'*'`, `{ dialect, signal }`) |
| **Hủy lắng nghe** | `off(event, handler?)` | Hủy đăng ký listener |
| **Event Dialect** | `eventDialect(dialect?)` | Đọc hoặc đổi dialect sự kiện (`'html5' \| 'sremote' \| 'vivid'`) |
| **Mức Log** | `logLevel` | Đọc hoặc đặt mức chi tiết log runtime (`0` = tắt .. `4` = debug) |
| **Khóa Session** | `lock()` | Khóa bảo vệ phiên điều khiển của trang (dùng `passkey` của client) |

---

### 🎮 B. Điều khiển Fluent (`sremote(target)` / `sremote.all(selector)`)
Chọn target (`selector`, `HTMLElement`, `tag`, hoặc `instanceId`) qua `sremote(target, { key })` (hoặc `sremote()` cho mặc định) để chain lệnh:

| Hàm API | Cú pháp | Mô tả |
| :--- | :--- | :--- |
| **Chain Key** | `key(passkey)` | Đặt hoặc ghi đè passkey cho chuỗi chain hiện tại (chainable) |
| **Phát / Tạm dừng / Toggle / Dừng** | `play()` / `pause()` / `toggle()` / `stop()` | Các lệnh điều khiển phát cơ bản (chainable) |
| **Tua thời gian** | `seek(offset)` / `seekTo(time)` | Tua tương đối hoặc tuyệt đối theo giây (chainable) |
| **Âm lượng / Mute / Tốc độ** | `volume(vol)` / `mute(muted?)` / `speed(rate)` | Điều chỉnh âm lượng, mute và tốc độ phát (chainable) |
| **Nạp / Hoán đổi nguồn** | `load(source)` / `swap(source)` | Nạp nguồn mới hoặc hoán đổi nóng provider (chainable) |
| **Chất lượng / Phụ đề** | `quality(level)` / `subtitle(track)`<br>`getQualities()` / `getSubtitles()` | Thiết lập hoặc truy vấn danh sách chất lượng/phụ đề (chainable; đọc qua `await` hoặc `.tap((state, res) => ...)`) |
| **Trộn / Lặp / Chuyển bài** | `shuffle(enable?)` / `repeat(mode?)` / `next()` / `previous()` | Điều khiển playlist (chainable) |
| **Picture-in-Picture** | `pip(enable?)` | Bật/tắt hoặc toggle chế độ PiP (chainable) |
| **Toàn màn hình** | `fullscreen(enable?)` / `requestFullscreen()` / `exitFullscreen()`<br>`isFullscreen()` | Bật, tắt, đảo hoặc kiểm tra trạng thái toàn màn hình |
| **Livestream** | `isLive()` / `seekToLive()` | Kiểm tra luồng trực tiếp hoặc tua tới điểm live mới nhất |
| **Vùng đệm & Tua** | `bufferedRanges()` / `seekableRanges()` | Đọc các khoảng thời gian đã đệm và có thể tua (`{ start, end }[]`) |
| **Trạng thái & Tính năng** | `status()` / `capabilities()` / `state` | Đọc snapshot trạng thái media hoặc capabilities |
| **Metadata & Tag** | `bindMetadata(meta)` / `tag(tagName)` / `untag(tagName)` | Cập nhật metadata hoặc gắn/gỡ tag 1-N (chainable) |
| **CSS Iframe động** | `css(cssText)` / `removeCss()` / `getCss()` | Inject, xóa hoặc đọc CSS hiện tại (chainable; đọc qua `await` hoặc `.tap((state, res) => ...)`) |
| **Kiểm tra & Lỗi** | `tap((state, lastResult) => ...)` / `lenient()` / `strict()` | Đọc state & kết quả bước trước giữa chuỗi hoặc đổi chế độ lỗi |
| **RPC & Iframe** | `rpc(action, params?)` / `getIframe()` / `destroy()` | Gọi RPC tùy biến, lấy thẻ iframe hoặc hủy instance |

---

### 🗂️ C. Quản lý Registry toàn cục (`sremote.instances`)

| Hàm API | Cú pháp | Mô tả |
| :--- | :--- | :--- |
| **Tra cứu theo Tag** | `instances.getByTag(tagName)` | Lấy danh sách instance đang mang tag |
| **Danh sách Instance** | `instances.list()` | Liệt kê tất cả các instance & adapter đang kết nối |
| **Quét chủ động GM** | `instances.query()` | Kích hoạt quét tìm các frame đang phát ngầm qua GM Storage |
| **Ghi chú Instance** | `instances.note(dict)` | Đặt nhãn/ghi chú gợi nhớ cho các instance |

---

### 🔌 D. Custom Adapter Subsystem (`sremote.adapters`)

| Hàm API | Cú pháp | Mô tả |
| :--- | :--- | :--- |
| **Đăng ký Adapter** | `adapters.register(adapter, instanceId?, options?)` | Đăng ký một custom adapter cho player nhúng đặc thù |
| **Hủy Adapter** | `adapters.unregister(instanceId)` | Gỡ bỏ adapter đã đăng ký khỏi hệ thống |
| **Lấy Adapter** | `adapters.get(instanceId?)` | Lấy đối tượng adapter đang hoạt động |

---

### ⚡ E. Giao tiếp Cross-Frame toàn cục (`sremote.rpc`)

| Hàm API | Cú pháp | Mô tả |
| :--- | :--- | :--- |
| **Gửi Window Message** | `rpc.postMessage(message, targetOrigin?, from?)` | Gửi thông điệp postMessage bắc cầu xuống cửa sổ iframe |
| **Lắng nghe Frame Msg** | `rpc.onMessage(handler)` | Lắng nghe các thông điệp do iframe gửi ngược lên |

---

## 2. Bảng các sự kiện (Events)

Các sự kiện được phát từ iframe/adapter và có thể đăng ký lắng nghe qua hàm `sremote.on(event, handler)`:

| Nhóm sự kiện | Tên sự kiện | Giải thích ý nghĩa |
| :--- | :--- | :--- |
| **Vòng đời & Kết nối** | `accept` | Bắt tay thành công và sẵn sàng nhận lệnh điều khiển media. |
| | `disconnect` | Iframe bị đóng, chuyển trang hoặc ngắt kết nối. |
| | `mediadisconnected` | Phần tử media bên trong iframe bị gỡ khỏi DOM hoặc bị huỷ. |
| **Giao tiếp Frame** | `iframe:message` / `message` | Nhận message do iframe gửi lên qua cầu nối. |
| **Trạng thái phát Media** | `play` | Bắt đầu yêu cầu phát media. |
| | `pause` | Media chuyển sang trạng thái tạm dừng. |
| | `playing` | Media thực sự đang chạy sau khi đã nạp đủ dữ liệu/vượt qua chờ đệm. |
| | `almostend` | Báo hiệu audio/video sắp hết (còn ~0.8s). Thường dùng xử lý cho các iframe tự huỷ nguồn phát khi chạm mốc kết thúc. |
| | `ended` | Media đã phát đến hết thời lượng. |
| | `timeupdate` | Thời gian phát hiện tại thay đổi liên tục theo tiến độ. |
| | `durationchange` | Tổng thời lượng của media được xác định hoặc cập nhật lại. |
| | `volumechange` | Âm lượng hoặc trạng thái tắt tiếng bị thay đổi. |
| | `ratechange` | Tốc độ phát (playbackRate) thay đổi. |
| | `seeking` | Bắt đầu thao tác tua thời gian. |
| | `seeked` | Đã hoàn tất thao tác tua đến mốc mới. |
| **Tải & Đệm dữ liệu** | `loadstart` | Bắt đầu nạp dữ liệu media. |
| | `loadedmetadata` | Đã tải xong thông tin kích thước, thời lượng và định dạng media. |
| | `loadeddata` | Đã nạp xong frame đầu tiên của media. |
| | `canplay` | Đã có thể phát được (nhưng có thể phải dừng lại để đệm tiếp). |
| | `canplaythrough` | Ước tính có đủ dữ liệu đệm để phát mượt đến hết mà không bị gián đoạn. |
| | `progress` | Trình duyệt đang tải tiếp các phân đoạn dữ liệu đệm. |
| | `waiting` | Media phải tạm dừng phát do đang chờ đệm thêm dữ liệu. |
| | `stalled` | Quá trình tải dữ liệu từ server bị nghẽn hoặc dừng đột ngột. |
| | `suspend` | Quá trình tải dữ liệu tạm dừng có chủ đích (ví dụ đã đệm đủ). |
| | `emptied` | Nguồn phát media bị xóa rỗng hoặc reset. |
| | `abort` | Tiến trình nạp media bị hủy ngang trước khi tải xong hoàn toàn. |
| | `error` | Xảy ra lỗi trong quá trình nạp hoặc giải mã media. |
| | `encrypted` | Media được mã hóa bản quyền (DRM) và đang khởi tạo luồng giải mã. |
| **Picture-in-Picture** | `enterpictureinpicture` | Video vừa chuyển sang chế độ cửa sổ nổi thu nhỏ (PiP). |
| | `exitpictureinpicture` | Video vừa thoát khỏi chế độ Picture-in-Picture. |
| **Chế độ đa Media & Cảnh báo** | `singleMediaDetected` | Phát hiện chỉ có đúng 1 media instance đang hoạt động. |
| | `multipleMediaDetected` | Phát hiện có từ 2 media instance trở lên cùng xuất hiện trong trang. |
| | `whereIsInstanceID` | Cảnh báo khi có nhiều media cùng hoạt động nhưng lệnh gọi lại không truyền `instanceId` chỉ định. |
