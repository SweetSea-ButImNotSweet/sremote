import { actions, ERROR_CODE, fail } from '@sremote/shared/public';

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
  const canonical = context?.isCanonical ? actionName : actions.resolve(actionName) || actionName;
  if (!resolved) {
    return fail(config.notFoundCode, config.notFoundMessage(target), { action: canonical });
  }
  if (resolved.ambiguous) {
    return fail(
      ERROR_CODE.INVALID_ARGUMENT,
      `Multiple medias detected (${resolved.count}); target (instanceId, tag, selector, element, or 'all') is required for command '${canonical}'`,
      { action: canonical },
    );
  }

  const instId = config.getInstanceId(resolved);
  if (driver.logger?.scope) {
    driver.logger.scope('action').log(config.formatLog(canonical, resolved, instId), { payload, instanceId: instId });
  }

  const cmd = {
    id: context?.cmdId ?? null,
    action: canonical,
    ...(payload !== undefined ? { value: payload } : {}),
    target: instId,
    source: context?.source || 'sdk',
  };
  return actions.run(resolved.instance, cmd, driver.logger);
}
