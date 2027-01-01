import { DEFAULT_TIMEOUTS, ERROR_CODE, fail, ok, packet } from '@sremote/shared/public';
import { generateInstanceId } from '@sremote/shared/internal';
import { logger } from '../core/config.js';

export const pendingCommandQueue = []; // [{ action, value, targetInstanceId, timestamp, resolve }]
export const pendingCmds = new Map(); // cmdId -> { resolve, timer, action, instanceId }

/**
 * Enqueues a command waiting for an iframe port with a per-item timeout so callers never hang forever.
 */
export function enqueuePendingCommand(entry, timeoutMs = DEFAULT_TIMEOUTS.pendingQueueMs) {
  return new Promise(resolve => {
    const item = { ...entry, timestamp: Date.now(), resolve, timer: null };
    item.timer = setTimeout(() => {
      const idx = pendingCommandQueue.indexOf(item);
      if (idx !== -1) pendingCommandQueue.splice(idx, 1);
      resolve(fail(ERROR_CODE.TIMEOUT, 'Command timed out waiting for iframe handshake', { instanceId: item.targetInstanceId, action: item.action }));
    }, timeoutMs);
    pendingCommandQueue.push(item);
  });
}

/**
 * Tracks and dispatches a command with a deterministic Command-ACK promise.
 */
export function trackCmd(action, value, targetId, port, cmdId = null, timeoutMs = DEFAULT_TIMEOUTS.commandAckMs) {
  const resolvedCmdId = cmdId || generateInstanceId('cmd');
  const wireTarget = typeof targetId === 'string' ? targetId : null;
  const env = packet.command(action, value, { id: resolvedCmdId, target: wireTarget, source: 'parent' });

  return new Promise(resolve => {
    const timer = setTimeout(() => {
      pendingCmds.delete(resolvedCmdId);
      logger.warn(`[sremote:cmd] Command '${action}' timed out waiting for ACK from '${targetId}' (${timeoutMs}ms)`);
      resolve(fail(ERROR_CODE.TIMEOUT, `Command '${action}' timed out after ${timeoutMs}ms`, { instanceId: targetId, action }));
    }, timeoutMs);

    pendingCmds.set(resolvedCmdId, { resolve, timer, action, instanceId: targetId });

    try {
      port.postMessage(env);
    } catch (err) {
      clearTimeout(timer);
      pendingCmds.delete(resolvedCmdId);
      logger.warn(`[sremote] Error posting command '${action}' to port for '${targetId}':`, err);
      resolve(fail(ERROR_CODE.DISCONNECTED, String(err), { instanceId: targetId, action }));
    }
  });
}

export function flushPendingCommands(forInstanceId, port, resolveTargets = null) {
  if (!port || pendingCommandQueue.length === 0) return;
  const now = Date.now();
  const MAX_AGE = 10000; // 10s TTL expiration for queued commands
  const remaining = [];
  const dedupedMap = new Map();

  for (const cmd of pendingCommandQueue) {
    if (now - cmd.timestamp > MAX_AGE) {
      if (cmd.timer) clearTimeout(cmd.timer);
      cmd.resolve?.(fail(ERROR_CODE.TIMEOUT, 'Command timed out waiting for iframe handshake', { instanceId: cmd.targetInstanceId, action: cmd.action }));
      continue;
    }
    const matchesTarget =
      !cmd.targetInstanceId || cmd.targetInstanceId === forInstanceId || (typeof resolveTargets === 'function' && resolveTargets(cmd.targetInstanceId).includes(forInstanceId));
    if (matchesTarget) {
      if (cmd.timer) clearTimeout(cmd.timer);
      const act = String(cmd.action || '').toLowerCase();
      // Mutually exclusive playback commands: latest decision wins, previous resolves
      if (act === 'play' || act === 'pause' || act === 'toggle' || act === 'stop') {
        const old = dedupedMap.get('playback');
        if (old) old.resolve?.(ok(true, { superseded: true, instanceId: forInstanceId, action: old.action }));
        dedupedMap.set('playback', cmd);
      } else {
        const old = dedupedMap.get(act);
        if (old) old.resolve?.(ok(true, { superseded: true, instanceId: forInstanceId, action: old.action }));
        dedupedMap.set(act, cmd);
      }
    } else {
      remaining.push(cmd);
    }
  }

  // Prioritize: configure parameters (volume, seek, mute) first, then trigger playback (play/pause/stop)
  const sortedActions = Array.from(dedupedMap.values()).sort((a, b) => {
    const isPlayA = ['play', 'pause', 'toggle', 'stop'].includes(String(a.action || '').toLowerCase());
    const isPlayB = ['play', 'pause', 'toggle', 'stop'].includes(String(b.action || '').toLowerCase());
    return isPlayA - isPlayB;
  });

  for (const cmd of sortedActions) {
    trackCmd(cmd.action, cmd.value, forInstanceId, port, cmd.cmdId || null)
      .then(res => {
        cmd.resolve?.(res);
        logger.log(`%c[SRemote:queue] Flushed command ACK received -> ${cmd.action}`, 'color: #10b981; font-weight: bold;', res);
      })
      .catch(err => {
        cmd.resolve?.(fail(ERROR_CODE.COMMAND_FAILED, String(err), { instanceId: forInstanceId, action: cmd.action }));
      });
  }

  pendingCommandQueue.length = 0;
  for (const r of remaining) pendingCommandQueue.push(r);
}

/**
 * Immediately fails and clears all in-flight commands awaiting ACK for a disconnected/terminated instance.
 */
export function failPendingCommandsForInstance(instanceId, code = ERROR_CODE.DISCONNECTED, message = `Instance '${instanceId}' disconnected`) {
  for (const [commandId, entry] of Array.from(pendingCmds.entries())) {
    if (entry.instanceId !== instanceId) continue;
    clearTimeout(entry.timer);
    pendingCmds.delete(commandId);
    entry.resolve?.(fail(code, message, { instanceId, action: entry.action }));
  }
}

/**
 * Immediately fails and clears queued commands waiting for handshake when permission is denied or aborted.
 */
export function failQueuedCommands(code = ERROR_CODE.AUTH_FAILED, message = 'Permission denied by user') {
  const items = pendingCommandQueue.splice(0, pendingCommandQueue.length);
  for (const item of items) {
    if (item.timer) clearTimeout(item.timer);
    item.resolve?.(fail(code, message, { instanceId: item.targetInstanceId, action: item.action }));
  }
}
