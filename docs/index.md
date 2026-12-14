---
layout: home

hero:
  name: "SRemote"
  text: "Iframe Media Controller"
  tagline: Control HTML5 media and embedded third-party players from a parent page via postMessage or player SDKs.
  actions:
    - theme: brand
      text: Quickstart
      link: /guides/quickstart/5-minute-quickstart
    - theme: alt
      text: API Reference
      link: /api/
    - theme: alt
      text: Playground
      link: /playground

features:
  - title: "@sremote/sdk"
    details: Parent-side client for iframe handshake, playback commands, events, RPC, CSS injection, and custom adapters.
    link: /packages/sdk
  - title: "@sremote/ready2use"
    details: Mount helpers and prebuilt adapters for 22 embedded players (YouTube, Vimeo, Spotify, SoundCloud, Twitch, HTML5, etc.).
    link: /packages/ready2use
  - title: "SRemote Userscript"
    details: Runs inside cross-origin iframes (Tampermonkey / Violentmonkey) to bridge HTML5 media when no player API is available.
    link: /packages/userscript
  - title: "Multi-Instance Control"
    details: Assign instance IDs, query connected iframes, and enforce exclusive playback across multiple players on one page.
    link: /guides/advanced/multi-instance-management
---

## Quick Example

```js
import { sremote } from '@sremote/sdk';

sremote.on('accept', ({ instanceId }) => {
  console.log('Connected:', instanceId);
});

await sremote.hello(document.querySelector('iframe'));
await sremote.play();
```
