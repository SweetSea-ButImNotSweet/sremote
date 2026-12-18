# sremote.load

Loads a new media source into the target player or iframe. Depending on the provider, this can be a video/audio URL, video ID, or configuration object.

## Signature
`sremote(target?, options?).load(source)`

## Parameters
| Parameter | Type | Default | Description |
| :--- | :--- | :--- | :--- |
| `source` | `string \| Object` | **Required** | The media identifier, URL, or provider-specific source descriptor. |

## Return Value
Returns a Promise resolving to an `ActionResult` object (`{ ok, data, error }`).

## Example
```javascript
// Load a new video into active player
await sremote().load('https://example.com/stream.mp4');

// Load a specific video on YouTube adapter
await sremote('youtube-player').load('dQw4w9WgXcQ');
```
