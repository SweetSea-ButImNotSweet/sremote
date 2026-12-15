# sremote.instances.multiMode

Gets or configures the multi-media detection mode.

## Signature
`sremote.instances.multiMode(mode?, key?)`

## Parameters
| Parameter | Type | Default | Description |
| :--- | :--- | :--- | :--- |
| `mode` | `boolean \| null` | `undefined` | When omitted (`undefined`), returns the current state. Pass `true` (forced multi), `false` (forced single), or `null` (auto-detect). |
| `key` | `string` | `null` | Passkey authentication if domain lock is enabled. |

## Return Value
Returns `boolean` indicating whether multi-media mode is currently active.
