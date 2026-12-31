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
   * Inspect current reactive state and previous step result between steps without breaking the chain.
   * @param {(state: any, lastResult?: any) => void | Promise<void>} fn
   * @returns {this}
   */
  tap(fn) {
    const runTap = async prevResult => {
      if (typeof fn === 'function') {
        await fn(this.state, prevResult);
      }
      return prevResult;
    };
    this._chain = this._chain.then(runTap, err => {
      if (this._lenient) return runTap(undefined);
      throw err;
    });
    return this;
  }

  // --- Shared Control Actions ---

  _enqueue() {
    throw new Error('[SRemote:Fluent] Subclass must implement _enqueue()');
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
