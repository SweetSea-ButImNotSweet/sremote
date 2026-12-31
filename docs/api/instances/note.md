# sremote.instances.note
Assigns a descriptive note (label) to a media instance for easier identification in multi-player setups.

## Fluent Usage (Recommended)
```javascript
sremote('#hero-player').note('Main Video');
```

## Parameters
| Parameter | Type | Default | Description |
| :--- | :--- | :--- | :--- |
| `targetOrMap` | `Element \| object \| string \| Map` | **Required** | Target (`Element`, adapter, selector, tag) or a `Map` of target → note pairs. |
| `note` | `string` | — | Descriptive note text when passing a single target. |
