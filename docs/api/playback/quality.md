# quality

Sets the video resolution quality level on the target player or iframe (chainable).

## Signature
`sremote(target?, options?).quality(level)`

## Parameters
| Parameter | Type | Default | Description |
| :--- | :--- | :--- | :--- |
| `level` | `string \| number` | **Required** | The desired resolution quality level (e.g. `'1080p'`, `'720p'`, `'480p'`, `'auto'`, or numerical height `1080`). |
| `target` | `string \| HTMLElement` | `null` | Identifier, selector, tag, or target element. |
| `options.key` | `string` | `null` | Passkey authentication if domain lock is enabled. |

## Return Value
Returns `FluentInstance` (`this`) for chaining; awaiting resolves to `ActionResult`.

## Related State
- `sremote(target).state.qualities`: Synchronous getter for the list of supported quality resolutions.
