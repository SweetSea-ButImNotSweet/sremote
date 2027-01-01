---
layout: home

hero:
  name: "SRemote"
  text: "Điều khiển Media trong Iframe"
  tagline: Điều khiển media HTML5 và trình phát nhúng bên thứ ba từ trang cha qua postMessage hoặc SDK của từng player.
  actions:
    - theme: brand
      text: Bắt đầu nhanh
      link: /vi/guides/quickstart/5-minute-quickstart
    - theme: alt
      text: Tài liệu API
      link: /vi/api/
    - theme: alt
      text: Playground
      link: /vi/playground

features:
  - title: "@sremote/sdk"
    details: Client phía trang cha để bắt tay iframe, gửi lệnh phát, nhận sự kiện, gọi RPC, chèn CSS và đăng ký adapter tùy chỉnh.
    link: /vi/packages/sdk
  - title: "@sremote/ready2use"
    details: "Hàm mount và adapter dựng sẵn cho 32 trình phát nhúng (22 phổ thông + 10 B2B thử nghiệm: YouTube, Vimeo, Spotify, SoundCloud, Twitch, v.v.)."
    link: /vi/packages/ready2use
  - title: "SRemote Userscript"
    details: Chạy bên trong iframe cross-origin (Tampermonkey / Violentmonkey) để điều khiển thẻ media HTML5 khi không có API chính thức.
    link: /vi/packages/userscript
  - title: "Quản lý đa Instance"
    details: Gắn tag 1-to-N, nhắm đích bằng CSS selector hoặc DOM element, và điều phối nhiều player trên cùng một trang.
    link: /vi/guides/advanced/multi-instance-management
---

## Ví dụ nhanh

```js
import { sremote } from '@sremote/sdk';

sremote.on('accept', ({ target, element }) => {
  console.log('Đã kết nối:', target || element);
});

await sremote.hello(document.querySelector('iframe'));
await sremote().play();
```
