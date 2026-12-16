/**
 * Shared Promise-like (Thenable) chaining base for FluentInstance and FluentGroupInstance.
 */
export class FluentChainBase {
  constructor(lenient = false) {
    this._chain = Promise.resolve();
    this._lenient = lenient;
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
   * Sets or overrides the passkey for this fluent chain.
   * @param {string|null} passkey
   * @returns {this}
   */
  key(passkey) {
    if (!this.options) {
      this.options = {};
    }
    this.options.key = passkey ?? null;
    return this;
  }

  /**
   * Inspect current reactive state between steps without breaking the chain.
   * @param {(state: any) => void} fn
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
}
