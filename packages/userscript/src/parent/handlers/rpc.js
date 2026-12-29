import { packet } from '@sremote/shared/public';

/**
 * Creates cross-frame window messaging handler for parent API.
 */
export function createRpcHandlers({ instanceManager, validateDomainAccess, getIframeElement, logger }) {
  const { instances, getLatestActiveInstanceId } = instanceManager;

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

  return { postWindowMessage };
}
