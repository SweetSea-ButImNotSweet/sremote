# sremote.instances.exclusive

Gets or sets exclusive playback mode across instances.

## Signature
`sremote.instances.exclusive(mode?, key?)`

## Parameters
| Parameter | Type | Default | Description |
| :--- | :--- | :--- | :--- |
| `mode` | `'auto' \| string \| null` | `undefined` | When omitted (`undefined`), returns the active exclusive mode. Pass `'auto'`, a specific `instanceId`, or `null` to disable. |
| `key` | `string` | `null` | Passkey authentication if domain lock is enabled. |

## Return Value
Returns the current exclusive mode (`'auto'`, `instanceId`, or `null`).
