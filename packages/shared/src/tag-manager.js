/**
 * Dedicated 1-to-N Tag Registry for SRemote.
 * Keys instances by Element, Adapter object, or internal channel token.
 *
 * @param {Object} [options={}]
 * @param {Map<any, any>} [options.instances] - Active instances map
 * @param {WeakMap<Element, any>} [options.elementToKeyMap] - Element -> key map
 * @returns {Object} TagManager
 */
export function createTagManager(options = {}) {
  const instances = options.instances || new Map();
  const elementToKeyMap = options.elementToKeyMap || new WeakMap();

  const tags = new Map(); // tagName -> Set<targetKey>
  const pendingElements = new WeakMap(); // Element -> Set<tagName>

  function findKeyByElement(el) {
    if (el?.nodeType !== 1) return null;
    if (instances.has(el)) return el;
    const mapped = elementToKeyMap.get(el);
    if (mapped && instances.has(mapped)) return mapped;
    for (const [key, item] of instances.entries()) {
      if (item.element === el || item.iframeEl === el || item.mediaElement === el || item.hostElement === el) {
        return key;
      }
    }
    return null;
  }

  function resolve(target) {
    if (!target) return [];
    if (target === 'all') return Array.from(instances.keys());

    const matched = new Set();

    if (typeof target === 'string') {
      const tagSet = tags.get(target);
      if (tagSet?.size > 0) {
        for (const key of tagSet) {
          if (instances.has(key)) matched.add(key);
        }
        if (matched.size > 0) return Array.from(matched);
      }

      if (instances.has(target)) {
        matched.add(target);
        return Array.from(matched);
      }

      if (typeof document !== 'undefined') {
        try {
          const els = document.querySelectorAll(target);
          for (const el of els) {
            const key = findKeyByElement(el);
            if (key) matched.add(key);
          }
        } catch {}
      }
      return Array.from(matched);
    }

    if (typeof target === 'object' && target !== null) {
      if (target.nodeType === 1) {
        const key = findKeyByElement(target);
        if (key) matched.add(key);
        return Array.from(matched);
      }
      if (instances.has(target)) {
        matched.add(target);
        return Array.from(matched);
      }
      for (const [key, item] of instances.entries()) {
        if (item.adapter === target || item.target === target) {
          matched.add(key);
        }
      }
    }

    return Array.from(matched);
  }

  function addPendingTag(el, cleanTag) {
    if (el?.nodeType !== 1) return false;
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

    const keys = resolve(target);
    let hasPendingEl = false;

    if (typeof target === 'object' && target !== null && target.nodeType === 1) {
      hasPendingEl = addPendingTag(target, cleanTag);
    } else if (typeof target === 'string' && typeof document !== 'undefined' && keys.length === 0) {
      try {
        const els = document.querySelectorAll(target);
        for (const el of els) {
          if (addPendingTag(el, cleanTag)) hasPendingEl = true;
        }
      } catch {}
    }

    if (keys.length === 0) return hasPendingEl;

    let tagSet = tags.get(cleanTag);
    if (!tagSet) {
      tagSet = new Set();
      tags.set(cleanTag, tagSet);
    }
    for (const key of keys) {
      tagSet.add(key);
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

    const keys = resolve(target);
    let removed = false;
    for (const key of keys) {
      if (tagSet.delete(key)) removed = true;
    }
    if (tagSet.size === 0) tags.delete(cleanTag);
    return removed;
  }

  function getByTag(tagName) {
    const cleanTag = typeof tagName === 'string' ? tagName.trim() : '';
    if (!cleanTag) return [];
    const tagSet = tags.get(cleanTag);
    if (!tagSet) return [];
    return Array.from(tagSet).filter(key => instances.has(key));
  }

  function getTags(targetKey) {
    if (!targetKey) return [];
    const result = [];
    for (const [tagName, tagSet] of tags.entries()) {
      if (tagSet.has(targetKey)) result.push(tagName);
    }
    return result;
  }

  function syncElement(targetKey, el) {
    if (!targetKey || el?.nodeType !== 1) return;
    const rawAttr = el.getAttribute?.('data-sremote-tag');
    if (rawAttr) {
      const parts = rawAttr
        .split(/[\s,]+/)
        .map(s => s.trim())
        .filter(Boolean);
      for (const t of parts) tag(targetKey, t);
    }
    const pending = pendingElements.get(el);
    if (pending) {
      for (const t of pending) tag(targetKey, t);
      pendingElements.delete(el);
    }
  }

  function cleanupInstance(targetKey) {
    if (!targetKey) return;
    for (const [tagName, tagSet] of tags.entries()) {
      tagSet.delete(targetKey);
      if (tagSet.size === 0) tags.delete(tagName);
    }
  }

  return { tag, untag, getByTag, getTags, resolve, syncElement, cleanupInstance };
}
