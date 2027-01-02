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
    volume: { action: 'volume', type: 'command_value', args: ['vol'] },
    mute: { action: 'mute', type: 'command_value', args: ['muted'] },
    speed: { action: 'speed', type: 'command_value', args: ['rate'] },
    quality: { action: 'quality', type: 'command_value', args: ['level'] },
    subtitle: { action: 'subtitle', type: 'command_value', args: ['track'] },
    shuffle: { action: 'shuffle', type: 'command_value', args: ['enable'] },
    repeat: { action: 'repeat', type: 'command_value', args: ['mode'] },
    next: { action: 'next', type: 'command', args: [] },
    previous: { action: 'previous', type: 'command', args: [] },
    fullscreen: { type: 'fullscreen', args: ['enable'] },
    load: { action: 'load', type: 'command_value', args: ['source'] },
    swap: { action: 'swap', type: 'command_value', args: ['source'] },
    bindMetadata: { action: 'bindMetadata', type: 'command_value', args: ['meta'] },
    capabilities: { type: 'handler', handler: 'getCapabilities', args: [] },
    rpc: { type: 'handler', handler: 'rpc', args: ['action', 'params'] },
    css: { type: 'handler', handler: 'css', args: ['css'] },
    getCss: { type: 'handler', handler: 'getCss', args: [] },
    getIframe: { type: 'handler', handler: 'getIframe', args: [] },
    destroy: { type: 'handler', handler: 'destroy', args: [] },
  },

  namespaces: {
    instances: {
      list: { type: 'handler', handler: 'listInstances', args: [] },
      getByTag: { type: 'handler', handler: 'getByTag', args: ['tagName'] },
      note: { type: 'handler', handler: 'annotateInstances', args: ['dict'] },
    },
    adapters: {
      register: { type: 'handler', handler: 'registerAdapter', args: ['adapter', 'optionsOrTag'] },
      unregister: { type: 'handler', handler: 'unregisterAdapter', args: ['target'] },
      get: { type: 'handler', handler: 'getCustomAdapter', args: ['target'] },
      has: { type: 'handler', handler: 'hasCustomAdapter', args: ['target'] },
      list: { type: 'handler', handler: 'listCustomAdapters', args: [] },
      map: { type: 'property', handler: 'adaptersMap', args: [] },
    },
    rpc: {
      postMessage: { type: 'handler', handler: 'postWindowMessage', args: ['message', 'targetOrigin', 'from'] },
      onMessage: { type: 'handler', handler: 'onRpcMessage', args: ['handler'] },
    },
  },
});
