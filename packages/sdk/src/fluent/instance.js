/**
 * FluentInstance
 *
 * Implements a scoped, Promise-like (Thenable) pipeline queue for SRemote instances.
 * Enables fluent syntax:
 *   await sremote('#hero-video', { key: 'secret' }).play().seek(10).volume(0.8);
 */

export class FluentInstance {
  /**
   * @param {import('../client.js').SRemoteClient} client
   * @param {string|HTMLElement|null} [target=null]
   * @param {Object} [options={}]
   * @param {string|null} [options.key=null]
   */
  constructor(client, target = null, options = {}) {
    this.client = client;
    this.target = target;
    this.options = options;
    this._resolvedInstanceId = null;
    this._chain = Promise.resolve();
    this._lenient = false;
    this._scopedListeners = new Map(); // originalHandler -> wrappedHandler
  }

  /**
   * Enables Lenient Mode: errors in chained actions are swallowed/logged and the pipeline continues.
   * @returns {this}
   */
  lenient() {
    this._lenient = true;
    return this;
  }

  /**
   * Enables Strict Mode: failures reject the pipeline (Fail-Fast default).
   * @returns {this}
   */
  strict() {
    this._lenient = false;
    return this;
  }

  /**
   * Synchronous reactive state snapshot reading directly from cached state.
   * @returns {import('@sremote/shared').SRemoteMediaState | {}}
   */
  get state() {
    const target = this.resolveTarget();
    return this.client.status(typeof target === 'string' ? target : null) || {};
  }

  /**
   * Resolves the target into an instanceId or element.
   * @returns {string|HTMLElement|null}
   */
  resolveTarget() {
    if (this._resolvedInstanceId) {
      return this._resolvedInstanceId;
    }

    const t = this.target;
    if (!t) return null;

    // Direct DOM element
    if (typeof t === 'object' && t !== null && t.nodeType === 1) {
      const existingId = t.getAttribute?.('data-sremote-id') || t.id;
      if (existingId) {
        this._resolvedInstanceId = existingId;
        return existingId;
      }
      return t;
    }

    if (typeof t === 'string') {
      // 1. Check if it's already an active instanceId in AdapterDriver
      if (this.client.adapterDriver?.has(t)) {
        this._resolvedInstanceId = t;
        return t;
      }
      // 2. Check if it's a CSS selector
      if (typeof document !== 'undefined') {
        try {
          const el = document.querySelector(t);
          if (el) {
            const elId = el.getAttribute?.('data-sremote-id') || el.id;
            if (elId) {
              this._resolvedInstanceId = elId;
              return elId;
            }
            return el;
          }
        } catch {}
      }
      // Fallback: treated as an instanceId string directly
      this._resolvedInstanceId = t;
      return t;
    }

    return null;
  }

  /**
   * Internal queue pipeline step executor
   * @param {string} action
   * @param {*} [payload=undefined]
   * @returns {Promise<any>}
   * @private
   */
  async _exec(action, payload) {
    const target = this.resolveTarget();
    const res = await this.client.execute(action, payload, { targetId: target, passkey: this.options.key || this.client.options.passkey });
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

  /**
   * Append an action step to the pipeline chain with lenient resilience
   * @param {string|Function} actionOrFn
   * @param {*} [payload=undefined]
   * @returns {this}
   * @private
   */
  _enqueue(actionOrFn, payload) {
    this._chain = this._chain.then(
      async () => {
        if (typeof actionOrFn === 'function') {
          return actionOrFn();
        }
        return this._exec(actionOrFn, payload);
      },
      err => {
        if (this._lenient) {
          if (this.client?.logger?.warn) {
            this.client.logger.warn(`[sremote:lenient] Skipped failed action '${typeof actionOrFn === 'string' ? actionOrFn : 'fn'}':`, err);
          }
          return typeof actionOrFn === 'function' ? actionOrFn() : this._exec(actionOrFn, payload);
        }
        throw err;
      },
    );
    return this;
  }

  /**
   * Inspect current reactive state between steps without breaking the chain
   * @param {(state: import('@sremote/shared').SRemoteMediaState) => void} fn
   * @returns {this}
   */
  tap(fn) {
    return this._enqueue(() => {
      if (typeof fn === 'function') fn(this.state);
    });
  }

  // --- Thenable Contract & Error Boundary ---
  then(onFulfilled, onRejected) {
    return this._chain.then(onFulfilled, onRejected);
  }

  catch(onRejected) {
    // If called with no arguments or undefined, swallow error and recover chain to resolved
    const handler = typeof onRejected === 'function' ? onRejected : () => undefined;
    this._chain = this._chain.catch(handler);
    return this;
  }

  finally(onFinally) {
    return this._chain.finally(onFinally);
  }

  // --- Pure Playback Methods (0 or 1 functional arguments only) ---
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

  volume(val) {
    return this._enqueue('volume', val);
  }

  mute(val = true) {
    return this._enqueue('mute', val);
  }

  speed(rate) {
    return this._enqueue('speed', rate);
  }

  pip(enable = true) {
    return this._enqueue('pip', enable);
  }

  fullscreen(enable = true) {
    return this._enqueue(() => this.client.fullscreen(enable, this.resolveTarget() ?? this.target));
  }

  requestFullscreen() {
    return this._enqueue(() => this.client.requestFullscreen(this.resolveTarget() ?? this.target));
  }

  exitFullscreen() {
    return this._enqueue(() => this.client.exitFullscreen(this.resolveTarget() ?? this.target));
  }

  load(source) {
    return this._enqueue('load', source);
  }

  quality(level) {
    return this._enqueue('quality', level);
  }

  subtitle(track) {
    return this._enqueue('subtitle', track);
  }

  shuffle(enable = true) {
    return this._enqueue('shuffle', enable);
  }

  repeat(mode = true) {
    return this._enqueue('repeat', mode);
  }

  next() {
    return this._enqueue('next');
  }

  previous() {
    return this._enqueue('previous');
  }

  swap(urlOrOptions) {
    return this._enqueue('swap', urlOrOptions);
  }

  // --- Scoped Inspection & Events ---
  status() {
    return this.state;
  }

  isFullscreen() {
    return this.client.isFullscreen(this.resolveTarget() ?? this.target);
  }

  bufferedRanges() {
    const st = this.state;
    return Array.isArray(st?.bufferedRanges) ? st.bufferedRanges : [];
  }

  seekableRanges() {
    const st = this.state;
    return Array.isArray(st?.seekableRanges) ? st.seekableRanges : [];
  }

  isLive() {
    return Boolean(this.state?.isLive);
  }

  capabilities() {
    const target = this.resolveTarget();
    return this.client.capabilities(target);
  }

  bindMetadata(meta) {
    const target = this.resolveTarget();
    return this.client.bindMetadata(meta, target, this.options.key);
  }

  /**
   * Assign a 1-to-N tag to this target.
   * @param {string} tagName
   * @returns {this}
   */
  tag(tagName) {
    this.client.instances.tag(this.target ?? this.resolveTarget(), tagName, this.options.key);
    return this;
  }

  /**
   * Remove a tag from this target.
   * @param {string} tagName
   * @returns {this}
   */
  untag(tagName) {
    this.client.instances.untag(tagName, this.target ?? this.resolveTarget(), this.options.key);
    return this;
  }

  _matchesTarget(payload) {
    const instId = payload?.instanceId;
    if (!instId) return true; // Global notification or unassigned broadcast

    // 1. Direct resolved instanceId match
    if (this._resolvedInstanceId && this._resolvedInstanceId === instId) return true;

    // 2. Direct string target match (e.g. 'instance_slot_1' or '#selector')
    if (typeof this.target === 'string') {
      if (this.target === instId) {
        this._resolvedInstanceId = instId;
        return true;
      }
      if (Array.isArray(payload?.tags) && payload.tags.includes(this.target)) {
        return true;
      }
      const tagged = this.client.instances?.getByTag?.(this.target);
      if (Array.isArray(tagged) && tagged.some(item => item.instanceId === instId)) {
        return true;
      }
      // Late-bind: check if target is a CSS selector pointing to the DOM element with this instanceId
      if (typeof document !== 'undefined') {
        try {
          const el = document.querySelector(this.target);
          if (el && (el.getAttribute('data-sremote-id') === instId || el.id === instId)) {
            this._resolvedInstanceId = instId;
            return true;
          }
        } catch {}
      }
    }

    // 3. Target is an HTMLElement
    if (this.target && typeof this.target === 'object' && this.target.nodeType === 1) {
      if (this.target.getAttribute?.('data-sremote-id') === instId || this.target.id === instId) {
        this._resolvedInstanceId = instId;
        return true;
      }
    }

    // If instanceId is already resolved and strictly differs from incoming event
    if (this._resolvedInstanceId && this._resolvedInstanceId !== instId) {
      return false;
    }

    return false;
  }

  on(event, handler, options = {}) {
    if (typeof handler !== 'function') return () => {};
    const evKey = String(event || '')
      .toLowerCase()
      .trim();

    let wrappedMap = this._scopedListeners.get(evKey);
    if (!wrappedMap) {
      wrappedMap = new Map();
      this._scopedListeners.set(evKey, wrappedMap);
    }

    const wrappedHandler = payload => {
      if (this._matchesTarget(payload)) {
        handler(payload);
      }
    };

    wrappedMap.set(handler, wrappedHandler);
    const subscribeOpts = typeof options === 'object' && options !== null ? { ...options, key: options.key ?? this.options.key } : { key: options || this.options.key };
    const unbind = this.client.on(evKey, wrappedHandler, subscribeOpts);

    return () => {
      unbind();
      wrappedMap.delete(handler);
    };
  }

  off(event, handler) {
    const evKey = String(event || '')
      .toLowerCase()
      .trim();
    const wrappedMap = this._scopedListeners.get(evKey);
    if (wrappedMap) {
      if (handler) {
        const wrappedHandler = wrappedMap.get(handler);
        if (wrappedHandler) {
          this.client.off(evKey, wrappedHandler);
          wrappedMap.delete(handler);
        } else {
          this.client.off(evKey, handler);
        }
      } else {
        for (const wrappedHandler of wrappedMap.values()) {
          this.client.off(evKey, wrappedHandler);
        }
        wrappedMap.clear();
      }
    } else {
      this.client.off(evKey, handler);
    }
  }
}
