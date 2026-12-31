import { FluentChainBase } from './base.js';

const INTERNALS = Symbol.for('__sremote_internals__');

/**
 * FluentInstance
 *
 * Implements a scoped, Promise-like (Thenable) pipeline queue for SRemote instances.
 * Enables fluent syntax:
 *   await sremote('#hero-video', { key: 'secret' }).play().seek(10).volume(0.8);
 */
export class FluentInstance extends FluentChainBase {
  /**
   * @param {import('../client.js').SRemoteClient} client
   * @param {string|HTMLElement|null} [target=null]
   * @param {Object} [options={}]
   * @param {Object|null} [controller=null]
   */
  constructor(client, target = null, options = {}, controller = null) {
    const isLenient = typeof options?.lenient === 'boolean' ? options.lenient : Boolean(client?.options?.lenient);
    super(isLenient);
    this.client = client;
    this.target = target;
    this.options = options;
    this._controller = controller || client?.[INTERNALS]?.controller;
    this._scopedListeners = new Map();
  }

  get state() {
    return this._controller.query('state', this.target, this.options.key) || {};
  }

  async _exec(action, payload, extraContext = {}) {
    const res = await this._controller.dispatch(action, payload, { targetId: this.target, passkey: this.options.key || this.client.options.passkey, ...extraContext });
    if (!this._lenient && res && typeof res === 'object' && res.ok === false) {
      const code = res.error?.code || 'COMMAND_FAILED';
      const msg = res.error?.message || `[SRemote:Fluent] Command '${action}' failed with code '${code}'`;
      const err = new Error(msg);
      err.code = code;
      err.response = res;
      throw err;
    }
    return res;
  }

  _enqueue(actionOrFn, payload) {
    this._chain = this._chain.then(
      async () => (typeof actionOrFn === 'function' ? actionOrFn() : this._exec(actionOrFn, payload)),
      async err => {
        if (!this._lenient) throw err;
        const logger = this.client?.[INTERNALS]?.logger;
        const stepName = typeof actionOrFn === 'string' ? actionOrFn : 'fn';
        logger?.warn?.(`[sremote:lenient] Skipped failed action '${stepName}':`, err);
        try {
          return await (typeof actionOrFn === 'function' ? actionOrFn() : this._exec(actionOrFn, payload));
        } catch (retryErr) {
          logger?.warn?.(`[sremote:lenient] Skipped failed retry action '${stepName}':`, retryErr);
          return undefined;
        }
      },
    );
    return this;
  }

  play() {
    return this._enqueue('play');
  }
  pause() {
    return this._enqueue('pause');
  }
  toggle() {
    return this._enqueue('toggle');
  }
  stop() {
    return this._enqueue('stop');
  }
  seek(offset) {
    return this._enqueue('seek', offset);
  }
  seekTo(time) {
    return this._enqueue('seekTo', time);
  }
  seekToLive() {
    return this._enqueue('seekToLive');
  }
  volume(level) {
    return this._enqueue('volume', level);
  }
  mute(muted) {
    return this._enqueue('mute', muted);
  }
  speed(rate) {
    return this._enqueue('speed', rate);
  }
  quality(level) {
    return this._enqueue('quality', level);
  }
  getQualities() {
    return this._enqueue('getQualities');
  }
  subtitle(track) {
    return this._enqueue('subtitle', track);
  }
  getSubtitles() {
    return this._enqueue('getSubtitles');
  }
  shuffle(enable) {
    return this._enqueue('shuffle', enable);
  }
  repeat(mode) {
    return this._enqueue('repeat', mode);
  }
  next() {
    return this._enqueue('next');
  }
  previous() {
    return this._enqueue('previous');
  }
  fullscreen(enable) {
    return this._enqueue('fullscreen', enable);
  }
  requestFullscreen() {
    return this._enqueue('enterFullscreen');
  }
  exitFullscreen() {
    return this._enqueue('exitFullscreen');
  }
  load(source) {
    return this._enqueue('load', source);
  }
  swap(source) {
    return this._enqueue('swap', source);
  }
  bindMetadata(meta) {
    return this._enqueue('bindMetadata', meta);
  }

  status() {
    return this.state;
  }

  isFullscreen() {
    return Boolean(this._controller.query('isFullscreen', this.target, this.options.key));
  }

  bufferedRanges() {
    const currentState = this.state;
    return Array.isArray(currentState?.bufferedRanges) ? currentState.bufferedRanges : [];
  }

  seekableRanges() {
    const currentState = this.state;
    return Array.isArray(currentState?.seekableRanges) ? currentState.seekableRanges : [];
  }

  isLive() {
    return Boolean(this.state?.isLive);
  }

  capabilities() {
    return this._controller.query('capabilities', this.target, this.options.key);
  }

  rpc(action, params = {}) {
    return this._enqueue(() => this._exec(action, params, { bridgeOnly: true }));
  }

  css(cssString) {
    if (cssString === null || cssString === undefined) {
      return this.removeCss();
    }
    return this._enqueue(() => this._exec('setIframeCSS', { css: String(cssString) }, { bridgeOnly: true }));
  }

  getCss() {
    return this._enqueue(() => this._exec('getIframeCSS', {}, { bridgeOnly: true }));
  }

  removeCss() {
    return this._enqueue(() => this._exec('removeIframeCSS', {}, { bridgeOnly: true }));
  }

  getIframe() {
    return this._controller.manage('getIframe', this.target, null, this.options.key || this.client.options.passkey);
  }

  destroy() {
    return this._enqueue(() => this._controller.manage('destroy', this.target, null, this.options.key || this.client.options.passkey));
  }

  note(text) {
    this._controller.manage('note', this.target, text, this.options.key);
    return this;
  }

  tag(tagName) {
    this._controller.manage('tag', this.target, tagName, this.options.key);
    return this;
  }

  untag(tagName) {
    this._controller.manage('untag', this.target, tagName, this.options.key);
    return this;
  }

  _matchesTarget(payload) {
    const payloadTarget = payload?.target;
    const payloadElement = payload?.element;
    if ((!payloadTarget && !payloadElement) || !this.target) return true;

    if (this.target === payloadTarget || this.target === payloadElement) {
      return true;
    }

    if (typeof this.target === 'string') {
      if (Array.isArray(payload?.tags) && payload.tags.includes(this.target)) return true;
      const tagged = this.client.instances?.getByTag?.(this.target);
      if (Array.isArray(tagged) && tagged.some(item => item.target === payloadTarget || item.element === payloadElement)) return true;
      if (typeof document !== 'undefined') {
        try {
          const el = document.querySelector(this.target);
          if (el && (el === payloadElement || el === payloadTarget)) {
            return true;
          }
        } catch {}
      }
      return false;
    }

    return false;
  }

  on(event, handler, options = {}) {
    if (typeof handler !== 'function') return () => {};
    const eventKey = String(event || '')
      .toLowerCase()
      .trim();

    let wrappedMap = this._scopedListeners.get(eventKey);
    if (!wrappedMap) {
      wrappedMap = new Map();
      this._scopedListeners.set(eventKey, wrappedMap);
    }

    const wrappedHandler = payload => {
      if (this._matchesTarget(payload)) {
        handler(payload);
      }
    };

    wrappedMap.set(handler, wrappedHandler);
    const subscribeOpts = typeof options === 'object' && options !== null ? { ...options, key: options.key ?? this.options.key } : { key: options || this.options.key };
    const unbind = this.client.on(eventKey, wrappedHandler, subscribeOpts);

    return () => {
      unbind();
      wrappedMap.delete(handler);
    };
  }

  off(event, handler) {
    const eventKey = String(event || '')
      .toLowerCase()
      .trim();
    const wrappedMap = this._scopedListeners.get(eventKey);
    if (!wrappedMap) return this;

    if (handler) {
      const wrappedHandler = wrappedMap.get(handler);
      if (wrappedHandler) {
        this.client.off(eventKey, wrappedHandler);
        wrappedMap.delete(handler);
      }
    } else {
      for (const wrappedHandler of wrappedMap.values()) {
        this.client.off(eventKey, wrappedHandler);
      }
      wrappedMap.clear();
    }
    return this;
  }
}
