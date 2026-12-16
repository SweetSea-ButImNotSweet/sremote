# sremote.seekableRanges
Returns the seekable time ranges from the target instance's latest state snapshot.

## Parameters
| Parameter | Type | Default | Description |
| :--- | :--- | :--- | :--- |
| `targetOrId` | `string \| HTMLElement` | `null` | CSS selector, tag, DOM element, or `instanceId`. |

## Returns
- `Array<{ start: number, end: number }>`: Array of seekable ranges in seconds.
