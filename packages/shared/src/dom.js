/**
 * @sremote/shared DOM & Browser Subsystems
 * Explicit entrypoint for browser-only DOM helpers and media element binders.
 */

export { bindDomMedia } from './dom/dom-binder.js';
export { ADAPTER_CLAIM_SYM, claimAdapter, dom, getAdapterClaim } from './dom/dom-hunter.js';
export { callNative, getNativeProperty, setNativeProperty } from './dom/native-media.js';
