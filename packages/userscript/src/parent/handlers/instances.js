export function createInstancesHandlers({ instanceManager, transportManager = null, validateDomainAccess, logger }) {
  const { instances, assignedIframeIdMap, tagManager, resolve, toInfo, list, setNote } = instanceManager;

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
    return ids.map(id => toInfo(id)).filter(Boolean);
  };

  const getIframeElement = (target, key) => {
    if (!validateDomainAccess(key)) {
      logger.scope('auth').error('Blocked getIframe()! Valid Passkey is required.');
      return null;
    }
    const instanceId = resolve(target);
    if (!instanceId) return null;
    const inst = instances.get(instanceId);
    const el = inst?.element || inst?.iframeEl;
    if (el?.isConnected) return el;
    return assignedIframeIdMap.get(instanceId) || null;
  };

  const getStatus = (target, key) => {
    if (!validateDomainAccess(key)) {
      logger.scope('auth').error('Blocked status()! Valid Passkey is required.');
      return null;
    }
    const targetId = resolve(target);
    return targetId ? toInfo(targetId)?.mediaState || null : null;
  };

  const getCapabilities = (target, key) => {
    if (!validateDomainAccess(key)) {
      logger.scope('auth').error('Blocked capabilities()! Valid Passkey is required.');
      return null;
    }
    const targetId = resolve(target);
    return targetId ? toInfo(targetId)?.capabilities || null : null;
  };

  const listInstances = key => {
    if (!validateDomainAccess(key)) {
      logger.scope('auth').error('Blocked list()! Valid Passkey is required.');
      return [];
    }
    return list();
  };

  const annotateInstances = (notesDict, key) => {
    if (!validateDomainAccess(key)) {
      logger.scope('auth').error('Blocked note()! Valid Passkey is required.');
      return;
    }
    if (typeof notesDict === 'object' && notesDict) {
      for (const [id, note] of Object.entries(notesDict)) {
        setNote(id, note);
      }
    }
  };

  return { tagInstance, untagInstance, getByTag, getIframeElement, getStatus, getCapabilities, listInstances, annotateInstances, removeInstance };
}
