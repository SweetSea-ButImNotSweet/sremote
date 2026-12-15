/**
 * Standardized error codes and strict ActionResult<T> builders for SRemote v5.
 */

export const ERROR_CODE = Object.freeze({
  INVALID_ARGUMENT: 'INVALID_ARGUMENT',
  UNKNOWN_ACTION: 'UNKNOWN_ACTION',
  UNSUPPORTED_ACTION: 'UNSUPPORTED_ACTION',
  NO_MEDIA_FOUND: 'NO_MEDIA_FOUND',
  NOT_ALLOWED_ERROR: 'NOT_ALLOWED_ERROR',
  METHOD_NOT_FOUND: 'METHOD_NOT_FOUND',
  RPC_ERROR: 'RPC_ERROR',
  TIMEOUT: 'TIMEOUT',
  DISCONNECTED: 'DISCONNECTED',
  AUTH_FAILED: 'AUTH_FAILED',
  INSTANCE_NOT_FOUND: 'INSTANCE_NOT_FOUND',
  WHERE_IS_INSTANCE_ID: 'WHERE_IS_INSTANCE_ID',
  COMMAND_FAILED: 'COMMAND_FAILED',
});

/**
 * Builds a standardized success ActionResult.
 *
 * @template T
 * @param {T} [data=null]
 * @param {Object} [extra={}]
 * @returns {{ ok: true, data: T, error: null }}
 */
export function ok(data = null, extra = {}) {
  return { ok: true, data, error: null, ...extra };
}

/**
 * Builds a standardized failure ActionResult.
 *
 * @param {string} code
 * @param {string} message
 * @param {Object} [extra={}]
 * @returns {{ ok: false, data: null, error: { code: string, message: string } }}
 */
export function fail(code, message, extra = {}) {
  return {
    ok: false,
    data: null,
    error: {
      code: String(code || ERROR_CODE.COMMAND_FAILED),
      message: String(message || 'Action failed'),
    },
    ...extra,
  };
}

/**
 * Normalizes any legacy or partial result object into a strict ActionResult.
 * Internal protocol boundary helper.
 *
 * @param {*} raw
 * @param {Object} [extra={}]
 * @returns {{ ok: boolean, data: any, error: { code: string, message: string } | null }}
 */
export function toActionResult(raw, extra = {}) {
  if (raw && typeof raw === 'object' && typeof raw.ok === 'boolean' && ('error' in raw)) {
    return { ...raw, ...extra };
  }

  if (raw && typeof raw === 'object' && ('success' in raw || 'error' in raw)) {
    const isOk = raw.success !== false && !raw.error;
    const data = raw.data !== undefined ? raw.data : raw.result !== undefined ? raw.result : null;
    const metaExtra = {
      ...(raw.state !== undefined ? { state: raw.state } : {}),
      ...(raw.action !== undefined ? { action: raw.action } : {}),
      ...(raw.instanceId !== undefined ? { instanceId: raw.instanceId } : {}),
      ...(raw.autoplayBlocked ? { autoplayBlocked: true } : {}),
      ...extra,
    };
    if (isOk) {
      return ok(data, metaExtra);
    }
    const errCode = typeof raw.error === 'object' ? raw.error?.code || raw.error?.error : raw.error;
    const errMsg = raw.message || (typeof raw.error === 'object' ? raw.error?.message : null) || errCode || 'Action failed';
    return fail(errCode || ERROR_CODE.COMMAND_FAILED, errMsg, metaExtra);
  }

  if (raw === false) {
    return fail(ERROR_CODE.COMMAND_FAILED, 'Action did not succeed', extra);
  }

  return ok(raw === undefined ? null : raw, extra);
}
