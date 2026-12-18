# getQualities

Queries the list of available quality levels / resolutions supported by the target media or adapter (100% fluent & chainable).

## Signature
`sremote(target?, options?).getQualities()`

## Parameters
| Parameter | Type | Default | Description |
| :--- | :--- | :--- | :--- |
| `target` | `string \| HTMLElement` | `null` | Identifier, selector, tag, or target element to query. |
| `options.key` | `string` | `null` | Passkey authentication if domain lock is enabled. |

## Return Value
Returns `FluentInstance` (`this`) for chaining. When awaited at the end of a chain, resolves to `ActionResult<QualityDTO[] | string[]>`, or inspect mid-chain via `.tap((state, res) => ...)`:

```js
// Read at the end of the chain
const res = await sremote('#player').getQualities();

// Or inspect mid-chain without breaking fluency
await sremote('#player')
  .getQualities()
  .tap((_state, res) => console.log('Qualities:', res.data))
  .play();
```
