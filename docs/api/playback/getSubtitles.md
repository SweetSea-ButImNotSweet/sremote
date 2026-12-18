# getSubtitles

Queries the list of available subtitle / caption tracks for the target media (100% fluent & chainable).

## Signature
`sremote(target?, options?).getSubtitles()`

## Parameters
| Parameter | Type | Default | Description |
| :--- | :--- | :--- | :--- |
| `target` | `string \| HTMLElement` | `null` | Identifier, selector, tag, or target element to query. |
| `options.key` | `string` | `null` | Passkey authentication if domain lock is enabled. |

## Return Value
Returns `FluentInstance` (`this`) for chaining. When awaited at the end of a chain, resolves to `ActionResult<SubtitleDTO[]>`, or inspect mid-chain via `.tap((state, res) => ...)`:

```js
// Read at the end of the chain
const res = await sremote('#player').getSubtitles();

// Or inspect mid-chain
await sremote('#player')
  .getSubtitles()
  .tap((_state, res) => console.log('Subtitles:', res.data))
  .play();
```
