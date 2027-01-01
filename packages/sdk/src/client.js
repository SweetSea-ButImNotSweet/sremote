import {
  ConnectionStateMachine,
  createEventBus,
  dom,
  evaluateCapabilities,
  getGlobalLogLevel,
  InstanceManager,
  normalizeDialect,
  readSnapshot,
  resolveTarget,
  setGlobalLogLevel,
  logger as sharedLogger,
  toEvent,
} from '@sremote/shared/internal';
import { actions, ERROR_CODE, fail, ok } from '@sremote/shared/public';
import { ConnectionManager } from './connection-manager.js';
import { AdapterDriver } from './drivers/adapter.js';
import { BridgeDriver } from './drivers/bridge.js';
import { DomDriver } from './drivers/dom.js';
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
      driverPriority: ['adapter', 'dom', 'bridge'],
      ...options,
      eventDialect: normalizeDialect(options.eventDialect),
    };
    this.options.scanDOM = Boolean(scanDOM);
    this.options.fallbackToDom = this.options.scanDOM;

    const initialLogLevel = typeof this.options.logLevel === 'number' ? this.options.logLevel : this.options.debug ? sharedLogger.LEVELS.DEBUG : undefined;
    const clientLogger = sharedLogger.create({ prefix: 'wrapper', level: initialLogLevel, defaultLevel: sharedLogger.LEVELS.ERROR });

    const driverOptions = { ...this.options, logger: clientLogger };
    const instanceManager = new InstanceManager({ ns: 'sremote:', logger: clientLogger });
    const bridgeDriver = new BridgeDriver({ ...driverOptions, instanceManager, enabled: this.options.scanDOM });
    const domDriver = new DomDriver({ ...driverOptions, instanceManager, enabled: this.options.scanDOM, autoTrack: !bridgeDriver.isAvailable() });
    const adapterDriver = new AdapterDriver({ ...driverOptions, instanceManager });
    const drivers = { adapter: adapterDriver, dom: domDriver, bridge: bridgeDriver };
    const fsm = options.fsm || new ConnectionStateMachine();
    const connectionManager = new ConnectionManager({ ...this.options, logger: clientLogger, fsm });

    const controller = {
      dispatch: (actionName, payload, context) => this.#execute(actionName, payload, context),
      query: (field, targetOrId, passkey) => this.#query(field, targetOrId, passkey),
      manage: (operation, targetOrId, payload, passkey) => this.#manage(operation, targetOrId, payload, passkey),
    };

    const internals = {
      logger: clientLogger,
      instanceManager,
      bridgeDriver,
      domDriver,
      adapterDriver,
      drivers,
      fsm,
      connectionManager,
      controller,
      commandQueue: [],
      readyPromise: null,
      eventBus: null,
      dispatchClientEvent: null,
      unbindInstanceEvents: null,
      unbindBridgeDriver: null,
    };

    Object.defineProperty(this, SREMOTE_INTERNALS, { value: internals, enumerable: false, configurable: false, writable: false });

    this.#syncLogLevel();
    this.#initEventHub();

    this.instances = {
      list: () => instanceManager.list(),
      getByTag: tagName => {
        const keys = instanceManager.tagManager?.getByTag(tagName) || [];
        return keys.map(key => instanceManager.toInfo(key)).filter(Boolean);
      },
      note: (targetOrDict, maybeNote) => {
        if (maybeNote !== undefined) {
          return instanceManager.setNote(targetOrDict, maybeNote);
        }
        if (targetOrDict instanceof Map) {
          for (const [key, noteText] of targetOrDict.entries()) {
            instanceManager.setNote(key, noteText);
          }
        } else if (typeof targetOrDict === 'object' && targetOrDict) {
          for (const [key, noteText] of Object.entries(targetOrDict)) {
            instanceManager.setNote(key, noteText);
          }
        }
        return true;
      },
    };

    this.adapters = {
      register: (adapter, optionsOrTag) => {
        const registered = adapterDriver.register(adapter, optionsOrTag);
        if (!registered) return null;
        connectionManager.notifyAdapterAvailable('Local adapter registered');
        this.#flushQueue();
        return this.select(registered);
      },
      unregister: target => {
        clientLogger.log('Unregistering adapter');
        return adapterDriver.unregister(target);
      },
      get: target => adapterDriver.get(target),
      has: target => adapterDriver.has(target),
      list: () => adapterDriver.list(),
      get map() {
        return adapterDriver.adaptersMap;
      },
    };

    this.rpc = {
      postMessage: (msg, origin, from) => bridgeDriver.invoke('window.postMessage', { message: msg, targetOrigin: origin, from }, { passkey: this.options.passkey }),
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
          await bridgeDriver.invoke('lifecycle.hello', { trackParent: true }, { passkey: this.options.passkey });
          await bridgeDriver.hydrateInstances({ passkey: this.options.passkey });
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

  #resolveDriverPipeline(targetOrId = null) {
    const { drivers, bridgeDriver, domDriver, adapterDriver, instanceManager } = this[SREMOTE_INTERNALS];
    adapterDriver._pruneDetachedAdapters?.(adapterDriver.adaptersMap);

    const resolved = resolveTarget(targetOrId, { instanceManager, scanDOM: this.options.scanDOM, isCrossOriginIframe });
    if (resolved?.ambiguous) {
      return [{ driver: null, resolved }];
    }

    const pipeline = [];
    if (resolved?.source && drivers[resolved.source]) {
      const driver = drivers[resolved.source];
      if (driver !== domDriver || domDriver?.enabled) {
        pipeline.push({ driver, resolved });
      }
    }

    if (this.options.scanDOM && bridgeDriver?.isAvailable() && resolved?.source !== 'bridge') {
      pipeline.push({ driver: bridgeDriver, resolved: bridgeDriver.resolve(targetOrId) });
    } else if (pipeline.length === 0 && this.options.fallbackToDom && domDriver?.enabled && !isCrossOriginIframe(resolved?.instance)) {
      pipeline.push({ driver: domDriver, resolved: null });
    }

    return pipeline;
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

    const passkey = context?.passkey || this.options.passkey;
    let effectiveAction = actionKey;
    let effectivePayload = payload;

    if (!isBridgeRpc && (actionKey === 'fullscreen' || actionKey === 'enterFullscreen' || actionKey === 'exitFullscreen')) {
      const shouldEnter =
        actionKey === 'enterFullscreen' ? true : actionKey === 'exitFullscreen' ? false : typeof payload === 'boolean' ? payload : !this.#isFullscreen(targetOrId, passkey);
      effectiveAction = shouldEnter ? 'enterFullscreen' : 'exitFullscreen';
      effectivePayload = shouldEnter;
      const hostResult = await this.#tryHostFullscreen(shouldEnter, targetOrId, passkey);
      if (hostResult) return hostResult;
    }

    const pipeline = isBridgeRpc
      ? bridgeDriver?.isAvailable()
        ? [{ driver: bridgeDriver, resolved: bridgeDriver.resolve(targetOrId) }]
        : []
      : this.#resolveDriverPipeline(targetOrId);

    if (pipeline.length === 0) {
      logger.error(`No active driver available to execute ${effectiveAction}()`);
      return fail(ERROR_CODE.NO_MEDIA_FOUND, `No active driver available to execute ${effectiveAction}()`, { action: effectiveAction });
    }

    const commandId = context?.commandId ?? context?.cmdId ?? null;
    const targetLabel = targetOrId ? ` (target: ${typeof targetOrId === 'string' ? targetOrId : 'custom'})` : '';
    logger.scope('action').log(`(SDK) Dispatching -> ${effectiveAction}${targetLabel}`, { payload: effectivePayload, context });

    let lastResult = null;
    for (let i = 0; i < pipeline.length; i++) {
      const { driver, resolved } = pipeline[i];
      if (resolved?.ambiguous) {
        return fail(
          ERROR_CODE.INVALID_ARGUMENT,
          `Multiple medias detected (${resolved.count}); target (tag, selector, or element) is required for command '${effectiveAction}' (or use sremote.all())`,
          { action: effectiveAction },
        );
      }

      const command = {
        id: commandId,
        commandId,
        action: effectiveAction,
        ...(effectivePayload !== undefined ? { value: effectivePayload } : {}),
        target: resolved?.targetKey ?? resolved?.instanceId ?? targetOrId,
        resolved,
        passkey,
        source: i === 0 ? context?.source || 'sdk-client' : 'sdk-fallback',
        validated: Boolean(canonical),
      };

      const res = await driver.execute(command);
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
    const resolvedTarget = target instanceof FluentInstance ? target.target : target;
    return new FluentInstance(this, resolvedTarget, options, this[SREMOTE_INTERNALS].controller);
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

  #getIframe(target = null) {
    if (typeof document === 'undefined') return null;
    if (target && typeof target === 'object' && target.nodeType === 1 && target.tagName === 'IFRAME') {
      return target.isConnected ? target : null;
    }
    const { instanceManager } = this[SREMOTE_INTERNALS];
    const resolvedKey = target ? instanceManager.resolve(target) : instanceManager.getLatestActiveKey?.();
    if (!resolvedKey) return null;

    const entry = instanceManager.instances.get(resolvedKey);
    const element = entry?.element || entry?.iframeEl;
    if (element?.isConnected && element.tagName === 'IFRAME') return element;
    return null;
  }

  #resolveHostFullscreenElement(targetOrId = null) {
    if (typeof document === 'undefined') return null;
    const { adapterDriver } = this[SREMOTE_INTERNALS];
    if (targetOrId && typeof targetOrId === 'object' && targetOrId.nodeType === 1) {
      return targetOrId;
    }
    if (typeof targetOrId === 'string') {
      const iframe = this.#getIframe(targetOrId);
      if (iframe) return iframe;
      const adapter = adapterDriver?.get?.(targetOrId);
      if (adapter?.iframe || adapter?.element) return adapter.iframe || adapter.element;
      try {
        const byId = typeof document.getElementById === 'function' ? document.getElementById(targetOrId) : null;
        if (byId) return byId;
        const el = document.querySelector(targetOrId);
        if (el) return el;
      } catch {}
    }
    const defaultIframe = this.#getIframe(null);
    if (defaultIframe) return defaultIframe;
    const defaultAdapter = adapterDriver?.get?.();
    return defaultAdapter?.iframe || defaultAdapter?.element || null;
  }

  async #tryHostFullscreen(shouldEnter, targetOrId = null, _passkey = null) {
    const { logger } = this[SREMOTE_INTERNALS];
    if (shouldEnter) {
      const hostElement = this.#resolveHostFullscreenElement(targetOrId);
      if (!hostElement) return null;
      try {
        if (await dom.requestFullscreen(hostElement)) {
          return ok(true, { action: 'enterFullscreen', source: 'parent-dom' });
        }
      } catch (err) {
        logger?.debug?.('Parent requestFullscreen failed, falling back to driver:', err);
      }
      return null;
    }

    try {
      const exitedParent = await dom.exitFullscreen();
      if (exitedParent) {
        return ok(true, { action: 'exitFullscreen', source: 'parent-dom' });
      }
    } catch {}
    return null;
  }

  #isFullscreen(targetOrId = null, key = null, baseState = undefined) {
    if (dom.getFullscreenElement()) {
      const hostElement = this.#resolveHostFullscreenElement(targetOrId);
      if (dom.isElementFullscreen(hostElement) || !targetOrId) {
        return true;
      }
    }
    const resolvedState = baseState !== undefined ? baseState : this.#resolveDriverQuery('state', targetOrId, key);
    return Boolean(resolvedState?.fullscreen);
  }

  #query(field, targetOrId = null, passkey = null) {
    const result = this.#resolveDriverQuery(field, targetOrId, passkey);
    if (field === 'state') {
      const fullscreen = this.#isFullscreen(targetOrId, passkey, result);
      return result ? { ...result, fullscreen } : { fullscreen };
    }
    return result;
  }

  #manage(operation, targetOrId = null, payload = null, passkey = null) {
    const { instanceManager } = this[SREMOTE_INTERNALS];
    if (operation === 'note') {
      return Boolean(instanceManager.setNote(targetOrId, payload));
    }
    if (operation === 'tag') {
      return Boolean(instanceManager.tagManager?.tag(targetOrId, payload));
    }
    if (operation === 'untag') {
      return Boolean(instanceManager.tagManager?.untag(payload, targetOrId));
    }
    if (operation === 'getIframe') {
      return this.#getIframe(targetOrId);
    }
    if (operation === 'destroy') {
      return this.#destroyInstance(targetOrId, passkey);
    }
    return null;
  }

  async #destroyInstance(targetOrId, passkey) {
    const { adapterDriver, bridgeDriver, instanceManager } = this[SREMOTE_INTERNALS];
    const resolvedKey = instanceManager.resolve(targetOrId);
    const removedAdapter = adapterDriver ? adapterDriver.unregister(resolvedKey || targetOrId) : false;
    if (!removedAdapter && resolvedKey) {
      instanceManager.removeInstance?.(resolvedKey, 'eager_destroy');
    }
    if (bridgeDriver.isAvailable()) {
      const result = await bridgeDriver.invoke('instances.remove', null, { targetId: resolvedKey || targetOrId, passkey: passkey || this.options.passkey });
      return Boolean(result?.ok && result.data !== false);
    }
    return true;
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

  #resolveDriverQuery(field, targetOrId, key) {
    const pipeline = this.#resolveDriverPipeline(targetOrId);
    const passkey = key || this.options.passkey;

    for (const { driver, resolved } of pipeline) {
      if (resolved?.ambiguous) continue;
      const inspection = resolved?.instance
        ? { state: readSnapshot(resolved.instance), capabilities: evaluateCapabilities(resolved.instance) }
        : driver?.inspect(resolved?.targetKey ?? resolved?.instanceId ?? targetOrId, { passkey });
      if (inspection?.[field] != null) {
        return inspection[field];
      }
    }

    return null;
  }

  // --- Global Lifecycle & Events ---
  async hello(options) {
    await this.ready();
    const { bridgeDriver } = this[SREMOTE_INTERNALS];
    if (bridgeDriver.isAvailable()) {
      const result = await bridgeDriver.invoke('lifecycle.hello', options, { passkey: this.options.passkey });
      await bridgeDriver.hydrateInstances({ passkey: this.options.passkey });
      return Boolean(result?.ok && result.data !== false);
    }
    return false;
  }

  async lock() {
    const { bridgeDriver } = this[SREMOTE_INTERNALS];
    if (bridgeDriver.isAvailable()) {
      const result = await bridgeDriver.invoke('lifecycle.lock', null, { passkey: this.options.passkey });
      return Boolean(result?.ok && result.data !== false);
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
            bridgeDriver.invoke('lifecycle.hello', { trackParent: true }, { passkey: key || this.options.passkey }).catch(() => {});
          }

          try {
            if ((event === 'state' || event === 'accept' || event === '*') && !bridgeDriver.isAvailable()) {
              const curStatus = this.#resolveDriverQuery('state');
              if (curStatus) {
                const firstInfo = adapterDriver.list()[0];
                const replayPayload = {
                  event: event === '*' ? 'state' : event,
                  state: curStatus,
                  source: 'cache-replay',
                  target: firstInfo?.target || domDriver?.lastActiveTarget || null,
                  element: firstInfo?.element || null,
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

    if (internals.instanceManager && typeof internals.instanceManager.on === 'function') {
      internals.unbindInstanceEvents = internals.instanceManager.on('*', payload => {
        if (payload?.event) {
          internals.dispatchClientEvent(payload.event, payload);
        }
      });
    }
  }

  #bindBridgeEvents() {
    const internals = this[SREMOTE_INTERNALS];
    const { bridgeDriver, instanceManager, logger } = internals;
    if (bridgeDriver.isAvailable() && !internals.unbindBridgeDriver) {
      try {
        internals.unbindBridgeDriver = bridgeDriver.subscribe(
          '*',
          payload => {
            const ev = payload?.event;
            const targetKey = payload?.target || payload?.element || payload?.instanceId;
            if (targetKey) {
              if (ev === 'accept' && !instanceManager.has(targetKey)) {
                instanceManager.register(targetKey, { ...payload, source: payload.source || 'bridge' });
              } else if (ev === 'state' && payload?.state) {
                instanceManager.updateState(targetKey, payload.state, { silent: true });
              } else if (ev === 'disconnect') {
                instanceManager.removeInstance(targetKey, payload?.reason || 'disconnected');
              }
            }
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
    const { logger, instanceManager } = this[SREMOTE_INTERNALS];
    logger.debug(`emit event '${event}':`, payload);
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

    if (typeof internals.unbindInstanceEvents === 'function') {
      try {
        internals.unbindInstanceEvents();
      } catch {}
      internals.unbindInstanceEvents = null;
    }
    if (typeof internals.unbindBridgeDriver === 'function') {
      try {
        internals.unbindBridgeDriver();
      } catch {}
      internals.unbindBridgeDriver = null;
    }
    internals.eventBus?.destroy();

    for (const driver of Object.values(internals.drivers || {})) {
      if (typeof driver?.destroy === 'function') {
        try {
          driver.destroy();
        } catch {}
      }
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
