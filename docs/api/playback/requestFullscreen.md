# sremote.requestFullscreen
Requests fullscreen mode on the host iframe/media element, falling back to the underlying driver (`enterFullscreen`) if needed.

## Parameters
| Parameter | Type | Default | Description |
| :--- | :--- | :--- | :--- |
| `targetOrId` | `string \| HTMLElement` | `null` | CSS selector, tag, DOM element, or `instanceId`. |

## Returns
- `Promise<ActionResult>`: Settles with `{ ok, data, error }`.
