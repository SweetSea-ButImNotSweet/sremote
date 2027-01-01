# swap
Hot-swaps the active media source or provider on a target player (chainable via `sremote(target?, options?).swap(source)`, falling back to `load` when `swap` is not implemented by the adapter).

## Parameters
| Parameter | Type | Default | Description |
| :--- | :--- | :--- | :--- |
| `source` | `string \| { src?: string, url?: string, [key: string]: any }` | **Required** | New media URL string or source options object. |
| `target` | `string \| HTMLElement` | `null` | Passed to `sremote(target?, options?)`: CSS selector, tag, or DOM element. |
| `options.key` | `string` | `null` | Passkey authentication if domain lock is enabled. |

## Returns
- `Promise<ActionResult>`: Settles with `{ ok, data, error }` and emits `provider:swapped` when supported.
