import { captureMediaSnapshot, evaluateCapabilities } from '@sremote/shared';

/**
 * Creates instances domain handlers for parent API.
 */
export function createInstancesHandlers({ instanceManager, transportManager = null, validateDomainAccess, logger }) {
  const { instances, assignedIframeIdMap, tagManager } = instanceManager;

  const resolveFirstId = target => {
    if (!target) {
      return instanceManager.currentActiveInstanceId || (instances.size === 1 ? Array.from(instances.keys())[0] : null);
    }
    const matched = tagManager?.resolve(target) || [];
    return matched[0] || (typeof target === 'string' && instances.has(target) ? target : null);
  };

  const removeInstance = (instanceId, key) => {
    if (!validateDomainAccess(key)) {
      logger.scope('auth').error('Blocked removeInstance()! Valid Passkey is required.');
      return false;
    }
    if (!instanceId) return false;
    if (transportManager && typeof transportManager.terminateInstance === 'function') {
      transportManager.terminateInstance(instanceId, 'eager_destroy');
      return true;
    }
    if (typeof instanceManager.removeInstance === 'function') {
      instanceManager.removeInstance(instanceId, 'eager_destroy');
      return true;
    }
    return false;
  };

  const tagInstance = (target, tagName, key) => {
    if (!validateDomainAccess(key)) {
      logger.scope('auth').error('Blocked tag()! Valid Passkey is required.');
      return false;
    }
    return Boolean(tagManager?.tag(target, tagName));
  };

  const untagInstance = (tagName, target = null, key = null) => {
    if (!validateDomainAccess(key)) {
      logger.scope('auth').error('Blocked untag()! Valid Passkey is required.');
      return false;
    }
    return Boolean(tagManager?.untag(tagName, target));
  };

  const getByTag = (tagName, key) => {
    if (!validateDomainAccess(key)) {
      logger.scope('auth').error('Blocked getByTag()! Valid Passkey is required.');
      return [];
    }
    const ids = tagManager?.getByTag(tagName) || [];
    return ids
      .map(id => {
        const info = instances.get(id);
        if (!info) return null;
        return {
          instanceId: id,
          location: info.location,
          origin: info.origin,
          note: info.note || '',
          tags: tagManager?.getTags(id) || [],
          mediaType: info.mediaType,
          capabilities: info.capabilities || null,
          state: info.state,
          status: info.status || 'ready',
        };
      })
      .filter(Boolean);
  };

  const getIframeElement = (target, key) => {
    if (!validateDomainAccess(key)) {
      logger.scope('auth').error('Blocked getIframe()! Valid Passkey is required.');
      return null;
    }
    const instanceId = resolveFirstId(target);
    if (!instanceId) return null;
    const inst = instances.get(instanceId);
    if (inst?.iframeEl?.isConnected) return inst.iframeEl;
    return assignedIframeIdMap.get(instanceId) || null;
  };

  const getStatus = (target, key) => {
    if (!validateDomainAccess(key)) {
      logger.scope('auth').error('Blocked status()! Valid Passkey is required.');
      return null;
    }
    const targetId = resolveFirstId(target);

    if (targetId && instances.has(targetId)) {
      const inst = instances.get(targetId);
      if (inst.isTopMedia && inst.mediaElement) {
        return captureMediaSnapshot(inst.mediaElement);
      }
      return inst.state || null;
    }
    return null;
  };

  const getCapabilities = (target, key) => {
    if (!validateDomainAccess(key)) {
      logger.scope('auth').error('Blocked capabilities()! Valid Passkey is required.');
      return null;
    }
    const targetId = resolveFirstId(target);
    if (targetId && instances.has(targetId)) {
      const inst = instances.get(targetId);
      if (inst.isTopMedia && inst.mediaElement) {
        return evaluateCapabilities(inst.mediaElement);
      }
      return (
        inst.capabilities || {
          play: true,
          pause: true,
          toggle: true,
          stop: true,
          seek: true,
          volume: true,
          muted: true,
          speed: true,
          playbackRate: true,
          fullscreen: true,
          quality: false,
          subtitles: false,
          shuffle: false,
          repeat: true,
          next: false,
          previous: false,
          load: true,
          hasAdapter: false,
          hasNative: Boolean(inst.mediaType === 'video' || inst.mediaType === 'audio'),
          hasMediaSession: false,
        }
      );
    }
    return null;
  };

  const listInstances = key => {
    if (!validateDomainAccess(key)) {
      logger.scope('auth').error('Blocked list()! Valid Passkey is required.');
      return [];
    }
    const result = Array.from(instances.entries()).map(([id, info]) => ({
      instanceId: id,
      location: info.location,
      origin: info.origin,
      note: info.note || '',
      tags: tagManager?.getTags(id) || [],
      mediaType: info.mediaType,
      capabilities: info.capabilities || null,
      state: info.state,
      status: info.status || 'ready',
    }));
    return result;
  };

  const annotateInstances = (notesDict, key) => {
    if (!validateDomainAccess(key)) {
      logger.scope('auth').error('Blocked note()! Valid Passkey is required.');
      return;
    }
    if (typeof notesDict === 'object' && notesDict) {
      for (const [id, note] of Object.entries(notesDict)) {
        const inst = instances.get(id);
        if (inst) inst.note = String(note);
      }
    }
  };

  return {
    tagInstance,
    untagInstance,
    getByTag,
    getIframeElement,
    getStatus,
    getCapabilities,
    listInstances,
    annotateInstances,
    removeInstance,
  };
}
