# sremote.fullscreen
Enters, exits, or toggles fullscreen mode for the target player or host iframe.

## Parameters
| Parameter | Type | Default | Description |
| :--- | :--- | :--- | :--- |
| `enable` | `boolean` | `true` | `true` to enter fullscreen, `false` to exit. Pass a non-boolean to toggle based on `isFullscreen()`. |
| `targetOrId` | `string \| HTMLElement` | `null` | CSS selector, tag, DOM element, or `instanceId`. |

## Returns
- `Promise<ActionResult>`: Settles with `{ ok, data, error }`.
