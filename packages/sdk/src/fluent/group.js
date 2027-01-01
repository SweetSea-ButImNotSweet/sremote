import { ENQUEUE_STEP, FluentChainBase } from './base.js';
import { FluentInstance } from './instance.js';

const INTERNALS = Symbol.for('__sremote_internals__');

/**
 * Multi-instance broadcasting pipeline queue for SRemote.
 * Executes actions across all matched instances in parallel.
 */
export class FluentGroupInstance extends FluentChainBase {
  #client;
  #selector;
  #options;
  #groupListeners = new Map();

  /**
   * @param {import('../client.js').SRemoteClient} client
   * @param {string|Array<string|HTMLElement>|null} [selector=null]
   * @param {Object} [options={}]
   */
  constructor(client, selector = null, options = {}) {
    const isLenient = typeof options?.lenient === 'boolean' ? options.lenient : typeof client?.options?.lenient === 'boolean' ? client.options.lenient : true;
    super({
      lenient: isLenient,
      runAction: (action, payload, lenient) => this.#executeGroupStep(lenient, inst => inst[action]?.(payload)),
      setKey: passkey => {
        this.#options.key = passkey;
      },
      getLogger: () => this.#client?.[INTERNALS]?.logger,
    });
    this.#client = client;
    this.#selector = selector;
    this.#options = { ...options };
  }

  /**
   * Resolves all target instances/elements matching the selector.
   * @returns {Array<FluentInstance>}
   */
  resolveInstances() {
    const instances = [];
    const selector = this.#selector;

    if (!selector) {
      const listed = this.#client.instances?.list?.() || [];
      for (const item of listed) {
        const key = item?.target || item?.element;
        if (key && !instances.some(inst => inst.target === key)) {
          instances.push(new FluentInstance(this.#client, key, this.#options));
        }
      }
      if (typeof document !== 'undefined') {
        const domElements = document.querySelectorAll('video, audio, iframe[data-sremote-provider]');
        for (const element of domElements) {
          if (!instances.some(inst => inst.target === element)) {
            instances.push(new FluentInstance(this.#client, element, this.#options));
          }
        }
      }
      return instances;
    }

    if (Array.isArray(selector)) {
      return selector.map(target => new FluentInstance(this.#client, target, this.#options));
    }

    if (typeof selector === 'string') {
      const tagged = this.#client.instances?.getByTag?.(selector) || [];
      if (tagged.length > 0) {
        return tagged.map(item => new FluentInstance(this.#client, item.target || item.element || item, this.#options));
      }
      if (typeof document !== 'undefined') {
        try {
          const elements = document.querySelectorAll(selector);
          if (elements.length > 0) {
            return Array.from(elements).map(element => new FluentInstance(this.#client, element, this.#options));
          }
        } catch {}
      }
      return [new FluentInstance(this.#client, selector, this.#options)];
    }

    return instances;
  }

  /**
   * Synchronous reactive state snapshots for all instances in group.
   * @returns {Array<import('@sremote/shared').SRemoteMediaState>}
   */
  get state() {
    return this.resolveInstances().map(inst => inst.state);
  }

  async #executeGroupStep(lenient, invokeInstance) {
    const instances = this.resolveInstances();
    const promises = instances.map(inst => invokeInstance(inst));
    if (lenient) {
      await Promise.allSettled(promises);
    } else {
      await Promise.all(promises);
    }
  }

  css(cssString) {
    return this[ENQUEUE_STEP]('css', lenient => this.#executeGroupStep(lenient, inst => inst.css(cssString)));
  }

  on(event, handler, options = {}) {
    if (typeof handler !== 'function') return () => {};
    const eventKey = String(event || '')
      .toLowerCase()
      .trim();

    const instances = this.resolveInstances();
    const unbinders = instances.map(inst => inst.on(eventKey, handler, options));

    let handlerMap = this.#groupListeners.get(eventKey);
    if (!handlerMap) {
      handlerMap = new Map();
      this.#groupListeners.set(eventKey, handlerMap);
    }
    const cleanup = () => {
      for (const unbind of unbinders) {
        try {
          unbind();
        } catch {}
      }
    };
    handlerMap.set(handler, cleanup);

    return () => {
      cleanup();
      handlerMap.delete(handler);
    };
  }

  off(event, handler) {
    if (event === undefined) {
      for (const handlerMap of this.#groupListeners.values()) {
        for (const cleanup of handlerMap.values()) cleanup();
        handlerMap.clear();
      }
      this.#groupListeners.clear();
      return this;
    }

    const eventKey = String(event || '')
      .toLowerCase()
      .trim();
    const handlerMap = this.#groupListeners.get(eventKey);
    if (!handlerMap) return this;

    if (handler) {
      const cleanup = handlerMap.get(handler);
      if (cleanup) {
        cleanup();
        handlerMap.delete(handler);
      }
      return this;
    }

    for (const cleanup of handlerMap.values()) cleanup();
    handlerMap.clear();
    return this;
  }

  destroy() {
    return this[ENQUEUE_STEP]('destroy', lenient => {
      this.off();
      return this.#executeGroupStep(lenient, inst => inst.destroy());
    });
  }
}
