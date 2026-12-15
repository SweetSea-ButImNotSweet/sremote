import { generateInstanceId, packet, ERROR_CODE, fail } from '@sremote/shared';
import { pendingRpcRequests } from '../queue.js';

/**
 * Creates RPC and cross-frame messaging handlers for parent API.
 */
export function createRpcHandlers({ instanceManager, validateDomainAccess, getIframeElement, logger }) {
  const { instances, getLatestActiveInstanceId } = instanceManager;

  const rpcCall = (action, params, instanceId, key) => {
    if (!validateDomainAccess(key)) {
      return Promise.resolve(
        fail(ERROR_CODE.AUTH_FAILED, `Access denied. Valid Passkey is required for call('${action}')`, {
          action,
          instanceId: instanceId || null,
        }),
      );
    }
    const targetId = instanceId || getLatestActiveInstanceId();
    const target = targetId ? instances.get(targetId) : null;
    if (!target?.port) {
      return Promise.resolve(
        fail(ERROR_CODE.INSTANCE_NOT_FOUND, `No active port for instance '${targetId || 'unknown'}'`, {
          action,
          instanceId: targetId || null,
        }),
      );
    }
    return new Promise(resolve => {
      const rpcId = generateInstanceId('rpc');
      const timer = setTimeout(() => {
        pendingRpcRequests.delete(rpcId);
        resolve(fail(ERROR_CODE.TIMEOUT, `RPC call '${action}' timed out after 5000ms`, { action, instanceId: targetId }));
      }, 5000);
      pendingRpcRequests.set(rpcId, { resolve, timer });
      try {
        target.port.postMessage(packet.rpcReq(action, params, { source: 'parent', instanceId: targetId }, rpcId));
      } catch (err) {
        clearTimeout(timer);
        pendingRpcRequests.delete(rpcId);
        resolve(fail(ERROR_CODE.DISCONNECTED, String(err), { action, instanceId: targetId }));
      }
    });
  };

  const postWindowMessage = (message, targetOrigin = '*', instanceId = null, from = 'parent', key = null) => {
    if (!validateDomainAccess(key)) {
      logger.scope('auth').error('Blocked postWindowMessage()! Valid Passkey is required.');
      return false;
    }
    const targetId = instanceId || getLatestActiveInstanceId();
    const origin = typeof targetOrigin === 'string' ? targetOrigin : '*';
    const fromSource = String(from || 'parent').toLowerCase();

    if (fromSource === 'parent') {
      const iframeEl = getIframeElement(targetId, key);
      if (iframeEl?.contentWindow && typeof iframeEl.contentWindow.postMessage === 'function') {
        try {
          iframeEl.contentWindow.postMessage(message, origin);
          return true;
        } catch (err) {
          logger.scope('rpc').warn('Error posting message from parent to iframe window:', err);
          return false;
        }
      }
    }

    const target = targetId ? instances.get(targetId) : null;
    if (!target?.port) {
      logger.scope('rpc').warn(`Cannot post message: No active connection for instance '${targetId || 'unknown'}'`);
      return false;
    }
    try {
      target.port.postMessage(packet.control('bridge_post', { payload: message, targetOrigin: origin }, { source: 'parent', instanceId: targetId }));
      return true;
    } catch (err) {
      logger.scope('rpc').warn('Error in postWindowMessage via MessagePort bridge:', err);
      return false;
    }
  };

  return { rpcCall, postWindowMessage };
}
