# sremote.adapters.register

Registers a Custom Adapter for proprietary embedded players or custom media engines (YouTube Iframe API, SoundCloud Widget, Spotify Embed, Vimeo SDK, Twitch Player, TikTok Embed, HTML5 Audio/Video, etc.) and returns a scoped `FluentInstance` handle.

---

## Syntax

```javascript
const handle = sremote.adapters.register(adapter, optionsOrTag?);
```

---

## Parameters

| Parameter | Type | Default | Description |
| :--- | :--- | :--- | :--- |
| `adapter` | `object` | **Required** | Object implementing control methods: `play()`, `pause()`, `toggle()`, `seek(offset)`, `seekTo(sec)`, `volume(vol)`, `mute(bool)`, `getCurrentTime()`, `getDuration()`, `paused()`. |
| `optionsOrTag` | `string \| object` | `{}` | Optional tag name (e.g. `'youtube_player'`) or adapter options (`{ tag, source, ... }`). |

---

## Return Value

Returns a `FluentInstance` handle bound to the registered adapter (`await handle.play()`), or `null` if invalid.

---

## Synchronizing Events Back to SRemote (`adapter.emit`)

When an adapter is registered, SRemote automatically injects `adapter.emit(eventName, payload)` so third-party player events (`play`, `pause`, `timeupdate`, `ended`) can be broadcast seamlessly.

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

// Sync playback updates from 3rd-party player into SRemote:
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
