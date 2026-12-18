# sremote.isLive
Checks whether the target media instance is currently playing a live stream (`duration === Infinity` or `adapter.isLive()`).

## Parameters
| Parameter | Type | Default | Description |
| :--- | :--- | :--- | :--- |
| `targetOrId` | `string \| HTMLElement` | `null` | CSS selector, tag, DOM element, or `instanceId`. |

## Returns
- `boolean`: `true` if the target is a live stream, otherwise `false`.
