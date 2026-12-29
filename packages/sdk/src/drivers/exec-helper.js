import { actions, fail } from '@sremote/shared/public';

/**
 * Shared target-resolution and action-engine execution helper for AdapterDriver and DomDriver.
 *
 * @param {Object} driver
 * @param {string} actionName
 * @param {*} payload
 * @param {Object} context
 * @param {Object} config
 * @returns {Promise<import('@sremote/shared').SRemoteActionResult>}
 */
export async function executeResolvedTarget(driver, actionName, payload, context = {}, config) {
  const target = context?.targetId ?? null;
  const resolved = driver.resolveTarget(target);
  const canonical = actions.resolve(actionName) || actionName;
  if (!resolved) {
    return fail(config.notFoundCode, config.notFoundMessage(target), { action: canonical });
  }

  const instId = config.getInstanceId(resolved);
  if (driver.logger?.scope) {
    driver.logger.scope('action').log(config.formatLog(canonical, resolved, instId), { payload, instanceId: instId });
  }

  const cmdId = context?.cmdId || null;
  return actions.run(resolved.instance, canonical, payload, { cmdId, source: context?.source || 'sdk', instanceId: instId, logger: driver.logger });
}
