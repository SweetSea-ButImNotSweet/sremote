# sremote.play
Sends a play command to the media inside the iframe or to a custom adapter.

## Parameters
| Parameter | Type | Default | Description |
| :--- | :--- | :--- | :--- |
| `target` | `Element \| object \| string` | `null` | Identifier of the media instance to play. If omitted, applies to the most recently active instance (or all instances if passed `'all'`). |
| `key` | `string` | `null` | Passkey authentication if domain lock is enabled. |

## Notes
- When multiple media instances are active on the page and no `target` (tag, CSS selector, DOM element, or `'all'`) is specified, the command fails with `ERROR_CODE.INVALID_ARGUMENT`.
- You can pass `target = 'all'` to start playback across all connected media instances simultaneously.
- **Handling `MISSING_MEDIA_SOURCE`**: If an iframe creates an empty `<video>` or `<audio>` tag with `readyState = 0` without setting its `src` or `MediaSource` (commonly seen when platforms wait for a direct user interaction on their own Play button first), calling `play()` will log a warning and return `{ error: 'MISSING_MEDIA_SOURCE' }` to signal that no playable media source is loaded yet.
