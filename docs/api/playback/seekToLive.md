# seekToLive
Seeks a live stream to its live edge (chainable via `sremote(target?, options?).seekToLive()`, using adapter support or native `seekable`/`buffered` ranges).

## Parameters
| Parameter | Type | Default | Description |
| :--- | :--- | :--- | :--- |
| `target` | `string \| HTMLElement` | `null` | Passed to `sremote(target?, options?)`: CSS selector, tag, or DOM element. |
| `options.key` | `string` | `null` | Passkey authentication if domain lock is enabled. |

## Returns
- `Promise<ActionResult>`: Settles with `{ ok, data, error }`.
