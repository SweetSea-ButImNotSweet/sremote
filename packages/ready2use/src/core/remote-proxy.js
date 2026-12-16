/**
 * Creates a standalone remote control interface that delegates commands
 * to the underlying SRemote custom adapter or the registered SRemote client instance.
 *
 * @param {Object} adapter - The custom adapter instance
 * @param {Object} [sremoteClient] - Optional SRemote client instance
 * @param {string} [instanceId] - SRemote instance ID
 * @param {Function} [swapper] - Optional in-place media swapper callback
 * @returns {Object} Unified remote controller
 */
export function createRemoteProxy(adapter, sremoteClient = null, instanceId = null, swapper = null) {
  // If SRemote client is provided and supports select()
  if (sremoteClient && instanceId && typeof sremoteClient.select === 'function') {
    try {
      const fluent = sremoteClient.select(instanceId);
      if (fluent) {
        if (adapter && !fluent.adapter) {
          Object.defineProperty(fluent, 'adapter', { get: () => adapter, configurable: true });
        }
        if (instanceId && !fluent.instanceId) {
          Object.defineProperty(fluent, 'instanceId', { get: () => instanceId, configurable: true });
        }
        if (swapper && !fluent.swap) {
          fluent.swap = urlOrOptions => fluent._enqueue(() => swapper(urlOrOptions));
        }
        return fluent;
      }
    } catch {}
  }

  const safeAdapter = adapter || {};

  class FluentRemoteProxy {
    constructor() {
      this._chain = Promise.resolve();
      this._lenient = false;
      this._swapper = swapper;
    }

    get instanceId() {
      return instanceId;
    }

    get adapter() {
      return safeAdapter;
    }

    get capabilities() {
      return safeAdapter.capabilities || {};
    }

    /**
     * Synchronous reactive state snapshot reading directly from adapter
     */
    get state() {
      if (typeof safeAdapter.getState === 'function') {
        const s = safeAdapter.getState();
        if (s && typeof s.then !== 'function') return s;
      }
      return { paused: typeof safeAdapter.paused === 'function' ? safeAdapter.paused() : typeof safeAdapter.paused === 'boolean' ? safeAdapter.paused : true };
    }

    /**
     * Enables Lenient Mode: errors in chained actions are swallowed/logged and the pipeline continues.
     */
    lenient() {
      this._lenient = true;
      return this;
    }

    /**
     * Enables Strict Mode: failures reject the pipeline (Fail-Fast default).
     */
    strict() {
      this._lenient = false;
      return this;
    }

    key(passkey) {
      this._passkey = passkey ?? null;
      return this;
    }

    // --- Thenable Contract & Error Boundary ---
    then(onFulfilled, onRejected) {
      return this._chain.then(onFulfilled, onRejected);
    }

    catch(onRejected) {
      const handler = typeof onRejected === 'function' ? onRejected : () => undefined;
      this._chain = this._chain.catch(handler);
      return this;
    }

    finally(onFinally) {
      return this._chain.finally(onFinally);
    }

    _enqueue(fn) {
      this._chain = this._chain.then(
        async () => fn(),
        err => {
          if (this._lenient) {
            return fn();
          }
          throw err;
        },
      );
      return this;
    }

    /**
     * Inspect current reactive state between steps without breaking the chain
     */
    tap(fn) {
      return this._enqueue(async () => {
        if (typeof fn === 'function') {
          let s = this.state;
          if (typeof safeAdapter.getState === 'function') {
            try {
              s = await safeAdapter.getState();
            } catch {}
          }
          fn(s);
        }
      });
    }

    // --- Fluent Playback Methods ---
    play() {
      return this._enqueue(() => (typeof safeAdapter.play === 'function' ? safeAdapter.play() : Promise.resolve()));
    }

    pause() {
      return this._enqueue(() => (typeof safeAdapter.pause === 'function' ? safeAdapter.pause() : Promise.resolve()));
    }

    toggle() {
      return this._enqueue(() => {
        if (typeof safeAdapter.toggle === 'function') {
          return safeAdapter.toggle();
        }
        const isPaused = typeof safeAdapter.paused === 'function' ? safeAdapter.paused() : typeof safeAdapter.paused === 'boolean' ? safeAdapter.paused : true;
        return isPaused
          ? typeof safeAdapter.play === 'function'
            ? safeAdapter.play()
            : Promise.resolve()
          : typeof safeAdapter.pause === 'function'
            ? safeAdapter.pause()
            : Promise.resolve();
      });
    }

    stop() {
      return this._enqueue(() => {
        if (typeof safeAdapter.stop === 'function') return safeAdapter.stop();
        if (typeof safeAdapter.pause === 'function') return safeAdapter.pause();
        return Promise.resolve();
      });
    }

    seek(offset) {
      return this._enqueue(async () => {
        if (typeof safeAdapter.seek === 'function') return safeAdapter.seek(offset);
        let cur = 0;
        if (typeof safeAdapter.getCurrentTime === 'function') {
          cur = Number((await safeAdapter.getCurrentTime()) || 0);
        }
        const target = Math.max(0, cur + Number(offset));
        if (typeof safeAdapter.seekTo === 'function') return safeAdapter.seekTo(target);
        if (typeof safeAdapter.setCurrentTime === 'function') return safeAdapter.setCurrentTime(target);
        return Promise.resolve();
      });
    }

    seekTo(seconds) {
      return this._enqueue(() => {
        if (typeof safeAdapter.seekTo === 'function') return safeAdapter.seekTo(seconds);
        if (typeof safeAdapter.setCurrentTime === 'function') return safeAdapter.setCurrentTime(seconds);
        return Promise.resolve();
      });
    }

    seekToLive() {
      return this._enqueue(() => {
        if (typeof safeAdapter.seekToLive === 'function') return safeAdapter.seekToLive();
        const seekable = this.seekableRanges();
        const buffered = this.bufferedRanges();
        const edge = seekable.length > 0 ? seekable[seekable.length - 1].end : buffered.length > 0 ? buffered[buffered.length - 1].end : this.state?.duration;
        if (Number.isFinite(edge) && edge > 0) {
          if (typeof safeAdapter.seekTo === 'function') return safeAdapter.seekTo(edge);
          if (typeof safeAdapter.setCurrentTime === 'function') return safeAdapter.setCurrentTime(edge);
        }
        return Promise.resolve();
      });
    }

    volume(val) {
      return this._enqueue(() => {
        if (typeof safeAdapter.setVolume === 'function') return safeAdapter.setVolume(val);
        if (typeof safeAdapter.volume === 'function') return safeAdapter.volume(val);
        return Promise.resolve();
      });
    }

    mute(val = true) {
      return this._enqueue(() => {
        if (typeof safeAdapter.setMuted === 'function') return safeAdapter.setMuted(val);
        if (typeof safeAdapter.mute === 'function') return safeAdapter.mute(val);
        return Promise.resolve();
      });
    }

    speed(rate) {
      return this._enqueue(() => {
        if (typeof safeAdapter.setPlaybackRate === 'function') return safeAdapter.setPlaybackRate(rate);
        if (typeof safeAdapter.setSpeed === 'function') return safeAdapter.setSpeed(rate);
        if (typeof safeAdapter.speed === 'function') return safeAdapter.speed(rate);
        return Promise.resolve();
      });
    }

    next() {
      return this._enqueue(() => {
        if (typeof safeAdapter.next === 'function') return safeAdapter.next();
        return Promise.resolve();
      });
    }

    previous() {
      return this._enqueue(() => {
        if (typeof safeAdapter.previous === 'function') return safeAdapter.previous();
        return Promise.resolve();
      });
    }

    load(source) {
      return this._enqueue(() => {
        if (typeof safeAdapter.load === 'function') return safeAdapter.load(source);
        return Promise.resolve();
      });
    }

    quality(level) {
      return this._enqueue(() => {
        if (typeof safeAdapter.setQuality === 'function') return safeAdapter.setQuality(level);
        return Promise.resolve();
      });
    }

    subtitle(track) {
      return this._enqueue(() => {
        if (typeof safeAdapter.setSubtitle === 'function') return safeAdapter.setSubtitle(track);
        return Promise.resolve();
      });
    }

    shuffle(enable = true) {
      return this._enqueue(() => {
        if (typeof safeAdapter.setShuffle === 'function') return safeAdapter.setShuffle(enable);
        return Promise.resolve();
      });
    }

    repeat(mode = true) {
      return this._enqueue(() => {
        if (typeof safeAdapter.repeat === 'function') return safeAdapter.repeat(mode);
        return Promise.resolve();
      });
    }

    swap(urlOrOptions) {
      return this._enqueue(async () => {
        if (typeof this._swapper === 'function') return this._swapper(urlOrOptions);
        if (typeof safeAdapter.swap === 'function') return safeAdapter.swap(urlOrOptions);
        return Promise.resolve();
      });
    }

    fullscreen(enable = true) {
      return this._enqueue(async () => {
        const shouldEnter = typeof enable === 'boolean' ? enable : !this.isFullscreen();
        return shouldEnter ? this.requestFullscreen() : this.exitFullscreen();
      });
    }

    requestFullscreen() {
      return this._enqueue(async () => {
        if (typeof safeAdapter.requestFullscreen === 'function') return safeAdapter.requestFullscreen();
        const el = safeAdapter.iframe || safeAdapter.element || safeAdapter.mediaElement;
        if (el && typeof el.requestFullscreen === 'function') return el.requestFullscreen();
        return Promise.resolve();
      });
    }

    exitFullscreen() {
      return this._enqueue(async () => {
        if (typeof safeAdapter.exitFullscreen === 'function') return safeAdapter.exitFullscreen();
        if (typeof document !== 'undefined' && document.fullscreenElement && typeof document.exitFullscreen === 'function') {
          return document.exitFullscreen();
        }
        return Promise.resolve();
      });
    }

    isFullscreen() {
      if (typeof document !== 'undefined' && document.fullscreenElement) {
        const el = safeAdapter.iframe || safeAdapter.element || safeAdapter.mediaElement;
        if (el && (document.fullscreenElement === el || document.fullscreenElement.contains?.(el))) {
          return true;
        }
      }
      return Boolean(this.state?.fullscreen);
    }

    bufferedRanges() {
      return Array.isArray(this.state?.bufferedRanges) ? this.state.bufferedRanges : [];
    }

    seekableRanges() {
      return Array.isArray(this.state?.seekableRanges) ? this.state.seekableRanges : [];
    }

    isLive() {
      return Boolean(this.state?.isLive);
    }

    status() {
      return this.state;
    }

    async getQualities() {
      if (typeof safeAdapter.getQualities === 'function') {
        return safeAdapter.getQualities();
      }
      return [];
    }

    async getSubtitles() {
      if (typeof safeAdapter.getSubtitles === 'function') {
        return safeAdapter.getSubtitles();
      }
      return [];
    }
  }

  return new FluentRemoteProxy();
}
