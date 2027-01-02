# fullscreen
Enters, exits, or toggles fullscreen mode for the target player or host iframe (chainable via `sremote(target?, options?).fullscreen(enable?)`).

## Parameters
| Parameter | Type | Default | Description |
| :--- | :--- | :--- | :--- |
| `enable` | `boolean` | `true` | `true` to enter fullscreen, `false` to exit. Pass a non-boolean to toggle based on `state.fullscreen`. |
| `target` | `string \| HTMLElement` | `null` | Passed to `sremote(target?, options?)`: CSS selector, tag, or DOM element. |
| `options.key` | `string` | `null` | Passkey authentication if domain lock is enabled. |

## Returns
- `Promise<ActionResult>`: Settles with `{ ok, data, error }`.
