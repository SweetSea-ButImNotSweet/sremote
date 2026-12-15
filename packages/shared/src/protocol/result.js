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
 * Type guard for strict ActionResult objects.
 *
 * @param {*} value
 * @returns {boolean}
 */
export function isActionResult(value) {
  return Boolean(value && typeof value === 'object' && typeof value.ok === 'boolean' && 'error' in value);
}

/**
 * Ensures a value conforms to strict ActionResult<T> without legacy `{ success, result }` coercion.
 * Internal protocol/driver boundary helper.
 *
 * @param {*} raw
 * @param {Object} [extra={}]
 * @param {Object} [options={}]
 * @param {*} [options.undefinedValue=null]
 * @param {string} [options.falseCode=ERROR_CODE.COMMAND_FAILED]
 * @param {string} [options.falseMessage='Action did not succeed']
 * @returns {{ ok: boolean, data: any, error: { code: string, message: string } | null }}
 */
export function ensureActionResult(raw, extra = {}, options = {}) {
  const {
    undefinedValue = null,
    falseCode = ERROR_CODE.COMMAND_FAILED,
    falseMessage = 'Action did not succeed',
  } = options;

  if (isActionResult(raw)) {
    return { ...extra, ...raw };
  }

  if (raw === false) {
    return fail(falseCode, falseMessage, extra);
  }

  return ok(raw === undefined ? undefinedValue : raw, extra);
}
