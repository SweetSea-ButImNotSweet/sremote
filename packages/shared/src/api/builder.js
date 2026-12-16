import { API_SPEC } from './schema.js';

const DEFAULT_COMMAND_ARGS = Object.freeze({ mute: true, pip: true, shuffle: true, repeat: true });

/**
 * Installs standard fluent playback command methods onto a target prototype from API_SPEC.
 * Keeps FluentInstance and FluentGroupInstance in sync with a single source of truth.
 *
 * @param {Object} targetProto
 * @param {(action: string, value?: any) => any} invoke
 * @param {Object} [options={}]
 * @param {string[]} [options.exclude=[]]
 * @param {Record<string, any>} [options.defaults]
 */
export function installApiCommands(targetProto, invoke, options = {}) {
  const excluded = new Set(options.exclude || []);
  const defaults = { ...DEFAULT_COMMAND_ARGS, ...(options.defaults || {}) };

  for (const [methodName, spec] of Object.entries(API_SPEC.rootMethods)) {
    if (excluded.has(methodName)) continue;

    if (spec.type === 'command') {
      targetProto[methodName] = function () {
        return invoke.call(this, spec.action);
      };
    } else if (spec.type === 'command_value' || spec.type === 'pip') {
      const actionName = spec.action || methodName;
      const hasDefault = Object.prototype.hasOwnProperty.call(defaults, methodName);
      if (hasDefault) {
        const defaultVal = defaults[methodName];
        targetProto[methodName] = function (value = defaultVal) {
          return invoke.call(this, actionName, value);
        };
      } else {
        targetProto[methodName] = function (value) {
          return invoke.call(this, actionName, value);
        };
      }
    }
  }
}
