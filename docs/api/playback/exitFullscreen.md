# sremote.exitFullscreen
Exits fullscreen mode on the host document and/or underlying player driver (`exitFullscreen`).

## Parameters
| Parameter | Type | Default | Description |
| :--- | :--- | :--- | :--- |
| `targetOrId` | `string \| HTMLElement` | `null` | CSS selector, tag, DOM element, or `instanceId`. |

## Returns
- `Promise<ActionResult>`: Settles with `{ ok, data, error }`.
