import { AdapterDriver } from './drivers/adapter.js';
import { MediaSessionDriver } from './drivers/mediasession.js';
import { DomDriver } from './drivers/dom.js';
import { BridgeDriver } from './drivers/bridge.js';
import { DriverCache } from './driver-cache.js';
import { FluentInstance } from './fluent/instance.js';
import { FluentGroupInstance } from './fluent/group.js';
import { showInstallModal } from './ui/install-modal.js';
import { logger, ConnectionManager, HierarchicalFSM, setGlobalLogLevel, getGlobalLogLevel, normalizeDialect, resolveCanonicalEvents, toDialectEvent } from '@sremote/shared';

export class SRemoteClient {
  constructor(options = {}) {
    this.options = {
      fallbackToDom: true,
      timeout: 2000,
      passkey: null,
      driverPriority: ['adapter', 'mediasession', 'dom', 'bridge'],
      ...options,
      eventDialect: normalizeDialect(options.eventDialect),
    };

    const initialLogLevel = typeof this.options.logLevel === 'number' ? this.options.logLevel : this.options.debug ? logger.LEVELS.DEBUG : undefined;

    this.logger = logger.create({ prefix: 'wrapper', level: initialLogLevel, defaultLevel: logger.LEVELS.ERROR });

    // If userscript already ran before client creation, sync log level immediately
    this.syncLogLevelFromUserscript();

    const driverOptions = { ...this.options, logger: this.logger };
    this.bridgeDriver = new BridgeDriver(driverOptions);
    this.domDriver = new DomDriver(driverOptions);
    this.adapterDriver = new AdapterDriver({ ...driverOptions, instanceManager: this.domDriver.instanceManager, emitter: this.domDriver });
    this.mediaSessionDriver = new MediaSessionDriver(driverOptions);

    this.fsm = options.fsm || new HierarchicalFSM();
    this.connectionManager = new ConnectionManager({ ...this.options, logger: this.logger, fsm: this.fsm });
    this.driverCache = new DriverCache({ logger: this.logger });
    this._commandQueue = []; // Auto-queue for commands waiting for ready FSM

    this.mode = 'detecting'; // 'userscript' | 'dom-direct' | 'unsupported'
    this._readyPromise = null;
    this._setupInternalEventHub();

    this.instances = {
      list: key => {
        const result = [];
        const seenIds = new Set();

        // 1. First Priority: In-page Custom Adapters
        if (this.adapterDriver) {
          const adapterList = this.adapterDriver.list() || [];
          for (const item of adapterList) {
            seenIds.add(item.instanceId);
            result.push(item);
          }
        }

        // 2. Second Priority: External Bridge (Userscript / Host) instances
        if (this.bridgeDriver.isAvailable()) {
          const userList = this.bridgeDriver.list(key || this.options.passkey) || [];
          for (const item of userList) {
            const id = typeof item === 'string' ? item : item.instanceId;
            if (id && !seenIds.has(id)) {
              seenIds.add(id);
              result.push(item);
            }
          }
        } else if (this.domDriver) {
          // 3. Fallback: Local DOM media elements
          const domList = this.domDriver.list() || [];
          for (const item of domList) {
            const id = typeof item === 'string' ? item : item.instanceId;
            if (id && !seenIds.has(id)) {
              seenIds.add(id);
              result.push(item);
            }
          }
        }

        return result;
      },
      get: (instanceId, key) => this.status(instanceId, key),
      capabilities: (instanceId, key) => this.capabilities(instanceId, key),
      getIframe: (instanceId, key) => {
        if (this.bridgeDriver.isAvailable()) {
          return this.bridgeDriver.getIframe(instanceId, key || this.options.passkey);
        }
        return null;
      },
      assign: (iframeOrSelector, customId) => this.bridgeDriver.assignId(iframeOrSelector, customId),
      setMultiMode: (mode, key) => {
        this.domDriver.setMultiMode(mode);
        if (this.bridgeDriver.isAvailable()) {
          this.bridgeDriver.setMultiMode(mode, key || this.options.passkey);
        }
      },
      isMultiMode: key => {
        if (this.bridgeDriver.isAvailable()) {
          return this.bridgeDriver.isMultiMode(key || this.options.passkey);
        }
        return this.domDriver.isMultiMode();
      },
      setExclusive: (mode, key) => {
        this.domDriver.setExclusive(mode);
        if (this.bridgeDriver.isAvailable()) {
          this.bridgeDriver.setExclusive(mode, key || this.options.passkey);
        }
      },
      query: key => {
        if (this.bridgeDriver.isAvailable()) {
          return this.bridgeDriver.query(key || this.options.passkey);
        }
        return [];
      },
      note: (dict, key) => {
        if (this.bridgeDriver.isAvailable()) {
          this.bridgeDriver.note(dict, key || this.options.passkey);
        }
      },
      remove: (instanceId, key) => {
        this.driverCache.invalidate(instanceId);
        if (this.adapterDriver) {
          this.adapterDriver.unregister(instanceId);
        }
        if (this.domDriver) {
          this.domDriver.instanceManager?.removeInstance?.(instanceId, 'eager_destroy');
        }
        if (this.bridgeDriver.isAvailable()) {
          return this.bridgeDriver.remove(instanceId, key || this.options.passkey);
        }
        return true;
      },
    };

    this.adapters = {
      register: (adapter, instanceId, options) => {
        const registeredId = this.adapterDriver.register(adapter, instanceId, options);
        this.syncGlobalAdapters();
        if (this.mode === 'detecting' || !this.bridgeDriver.isAvailable()) {
          this.mode = 'dom-direct';
        }
        if (this.connectionManager) {
          this.connectionManager.notifyAdapterAvailable('Local adapter registered');
        }
        this._flushCommandQueue();
        return registeredId;
      },
      unregister: instanceId => {
        this.logger.log(`Unregistering adapter for instance: ${instanceId}`);
        this.driverCache.invalidate(instanceId);
        const result = this.adapterDriver.unregister(instanceId);
        return result;
      },
      get: instanceId => this.adapterDriver.get(instanceId),
      has: instanceId => this.adapterDriver.has(instanceId),
      list: () => this.adapterDriver.list(),
      get map() {
        return this.adapterDriver.adaptersMap;
      },
    };

    // Attach/override window.sremote.adapters to guarantee Single Source of Truth
    this.syncGlobalAdapters();

    this.rpc = {
      call: (action, params, instanceId, key) => {
        if (instanceId) {
          this.logger.warn('[sremote] Trailing instanceId argument on root rpc.call() is deprecated. Use sremote(target).rpc(action, params) instead.');
        }
        return this.bridgeDriver.call(action, params, instanceId, key);
      },
      postMessage: (msg, origin, instanceId, from, key) => this.bridgeDriver.postWindowMessage(msg, origin, instanceId, from, key),
      onMessage: (handler, key) => this.on('iframe:message', handler, key),
    };

    this.css = {
      set: (css, instanceId, key) => this.bridgeDriver.call('setIframeCSS', { css }, instanceId, key),
      get: (instanceId, key) => this.bridgeDriver.call('getIframeCSS', {}, instanceId, key),
      remove: (instanceId, key) => this.bridgeDriver.call('removeIframeCSS', {}, instanceId, key),
    };

    this.debug = {
      scan: () => this.bridgeDriver.getApi()?.debug?.scan?.() ?? [],
      getMediaElement: instanceId => this.bridgeDriver.getApi()?.debug?.getMediaElement?.(instanceId) ?? null,
      inspect: instanceId => this.bridgeDriver.getApi()?.debug?.inspect?.(instanceId) ?? null,
      getState: instanceId => this.bridgeDriver.getApi()?.debug?.getState?.(instanceId) ?? null,
      capabilities: instanceId => this.bridgeDriver.getApi()?.debug?.capabilities?.(instanceId) ?? null,
      getCapabilities: instanceId => this.bridgeDriver.getApi()?.debug?.getCapabilities?.(instanceId) ?? null,
      dump: instanceId => this.bridgeDriver.getApi()?.debug?.dump?.(instanceId) ?? null,
      setSource: (src, instanceId) => this.bridgeDriver.getApi()?.debug?.setSource?.(src, instanceId),
      logLevel: newLevel => {
        if (newLevel !== undefined) {
          setGlobalLogLevel(newLevel);
          if (this.bridgeDriver?.isAvailable()) {
            this.bridgeDriver.getApi()?.debug?.logLevel?.(newLevel);
          }
        }
        return getGlobalLogLevel() ?? this.logger.level;
      },
    };
  }

  get logLevel() {
    return getGlobalLogLevel() ?? this.logger.level;
  }

  set logLevel(newLevel) {
    this.debug.logLevel(newLevel);
  }

  syncGlobalAdapters() {
    try {
      if (typeof window !== 'undefined') {
        if (window.sremote && typeof window.sremote === 'object') {
          try {
            window.sremote.adapters = this.adapters;
          } catch {
            try {
              Object.defineProperty(window.sremote, 'adapters', { value: this.adapters, writable: true, configurable: true });
            } catch {}
          }
        }
        if (typeof globalThis !== 'undefined') {
          globalThis[Symbol.for('__sremote_client__')] = this;
        }
      }
    } catch {}
  }

  isUserscriptAvailable() {
    return this.bridgeDriver.isAvailable();
  }

  syncLogLevelFromUserscript() {
    if (this.bridgeDriver?.isAvailable()) {
      const api = this.bridgeDriver.getApi();
      if (api && typeof api.logLevel === 'number' && api.logLevel >= 0) {
        this.logger.setLevel(api.logLevel);
      }
    }
  }

  syncLogLevel() {
    return this.syncLogLevelFromUserscript();
  }

  async ready() {
    if (this._readyPromise) return this._readyPromise;

    this._readyPromise = (async () => {
      // If local custom adapters are already registered, local adapter driver is immediately ready
      if (this.adapterDriver && this.adapterDriver.isAvailable() && this.mode === 'detecting') {
        this.mode = 'dom-direct';
      }

      await this.connectionManager.connect({ checkUserscriptAvailable: () => this.bridgeDriver.isAvailable(), checkAdapterAvailable: () => this.adapterDriver?.isAvailable() });

      if (this.bridgeDriver.isAvailable()) {
        this.mode = 'userscript';
        this.syncLogLevelFromUserscript();
        this.syncGlobalAdapters();
        this.syncListenersToUserscript();
        try {
          const api = this.bridgeDriver.getApi();
          if (api && typeof api.hello === 'function') {
            api.hello({ trackParent: true }, this.options.passkey);
          }
        } catch {}
      } else if (this.options.fallbackToDom || this.adapterDriver?.isAvailable()) {
        this.mode = 'dom-direct';
      } else {
        this.mode = 'unsupported';
      }

      // Flush any queued commands waiting for readiness
      this._flushCommandQueue();
      return this;
    })();

    return this._readyPromise;
  }

  _flushCommandQueue() {
    if (this._commandQueue.length === 0) return;
    const pending = [...this._commandQueue];
    this._commandQueue = [];
    for (const item of pending) {
      try {
        item.run();
      } catch (err) {
        item.reject(err);
      }
    }
  }

  /**
   * Resolves appropriate driver for a specific target following the driverPriority pipeline.
   * Priority list defaults to: ['adapter', 'mediasession', 'dom', 'bridge']
   * @param {string|Object|null} targetOrId
   * @returns {{ driver: Object, name: string }|null}
   */
  getDriverForTarget(targetOrId = null) {
    const priority = Array.isArray(this.options.driverPriority) ? this.options.driverPriority : ['adapter', 'mediasession', 'dom', 'bridge'];

    for (const key of priority) {
      const norm = String(key || '').toLowerCase();

      // 1. Adapter Driver
      if (norm === 'adapter' && this.adapterDriver) {
        if (typeof targetOrId === 'string' && this.adapterDriver.has(targetOrId)) {
          return { driver: this.adapterDriver, name: 'AdapterDriver' };
        }
        if (!targetOrId && this.adapterDriver.isAvailable()) {
          const isSingle = this.domDriver ? !this.domDriver.isMultiMode() : true;
          if (isSingle) {
            return { driver: this.adapterDriver, name: 'AdapterDriver' };
          }
        }
      }

      // 2. MediaSession Driver
      if (norm === 'mediasession' && this.mediaSessionDriver) {
        if (targetOrId === 'mediasession' || (!targetOrId && this.mediaSessionDriver.isEligible())) {
          return { driver: this.mediaSessionDriver, name: 'MediaSessionDriver' };
        }
      }

      // 3. Dom Driver (Genuine DOM elements)
      if (norm === 'dom' && this.domDriver) {
        if (typeof targetOrId === 'object' && targetOrId instanceof (typeof Element !== 'undefined' ? Element : Object)) {
          return { driver: this.domDriver, name: 'DomDriver' };
        }
        if (typeof targetOrId === 'string' && (targetOrId.startsWith('#') || targetOrId.startsWith('.'))) {
          return { driver: this.domDriver, name: 'DomDriver' };
        }
        // If mode is dom-direct or fallback enabled and target is not an external iframe ID
        if (!targetOrId && (this.mode === 'dom-direct' || this.options.fallbackToDom)) {
          if (this.domDriver.resolveMediaElement(null)) {
            return { driver: this.domDriver, name: 'DomDriver' };
          }
        }
      }

      // 4. Bridge / Userscript Driver
      if ((norm === 'bridge' || norm === 'userscript') && this.bridgeDriver) {
        if (this.mode === 'userscript' || this.bridgeDriver.isAvailable()) {
          return { driver: this.bridgeDriver, name: 'BridgeDriver' };
        }
      }
    }

    // Default fallback
    if (this.bridgeDriver.isAvailable()) {
      return { driver: this.bridgeDriver, name: 'BridgeDriver' };
    }
    if (this.options.fallbackToDom && this.domDriver) {
      return { driver: this.domDriver, name: 'DomDriver' };
    }
    return null;
  }

  get activeDriver() {
    const resolved = this.getDriverForTarget(null);
    return resolved ? resolved.driver : null;
  }

  /**
   * Unified Execution Pipeline
   * @param {string} actionName
   * @param {*} payload
   * @param {Object} context
   * @returns {Promise<any>}
   */
  async execute(actionName, payload, context = {}) {
    const targetOrId = context?.targetId ?? null;

    // Caller Diagnostics: Full Interactive Call-Stack Tree in DevTools
    try {
      if (typeof console !== 'undefined') {
        const titleStyle = 'color: #0284c7; font-weight: bold;';
        const actStyle = 'color: #10b981; font-weight: bold; font-size: 1.1em;';
        const targetStyle = 'color: #d97706; font-weight: bold;';

        if (typeof console.groupCollapsed === 'function') {
          console.groupCollapsed(
            `%c[SRemote:SDK:cmd] %c${actionName}%c on %c[${targetOrId ?? 'auto'}]%c 🔍 (Expand for full Call-Stack Tree)`,
            titleStyle,
            actStyle,
            titleStyle,
            targetStyle,
            'color: #64748b; font-style: italic;',
          );
          console.log('Action:', actionName);
          console.log('Target:', targetOrId ?? 'auto');
          console.log('Payload:', payload);
          console.log('Context:', context);
          console.log('Timestamp:', new Date().toISOString());
          if (typeof console.trace === 'function') {
            console.trace('Full Call-Stack Tree:');
          }
          console.groupEnd();
        } else if (typeof console.trace === 'function') {
          console.trace(`[SRemote:SDK:cmd] ${actionName} on [${targetOrId ?? 'auto'}]`, { payload, context });
        }
      }
    } catch {}

    // 1. Check FSM: if transport is not yet connected, auto-queue the command
    if (!this.connectionManager.isConnected) {
      this.logger.debug(`[Auto-Queue] Enqueuing '${actionName}' while connecting...`);
      return new Promise((resolve, reject) => {
        const queueTimeout = this.options.queueTimeout || Math.max(10000, (this.options.timeout || 2000) * 2);
        const timeoutTimer = setTimeout(() => {
          const idx = this._commandQueue.findIndex(q => q.timer === timeoutTimer);
          if (idx !== -1) {
            this._commandQueue.splice(idx, 1);
            reject(new Error(`[SRemote:SDK] Command '${actionName}' timed out waiting for connection.`));
          }
        }, queueTimeout);

        this._commandQueue.push({
          timer: timeoutTimer,
          run: () => {
            clearTimeout(timeoutTimer);
            this.execute(actionName, payload, context).then(resolve, reject);
          },
          reject,
        });

        // Trigger connection if not already in flight
        this.ready().catch(reject);
      });
    }

    // 2. Fast-Path: JIT Driver Cache Lookup (0ms)
    let driver = this.driverCache.getDriverForAction(targetOrId, actionName);

    if (!driver) {
      // 3. Cache Miss: Resolve through priority pipeline
      const resolved = this.getDriverForTarget(targetOrId);
      if (!resolved?.driver) {
        this.logger.error(`No active driver available to execute ${actionName}()`);
        throw new Error(`[SRemote:SDK] No active driver available to execute ${actionName}()`);
      }

      driver = resolved.driver;

      // Detect platform tag for cache entry
      let platform = 'generic';
      if (resolved.name === 'BridgeDriver') platform = 'userscript-bridge';
      else if (resolved.name === 'AdapterDriver') platform = 'custom-adapter';
      else if (resolved.name === 'MediaSessionDriver') platform = 'mediasession';
      else if (resolved.name === 'DomDriver') platform = 'html5-dom';

      // Save to JIT Cache
      this.driverCache.setDriverForAction(targetOrId, actionName, driver, { platform, element: typeof targetOrId === 'object' ? targetOrId : null });
    }

    const targetLabel = targetOrId ? ` (target: ${typeof targetOrId === 'string' ? targetOrId : 'custom'})` : '';
    this.logger.scope('action').log(`(SDK) Dispatching -> ${actionName}${targetLabel}`, { payload, context });

    const execResult = await driver.execute(actionName, payload, {
      targetId: targetOrId,
      passkey: context?.passkey || this.options.passkey,
      source: 'sdk-client',
      timestamp: Date.now(),
      ...context,
    });

    // Fallback: If AdapterDriver executed but action wasn't supported (returned false/null)
    // and external BridgeDriver is available, fallback to bridge
    if (execResult === false && driver === this.adapterDriver && this.bridgeDriver?.isAvailable()) {
      this.logger.scope('action').log(`(SDK) Adapter did not handle '${actionName}', falling back to BridgeDriver...`);
      return this.bridgeDriver.execute(actionName, payload, {
        targetId: targetOrId,
        passkey: context?.passkey || this.options.passkey,
        source: 'sdk-fallback',
        timestamp: Date.now(),
        ...context,
      });
    }

    return execResult;
  }

  /**
   * Returns a scoped FluentInstance targeting a specific element or player
   * @param {string|HTMLElement|null} [target=null]
   * @param {Object} [options={}]
   * @param {string|null} [options.key=null]
   * @returns {FluentInstance}
   */
  select(target = null, options = {}) {
    return new FluentInstance(this, target, options);
  }

  /**
   * Alias for select()
   * @param {string|HTMLElement|null} [target=null]
   * @param {Object} [options={}]
   * @returns {FluentInstance}
   */
  instance(target = null, options = {}) {
    return this.select(target, options);
  }

  /**
   * Returns a scoped FluentGroupInstance targeting multiple elements or broadcasting across all instances
   * @param {string|Array<string|HTMLElement>|null} [selector=null]
   * @param {Object} [options={}]
   * @returns {FluentGroupInstance}
   */
  all(selector = null, options = {}) {
    return new FluentGroupInstance(this, selector, options);
  }

  // --- Pure Root Playback Controls (Targets default/active instance) ---
  async play() {
    return this.execute('play');
  }

  async pause() {
    return this.execute('pause');
  }

  async toggle() {
    return this.execute('toggle');
  }

  async stop() {
    return this.execute('stop');
  }

  async seek(offset) {
    return this.execute('seek', offset);
  }

  async seekTo(time) {
    return this.execute('seekTo', time);
  }

  async volume(vol) {
    return this.execute('volume', vol);
  }

  async mute(muted = true) {
    return this.execute('mute', muted);
  }

  async speed(rate) {
    return this.execute('speed', rate);
  }

  async pip(enable = true) {
    return this.execute('pip', enable);
  }

  /**
   * Resolves a host DOM element (iframe or media container) on the parent page for fullscreen orchestration.
   * @private
   */
  _resolveHostFullscreenElement(targetOrId = null) {
    if (typeof document === 'undefined') return null;
    if (targetOrId && typeof targetOrId === 'object' && targetOrId.nodeType === 1) {
      return targetOrId;
    }
    if (typeof targetOrId === 'string') {
      const iframe = this.instances?.getIframe?.(targetOrId);
      if (iframe) return iframe;
      const ad = this.adapterDriver?.get?.(targetOrId);
      if (ad?.iframe || ad?.element) return ad.iframe || ad.element;
      try {
        const byId = typeof document.getElementById === 'function' ? document.getElementById(targetOrId) : null;
        if (byId) return byId;
        const byAttr = document.querySelector(`[data-sremote-id="${targetOrId}"]`);
        if (byAttr) return byAttr;
        const el = document.querySelector(targetOrId);
        if (el) return el;
      } catch {}
    }
    const defaultIframe = this.instances?.getIframe?.();
    if (defaultIframe) return defaultIframe;
    const defaultAd = this.adapterDriver?.get?.();
    return defaultAd?.iframe || defaultAd?.element || null;
  }

  /**
   * Ensures an iframe element has `allow="fullscreen"` and `allowfullscreen` attributes.
   * @private
   */
  _ensureIframeFullscreenAllow(el) {
    if (!el || el.tagName !== 'IFRAME') return;
    try {
      if (!el.hasAttribute('allowfullscreen')) {
        el.setAttribute('allowfullscreen', '');
      }
      const curAllow = el.getAttribute('allow') || '';
      const tokens = curAllow
        .split(';')
        .map(s => s.trim())
        .filter(Boolean);
      if (!tokens.some(t => t === 'fullscreen' || t.startsWith('fullscreen '))) {
        tokens.push('fullscreen');
        el.setAttribute('allow', tokens.join('; '));
      }
    } catch {}
  }

  async fullscreen(enable = true, targetOrId = null) {
    const shouldEnter = typeof enable === 'boolean' ? enable : !this.isFullscreen(targetOrId);
    return shouldEnter ? this.requestFullscreen(targetOrId) : this.exitFullscreen(targetOrId);
  }

  async requestFullscreen(targetOrId = null) {
    const hostEl = this._resolveHostFullscreenElement(targetOrId);
    if (hostEl) {
      this._ensureIframeFullscreenAllow(hostEl);
      if (hostEl.tagName === 'IFRAME' || typeof hostEl.requestFullscreen === 'function' || typeof hostEl.webkitRequestFullscreen === 'function') {
        try {
          if (typeof document !== 'undefined' && document.fullscreenElement === hostEl) {
            return true;
          }
          if (typeof hostEl.requestFullscreen === 'function') {
            await hostEl.requestFullscreen();
            return true;
          }
          if (typeof hostEl.webkitRequestFullscreen === 'function') {
            await hostEl.webkitRequestFullscreen();
            return true;
          }
        } catch (err) {
          this.logger?.debug?.('Parent requestFullscreen failed, falling back to driver:', err);
        }
      }
    }
    return this.execute('enterfullscreen', true, { targetId: targetOrId });
  }

  async exitFullscreen(targetOrId = null) {
    let exitedParent = false;
    if (typeof document !== 'undefined') {
      try {
        if (document.fullscreenElement && typeof document.exitFullscreen === 'function') {
          await document.exitFullscreen();
          exitedParent = true;
        } else if (document.webkitFullscreenElement && typeof document.webkitExitFullscreen === 'function') {
          await document.webkitExitFullscreen();
          exitedParent = true;
        }
      } catch {}
    }
    try {
      const driverRes = await this.execute('exitfullscreen', false, { targetId: targetOrId });
      return exitedParent || driverRes;
    } catch {
      return exitedParent;
    }
  }

  isFullscreen(targetOrId = null) {
    if (typeof document !== 'undefined' && (document.fullscreenElement || document.webkitFullscreenElement)) {
      const fsEl = document.fullscreenElement || document.webkitFullscreenElement;
      const hostEl = this._resolveHostFullscreenElement(targetOrId);
      if (hostEl && (fsEl === hostEl || fsEl.contains?.(hostEl) || hostEl.contains?.(fsEl))) {
        return true;
      }
      if (!targetOrId) return true;
    }
    return Boolean(this.status(typeof targetOrId === 'string' ? targetOrId : undefined)?.fullscreen);
  }

  bufferedRanges(targetOrId = null) {
    const st = this.status(typeof targetOrId === 'string' ? targetOrId : undefined);
    return Array.isArray(st?.bufferedRanges) ? st.bufferedRanges : [];
  }

  seekableRanges(targetOrId = null) {
    const st = this.status(typeof targetOrId === 'string' ? targetOrId : undefined);
    return Array.isArray(st?.seekableRanges) ? st.seekableRanges : [];
  }

  isLive(targetOrId = null) {
    const st = this.status(typeof targetOrId === 'string' ? targetOrId : undefined);
    return Boolean(st?.isLive);
  }

  async seekToLive(targetOrId = null, key = null) {
    return this.execute('seekToLive', undefined, { targetId: targetOrId, passkey: key });
  }

  getEventDialect() {
    return this.options.eventDialect;
  }

  setEventDialect(dialect) {
    this.options.eventDialect = normalizeDialect(dialect);
    return this.options.eventDialect;
  }

  async load(source) {
    return this.execute('load', source);
  }

  async quality(level) {
    return this.execute('quality', level);
  }

  async getQualities() {
    return this.execute('getQualities');
  }

  async subtitle(track) {
    return this.execute('subtitle', track);
  }

  async getSubtitles() {
    return this.execute('getSubtitles');
  }

  async shuffle(enable = true) {
    return this.execute('shuffle', enable);
  }

  async repeat(mode = true) {
    return this.execute('repeat', mode);
  }

  async next() {
    return this.execute('next');
  }

  async previous() {
    return this.execute('previous');
  }

  status(instanceId, key) {
    // 1. Check local adapters first
    if (this.adapterDriver?.adaptersMap) {
      if (instanceId && this.adapterDriver.adaptersMap.has(instanceId)) {
        return this.adapterDriver.getState(instanceId);
      }
      if (!instanceId && this.adapterDriver.adaptersMap.size > 0) {
        return this.adapterDriver.getState();
      }
    }

    // 2. Query bridgeDriver
    if (this.bridgeDriver.isAvailable()) {
      if (instanceId) {
        this.logger.warn('[sremote] Trailing instanceId argument on root status() is deprecated. Use sremote(target).status() instead.');
      }
      return this.bridgeDriver.status(instanceId, key);
    }
    if (this.domDriver) {
      return this.domDriver.status(instanceId);
    }
    return null;
  }

  capabilities(targetOrId, key) {
    // 1. Check local adapters first
    if (this.adapterDriver?.adaptersMap) {
      if (typeof targetOrId === 'string' && this.adapterDriver.adaptersMap.has(targetOrId)) {
        return this.adapterDriver.getCapabilities(targetOrId);
      }
      if (!targetOrId && this.adapterDriver.adaptersMap.size > 0) {
        return this.adapterDriver.getCapabilities();
      }
    }

    // 2. Query bridgeDriver
    if (this.bridgeDriver.isAvailable()) {
      if (targetOrId) {
        this.logger.warn('[sremote] Trailing argument on root capabilities() is deprecated. Use sremote(target).capabilities() instead.');
      }
      return this.bridgeDriver.capabilities(targetOrId, key);
    }
    if (this.domDriver) {
      return this.domDriver.capabilities(targetOrId);
    }
    return null;
  }

  // --- Global Lifecycle & Events ---
  async hello(options, key) {
    await this.ready();
    if (this.bridgeDriver.isAvailable()) {
      const api = this.bridgeDriver.getApi();
      if (api && typeof api.hello === 'function') {
        return api.hello(options, key || this.options.passkey);
      }
    }
    return false;
  }

  lock(key) {
    if (this.bridgeDriver.isAvailable()) {
      return this.bridgeDriver.lock(key || this.options.passkey);
    }
    return false;
  }

  bindMetadata(meta, instanceId, key) {
    return this.bridgeDriver.bindMetadata(meta, instanceId, key);
  }

  _setupInternalEventHub() {
    this._eventListeners = new Map(); // canonicalEvent -> Set of { handler, key, registeredEvent }

    // Central dispatching function
    this._dispatchClientEvent = (event, payload) => {
      const canonicalEv = String(event || '').toLowerCase();
      const dialectEv = toDialectEvent(canonicalEv, this.options.eventDialect);

      const listeners = this._eventListeners.get(canonicalEv);
      if (listeners) {
        for (const entry of Array.from(listeners)) {
          try {
            const emittedPayload =
              typeof payload === 'object' && payload !== null
                ? { ...payload, event: entry.registeredEvent || dialectEv, canonicalEvent: canonicalEv }
                : payload;
            entry.handler(emittedPayload);
          } catch (err) {
            this.logger.warn(`Error in '${canonicalEv}' event handler:`, err);
          }
        }
      }

      const wildcardListeners = this._eventListeners.get('*');
      if (wildcardListeners) {
        const starPayload =
          typeof payload === 'object' && payload !== null
            ? { ...payload, event: dialectEv, canonicalEvent: canonicalEv }
            : { event: dialectEv, canonicalEvent: canonicalEv, value: payload };
        for (const entry of Array.from(wildcardListeners)) {
          try {
            entry.handler(starPayload);
          } catch (err) {
            this.logger.warn(`Error in '*' wildcard event handler:`, err);
          }
        }
      }
    };

    // Always connect DOM driver to internal hub
    if (this.domDriver && typeof this.domDriver.on === 'function') {
      this._unbindDomDriver = this.domDriver.on('*', payload => {
        const ev = payload?.event;
        if (ev) {
          this._dispatchClientEvent(ev, payload);
        }
      });
    }
  }

  syncListenersToUserscript() {
    if (this.bridgeDriver.isAvailable() && !this._unbindUserscriptDriver) {
      try {
        this._unbindUserscriptDriver = this.bridgeDriver.on(
          '*',
          payload => {
            const ev = payload?.event;
            if (ev) {
              this._dispatchClientEvent(ev, payload);
            }
          },
          this.options.passkey,
        );
      } catch (err) {
        this.logger.warn('Failed to bind userscript event stream:', err);
      }
    }
  }

  syncListeners() {
    return this.syncListenersToUserscript();
  }

  emit(event, payload) {
    this.logger.debug(`emit event '${event}':`, payload);
    if (this.bridgeDriver.isAvailable()) {
      const api = this.bridgeDriver.getApi();
      if (api && typeof api.emit === 'function') {
        return api.emit(event, payload);
      }
    }
    if (this.domDriver && typeof this.domDriver.emit === 'function') {
      return this.domDriver.emit(event, payload);
    }
  }

  on(event, handler, key) {
    if (typeof handler !== 'function') return () => {};
    this.logger.debug(`Listening to event: ${event}`);
    const registeredEvent = String(event || '').toLowerCase().trim();
    const canonicalEvents = resolveCanonicalEvents(registeredEvent, this.options.eventDialect);

    const entry = { handler, key: key || this.options.passkey, registeredEvent };
    for (const canonicalEv of canonicalEvents) {
      if (!this._eventListeners.has(canonicalEv)) {
        this._eventListeners.set(canonicalEv, new Set());
      }
      this._eventListeners.get(canonicalEv).add(entry);
    }

    // If userscript is active and not yet connected to hub, sync it
    if (this.bridgeDriver.isAvailable()) {
      if (!this._unbindUserscriptDriver) {
        this.syncListenersToUserscript();
      }
      try {
        const api = this.bridgeDriver.getApi();
        if (api && typeof api.hello === 'function') {
          api.hello({ trackParent: true }, key || this.options.passkey);
        }
      } catch {}
    }

    // Sticky replay check from active drivers (only when Userscript bridge is not active,
    // since the Userscript host already performs sticky replay natively)
    try {
      if ((registeredEvent === 'state' || registeredEvent === 'accept' || registeredEvent === '*') && !this.bridgeDriver.isAvailable()) {
        const curStatus = this.status();
        if (curStatus) {
          const replayPayload = {
            event: registeredEvent === '*' ? 'state' : registeredEvent,
            state: curStatus,
            source: 'cache-replay',
            instanceId: this.domDriver?.lastActiveInstanceId || 'dom-media',
          };
          setTimeout(() => {
            try {
              handler(replayPayload);
            } catch {}
          }, 0);
        }
      }
    } catch {}

    return () => this.off(event, handler);
  }

  off(event, handler) {
    this.logger.debug(`Unlistening event: ${event}`);
    const registeredEvent = String(event || '').toLowerCase().trim();
    const canonicalEvents = resolveCanonicalEvents(registeredEvent, this.options.eventDialect);

    for (const canonicalEv of canonicalEvents) {
      const set = this._eventListeners.get(canonicalEv);
      if (set) {
        if (handler) {
          for (const entry of Array.from(set)) {
            if (entry.handler === handler) {
              set.delete(entry);
            }
          }
        } else {
          set.clear();
        }
      }
    }

    // Also scan across buckets in case setEventDialect() changed between on() and off()
    for (const set of this._eventListeners.values()) {
      for (const entry of Array.from(set)) {
        if (entry.registeredEvent === registeredEvent && (!handler || entry.handler === handler)) {
          set.delete(entry);
        }
      }
    }
  }

  destroy() {
    this.logger.debug('Destroying SRemoteClient instance...');
    if (typeof this._unbindDomDriver === 'function') {
      try {
        this._unbindDomDriver();
      } catch {}
      this._unbindDomDriver = null;
    }
    if (typeof this._unbindUserscriptDriver === 'function') {
      try {
        this._unbindUserscriptDriver();
      } catch {}
      this._unbindUserscriptDriver = null;
    }
    this._eventListeners?.clear();

    if (this.domDriver && typeof this.domDriver.destroy === 'function') {
      try {
        this.domDriver.destroy();
      } catch {}
    }
    this._readyPromise = null;
  }

  showInstallModal(options) {
    return showInstallModal(options);
  }
}

export function createSRemote(options) {
  return new SRemoteClient(options);
}

// Default singleton client instance
export const clientSingleton = new SRemoteClient();

/**
 * Callable SRemote entrypoint and singleton client.
 * Allows scoped fluent selection: `sremote('#player').play().seek(10)`
 * As well as global calls: `sremote.play()`, `sremote.adapters`, `sremote.debug`
 */
function sremoteCallable(target = null, options = {}) {
  return clientSingleton.select(target, options);
}

export const sremote = new Proxy(sremoteCallable, {
  get(targetFn, prop, _receiver) {
    if (prop in targetFn) return targetFn[prop];
    const val = clientSingleton[prop];
    if (typeof val === 'function') {
      return val.bind(clientSingleton);
    }
    return val;
  },
  set(targetFn, prop, value) {
    clientSingleton[prop] = value;
    return true;
  },
  has(targetFn, prop) {
    return prop in targetFn || prop in clientSingleton;
  },
});

// Expose singleton on global symbol for 100% resilient cross-bundle resolution
if (typeof globalThis !== 'undefined') {
  try {
    globalThis[Symbol.for('__sremote_client__')] = clientSingleton;
  } catch {}
}

if (typeof window !== 'undefined') {
  try {
    clientSingleton[Symbol.for('__sremote_source__')] = 'wrapper';

    // Define window.sremote if not existing
    if (!window.sremote) {
      window.sremote = sremote;
    }
  } catch {}
}

export default sremote;
