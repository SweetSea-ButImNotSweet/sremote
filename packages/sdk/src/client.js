import { actions, ERROR_CODE, fail, ok } from '@sremote/shared/public';
import {
  classifyTarget,
  ConnectionManager,
  ConnectionStateMachine,
  createEventBus,
  dom,
  getGlobalLogLevel,
  instance,
  logger as sharedLogger,
  normalizeDialect,
  setGlobalLogLevel,
  toEvent,
} from '@sremote/shared/internal';
import { AdapterDriver } from './drivers/adapter.js';
import { BridgeDriver } from './drivers/bridge.js';
import { DomDriver } from './drivers/dom.js';
import { MediaSessionDriver } from './drivers/mediasession.js';
import { FluentGroupInstance } from './fluent/group.js';
import { FluentInstance } from './fluent/instance.js';
import { showInstallModal } from './ui/install-modal.js';

const SREMOTE_INTERNALS = Symbol.for('__sremote_internals__');

function isCrossOriginIframe(el) {
  if (el?.tagName !== 'IFRAME') return false;
  const rawSrc = typeof el.getAttribute === 'function' ? el.getAttribute('src') : el.src;
  if (rawSrc && typeof window !== 'undefined') {
    try {
      const targetOrigin = new URL(rawSrc, window.location.href).origin;
      if (targetOrigin && targetOrigin !== 'null' && targetOrigin !== window.location.origin) {
        return true;
      }
    } catch {
      return true;
    }
  }
  try {
    return !el.contentDocument;
  } catch {
    return true;
  }
}

export class SRemoteClient {
  constructor(options = {}) {
    const scanDOM = options.scanDOM ?? options.fallbackToDom ?? true;
    this.options = {
      scanDOM,
      fallbackToDom: scanDOM,
      timeout: 2000,
      passkey: null,
      lenient: false,
      driverPriority: ['adapter', 'mediasession', 'dom', 'bridge'],
      ...options,
      eventDialect: normalizeDialect(options.eventDialect),
    };
    this.options.scanDOM = Boolean(scanDOM);
    this.options.fallbackToDom = this.options.scanDOM;

    const initialLogLevel = typeof this.options.logLevel === 'number' ? this.options.logLevel : this.options.debug ? sharedLogger.LEVELS.DEBUG : undefined;
    const clientLogger = sharedLogger.create({ prefix: 'wrapper', level: initialLogLevel, defaultLevel: sharedLogger.LEVELS.ERROR });

    const driverOptions = { ...this.options, logger: clientLogger };
    const bridgeDriver = new BridgeDriver(driverOptions);
    const instanceManager = instance.createManager({ ns: 'sremote:', logger: clientLogger });
    const domDriver = this.options.scanDOM
      ? new DomDriver({ ...driverOptions, instanceManager, autoTrack: !bridgeDriver.isAvailable() })
      : null;
    const adapterDriver = new AdapterDriver({ ...driverOptions, instanceManager });
    const mediaSessionDriver = new MediaSessionDriver(driverOptions);
    const fsm = options.fsm || new ConnectionStateMachine();
    const connectionManager = new ConnectionManager({ ...this.options, logger: clientLogger, fsm });

    const internals = {
      logger: clientLogger,
      instanceManager,
      bridgeDriver,
      domDriver,
      adapterDriver,
      mediaSessionDriver,
      fsm,
      connectionManager,
      commandQueue: [],
      readyPromise: null,
      eventBus: null,
      dispatchClientEvent: null,
      unbindDomDriver: null,
      unbindBridgeDriver: null,
      execute: (actionName, payload, context) => this.#execute(actionName, payload, context),
      resolveStatus: (instanceId, key) => this.#resolveDriverQuery('status', instanceId, key),
      resolveCapabilities: (targetOrId, key) => this.#resolveDriverQuery('capabilities', targetOrId, key),
      fullscreen: (enable, targetOrId, key) => this.#fullscreen(enable, targetOrId, key),
      requestFullscreen: (targetOrId, key) => this.#requestFullscreen(targetOrId, key),
      exitFullscreen: (targetOrId, key) => this.#exitFullscreen(targetOrId, key),
      isFullscreen: (targetOrId, key) => this.#isFullscreen(targetOrId, key),
      tag: (target, tagName, key) => {
        if (bridgeDriver.isAvailable()) {
          return bridgeDriver.request('instances', 'tag', tagName, { targetId: target, passkey: key || this.options.passkey }, false);
        }
        return Boolean(instanceManager.tagManager?.tag(target, tagName));
      },
      untag: (tagName, target = null, key = null) => {
        if (bridgeDriver.isAvailable()) {
          return bridgeDriver.request('instances', 'untag', tagName, { targetId: target, passkey: key || this.options.passkey }, false);
        }
        return Boolean(instanceManager.tagManager?.untag(tagName, target));
      },
      getIframe: (target, key) => {
        if (bridgeDriver.isAvailable()) {
          return bridgeDriver.request('instances', 'getIframe', null, { targetId: target, passkey: key || this.options.passkey }, null);
        }
        return null;
      },
    };

    Object.defineProperty(this, SREMOTE_INTERNALS, { value: internals, enumerable: false, configurable: false, writable: false });

    this.#syncLogLevel();
    this.#initEventHub();

    this.instances = {
      list: () => {
        const result = [];
        const seenIds = new Set();

        for (const item of instanceManager.list()) {
          seenIds.add(item.instanceId);
          result.push(item);
        }

        if (bridgeDriver.isAvailable()) {
          const userList = bridgeDriver.list({ passkey: this.options.passkey }) || [];
          for (const item of userList) {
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
          return bridgeDriver.request('instances', 'getByTag', tagName, { passkey: this.options.passkey }, []);
        }
        const ids = instanceManager.tagManager?.getByTag(tagName) || [];
        return ids.map(id => instanceManager.toInfo(id)).filter(Boolean);
      },
      note: dict => {
        if (typeof dict === 'object' && dict) {
          for (const [id, note] of Object.entries(dict)) {
            instanceManager.setNote(id, note);
          }
        }
        if (bridgeDriver.isAvailable()) {
          bridgeDriver.request('instances', 'note', dict, { passkey: this.options.passkey });
        }
      },
    };

    this.adapters = {
      register: (adapter, instanceId, adapterOptions) => {
        const registeredId = adapterDriver.register(adapter, instanceId, adapterOptions);
        connectionManager.notifyAdapterAvailable('Local adapter registered');
        this.#flushQueue();
        return registeredId;
      },
      unregister: instanceId => {
        clientLogger.log(`Unregistering adapter for instance: ${instanceId}`);
        return adapterDriver.unregister(instanceId);
      },
      get: instanceId => adapterDriver.get(instanceId),
      has: instanceId => adapterDriver.has(instanceId),
      list: () => adapterDriver.list(),
      get map() {
        return adapterDriver.adaptersMap;
      },
    };

    this.rpc = {
      postMessage: (msg, origin, from) => bridgeDriver.request('window', 'postMessage', { message: msg, targetOrigin: origin, from }, { passkey: this.options.passkey }, false),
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

  isUserscriptAvailable() {
    return this[SREMOTE_INTERNALS].bridgeDriver.isAvailable();
  }

  #syncLogLevel() {
    const { bridgeDriver, logger } = this[SREMOTE_INTERNALS];
    const hostLevel = bridgeDriver?.getLogLevel?.();
    if (typeof hostLevel === 'number' && hostLevel >= 0) {
      logger.setLevel(hostLevel);
    }
  }

  async ready() {
    const internals = this[SREMOTE_INTERNALS];
    if (internals.readyPromise) return internals.readyPromise;

    internals.readyPromise = (async () => {
      const { adapterDriver, bridgeDriver, connectionManager } = internals;

      await connectionManager.connect({ checkUserscriptAvailable: () => bridgeDriver.isAvailable(), checkAdapterAvailable: () => adapterDriver?.isAvailable() });

      if (bridgeDriver.isAvailable()) {
        this.#syncLogLevel();
        this.#bindBridgeEvents();
        try {
          bridgeDriver.request('lifecycle', 'hello', { trackParent: true }, { passkey: this.options.passkey });
        } catch {}
      }

      this.#flushQueue();
      return this;
    })();

    return internals.readyPromise;
  }

  #flushQueue() {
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

  #pickDrivers(targetOrId = null) {
    const { adapterDriver, mediaSessionDriver, domDriver, bridgeDriver } = this[SREMOTE_INTERNALS];
    const priority = Array.isArray(this.options.driverPriority) ? this.options.driverPriority : ['adapter', 'mediasession', 'dom', 'bridge'];
    const picked = [];

    for (const key of priority) {
      const norm = String(key || '').toLowerCase();

      if (norm === 'adapter' && adapterDriver) {
        if ((typeof targetOrId === 'string' && adapterDriver.has(targetOrId)) || (!targetOrId && adapterDriver.isAvailable())) {
          picked.push(adapterDriver);
        }
      } else if (norm === 'mediasession' && mediaSessionDriver) {
        if (targetOrId === 'mediasession' || (!targetOrId && mediaSessionDriver.isEligible())) {
          picked.push(mediaSessionDriver);
        }
      } else if (norm === 'dom' && domDriver) {
        const classified = classifyTarget(targetOrId);
        if (classified.kind === 'element') {
          if (!isCrossOriginIframe(classified.element)) picked.push(domDriver);
        } else if (classified.kind === 'selector') {
          const matchedEl = typeof document !== 'undefined' ? document.querySelector(classified.selector) : null;
          if (!isCrossOriginIframe(matchedEl)) picked.push(domDriver);
        } else if (classified.kind === 'id_or_tag') {
          if (domDriver.resolveTarget(classified.value)) picked.push(domDriver);
        } else if (classified.kind === 'default' && this.options.fallbackToDom && domDriver.resolveTarget(null)) {
          picked.push(domDriver);
        }
      } else if (norm === 'bridge' && bridgeDriver.isAvailable()) {
        picked.push(bridgeDriver);
      }
    }

    if (picked.length === 0) {
      if (bridgeDriver?.isAvailable()) picked.push(bridgeDriver);
      else if (this.options.fallbackToDom && domDriver) picked.push(domDriver);
    }

    return picked;
  }

  async #execute(actionName, payload, context = {}) {
    const internals = this[SREMOTE_INTERNALS];
    const { logger, connectionManager, bridgeDriver, commandQueue } = internals;
    const isBridgeRpc = Boolean(context?.bridgeOnly);

    const canonical = actions.resolve(actionName);
    if (!canonical && !isBridgeRpc) {
      return fail(ERROR_CODE.UNKNOWN_ACTION, `Unknown action '${actionName}'`, { action: String(actionName || '') });
    }

    const actionKey = canonical || actionName;
    if (canonical) {
      const check = actions.validate(canonical, payload);
      if (!check.ok) {
        return fail(check.error.code, check.error.message, { action: canonical });
      }
    }

    const targetOrId = context?.targetId ?? null;

    if (!connectionManager.isConnected) {
      logger.debug(`[Auto-Queue] Enqueuing '${actionKey}' while connecting...`);
      return new Promise((resolve, reject) => {
        const queueTimeout = this.options.queueTimeout || Math.max(10000, (this.options.timeout || 2000) * 2);
        const failResolve = (code, err) => {
          clearTimeout(timeoutTimer);
          const idx = commandQueue.findIndex(q => q.timer === timeoutTimer);
          if (idx !== -1) commandQueue.splice(idx, 1);
          resolve(fail(code, String(err?.message || err), { action: actionKey }));
        };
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

    const drivers = isBridgeRpc ? (bridgeDriver?.isAvailable() ? [bridgeDriver] : []) : this.#pickDrivers(targetOrId);
    if (drivers.length === 0) {
      logger.error(`No active driver available to execute ${actionKey}()`);
      return fail(ERROR_CODE.NO_MEDIA_FOUND, `No active driver available to execute ${actionKey}()`, { action: actionKey });
    }

    const execCtx = { targetId: targetOrId, passkey: context?.passkey || this.options.passkey, source: 'sdk-client', timestamp: Date.now(), ...context };

    const targetLabel = targetOrId ? ` (target: ${typeof targetOrId === 'string' ? targetOrId : 'custom'})` : '';
    logger.scope('action').log(`(SDK) Dispatching -> ${actionKey}${targetLabel}`, { payload, context });

    let lastResult = null;
    for (let i = 0; i < drivers.length; i++) {
      const res = await drivers[i].execute(actionKey, payload, i === 0 ? execCtx : { ...execCtx, source: 'sdk-fallback' });
      lastResult = res;
      const canFallback = res?.ok === false && (res.error?.code === ERROR_CODE.UNSUPPORTED_ACTION || res.error?.code === ERROR_CODE.NO_MEDIA_FOUND);
      if (!canFallback) {
        return res;
      }
    }

    return lastResult;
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
      try {
        if (await dom.requestFullscreen(hostEl)) {
          return ok(true, { action: 'enterFullscreen', source: 'parent-dom' });
        }
      } catch (err) {
        logger?.debug?.('Parent requestFullscreen failed, falling back to driver:', err);
      }
    }
    return this.#execute('enterFullscreen', true, { targetId: targetOrId, ...(key != null ? { passkey: key } : {}) });
  }

  async #exitFullscreen(targetOrId = null, key = null) {
    let exitedParent = false;
    try {
      exitedParent = await dom.exitFullscreen();
    } catch {}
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
    if (dom.getFullscreenElement()) {
      const hostEl = this.#resolveHostFullscreenElement(targetOrId, key);
      if (dom.isElementFullscreen(hostEl)) {
        return true;
      }
      if (!targetOrId) return true;
    }
    return Boolean(this.#resolveDriverQuery('status', targetOrId, key)?.fullscreen);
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

  #resolveDriverQuery(method, targetOrId, key) {
    const { adapterDriver, mediaSessionDriver, bridgeDriver, domDriver } = this[SREMOTE_INTERNALS];
    const priority = Array.isArray(this.options.driverPriority) ? this.options.driverPriority : ['adapter', 'mediasession', 'dom', 'bridge'];

    for (const driverKey of priority) {
      const norm = String(driverKey || '').toLowerCase();
      if (norm === 'adapter' && adapterDriver) {
        if (typeof targetOrId === 'string' && adapterDriver.has(targetOrId)) {
          return adapterDriver[method](targetOrId);
        }
        if (!targetOrId && adapterDriver.isAvailable()) {
          return adapterDriver[method]();
        }
      } else if (norm === 'mediasession' && mediaSessionDriver) {
        if (mediaSessionDriver.resolveTarget(targetOrId)) {
          return mediaSessionDriver[method]();
        }
      } else if (norm === 'bridge' && bridgeDriver?.isAvailable()) {
        return bridgeDriver[method](targetOrId, { passkey: key || this.options.passkey });
      } else if (norm === 'dom' && domDriver) {
        if (domDriver.resolveTarget(targetOrId)) {
          return domDriver[method](targetOrId);
        }
      }
    }

    if (bridgeDriver?.isAvailable()) {
      return bridgeDriver[method](targetOrId, { passkey: key || this.options.passkey });
    }
    return domDriver ? domDriver[method](targetOrId) : null;
  }

  // --- Global Lifecycle & Events ---
  async hello(options) {
    await this.ready();
    const { bridgeDriver } = this[SREMOTE_INTERNALS];
    if (bridgeDriver.isAvailable()) {
      return bridgeDriver.request('lifecycle', 'hello', options, { passkey: this.options.passkey }, false);
    }
    return false;
  }

  lock() {
    const { bridgeDriver } = this[SREMOTE_INTERNALS];
    if (bridgeDriver.isAvailable()) {
      return bridgeDriver.request('lifecycle', 'lock', null, { passkey: this.options.passkey }, false);
    }
    return false;
  }

  #initEventHub() {
    const internals = this[SREMOTE_INTERNALS];
    const { logger, bridgeDriver, domDriver, adapterDriver } = internals;

    internals.eventBus =
      this.options.eventBus ||
      createEventBus({
        defaultDialect: this.options.eventDialect,
        logger,
        onSubscribe: ({ event, handler, key }) => {
          if (bridgeDriver.isAvailable()) {
            if (!internals.unbindBridgeDriver) {
              this.#bindBridgeEvents();
            }
            try {
              bridgeDriver.request('lifecycle', 'hello', { trackParent: true }, { passkey: key || this.options.passkey });
            } catch {}
          }

          try {
            if ((event === 'state' || event === 'accept' || event === '*') && !bridgeDriver.isAvailable()) {
              const curStatus = this.#resolveDriverQuery('status');
              if (curStatus) {
                const replayPayload = {
                  event: event === '*' ? 'state' : event,
                  state: curStatus,
                  source: 'cache-replay',
                  instanceId: adapterDriver.list()[0]?.instanceId || domDriver?.lastActiveInstanceId || 'dom-media',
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
      const isReadyEvent = payload && typeof payload === 'object' && typeof payload.eventId === 'number' && 'causedBy' in payload && payload.event === event;
      const ev = isReadyEvent ? payload : toEvent(event, payload);
      internals.eventBus.emit(ev.event, ev);
    };

    if (domDriver && typeof domDriver.on === 'function') {
      internals.unbindDomDriver = domDriver.on('*', payload => {
        if (payload?.event) {
          internals.dispatchClientEvent(payload.event, payload);
        }
      });
    } else if (internals.instanceManager && typeof internals.instanceManager.on === 'function') {
      internals.unbindDomDriver = internals.instanceManager.on('*', payload => {
        if (payload?.event) {
          internals.dispatchClientEvent(payload.event, payload);
        }
      });
    }
  }

  #bindBridgeEvents() {
    const internals = this[SREMOTE_INTERNALS];
    const { bridgeDriver, logger } = internals;
    if (bridgeDriver.isAvailable() && !internals.unbindBridgeDriver) {
      try {
        internals.unbindBridgeDriver = bridgeDriver.on(
          '*',
          payload => {
            const ev = payload?.event;
            if (ev) {
              internals.dispatchClientEvent(ev, payload);
            }
          },
          this.options.passkey,
        );
      } catch (err) {
        logger.warn('Failed to bind host bridge event stream:', err);
      }
    }
  }

  emit(event, payload) {
    const { logger, domDriver, instanceManager } = this[SREMOTE_INTERNALS];
    logger.debug(`emit event '${event}':`, payload);
    if (domDriver && typeof domDriver.emit === 'function') {
      return domDriver.emit(event, payload);
    }
    return instanceManager?.emitGlobalEvent?.(event, payload);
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
    const queued = internals.commandQueue.splice(0, internals.commandQueue.length);
    for (const item of queued) {
      if (item.timer) clearTimeout(item.timer);
      item.failResolve?.(new Error('SRemoteClient destroyed'));
    }
    internals.connectionManager?.terminate();

    if (typeof internals.unbindDomDriver === 'function') {
      try {
        internals.unbindDomDriver();
      } catch {}
      internals.unbindDomDriver = null;
    }
    if (typeof internals.unbindBridgeDriver === 'function') {
      try {
        internals.unbindBridgeDriver();
      } catch {}
      internals.unbindBridgeDriver = null;
    }
    internals.eventBus?.destroy();

    if (internals.adapterDriver && typeof internals.adapterDriver.unregister === 'function') {
      try {
        internals.adapterDriver.unregister();
      } catch {}
    }
    if (internals.domDriver && typeof internals.domDriver.destroy === 'function') {
      try {
        internals.domDriver.destroy();
      } catch {}
    }
    internals.instanceManager?.destroy?.();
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
    clientSingleton[Symbol.for('__sremote_source__')] = 'sdk';
    if (!window.sremote) {
      window.sremote = sremote;
    }
  } catch {}
}

export default sremote;
