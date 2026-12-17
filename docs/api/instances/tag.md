# tag / untag / instances.getByTag
Assigns, removes, and queries 1-to-N human-readable tags on media targets (CSS selectors, DOM elements, or existing instances).

## Signatures
- `sremote(target).tag(tagName)`
- `sremote(target).untag(tagName)`
- `sremote.instances.getByTag(tagName)`

## Parameters
| Parameter | Type | Default | Description |
| :--- | :--- | :--- | :--- |
| `target` | `string \| HTMLElement` | **Required** | CSS selector (e.g. `'.feed-video'`), DOM element, or tag/instance. |
| `tagName` | `string` | **Required** | Tag name to assign, remove, or query (e.g. `'bgm'`). |

## Declarative HTML Attribute
You can also tag elements directly in HTML using `data-sremote-tag` (space or comma separated):
```html
<iframe src="..." data-sremote-tag="bgm hero"></iframe>
```

## Example
```javascript
// Assign a 1-to-N tag via fluent chain
await sremote('#hero-video').tag('main').play();

// Control all instances matching a tag at once
await sremote('feed').pause();

// Inspect instances by tag
const feedInstances = sremote.instances.getByTag('feed');
```
