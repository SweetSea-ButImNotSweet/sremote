# subtitle

Sets the active subtitle/closed-caption track, or disables subtitles on the target media player (chainable).

## Signature
`sremote(target?, options?).subtitle(track)`

## Parameters
| Parameter | Type | Default | Description |
| :--- | :--- | :--- | :--- |
| `track` | `string \| null` | **Required** | The subtitle track ID or language code (e.g. `'en'`, `'vi'`), or `null` / `'off'` to disable subtitles. |
| `target` | `string \| HTMLElement` | `null` | Identifier, selector, tag, or target element. |
| `options.key` | `string` | `null` | Passkey authentication if domain lock is enabled. |

## Return Value
Returns `FluentInstance` (`this`) for chaining; awaiting resolves to `ActionResult`.

## Related State
- `sremote(target).state.subtitles`: Synchronous getter for available subtitle tracks.
