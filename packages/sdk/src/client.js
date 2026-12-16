import {
  actions,
  ConnectionManager,
  createCanonicalEventBus,
  dom,
  ERROR_CODE,
  fail,
  getGlobalLogLevel,
  HierarchicalFSM,
  logger as sharedLogger,
  normalizeDialect,
  normalizeIngressEvent,
  ok,
  setGlobalLogLevel,
} from '@sremote/shared';
import { DriverCache } from './driver-cache.js';
import { AdapterDriver } from './drivers/adapter.js';
import { BridgeDriver } from './drivers/bridge.js';
import { DomDriver } from './drivers/dom.js';
import { MediaSessionDriver } from './drivers/mediasession.js';
import { FluentGroupInstance } from './fluent/group.js';
import { FluentInstance } from './fluent/instance.js';
import { showInstallModal } from './ui/install-modal.js';

const SREMOTE_INTERNALS = Symbol.for('__sremote_internals__');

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

    const initialLogLevel = typeof this.options.logLevel === 'number' ? this.options.logLevel : this.options.debug ? sharedLogger.LEVELS.DEBUG : undefined;
    const clientLogger = sharedLogger.create({ prefix: 'wrapper', level: initialLogLevel, defaultLevel: sharedLogger.LEVELS.ERROR });

    const driverOptions = { ...this.options, logger: clientLogger };
    const bridgeDriver = new BridgeDriver(driverOptions);
    const domDriver = new DomDriver(driverOptions);
    const adapterDriver = new AdapterDriver({ ...driverOptions, instanceManager: domDriver.instanceManager, emitter: domDriver });
    const mediaSessionDriver = new MediaSessionDriver(driverOptions);
    const fsm = options.fsm || new HierarchicalFSM();
    const connectionManager = new ConnectionManager({ ...this.options, logger: clientLogger, fsm });
    const driverCache = new DriverCache({ logger: clientLogger });

    this.mode = 'detecting'; // 'userscript' | 'dom-direct' | 'unsupported'

    const internals = {
      logger: clientLogger,
      bridgeDriver,
      domDriver,
      adapterDriver,
      mediaSessionDriver,
      fsm,
      connectionManager,
      driverCache,
      commandQueue: [],
      readyPromise: null,
      eventBus: null,
      dispatchClientEvent: null,
      unbindDomDriver: null,
      unbindUserscriptDriver: null,
      execute: (actionName, payload, context) => this.#execute(actionName, payload, context),
      resolveStatus: (instanceId, key) => this.#resolveStatus(instanceId, key),
      resolveCapabilities: (targetOrId, key) => this.#resolveCapabilities(targetOrId, key),
      fullscreen: (enable, targetOrId, key) => this.#fullscreen(enable, targetOrId, key),
      requestFullscreen: (targetOrId, key) => this.#requestFullscreen(targetOrId, key),
      exitFullscreen: (targetOrId, key) => this.#exitFullscreen(targetOrId, key),
      isFullscreen: (targetOrId, key) => this.#isFullscreen(targetOrId, key),
      tag: (target, tagName, key) => {
        if (bridgeDriver.isAvailable()) {
          return bridgeDriver.tag(target, tagName, key || this.options.passkey);
        }
        return domDriver.tag(target, tagName);
      },
      untag: (tagName, target = null, key = null) => {
        if (bridgeDriver.isAvailable()) {
          return bridgeDriver.untag(tagName, target, key || this.options.passkey);
        }
        return domDriver.untag(tagName, target);
      },
      getIframe: (target, key) => {
        if (bridgeDriver.isAvailable()) {
          return bridgeDriver.getIframe(target, key || this.options.passkey);
        }
        return null;
      },
    };

    Object.defineProperty(this, SREMOTE_INTERNALS, {
      value: internals,
      enumerable: false,
      configurable: false,
      writable: false,
    });

    // If userscript already ran before client creation, sync log level immediately
    this.#syncLogLevelFromUserscript();
    this.#setupInternalEventHub();

    this.instances = {
      list: () => {
        const result = [];
        const seenIds = new Set();

        if (adapterDriver) {
          const adapterList = adapterDriver.list() || [];
          for (const item of adapterList) {
            seenIds.add(item.instanceId);
            result.push(item);
          }
        }

        if (bridgeDriver.isAvailable()) {
          const userList = bridgeDriver.list(this.options.passkey) || [];
          for (const item of userList) {
            const id = typeof item === 'string' ? item : item.instanceId;
            if (id && !seenIds.has(id)) {
              seenIds.add(id);
              result.push(item);
            }
          }
        } else if (domDriver) {
          const domList = domDriver.list() || [];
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
      getByTag: tagName => {
        if (bridgeDriver.isAvailable()) {
          return bridgeDriver.getByTag(tagName, this.options.passkey);
        }
        return domDriver.getByTag(tagName);
      },
      query: () => {
        if (bridgeDriver.isAvailable()) {
          return bridgeDriver.query(this.options.passkey);
        }
        return [];
      },
      note: dict => {
        if (bridgeDriver.isAvailable()) {
          bridgeDriver.note(dict, this.options.passkey);
        }
      },
    };

    this.adapters = {
      register: (adapter, instanceId, adapterOptions) => {
        const registeredId = adapterDriver.register(adapter, instanceId, adapterOptions);
        this.#syncGlobalAdapters();
        if (this.mode === 'detecting' || !bridgeDriver.isAvailable()) {
          this.mode = 'dom-direct';
        }
        connectionManager.notifyAdapterAvailable('Local adapter registered');
        this.#flushCommandQueue();
        return registeredId;
      },
      unregister: instanceId => {
        clientLogger.log(`Unregistering adapter for instance: ${instanceId}`);
        driverCache.invalidate(instanceId);
        return adapterDriver.unregister(instanceId);
      },
      get: instanceId => adapterDriver.get(instanceId),
      has: instanceId => adapterDriver.has(instanceId),
      list: () => adapterDriver.list(),
      get map() {
        return adapterDriver.adaptersMap;
      },
    };

    this.#syncGlobalAdapters();

    this.rpc = {
      postMessage: (msg, origin, from) => bridgeDriver.postWindowMessage(msg, origin, null, from, this.options.passkey),
      onMessage: handler => this.on('iframe:message', handler),
    };
  }

  get logLevel() {
    return getGlobalLogLevel() ?? this[SREMOTE_INTERNALS].logger.level;
  }

  set logLevel(newLevel) {
    if (newLevel !== undefined) {
      setGlobalLogLevel(newLevel);
    }
  }

  #syncGlobalAdapters() {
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
    return this[SREMOTE_INTERNALS].bridgeDriver.isAvailable();
  }

  #syncLogLevelFromUserscript() {
    const { bridgeDriver, logger } = this[SREMOTE_INTERNALS];
    if (bridgeDriver?.isAvailable()) {
      const api = bridgeDriver.getApi();
      if (api && typeof api.logLevel === 'number' && api.logLevel >= 0) {
        logger.setLevel(api.logLevel);
      }
    }
  }

  async ready() {
    const internals = this[SREMOTE_INTERNALS];
    if (internals.readyPromise) return internals.readyPromise;

    internals.readyPromise = (async () => {
      const { adapterDriver, bridgeDriver, connectionManager } = internals;
      if (adapterDriver?.isAvailable() && this.mode === 'detecting') {
        this.mode = 'dom-direct';
      }

      await connectionManager.connect({
        checkUserscriptAvailable: () => bridgeDriver.isAvailable(),
        checkAdapterAvailable: () => adapterDriver?.isAvailable(),
      });

      if (bridgeDriver.isAvailable()) {
        this.mode = 'userscript';
        this.#syncLogLevelFromUserscript();
        this.#syncGlobalAdapters();
        this.#syncListenersToUserscript();
        try {
          const api = bridgeDriver.getApi();
          if (api && typeof api.hello === 'function') {
            api.hello({ trackParent: true }, this.options.passkey);
          }
        } catch {}
      } else if (this.options.fallbackToDom || adapterDriver?.isAvailable()) {
        this.mode = 'dom-direct';
      } else {
        this.mode = 'unsupported';
      }

      this.#flushCommandQueue();
      return this;
    })();

    return internals.readyPromise;
  }

  #flushCommandQueue() {
    const { commandQueue } = this[SREMOTE_INTERNALS];
    if (commandQueue.length === 0) return;
    const pending = [...commandQueue];
    commandQueue.length = 0;
    for (const item of pending) {
      try {
        item.run();
      } catch (err) {
        if (typeof item.failResolve === 'function') {
          item.failResolve(err);
        } else {
          item.reject(err);
        }
      }
    }
  }

  #getDriverForTarget(targetOrId = null) {
    const { adapterDriver, mediaSessionDriver, domDriver, bridgeDriver } = this[SREMOTE_INTERNALS];
    const priority = Array.isArray(this.options.driverPriority) ? this.options.driverPriority : ['adapter', 'mediasession', 'dom', 'bridge'];

    for (const key of priority) {
      const norm = String(key || '').toLowerCase();

      if (norm === 'adapter' && adapterDriver) {
        if (typeof targetOrId === 'string' && adapterDriver.has(targetOrId)) {
          return { driver: adapterDriver, name: 'AdapterDriver' };
        }
        if (!targetOrId && adapterDriver.isAvailable()) {
          return { driver: adapterDriver, name: 'AdapterDriver' };
        }
      }

      if (norm === 'mediasession' && mediaSessionDriver) {
        if (targetOrId === 'mediasession' || (!targetOrId && mediaSessionDriver.isEligible())) {
          return { driver: mediaSessionDriver, name: 'MediaSessionDriver' };
        }
      }

      if (norm === 'dom' && domDriver) {
        if (typeof targetOrId === 'object' && targetOrId instanceof (typeof Element !== 'undefined' ? Element : Object)) {
          return { driver: domDriver, name: 'DomDriver' };
        }
        if (typeof targetOrId === 'string' && (targetOrId.startsWith('#') || targetOrId.startsWith('.'))) {
          return { driver: domDriver, name: 'DomDriver' };
        }
        if (!targetOrId && (this.mode === 'dom-direct' || this.options.fallbackToDom)) {
          if (domDriver.resolveMediaElement(null)) {
            return { driver: domDriver, name: 'DomDriver' };
          }
        }
      }

      if ((norm === 'bridge' || norm === 'userscript') && bridgeDriver) {
        if (this.mode === 'userscript' || bridgeDriver.isAvailable()) {
          return { driver: bridgeDriver, name: 'BridgeDriver' };
        }
      }
    }

    if (bridgeDriver.isAvailable()) {
      return { driver: bridgeDriver, name: 'BridgeDriver' };
    }
    if (this.options.fallbackToDom && domDriver) {
      return { driver: domDriver, name: 'DomDriver' };
    }
    return null;
  }

  async #execute(actionName, payload, context = {}) {
    const internals = this[SREMOTE_INTERNALS];
    const { logger, connectionManager, driverCache, adapterDriver, bridgeDriver, commandQueue } = internals;

    const canonical = actions.resolve(actionName);
    if (!canonical && actionName !== 'bindMetadata') {
      return fail(ERROR_CODE.UNKNOWN_ACTION, `Unknown action '${actionName}'`, { action: String(actionName || '') });
    }

    const actionKey = canonical || actionName;
    if (canonical) {
      const check = actions.validate(canonical, payload);
      if (!check.ok) {
        return fail(check.code, check.message, { action: canonical });
      }
    }

    const targetOrId = context?.targetId ?? null;

    if (!connectionManager.isConnected) {
      logger.debug(`[Auto-Queue] Enqueuing '${actionKey}' while connecting...`);
      return new Promise((resolve, reject) => {
        const queueTimeout = this.options.queueTimeout || Math.max(10000, (this.options.timeout || 2000) * 2);
        const failResolve = (code, err) => resolve(fail(code, String(err?.message || err), { action: actionKey }));
        const timeoutTimer = setTimeout(() => {
          const idx = commandQueue.findIndex(q => q.timer === timeoutTimer);
          if (idx !== -1) {
            commandQueue.splice(idx, 1);
            resolve(fail(ERROR_CODE.TIMEOUT, `Command '${actionKey}' timed out waiting for connection.`, { action: actionKey }));
          }
        }, queueTimeout);

        commandQueue.push({
          timer: timeoutTimer,
          run: () => {
            clearTimeout(timeoutTimer);
            this.#execute(actionKey, payload, context).then(resolve, err => failResolve(ERROR_CODE.COMMAND_FAILED, err));
          },
          failResolve: err => failResolve(ERROR_CODE.DISCONNECTED, err),
          reject,
        });

        this.ready().catch(err => failResolve(ERROR_CODE.DISCONNECTED, err));
      });
    }

    let driver = driverCache.getDriverForAction(targetOrId, actionKey);

    if (!driver) {
      const resolved = this.#getDriverForTarget(targetOrId);
      if (!resolved?.driver) {
        logger.error(`No active driver available to execute ${actionKey}()`);
        return fail(ERROR_CODE.NO_MEDIA_FOUND, `No active driver available to execute ${actionKey}()`, { action: actionKey });
      }

      driver = resolved.driver;

      let platform = 'generic';
      if (resolved.name === 'BridgeDriver') platform = 'userscript-bridge';
      else if (resolved.name === 'AdapterDriver') platform = 'custom-adapter';
      else if (resolved.name === 'MediaSessionDriver') platform = 'mediasession';
      else if (resolved.name === 'DomDriver') platform = 'html5-dom';

      driverCache.setDriverForAction(targetOrId, actionKey, driver, { platform, element: typeof targetOrId === 'object' ? targetOrId : null });
    }

    const targetLabel = targetOrId ? ` (target: ${typeof targetOrId === 'string' ? targetOrId : 'custom'})` : '';
    logger.scope('action').log(`(SDK) Dispatching -> ${actionKey}${targetLabel}`, { payload, context });

    const execResult = await driver.execute(actionKey, payload, {
      targetId: targetOrId,
      passkey: context?.passkey || this.options.passkey,
      source: 'sdk-client',
      timestamp: Date.now(),
      ...context,
    });

    const shouldFallback = execResult?.ok === false && (execResult.error?.code === ERROR_CODE.UNSUPPORTED_ACTION || execResult.error?.code === ERROR_CODE.NO_MEDIA_FOUND);
    if (shouldFallback && driver === adapterDriver && bridgeDriver?.isAvailable()) {
      logger.scope('action').log(`(SDK) Adapter did not handle '${actionKey}', falling back to BridgeDriver...`);
      return bridgeDriver.execute(actionKey, payload, {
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
   * Scopes a specific iframe, media element or instance for fluent chaining.
   * @param {string|HTMLElement|null} [target=null]
   * @param {Object} [options={}]
   * @param {string|null} [options.key=null]
   * @returns {FluentInstance}
   */
  select(target = null, options = {}) {
    return new FluentInstance(this, target, options);
  }

  /**
   * Scopes multiple iframes, media elements or broadcasts across all instances for fluent chaining.
   * @param {string|Array<string|HTMLElement>|null} [selector=null]
   * @param {Object} [options={}]
   * @returns {FluentGroupInstance}
   */
  all(selector = null, options = {}) {
    return new FluentGroupInstance(this, selector, options);
  }

  #resolveHostFullscreenElement(targetOrId = null, key = null) {
    if (typeof document === 'undefined') return null;
    const { adapterDriver, getIframe } = this[SREMOTE_INTERNALS];
    if (targetOrId && typeof targetOrId === 'object' && targetOrId.nodeType === 1) {
      return targetOrId;
    }
    if (typeof targetOrId === 'string') {
      const iframe = getIframe(targetOrId, key);
      if (iframe) return iframe;
      const ad = adapterDriver?.get?.(targetOrId);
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
    const defaultIframe = getIframe(undefined, key);
    if (defaultIframe) return defaultIframe;
    const defaultAd = adapterDriver?.get?.();
    return defaultAd?.iframe || defaultAd?.element || null;
  }

  async #fullscreen(enable = true, targetOrId = null, key = null) {
    const shouldEnter = typeof enable === 'boolean' ? enable : !this.#isFullscreen(targetOrId, key);
    return shouldEnter ? this.#requestFullscreen(targetOrId, key) : this.#exitFullscreen(targetOrId, key);
  }

  async #requestFullscreen(targetOrId = null, key = null) {
    const { logger } = this[SREMOTE_INTERNALS];
    const hostEl = this.#resolveHostFullscreenElement(targetOrId, key);
    if (hostEl) {
      dom.ensureFullscreenAllow(hostEl);
      if (hostEl.tagName === 'IFRAME' || typeof hostEl.requestFullscreen === 'function' || typeof hostEl.webkitRequestFullscreen === 'function') {
        try {
          if (typeof document !== 'undefined' && document.fullscreenElement === hostEl) {
            return ok(true, { action: 'enterFullscreen', source: 'parent-dom' });
          }
          if (typeof hostEl.requestFullscreen === 'function') {
            await hostEl.requestFullscreen();
            return ok(true, { action: 'enterFullscreen', source: 'parent-dom' });
          }
          if (typeof hostEl.webkitRequestFullscreen === 'function') {
            await hostEl.webkitRequestFullscreen();
            return ok(true, { action: 'enterFullscreen', source: 'parent-dom' });
          }
        } catch (err) {
          logger?.debug?.('Parent requestFullscreen failed, falling back to driver:', err);
        }
      }
    }
    return this.#execute('enterFullscreen', true, { targetId: targetOrId, ...(key != null ? { passkey: key } : {}) });
  }

  async #exitFullscreen(targetOrId = null, key = null) {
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
      const driverRes = await this.#execute('exitFullscreen', false, { targetId: targetOrId, ...(key != null ? { passkey: key } : {}) });
      return exitedParent ? ok(true, { action: 'exitFullscreen', source: 'parent-dom' }) : driverRes;
    } catch {
      return exitedParent
        ? ok(true, { action: 'exitFullscreen', source: 'parent-dom' })
        : fail(ERROR_CODE.COMMAND_FAILED, 'Failed to exit fullscreen', { action: 'exitFullscreen' });
    }
  }

  #isFullscreen(targetOrId = null, key = null) {
    if (typeof document !== 'undefined' && (document.fullscreenElement || document.webkitFullscreenElement)) {
      const fsEl = document.fullscreenElement || document.webkitFullscreenElement;
      const hostEl = this.#resolveHostFullscreenElement(targetOrId, key);
      if (hostEl && (fsEl === hostEl || fsEl.contains?.(hostEl) || hostEl.contains?.(fsEl))) {
        return true;
      }
      if (!targetOrId) return true;
    }
    return Boolean(this.#resolveStatus(typeof targetOrId === 'string' ? targetOrId : undefined, key)?.fullscreen);
  }

  eventDialect(dialect) {
    const { eventBus } = this[SREMOTE_INTERNALS];
    if (dialect === undefined) {
      return eventBus ? eventBus.getDialect() : this.options.eventDialect;
    }
    const next = normalizeDialect(dialect);
    this.options.eventDialect = next;
    if (eventBus) {
      eventBus.setDialect(next);
    }
    return next;
  }

  #resolveStatus(instanceId, key) {
    const { adapterDriver, bridgeDriver, domDriver } = this[SREMOTE_INTERNALS];
    if (adapterDriver?.adaptersMap) {
      if (instanceId && adapterDriver.adaptersMap.has(instanceId)) {
        return adapterDriver.getState(instanceId);
      }
      if (!instanceId && adapterDriver.adaptersMap.size > 0) {
        return adapterDriver.getState();
      }
    }

    if (bridgeDriver.isAvailable()) {
      return bridgeDriver.status(instanceId, key || this.options.passkey);
    }
    if (domDriver) {
      return domDriver.status(instanceId);
    }
    return null;
  }

  #resolveCapabilities(targetOrId, key) {
    const { adapterDriver, bridgeDriver, domDriver } = this[SREMOTE_INTERNALS];
    if (adapterDriver?.adaptersMap) {
      if (typeof targetOrId === 'string' && adapterDriver.adaptersMap.has(targetOrId)) {
        return adapterDriver.getCapabilities(targetOrId);
      }
      if (!targetOrId && adapterDriver.adaptersMap.size > 0) {
        return adapterDriver.getCapabilities();
      }
    }

    if (bridgeDriver.isAvailable()) {
      return bridgeDriver.capabilities(targetOrId, key || this.options.passkey);
    }
    if (domDriver) {
      return domDriver.capabilities(targetOrId);
    }
    return null;
  }

  // --- Global Lifecycle & Events ---
  async hello(options) {
    await this.ready();
    const { bridgeDriver } = this[SREMOTE_INTERNALS];
    if (bridgeDriver.isAvailable()) {
      const api = bridgeDriver.getApi();
      if (api && typeof api.hello === 'function') {
        return api.hello(options, this.options.passkey);
      }
    }
    return false;
  }

  lock() {
    const { bridgeDriver } = this[SREMOTE_INTERNALS];
    if (bridgeDriver.isAvailable()) {
      return bridgeDriver.lock(this.options.passkey);
    }
    return false;
  }

  #setupInternalEventHub() {
    const internals = this[SREMOTE_INTERNALS];
    const { logger, bridgeDriver, domDriver } = internals;

    internals.eventBus =
      this.options.eventBus ||
      createCanonicalEventBus({
        defaultDialect: this.options.eventDialect,
        logger,
        onSubscribe: ({ event, handler, key }) => {
          if (bridgeDriver.isAvailable()) {
            if (!internals.unbindUserscriptDriver) {
              this.#syncListenersToUserscript();
            }
            try {
              const api = bridgeDriver.getApi();
              if (api && typeof api.hello === 'function') {
                api.hello({ trackParent: true }, key || this.options.passkey);
              }
            } catch {}
          }

          try {
            if ((event === 'state' || event === 'accept' || event === '*') && !bridgeDriver.isAvailable()) {
              const curStatus = this.#resolveStatus();
              if (curStatus) {
                const replayPayload = {
                  event: event === '*' ? 'state' : event,
                  state: curStatus,
                  source: 'cache-replay',
                  instanceId: domDriver?.lastActiveInstanceId || 'dom-media',
                };
                setTimeout(() => {
                  try {
                    handler(replayPayload);
                  } catch {}
                }, 0);
              }
            }
          } catch {}
        },
      });

    internals.dispatchClientEvent = (event, payload) => {
      const { canonicalEvent, payload: normalized } = normalizeIngressEvent(event, payload, { sourceDialect: payload?.sourceDialect || 'html5' });
      internals.eventBus.emit(canonicalEvent, normalized);
    };

    if (domDriver && typeof domDriver.on === 'function') {
      internals.unbindDomDriver = domDriver.on('*', payload => {
        const ev = payload?.canonicalEvent || payload?.event;
        if (ev) {
          internals.dispatchClientEvent(ev, payload);
        }
      });
    }
  }

  #syncListenersToUserscript() {
    const internals = this[SREMOTE_INTERNALS];
    const { bridgeDriver, logger } = internals;
    if (bridgeDriver.isAvailable() && !internals.unbindUserscriptDriver) {
      try {
        internals.unbindUserscriptDriver = bridgeDriver.on(
          '*',
          payload => {
            const ev = payload?.canonicalEvent || payload?.event;
            if (ev) {
              internals.dispatchClientEvent(ev, payload);
            }
          },
          this.options.passkey,
        );
      } catch (err) {
        logger.warn('Failed to bind userscript event stream:', err);
      }
    }
  }

  emit(event, payload) {
    const { logger, bridgeDriver, domDriver } = this[SREMOTE_INTERNALS];
    logger.debug(`emit event '${event}':`, payload);
    if (bridgeDriver.isAvailable()) {
      const api = bridgeDriver.getApi();
      if (api && typeof api.emit === 'function') {
        return api.emit(event, payload);
      }
    }
    if (domDriver && typeof domDriver.emit === 'function') {
      return domDriver.emit(event, payload);
    }
  }

  on(event, handler, options = {}) {
    if (typeof handler !== 'function') return () => {};
    const { logger, eventBus } = this[SREMOTE_INTERNALS];
    logger.debug(`Listening to event: ${event}`);
    const opts = typeof options === 'object' && options !== null ? { ...options, key: options.key ?? this.options.passkey } : { key: this.options.passkey };
    return eventBus.on(event, handler, opts);
  }

  off(event, handler) {
    const { logger, eventBus } = this[SREMOTE_INTERNALS];
    logger.debug(`Unlistening event: ${event}`);
    eventBus.off(event, handler);
  }

  destroy() {
    const internals = this[SREMOTE_INTERNALS];
    internals.logger.debug('Destroying SRemoteClient instance...');
    if (typeof internals.unbindDomDriver === 'function') {
      try {
        internals.unbindDomDriver();
      } catch {}
      internals.unbindDomDriver = null;
    }
    if (typeof internals.unbindUserscriptDriver === 'function') {
      try {
        internals.unbindUserscriptDriver();
      } catch {}
      internals.unbindUserscriptDriver = null;
    }
    internals.eventBus?.destroy();

    if (internals.domDriver && typeof internals.domDriver.destroy === 'function') {
      try {
        internals.domDriver.destroy();
      } catch {}
    }
    internals.readyPromise = null;
  }

  showInstallModal(options) {
    return showInstallModal(options);
  }
}

export function createSRemote(options) {
  return new SRemoteClient(options);
}

// Default singleton client instance
const clientSingleton = new SRemoteClient();

/**
 * Callable SRemote entrypoint and singleton client.
 * Allows scoped fluent selection: `sremote('#player').play().seek(10)`
 * As well as global lifecycle/registry calls: `sremote.ready()`, `sremote.adapters`, `sremote.instances`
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

if (typeof globalThis !== 'undefined') {
  try {
    globalThis[Symbol.for('__sremote_client__')] = clientSingleton;
  } catch {}
}

if (typeof window !== 'undefined') {
  try {
    clientSingleton[Symbol.for('__sremote_source__')] = 'wrapper';
    if (!window.sremote) {
      window.sremote = sremote;
    }
  } catch {}
}

export default sremote;
