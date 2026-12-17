# speed

Sets the playback speed of the media inside the target iframe or adapter (chainable).

## Signature
`sremote(target?, options?).speed(rate)`

## Parameters
| Parameter | Type | Default | Description |
| :--- | :--- | :--- | :--- |
| `rate` | `number` | **Required** | The desired playback speed (e.g. `0.5`, `1.0`, `1.25`, `1.5`, `2.0`). |
| `target` | `string \| HTMLElement` | `null` | Identifier, selector, tag, or target element. |
| `options.key` | `string` | `null` | Passkey authentication if domain lock is enabled. |

## Return Value
Returns `FluentInstance` (`this`) for chaining; awaiting resolves to `ActionResult`.

## Example
```javascript
// Set speed to 1.5x on current active player
await sremote().speed(1.5);

// Fluent chaining on a specific instance
await sremote('#iframe-youtube').speed(2.0).play();
```
