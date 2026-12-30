/**
 * Standard SRemote API Specification & Schema.
 * Defines all fluent playback/inspection methods, root namespaces, canonical action contracts, and argument rules.
 */

export const API_SPEC = Object.freeze({
  rootMethods: {
    play: { action: 'play', type: 'command', args: [] },
    pause: { action: 'pause', type: 'command', args: [] },
    toggle: { action: 'toggle', type: 'command', args: [] },
    stop: { action: 'stop', type: 'command', args: [] },
    seek: { action: 'seek', type: 'command_value', args: ['offset'] },
    seekTo: { action: 'seekTo', type: 'command_value', args: ['time'] },
    seekToLive: { action: 'seekToLive', type: 'command', args: [] },
    isLive: { type: 'handler', handler: 'isLive', args: [] },
    volume: { action: 'volume', type: 'command_value', args: ['vol'] },
    mute: { action: 'mute', type: 'command_value', args: ['muted'] },
    speed: { action: 'speed', type: 'command_value', args: ['rate'] },
    quality: { action: 'quality', type: 'command_value', args: ['level'] },
    getQualities: { type: 'handler', handler: 'getQualities', args: [] },
    subtitle: { action: 'subtitle', type: 'command_value', args: ['track'] },
    getSubtitles: { type: 'handler', handler: 'getSubtitles', args: [] },
    shuffle: { action: 'shuffle', type: 'command_value', args: ['enable'] },
    repeat: { action: 'repeat', type: 'command_value', args: ['mode'] },
    next: { action: 'next', type: 'command', args: [] },
    previous: { action: 'previous', type: 'command', args: [] },
    fullscreen: { type: 'fullscreen', args: ['enable'] },
    requestFullscreen: { action: 'enterFullscreen', type: 'command', args: [] },
    exitFullscreen: { action: 'exitFullscreen', type: 'command', args: [] },
    isFullscreen: { type: 'handler', handler: 'isFullscreen', args: [] },
    bufferedRanges: { type: 'handler', handler: 'bufferedRanges', args: [] },
    seekableRanges: { type: 'handler', handler: 'seekableRanges', args: [] },
    load: { action: 'load', type: 'command_value', args: ['source'] },
    swap: { action: 'swap', type: 'command_value', args: ['source'] },
    status: { type: 'handler', handler: 'getStatus', args: [] },
    capabilities: { type: 'handler', handler: 'getCapabilities', args: [] },
    rpc: { type: 'handler', handler: 'rpc', args: ['action', 'params'] },
    css: { type: 'handler', handler: 'css', args: ['css'] },
    getCss: { type: 'handler', handler: 'getCss', args: [] },
    removeCss: { type: 'handler', handler: 'removeCss', args: [] },
    getIframe: { type: 'handler', handler: 'getIframe', args: [] },
    destroy: { type: 'handler', handler: 'destroy', args: [] },
  },

  namespaces: {
    instances: {
      list: { type: 'handler', handler: 'listInstances', args: [] },
      getByTag: { type: 'handler', handler: 'getByTag', args: ['tagName'] },
      query: { type: 'handler', handler: 'queryInstances', args: [] },
      note: { type: 'handler', handler: 'annotateInstances', args: ['dict'] },
    },
    adapters: {
      register: { type: 'handler', handler: 'registerAdapter', args: ['adapter', 'instanceId', 'options'] },
      unregister: { type: 'handler', handler: 'unregisterAdapter', args: ['instanceId'] },
      get: { type: 'handler', handler: 'getCustomAdapter', args: ['instanceId'] },
      has: { type: 'handler', handler: 'hasCustomAdapter', args: ['instanceId'] },
      list: { type: 'handler', handler: 'listCustomAdapters', args: [] },
      map: { type: 'property', handler: 'adaptersMap', args: [] },
    },
    rpc: {
      postMessage: { type: 'handler', handler: 'postWindowMessage', args: ['message', 'targetOrigin', 'from'] },
      onMessage: { type: 'handler', handler: 'onRpcMessage', args: ['handler'] },
    },
  },
});
