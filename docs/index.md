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
    details: "Mount helpers and prebuilt adapters for 32 embedded players (22 standard + 10 experimental B2B: YouTube, Vimeo, Spotify, SoundCloud, Twitch, etc.)."
    link: /packages/ready2use
  - title: "SRemote Userscript"
    details: Runs inside cross-origin iframes (Tampermonkey / Violentmonkey) to bridge HTML5 media when no player API is available.
    link: /packages/userscript
  - title: "Multi-Instance Control"
    details: Tag players 1-to-N, target by CSS selector or DOM element, and coordinate multiple media instances on one page.
    link: /guides/advanced/multi-instance-management
---

## Quick Example

```js
import { sremote } from '@sremote/sdk';

sremote.on('accept', ({ target, element }) => {
  console.log('Connected:', target || element);
});

await sremote.hello(document.querySelector('iframe'));
await sremote().play();
```
