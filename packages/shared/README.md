# @sremote/shared

> [!WARNING]
> **Internal Package - Do not install this package directly.**
>
> `@sremote/shared` contains internal protocol definitions, DOM utilities, CSS themes, and runtime helpers shared across SRemote packages. It is **not** meant for standalone use, and its internal exports may change without notice.

## Looking to use SRemote?

Install the public packages instead:

| Use case | Package | Install |
| :--- | :--- | :--- |
| Control media players / iframes via SDK | [`@sremote/sdk`](https://www.npmjs.com/package/@sremote/sdk) | `npm install @sremote/sdk` |
| Out-of-the-box embeds (YouTube, Vimeo, etc.) | [`@sremote/ready2use`](https://www.npmjs.com/package/@sremote/ready2use) | `npm install @sremote/ready2use @sremote/sdk` |

> `@sremote/shared` is pulled in automatically as a dependency where needed (e.g., by `@sremote/ready2use`).

---

## What's inside (for maintainers)

- `@sremote/shared/public` - Public wire protocol, `ActionResult` (`ok` / `fail`), `CONTROL_ACTIONS`, and event taxonomy.
- `@sremote/shared/internal` - `ConnectionStateMachine`, `InstanceManager`, `TargetResolver`, logger, and internal helpers.
- `@sremote/shared/dom` - Shared DOM & iframe mounting utilities.
- `@sremote/shared/css/*` - Shared CSS theme and modal styles.

## Documentation

See the main repository: [SweetSea-ButImNotSweet/sremote](https://github.com/SweetSea-ButImNotSweet/sremote)
