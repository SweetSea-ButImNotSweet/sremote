# sremote.instances.tag / untag / getByTag
Assigns, removes, and queries 1-to-N human-readable tags on media targets (CSS selectors, DOM elements, or existing instances).

## Signatures
- `sremote.instances.tag(target, tagName, key?)`
- `sremote.instances.untag(tagName, target?, key?)`
- `sremote.instances.getByTag(tagName, key?)`

## Parameters
| Parameter | Type | Default | Description |
| :--- | :--- | :--- | :--- |
| `target` | `string \| HTMLElement` | **Required** (for `tag`) | CSS selector (e.g. `'.feed-video'`), DOM element, or tag/instance. |
| `tagName` | `string` | **Required** | Tag name to assign, remove, or query (e.g. `'bgm'`). |
| `key` | `string` | `null` | Passkey authentication if domain lock is enabled. |

## Declarative HTML Attribute
You can also tag elements directly in HTML using `data-sremote-tag` (space or comma separated):
```html
<iframe src="..." data-sremote-tag="bgm hero"></iframe>
```

## Example
```javascript
// Assign a 1-to-N tag to multiple players
sremote.instances.tag('.feed-video', 'feed');

// Control all instances matching the tag at once
await sremote('feed').pause();

// Or chain directly in fluent syntax
await sremote('#hero-video').tag('main').play();

// Inspect instances by tag
const feedInstances = sremote.instances.getByTag('feed');
```
