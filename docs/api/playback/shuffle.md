# sremote.shuffle

Enables, disables, or toggles playlist shuffle playback on supported players (Spotify, SoundCloud, etc.).

## Signature
`sremote(target?, options?).shuffle(enable?)`

## Parameters
| Parameter | Type | Default | Description |
| :--- | :--- | :--- | :--- |
| `enable` | `boolean` | `undefined` | `true` to turn on shuffle, `false` to turn off. If omitted, toggles the current shuffle state. |

## Return Value
Returns a Promise resolving to an `ActionResult` object (`{ ok, data, error }`).

## Example
```javascript
// Toggle shuffle
await sremote().shuffle();

// Explicitly enable shuffle
await sremote('spotify-instance').shuffle(true);
```
