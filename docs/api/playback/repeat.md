# sremote.repeat

Sets the playlist repeat mode on supported media providers.

## Signature
`sremote(target?, options?).repeat(mode?)`

## Parameters
| Parameter | Type | Default | Description |
| :--- | :--- | :--- | :--- |
| `mode` | `'off' \| 'all' \| 'one' \| boolean` | `'all'` | Repeat mode: `'off'` (disable repeat), `'all'` (repeat entire playlist), `'one'` (repeat current track), or boolean (`true` for all, `false` for off). |

## Return Value
Returns a Promise resolving to an `ActionResult` object (`{ ok, data, error }`).

## Example
```javascript
// Repeat single track
await sremote().repeat('one');

// Turn off repeat
await sremote().repeat('off');
```
