import { actions, ERROR_CODE, fail, ok } from '@sremote/shared/public';
import { dom } from '@sremote/shared/internal';
import { logger } from '../config.js';
import { enqueuePendingCommand, trackCmd } from './queue.js';

function summarizeBatchResults({ results, action, instanceId, count, targets }) {
  const firstError = results.find(result => result?.ok === false);
  if (firstError) {
    return { ...firstError, action, instanceId, count, ...(targets ? { targets } : {}), results };
  }
  return ok(true, { instanceId, count, ...(targets ? { targets } : {}), action, results });
}

async function executeTopMediaAction({ mediaElement, action, value }) {
  if (!mediaElement) {
    return fail(ERROR_CODE.NO_MEDIA_FOUND, 'No top-level media element found', { action });
  }
  const hasSource = dom.hasSource(mediaElement);
  if (['play', 'seek', 'stop'].includes(action) && !hasSource) {
    return fail(ERROR_CODE.NO_MEDIA_FOUND, `Top DOM media has no source for '${action}'`, { action });
  }

  logger.scope('action').log(`Top DOM executing -> ${action}`, { action, value });
  try {
    return await actions.run(mediaElement, { id: null, action, value, target: mediaElement.id || 'top-media', source: 'parent' }, logger);
  } catch (error) {
    logger.warn(`[sremote] Error executing top media action '${action}':`, error);
    return fail(ERROR_CODE.COMMAND_FAILED, String(error?.message || error), { action });
  }
}

async function tryParentFullscreen({ canonical, value, targetId, target, assignedIframeIdMap }) {
  if (canonical !== 'enterFullscreen' && canonical !== 'exitFullscreen' && canonical !== 'fullscreen') {
    return null;
  }
  const iframeElement = target?.iframeEl || (targetId ? assignedIframeIdMap.get(targetId) : null);
  const shouldEnter = canonical === 'enterFullscreen' || (canonical === 'fullscreen' && (typeof value === 'boolean' ? value : !dom.getFullscreenElement()));

  if (shouldEnter && iframeElement) {
    try {
      if (await dom.requestFullscreen(iframeElement)) {
        if (target?.state) target.state = { ...target.state, fullscreen: true };
        return ok(true, { instanceId: targetId, source: 'parent-iframe-fullscreen', action: canonical });
      }
    } catch (error) {
      logger.debug('[sremote:fullscreen] Parent iframe.requestFullscreen failed, forwarding to iframe port:', error);
    }
    return null;
  }

  if (!shouldEnter && dom.getFullscreenElement()) {
    try {
      if (await dom.exitFullscreen()) {
        if (target?.state) target.state = { ...target.state, fullscreen: false };
        return ok(true, { instanceId: targetId, source: 'parent-iframe-fullscreen', action: canonical });
      }
    } catch {}
  }

  return null;
}

/**
 * Executes a single resolved target using top-DOM media, parent-first fullscreen, authenticated MessagePort, or pending queue.
 */
export async function executeSingleTarget({ canonical, value, targetId, target, commandId = null, assignedIframeIdMap, triggerPendingWakeup }) {
  if (target?.isTopMedia && target.mediaElement) {
    const result = await executeTopMediaAction({ mediaElement: target.mediaElement, action: canonical, value });
    return { ...result, instanceId: targetId, source: 'top-dom' };
  }

  if (canonical === 'enterFullscreen' || canonical === 'exitFullscreen' || canonical === 'fullscreen') {
    const fullscreenResult = await tryParentFullscreen({ canonical, value, targetId, target, assignedIframeIdMap });
    if (fullscreenResult) return fullscreenResult;
  }

  if (target?.port && target.authenticated !== false) {
    return trackCmd(canonical, value, targetId, target.port, commandId);
  }

  logger.log(`%c[SRemote:queue] Instance '${targetId || 'pending'}' is connecting or awaiting ACK. Queueing '${canonical}'...`, 'color: #f59e0b;');
  triggerPendingWakeup?.();
  return enqueuePendingCommand({ action: canonical, value, targetInstanceId: targetId, cmdId: commandId });
}

/**
 * Creates the parent command dispatcher with single-pass canonical resolution and validation.
 */
export function createCommandDispatcher({ instanceManager, validateDomainAccess, triggerPendingWakeup }) {
  const { instances, assignedIframeIdMap, tagManager } = instanceManager;

  const dispatchSingle = (canonical, value, targetId, commandId) =>
    executeSingleTarget({
      canonical,
      value,
      targetId,
      target: instances.get(targetId),
      commandId,
      assignedIframeIdMap,
      triggerPendingWakeup,
    });

  return async function dispatchCommand(action, value, targetInput = null, key = null, commandId = null) {
    const resolvedAction = actions.resolve(action);
    const canonical = resolvedAction || String(action || '');

    if (!validateDomainAccess(key)) {
      logger.error(`%c[SRemote:auth] Blocked command '${canonical}'! Valid Passkey is required.`, 'color: #ef4444; font-weight: bold;');
      return fail(ERROR_CODE.AUTH_FAILED, `Access denied. Valid Passkey is required for command '${canonical}'`, { action: canonical, instanceId: targetInput });
    }

    if (resolvedAction) {
      const check = actions.validate(resolvedAction, value);
      if (!check.ok) {
        return fail(check.error.code, check.error.message, { action: canonical, instanceId: targetInput });
      }
    }

    if (targetInput === 'all') {
      if (instances.size === 0) {
        triggerPendingWakeup?.();
        return enqueuePendingCommand({ action: canonical, value, targetInstanceId: null, cmdId: commandId });
      }
      const entries = Array.from(instances.keys());
      const results = await Promise.all(entries.map(id => dispatchSingle(canonical, value, id, commandId)));
      return summarizeBatchResults({ results, action: canonical, instanceId: 'all', count: entries.length });
    }

    if (!targetInput) {
      if (instances.size === 0) {
        triggerPendingWakeup?.();
        return enqueuePendingCommand({ action: canonical, value, targetInstanceId: null, cmdId: commandId });
      }
      if (instances.size === 1) {
        const onlyId = Array.from(instances.keys())[0];
        return dispatchSingle(canonical, value, onlyId, commandId);
      }
      logger.error(`[sremote] Multiple medias detected; target (tag, selector, element, or 'all') is required for command '${canonical}'.`);
      return fail(ERROR_CODE.INVALID_ARGUMENT, `Multiple medias detected; target (tag, selector, element, or 'all') is required for command '${canonical}'`, { action: canonical });
    }

    const resolvedIds = tagManager ? tagManager.resolve(targetInput) : [];
    if (resolvedIds.length === 1) {
      return dispatchSingle(canonical, value, resolvedIds[0], commandId);
    }

    if (resolvedIds.length > 1) {
      logger.scope('action').log(`(Userscript) Fan-out '${canonical}' to ${resolvedIds.length} targets`, { targetInput, resolvedIds });
      const results = await Promise.all(resolvedIds.map(id => dispatchSingle(canonical, value, id, commandId)));
      return summarizeBatchResults({ results, action: canonical, instanceId: targetInput, count: resolvedIds.length, targets: resolvedIds });
    }

    if (instances.size === 0) {
      triggerPendingWakeup?.();
      return enqueuePendingCommand({ action: canonical, value, targetInstanceId: targetInput, cmdId: commandId });
    }

    logger.warn(`[sremote] Target '${String(targetInput)}' did not match any active media instance.`);
    return fail(ERROR_CODE.INSTANCE_NOT_FOUND, `Target '${String(targetInput)}' not found`, { instanceId: targetInput, action: canonical });
  };
}
