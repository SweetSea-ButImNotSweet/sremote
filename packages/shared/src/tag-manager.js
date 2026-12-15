/**
 * Dedicated 1-to-N Tag Registry for SRemote.
 * Keeps tag management decoupled from InstanceManager connection/event state.
 *
 * @param {Object} [options={}]
 * @param {Map<string, any>} [options.instances] - Active instances map
 * @param {WeakMap<any, string>} [options.iframeToAssignedIdMap] - Assigned iframe -> instanceId map
 * @returns {Object} TagManager
 */
export function createTagManager(options = {}) {
  const instances = options.instances || new Map();
  const iframeToAssignedIdMap = options.iframeToAssignedIdMap || new WeakMap();

  const tags = new Map(); // tagName -> Set<instanceId>
  const pendingElements = new WeakMap(); // Element -> Set<tagName>

  function findInstanceIdByElement(el) {
    if (el?.nodeType !== 1) return null;
    const assigned = iframeToAssignedIdMap.get(el);
    if (assigned && instances.has(assigned)) return assigned;
    const attrId = el.getAttribute?.('data-sremote-id');
    if (attrId && instances.has(attrId)) return attrId;
    for (const [id, item] of instances.entries()) {
      if (item.iframeEl === el || item.mediaElement === el || item.hostElement === el) {
        return id;
      }
    }
    return null;
  }

  function resolve(target) {
    if (!target) return [];
    if (target === 'all') return Array.from(instances.keys());

    const matched = new Set();

    if (typeof target === 'string') {
      if (instances.has(target)) {
        matched.add(target);
        return Array.from(matched);
      }

      const tagSet = tags.get(target);
      if (tagSet?.size > 0) {
        for (const id of tagSet) {
          if (instances.has(id)) matched.add(id);
        }
        if (matched.size > 0) return Array.from(matched);
      }

      if (typeof document !== 'undefined') {
        try {
          const els = document.querySelectorAll(target);
          for (const el of els) {
            const id = findInstanceIdByElement(el);
            if (id) matched.add(id);
          }
        } catch {}
      }
      return Array.from(matched);
    }

    if (typeof target === 'object' && target !== null && target.nodeType === 1) {
      const id = findInstanceIdByElement(target);
      if (id) matched.add(id);
    }

    return Array.from(matched);
  }

  function addPendingTag(el, cleanTag) {
    if (!el || el.nodeType !== 1) return false;
    let set = pendingElements.get(el);
    if (!set) {
      set = new Set();
      pendingElements.set(el, set);
    }
    set.add(cleanTag);
    return true;
  }

  function tag(target, tagName) {
    const cleanTag = typeof tagName === 'string' ? tagName.trim() : '';
    if (!cleanTag) return false;

    const ids = resolve(target);
    let hasPendingEl = false;

    if (typeof target === 'object' && target !== null && target.nodeType === 1) {
      hasPendingEl = addPendingTag(target, cleanTag);
    } else if (typeof target === 'string' && typeof document !== 'undefined' && ids.length === 0) {
      try {
        const els = document.querySelectorAll(target);
        for (const el of els) {
          if (addPendingTag(el, cleanTag)) hasPendingEl = true;
        }
      } catch {}
    }

    if (ids.length === 0) return hasPendingEl;

    let tagSet = tags.get(cleanTag);
    if (!tagSet) {
      tagSet = new Set();
      tags.set(cleanTag, tagSet);
    }
    for (const id of ids) {
      tagSet.add(id);
    }
    return true;
  }

  function untag(tagName, target = null) {
    const cleanTag = typeof tagName === 'string' ? tagName.trim() : '';
    if (!cleanTag) return false;
    const tagSet = tags.get(cleanTag);
    if (!tagSet) return false;

    if (!target) {
      tags.delete(cleanTag);
      return true;
    }

    const ids = resolve(target);
    let removed = false;
    for (const id of ids) {
      if (tagSet.delete(id)) removed = true;
    }
    if (tagSet.size === 0) tags.delete(cleanTag);
    return removed;
  }

  function getByTag(tagName) {
    const cleanTag = typeof tagName === 'string' ? tagName.trim() : '';
    if (!cleanTag) return [];
    const tagSet = tags.get(cleanTag);
    if (!tagSet) return [];
    return Array.from(tagSet).filter(id => instances.has(id));
  }

  function getTags(instanceId) {
    if (!instanceId) return [];
    const result = [];
    for (const [tagName, tagSet] of tags.entries()) {
      if (tagSet.has(instanceId)) result.push(tagName);
    }
    return result;
  }

  function syncElement(instanceId, el) {
    if (!instanceId || el?.nodeType !== 1) return;
    const rawAttr = el.getAttribute?.('data-sremote-tag');
    if (rawAttr) {
      const parts = rawAttr
        .split(/[\s,]+/)
        .map(s => s.trim())
        .filter(Boolean);
      for (const t of parts) tag(instanceId, t);
    }
    const pending = pendingElements.get(el);
    if (pending) {
      for (const t of pending) tag(instanceId, t);
      pendingElements.delete(el);
    }
  }

  function cleanupInstance(instanceId) {
    if (!instanceId) return;
    for (const [tagName, tagSet] of tags.entries()) {
      tagSet.delete(instanceId);
      if (tagSet.size === 0) tags.delete(tagName);
    }
  }

  function listTags() {
    const out = {};
    for (const [tagName, tagSet] of tags.entries()) {
      const active = Array.from(tagSet).filter(id => instances.has(id));
      if (active.length > 0) out[tagName] = active;
    }
    return out;
  }

  return {
    tag,
    untag,
    getByTag,
    getTags,
    resolve,
    syncElement,
    cleanupInstance,
    listTags,
  };
}
