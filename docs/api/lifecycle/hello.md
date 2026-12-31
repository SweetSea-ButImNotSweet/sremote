# sremote.hello
Sends the initial handshake signal to all child iframes in the page or to a specified target iframe.

## Parameters
| Parameter | Type | Default | Description |
| :--- | :--- | :--- | :--- |
| `options` | `Object` | `{}` | Connection configuration options:<br>- `trackParent` (`boolean`): Whether to track media elements in the parent page.<br>- `target` (`Window`): Specific target iframe window to send the handshake to.<br>- `key` (`string`): Passkey authentication if domain lock is enabled. |
| `target` | `Window` | `null` | The `contentWindow` of the target iframe to send the handshake directly to (if not passed via `options.target`). |

## Notes
- When `hello()` is called, the script generates a secret `handshakeId` and `handshakeToken` pair to securely authenticate the handshake session with the iframe.
- If the domain has Lock protection enabled, a valid `key` must be provided in `options.key` for the handshake to proceed.
