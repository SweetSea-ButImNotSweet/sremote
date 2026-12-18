# next

Skips to the next track or video in the playlist / queue (chainable).

## Signature
`sremote(target?, options?).next()`

## Parameters
| Parameter | Type | Default | Description |
| :--- | :--- | :--- | :--- |
| `target` | `string \| HTMLElement` | `null` | Identifier, selector, tag, or target element. |
| `options.key` | `string` | `null` | Passkey authentication if domain lock is enabled. |

## Return Value
Returns `FluentInstance` (`this`) for chaining; awaiting resolves to `ActionResult`.

## Related Methods
- [`previous`](./previous.md): Jumps to the previous track.
