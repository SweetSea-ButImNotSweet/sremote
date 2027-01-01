import { ENQUEUE_STEP, FluentChainBase } from './base.js';

const INTERNALS = Symbol.for('__sremote_internals__');

/**
 * Scoped, Promise-like (Thenable) pipeline queue for a single SRemote target.
 */
export class FluentInstance extends FluentChainBase {
  #client;
  #target;
  #options;
  #controller;
  #scopedListeners = new Map();
  #cachedElement = null;
  #cachedSelector = null;

  /**
   * @param {import('../client.js').SRemoteClient} client
   * @param {string|HTMLElement|null} [target=null]
   * @param {Object} [options={}]
   * @param {Object|null} [controller=null]
   */
  constructor(client, target = null, options = {}, controller = null) {
    const isLenient = typeof options?.lenient === 'boolean' ? options.lenient : Boolean(client?.options?.lenient);
    super({
      lenient: isLenient,
      runAction: (action, payload, lenient) => this.#execute(action, payload, lenient),
      setKey: passkey => {
        this.#options.key = passkey;
      },
      getLogger: () => this.#client?.[INTERNALS]?.logger,
    });
    this.#client = client;
    this.#target = target;
    this.#options = { ...options };
    this.#controller = controller || client?.[INTERNALS]?.controller;
  }

  get target() {
    return this.#target;
  }

  get state() {
    return this.#controller.query('state', this.#target, this.#getPasskey()) || {};
  }

  #getPasskey() {
    return this.#options.key !== undefined ? this.#options.key : this.#client?.options?.passkey ?? null;
  }

  async #execute(action, payload, lenient, extraContext = {}) {
    const result = await this.#controller.dispatch(action, payload, {
      targetId: this.#target,
      passkey: this.#getPasskey(),
      ...extraContext,
    });
    if (!lenient && result && typeof result === 'object' && result.ok === false) {
      const code = result.error?.code || 'COMMAND_FAILED';
      const message = result.error?.message || `[SRemote:Fluent] Command '${action}' failed with code '${code}'`;
      const error = new Error(message);
      error.code = code;
      error.response = result;
      throw error;
    }
    return result;
  }

  isFullscreen() {
    return Boolean(this.#controller.query('isFullscreen', this.#target, this.#getPasskey()));
  }

  capabilities() {
    return this.#controller.query('capabilities', this.#target, this.#getPasskey());
  }

  rpc(action, params = {}) {
    return this[ENQUEUE_STEP](action, lenient => this.#execute(action, params, lenient, { bridgeOnly: true }));
  }

  css(cssString) {
    if (cssString === null || cssString === undefined) {
      return this[ENQUEUE_STEP]('removeIframeCSS', lenient => this.#execute('removeIframeCSS', {}, lenient, { bridgeOnly: true }));
    }
    return this[ENQUEUE_STEP]('setIframeCSS', lenient => this.#execute('setIframeCSS', { css: String(cssString) }, lenient, { bridgeOnly: true }));
  }

  getCss() {
    return this[ENQUEUE_STEP]('getIframeCSS', lenient => this.#execute('getIframeCSS', {}, lenient, { bridgeOnly: true }));
  }

  getIframe() {
    return this.#controller.manage('getIframe', this.#target, null, this.#getPasskey());
  }

  destroy() {
    return this[ENQUEUE_STEP]('destroy', () => {
      this.#clearAllScopedListeners();
      return this.#controller.manage('destroy', this.#target, null, this.#getPasskey());
    });
  }

  note(text) {
    this.#controller.manage('note', this.#target, text, this.#getPasskey());
    return this;
  }

  tag(tagName) {
    this.#controller.manage('tag', this.#target, tagName, this.#getPasskey());
    return this;
  }

  untag(tagName) {
    this.#controller.manage('untag', this.#target, tagName, this.#getPasskey());
    return this;
  }

  #resolveCachedSelectorElement(selector) {
    if (typeof document === 'undefined') return null;
    if (this.#cachedSelector === selector && this.#cachedElement?.isConnected) {
      return this.#cachedElement;
    }
    try {
      const element = document.querySelector(selector);
      this.#cachedSelector = selector;
      this.#cachedElement = element || null;
      return this.#cachedElement;
    } catch {
      return null;
    }
  }

  #matchesTarget(payload) {
    const payloadTarget = payload?.target;
    const payloadElement = payload?.element;
    if ((!payloadTarget && !payloadElement) || !this.#target) return true;
    if (this.#target === payloadTarget || this.#target === payloadElement) return true;
    if (
      typeof this.#target === 'object' &&
      typeof payloadTarget === 'object' &&
      payloadTarget !== null &&
      (Object.getPrototypeOf(this.#target) === payloadTarget || Object.getPrototypeOf(payloadTarget) === this.#target)
    ) {
      return true;
    }

    if (typeof this.#target !== 'string') return false;
    if (Array.isArray(payload?.tags) && payload.tags.includes(this.#target)) return true;

    const tagged = this.#client.instances?.getByTag?.(this.#target);
    if (Array.isArray(tagged) && tagged.some(item => item.target === payloadTarget || item.element === payloadElement)) {
      return true;
    }

    const queried = this.#resolveCachedSelectorElement(this.#target);
    return Boolean(queried && (queried === payloadElement || queried === payloadTarget));
  }

  #clearAllScopedListeners() {
    for (const [eventKey, wrappedMap] of this.#scopedListeners.entries()) {
      for (const wrappedHandler of wrappedMap.values()) {
        this.#client.off(eventKey, wrappedHandler);
      }
      wrappedMap.clear();
    }
    this.#scopedListeners.clear();
  }

  on(event, handler, options = {}) {
    if (typeof handler !== 'function') return () => {};
    const eventKey = String(event || '')
      .toLowerCase()
      .trim();

    let wrappedMap = this.#scopedListeners.get(eventKey);
    if (!wrappedMap) {
      wrappedMap = new Map();
      this.#scopedListeners.set(eventKey, wrappedMap);
    }

    const wrappedHandler = payload => {
      if (this.#matchesTarget(payload)) {
        handler(payload);
      }
    };

    wrappedMap.set(handler, wrappedHandler);
    const subscribeOptions =
      typeof options === 'object' && options !== null
        ? { ...options, key: options.key ?? this.#getPasskey() }
        : { key: options || this.#getPasskey() };
    const unbind = this.#client.on(eventKey, wrappedHandler, subscribeOptions);

    return () => {
      unbind();
      wrappedMap.delete(handler);
    };
  }

  off(event, handler) {
    if (event === undefined) {
      this.#clearAllScopedListeners();
      return this;
    }
    const eventKey = String(event || '')
      .toLowerCase()
      .trim();
    const wrappedMap = this.#scopedListeners.get(eventKey);
    if (!wrappedMap) return this;

    if (handler) {
      const wrappedHandler = wrappedMap.get(handler);
      if (wrappedHandler) {
        this.#client.off(eventKey, wrappedHandler);
        wrappedMap.delete(handler);
      }
      return this;
    }

    for (const wrappedHandler of wrappedMap.values()) {
      this.#client.off(eventKey, wrappedHandler);
    }
    wrappedMap.clear();
    return this;
  }
}
