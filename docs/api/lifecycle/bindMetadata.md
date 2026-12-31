# sremote.bindMetadata
Assigns custom playback metadata (`title`, `artist`, `album`, `artwork`) to the iframe's MediaSession.

## Parameters
| Parameter | Type | Default | Description |
| :--- | :--- | :--- | :--- |
| `meta` | `Object` | **Required** | Metadata object containing:<br>- `title` (`string`): Title of the track/video.<br>- `artist` (`string`): Artist, channel, or creator name.<br>- `album` (`string`): Album name.<br>- `artwork` (`Array<{ src, sizes?, type? }>`): List of artwork/poster image objects. |
| `target` | `Element \| object \| string` | `null` | Identifier of the target media instance. |
| `key` | `string` | `null` | Passkey authentication if domain lock is enabled. |
