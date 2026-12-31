# sremote.instances.list

Retrieves a list of all active media instances (iframes, DOM media, and registered custom adapters).

## Parameters
| Parameter | Type | Default | Description |
| :--- | :--- | :--- | :--- |
| `key` | `string` | `null` | Passkey authentication if domain lock is enabled. |

## Return Value
Returns an array `Array<SRemoteInstanceInfo>` of instances, where each item contains:
- `target` (`Element | object`): Target reference (`HTMLIFrameElement`, `HTMLMediaElement`, or custom adapter).
- `element` (`Element | null`): Associated DOM element, if any.
- `location` (`string`): URL of the frame containing the media.
- `origin` (`string`): Origin of the frame.
- `tags` (`string[]`): Tags assigned to this instance.
- `note` (`string`): Descriptive label (assigned via `sremote(target).note(...)`).
- `mediaType` (`'video' | 'audio' | 'mediasession' | 'adapter'`): Classification of the media source.
- `capabilities` (`SRemoteCapabilities | null`): Feature matrix supported by this instance.
- `mediaState` (`SRemoteMediaState | null`): Detailed playback state snapshot.
- `status` (`'ready' | 'connecting' | 'disconnected'`): Connection lifecycle status.
