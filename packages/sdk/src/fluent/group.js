import { installApiCommands } from '@sremote/shared';
import { FluentChainBase } from './base.js';
import { FluentInstance } from './instance.js';

const INTERNALS = Symbol.for('__sremote_internals__');

/**
 * FluentGroupInstance
 *
 * Implements a multi-instance broadcasting pipeline queue for SRemote instances.
 * Executes actions across all matched instances in parallel via Promise.allSettled.
 *
 * Example:
 *   await sremote.all('.video-player').play().volume(0.5);
 */
export class FluentGroupInstance extends FluentChainBase {
  /**
   * @param {import('../client.js').SRemoteClient} client
   * @param {string|Array<string|HTMLElement>|null} [selector=null]
   * @param {Object} [options={}]
   */
  constructor(client, selector = null, options = {}) {
    const isLenient =
      typeof options?.lenient === 'boolean'
        ? options.lenient
        : typeof client?.options?.lenient === 'boolean'
          ? client.options.lenient
          : true;
    super(isLenient); // Multi-instance broadcast defaults to resilient unless overridden
    this.client = client;
    this.selector = selector;
    this.options = options;
  }

  /**
   * Resolves all target instances/elements matching the selector.
   * @returns {Array<FluentInstance>}
   */
  resolveInstances() {
    const instances = [];
    const s = this.selector;

    // 1. If no selector is provided: target all active registered adapter instances
    if (!s) {
      const adapterDriver = this.client[INTERNALS]?.adapterDriver;
      if (adapterDriver?.adaptersMap) {
        for (const id of adapterDriver.adaptersMap.keys()) {
          instances.push(new FluentInstance(this.client, id, this.options));
        }
      }
      // Also include active DOM elements discovered if any
      if (typeof document !== 'undefined') {
        const domElements = document.querySelectorAll('[data-sremote-id], video, audio, iframe[data-sremote-provider]');
        for (const el of domElements) {
          const id = el.getAttribute('data-sremote-id') || el.id;
          if (!instances.some(i => i.target === id || i.target === el)) {
            instances.push(new FluentInstance(this.client, el, this.options));
          }
        }
      }
      return instances;
    }

    // 2. If selector is an array of targets
    if (Array.isArray(s)) {
      return s.map(target => new FluentInstance(this.client, target, this.options));
    }

    // 3. If selector is a CSS selector string
    if (typeof s === 'string' && typeof document !== 'undefined') {
      try {
        const elements = document.querySelectorAll(s);
        if (elements.length > 0) {
          return Array.from(elements).map(el => new FluentInstance(this.client, el, this.options));
        }
      } catch {}
      // Fallback: treated as single target if not a valid DOM query
      return [new FluentInstance(this.client, s, this.options)];
    }

    return instances;
  }

  /**
   * Enables Lenient Mode
   * @returns {this}
   */
  lenient() {
    this._lenient = true;
    return this;
  }

  /**
   * Enables Strict Mode
   * @returns {this}
   */
  strict() {
    this._lenient = false;
    return this;
  }

  /**
   * Synchronous reactive state snapshots for all instances in group.
   * @returns {Array<import('@sremote/shared').SRemoteMediaState>}
   */
  get state() {
    return this.resolveInstances().map(i => i.state);
  }

  /**
   * Internal queue executor broadcasting to all resolved instances in parallel
   * @param {string|Function} actionOrFn
   * @param {*} [payload=undefined]
   * @returns {this}
   * @private
   */
  _enqueue(actionOrFn, payload) {
    this._chain = this._chain.then(
      async () => {
        const instances = this.resolveInstances();
        const promises = instances.map(inst => {
          if (typeof actionOrFn === 'function') {
            return actionOrFn(inst);
          }
          return inst[actionOrFn]?.(payload);
        });

        if (this._lenient) {
          await Promise.allSettled(promises);
        } else {
          await Promise.all(promises);
        }
      },
      err => {
        if (this._lenient) {
          return;
        }
        throw err;
      },
    );
    return this;
  }

  // --- Broadcast Playback Controls (Generated from API_SPEC below, except fullscreen/exitFullscreen/requestFullscreen/getQualities/getSubtitles) ---
  fullscreen(enable = true) {
    return this._enqueue('fullscreen', enable);
  }

  requestFullscreen() {
    return this._enqueue('requestFullscreen');
  }

  exitFullscreen() {
    return this._enqueue('exitFullscreen');
  }

  css(cssString) {
    return this._enqueue('css', cssString);
  }

  removeCss() {
    return this._enqueue('removeCss');
  }

  bindMetadata(meta) {
    return this._enqueue('bindMetadata', meta);
  }

  /**
   * Subscribes to events across all instances currently in the group.
   * @param {string} event
   * @param {Function} handler
   * @param {Object} [options={}]
   * @returns {Function} Unbind callback
   */
  on(event, handler, options = {}) {
    if (typeof handler !== 'function') return () => {};
    const instances = this.resolveInstances();
    const unbinders = instances.map(inst => inst.on(event, handler, options));
    return () => {
      unbinders.forEach(u => {
        try {
          u();
        } catch {}
      });
    };
  }

  /**
   * Unsubscribes from events across all instances in the group.
   * @param {string} event
   * @param {Function} [handler]
   * @returns {this}
   */
  off(event, handler) {
    const instances = this.resolveInstances();
    instances.forEach(inst => inst.off(event, handler));
    return this;
  }

  /**
   * Destroys all targets in the group: unregisters adapters and cleans up listeners.
   */
  destroy() {
    return this._enqueue(inst => inst.destroy());
  }
}

installApiCommands(
  FluentGroupInstance.prototype,
  function (action, value) {
    return this._enqueue(action, value);
  },
  { exclude: ['fullscreen', 'requestFullscreen', 'exitFullscreen', 'getQualities', 'getSubtitles'] },
);
