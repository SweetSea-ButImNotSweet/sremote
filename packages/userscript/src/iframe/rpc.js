import { ok } from '@sremote/shared/public';
import { getIframeCapabilities, getVideoState } from './controller.js';
import { IframeStyleEngine } from './style-engine.js';

export function createRpcRegistry(options) {
  const { ctx, resolver = ctx?.resolver || options.resolver } = options;
  const customRpcActions = new Map();

  customRpcActions.set('getCapabilities', async () => {
    resolver.resolveActiveMedia();
    const capabilities = getIframeCapabilities(null, resolver.getActiveMedia(), resolver.resolveActiveMedia);
    return ok({
      capabilities,
      hasMedia: Boolean(resolver.getActiveMedia()),
      mediaType: resolver.getMediaType(),
      customActions: Array.from(customRpcActions.keys()),
      mediaSessionSupported: Boolean(navigator.mediaSession),
      hasCustomCSS: Boolean(IframeStyleEngine.getDynamicCSS()),
    });
  });

  customRpcActions.set('getMediaInfo', async () => {
    resolver.resolveActiveMedia();
    return ok({ state: getVideoState(null, resolver.getActiveMedia(), resolver.resolveActiveMedia), title: document.title, url: location.href, mediaType: resolver.getMediaType() });
  });

  customRpcActions.set('setIframeCSS', async params => {
    const css = params?.css || '';
    IframeStyleEngine.setDynamicCSS(css);
    return ok({ css: IframeStyleEngine.getDynamicCSS() });
  });

  customRpcActions.set('getIframeCSS', async () => ok({ css: IframeStyleEngine.getDynamicCSS() }));

  customRpcActions.set('removeIframeCSS', async () => {
    IframeStyleEngine.removeDynamicCSS();
    return ok(true);
  });

  return {
    customRpcActions,
    async executeRpc(action, params) {
      const fn = customRpcActions.get(action);
      if (typeof fn === 'function') {
        return fn(params);
      }
      throw new Error(`Custom action '${action}' not found`);
    },
  };
}
