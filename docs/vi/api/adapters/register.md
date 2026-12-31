# sremote.adapters.register

Đăng ký một Custom Adapter cho các dịch vụ nhúng hoặc player JavaScript đặc thù (YouTube Iframe API, SoundCloud Widget, Spotify Embed, Vimeo SDK, Twitch Player, TikTok Embed, HTML5 Audio/Video, v.v.) và trả về một `FluentInstance` handle gắn với adapter đó.

---

## Cú pháp

```javascript
const handle = sremote.adapters.register(adapter, optionsOrTag?);
```

---

## Tham số

| Tên tham số | Kiểu dữ liệu | Mặc định | Mô tả |
| :--- | :--- | :--- | :--- |
| `adapter` | `object` | **Bắt buộc** | Đối tượng chứa các hàm triển khai: `play()`, `pause()`, `toggle()`, `seek(offset)`, `seekTo(sec)`, `volume(vol)`, `mute(bool)`, `getCurrentTime()`, `getDuration()`, `paused()`. |
| `optionsOrTag` | `string \| object` | `{}` | Tên tag tùy chọn (ví dụ: `'youtube_player'`) hoặc object cấu hình (`{ tag, source, ... }`). |

---

## Giá trị trả về

Trả về một `FluentInstance` handle gắn với adapter vừa đăng ký (`await handle.play()`), hoặc `null` nếu không hợp lệ.

---

## Đồng bộ sự kiện ngược lại SRemote (`adapter.emit`)

Khi adapter được đăng ký, SRemote sẽ tự động gắn phương thức `adapter.emit(eventName, payload)` để adapter có thể phát ngược lại các sự kiện (`play`, `pause`, `timeupdate`, `ended`) về Parent và SDK.

```javascript
const adapter = {
  play() { player.playVideo(); },
  pause() { player.pauseVideo(); },
  getCurrentTime() { return player.getCurrentTime(); },
  getDuration() { return player.getDuration(); },
  paused() { return player.getPlayerState() !== 1; }
};

const handle = sremote.adapters.register(adapter, 'youtube_player');
await handle.play();

// Lắng nghe sự kiện từ SDK bên thứ 3 và đồng bộ vào SRemote:
player.on('timeupdate', () => {
  adapter.emit('timeupdate', {
    state: {
      paused: adapter.paused(),
      currentTime: adapter.getCurrentTime(),
      duration: adapter.getDuration()
    }
  });
});
```
