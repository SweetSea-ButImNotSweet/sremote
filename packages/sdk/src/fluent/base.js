export const ENQUEUE_STEP = Symbol('sremote.fluent.enqueue');

/**
 * Shared Promise-like (Thenable) chaining base for FluentInstance and FluentGroupInstance.
 */
export class FluentChainBase {
  #chain = Promise.resolve();
  #lenient = false;
  #runAction;
  #setKey;
  #getLogger;

  constructor({ lenient = false, runAction, setKey, getLogger } = {}) {
    this.#lenient = Boolean(lenient);
    this.#runAction = runAction;
    this.#setKey = setKey;
    this.#getLogger = getLogger;
  }

  /**
   * Enables Lenient Mode: errors in chained actions are swallowed/logged and the pipeline continues.
   * @returns {this}
   */
  lenient() {
    this.#lenient = true;
    return this;
  }

  /**
   * Enables Strict Mode: failures reject the pipeline (Fail-Fast default).
   * @returns {this}
   */
  strict() {
    this.#lenient = false;
    return this;
  }

  /**
   * Sets or overrides the passkey for this fluent chain.
   * @param {string|null} passkey
   * @returns {this}
   */
  key(passkey) {
    this.#setKey?.(passkey ?? null);
    return this;
  }

  /**
   * Inspect current reactive state and previous step result between steps without breaking the chain.
   * @param {(state: any, lastResult?: any) => void | Promise<void>} fn
   * @returns {this}
   */
  tap(fn) {
    const runTap = async previousResult => {
      if (typeof fn === 'function') {
        await fn(this.state, previousResult);
      }
      return previousResult;
    };
    this.#chain = this.#chain.then(runTap, error => {
      if (this.#lenient) return runTap(undefined);
      throw error;
    });
    return this;
  }

  [ENQUEUE_STEP](stepName, runner) {
    this.#chain = this.#chain.then(
      async () => runner(this.#lenient),
      async previousError => {
        if (!this.#lenient) throw previousError;
        const logger = this.#getLogger?.();
        logger?.warn?.(`[sremote:lenient] Recovering chain before '${stepName}' after previous error:`, previousError);
        try {
          return await runner(this.#lenient);
        } catch (retryError) {
          logger?.warn?.(`[sremote:lenient] Skipped failed action '${stepName}':`, retryError);
          return undefined;
        }
      },
    );
    return this;
  }

  #enqueueAction(action, payload) {
    return this[ENQUEUE_STEP](action, lenient => this.#runAction(action, payload, lenient));
  }

  play() {
    return this.#enqueueAction('play');
  }
  pause() {
    return this.#enqueueAction('pause');
  }
  toggle() {
    return this.#enqueueAction('toggle');
  }
  stop() {
    return this.#enqueueAction('stop');
  }
  seek(offset) {
    return this.#enqueueAction('seek', offset);
  }
  seekTo(time) {
    return this.#enqueueAction('seekTo', time);
  }
  seekToLive() {
    return this.#enqueueAction('seekToLive');
  }
  volume(level) {
    return this.#enqueueAction('volume', level);
  }
  mute(muted) {
    return this.#enqueueAction('mute', muted);
  }
  speed(rate) {
    return this.#enqueueAction('speed', rate);
  }
  quality(level) {
    return this.#enqueueAction('quality', level);
  }
  getQualities() {
    return this.#enqueueAction('getQualities');
  }
  subtitle(track) {
    return this.#enqueueAction('subtitle', track);
  }
  getSubtitles() {
    return this.#enqueueAction('getSubtitles');
  }
  shuffle(enable) {
    return this.#enqueueAction('shuffle', enable);
  }
  repeat(mode) {
    return this.#enqueueAction('repeat', mode);
  }
  next() {
    return this.#enqueueAction('next');
  }
  previous() {
    return this.#enqueueAction('previous');
  }
  fullscreen(enable) {
    return this.#enqueueAction('fullscreen', enable);
  }
  load(source) {
    return this.#enqueueAction('load', source);
  }
  swap(source) {
    return this.#enqueueAction('swap', source);
  }
  bindMetadata(meta) {
    return this.#enqueueAction('bindMetadata', meta);
  }

  // --- Thenable Contract & Error Boundary ---
  then(onFulfilled, onRejected) {
    return this.#chain.then(onFulfilled, onRejected);
  }

  catch(onRejected) {
    const handler = typeof onRejected === 'function' ? onRejected : () => undefined;
    this.#chain = this.#chain.catch(handler);
    return this;
  }

  finally(onFinally) {
    return this.#chain.finally(onFinally);
  }
}
