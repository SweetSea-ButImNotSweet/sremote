# sremote.seekToLive
Seeks a live stream to its live edge (using adapter support or native `seekable`/`buffered` ranges).

## Parameters
| Parameter | Type | Default | Description |
| :--- | :--- | :--- | :--- |
| `targetOrId` | `string \| HTMLElement` | `null` | CSS selector, tag, DOM element, or `instanceId`. |
| `key` | `string` | `null` | Passkey authentication if domain lock is enabled. |

## Returns
- `Promise<ActionResult>`: Settles with `{ ok, data, error }`.
