# sremote.adapters.unregister
Removes a previously registered Custom Adapter on the parent page.

## Parameters
| Parameter | Type | Default | Description |
| :--- | :--- | :--- | :--- |
| `target` | `object \| HTMLElement \| string` | `null` | Adapter reference, claimed DOM element, or tag to remove (if omitted, removes all registered adapters). |
| `key` | `string` | `null` | Passkey authentication if domain lock is enabled. |

## Return Value
- `boolean`: Returns `true` if removal succeeded, `false` otherwise.
