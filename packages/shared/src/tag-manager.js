/**
 * Dedicated 1-to-N Tag Registry for SRemote.
 * Keys instances by Element, Adapter object, or internal channel token.
 */
export class TagManager {
  #instances;
  #elementToKeyMap;
  #tags = new Map();
  #pendingElements = new WeakMap();

  /**
   * @param {Object} [options={}]
   * @param {Map<any, any>} [options.instances] - Active instances map
   * @param {WeakMap<Element, any>} [options.elementToKeyMap] - Element -> key map
   */
  constructor(options = {}) {
    this.#instances = options.instances || new Map();
    this.#elementToKeyMap = options.elementToKeyMap || new WeakMap();
  }

  #findKeyByElement(element) {
    if (element?.nodeType !== 1) return null;
    if (this.#instances.has(element)) return element;
    const mapped = this.#elementToKeyMap.get(element);
    if (mapped && this.#instances.has(mapped)) return mapped;
    for (const [key, item] of this.#instances.entries()) {
      if (item.element === element || item.iframeEl === element || item.mediaElement === element || item.hostElement === element) {
        return key;
      }
    }
    return null;
  }

  #addPendingTag(element, cleanTag) {
    if (element?.nodeType !== 1) return false;
    let set = this.#pendingElements.get(element);
    if (!set) {
      set = new Set();
      this.#pendingElements.set(element, set);
    }
    set.add(cleanTag);
    return true;
  }

  resolve(target) {
    if (!target) return [];

    const matched = new Set();

    if (typeof target === 'string') {
      const tagSet = this.#tags.get(target);
      if (tagSet?.size > 0) {
        for (const key of tagSet) {
          if (this.#instances.has(key)) matched.add(key);
        }
        if (matched.size > 0) return Array.from(matched);
      }

      if (this.#instances.has(target)) {
        matched.add(target);
        return Array.from(matched);
      }

      if (typeof document !== 'undefined') {
        try {
          const elements = document.querySelectorAll(target);
          for (const element of elements) {
            const key = this.#findKeyByElement(element);
            if (key) matched.add(key);
          }
        } catch {}
      }
      return Array.from(matched);
    }

    if (typeof target === 'object' && target !== null) {
      if (target.nodeType === 1) {
        const key = this.#findKeyByElement(target);
        if (key) matched.add(key);
        return Array.from(matched);
      }
      if (this.#instances.has(target)) {
        matched.add(target);
        return Array.from(matched);
      }
      for (const [key, item] of this.#instances.entries()) {
        if (item.adapter === target || item.target === target) {
          matched.add(key);
        }
      }
    }

    return Array.from(matched);
  }

  tag(target, tagName) {
    const cleanTag = typeof tagName === 'string' ? tagName.trim() : '';
    if (!cleanTag) return false;

    const keys = this.resolve(target);
    let hasPendingElement = false;

    if (typeof target === 'object' && target !== null && target.nodeType === 1) {
      hasPendingElement = this.#addPendingTag(target, cleanTag);
    } else if (typeof target === 'string' && typeof document !== 'undefined' && keys.length === 0) {
      try {
        const elements = document.querySelectorAll(target);
        for (const element of elements) {
          if (this.#addPendingTag(element, cleanTag)) hasPendingElement = true;
        }
      } catch {}
    }

    if (keys.length === 0) return hasPendingElement;

    let tagSet = this.#tags.get(cleanTag);
    if (!tagSet) {
      tagSet = new Set();
      this.#tags.set(cleanTag, tagSet);
    }
    for (const key of keys) {
      tagSet.add(key);
    }
    return true;
  }

  untag(tagName, target = null) {
    const cleanTag = typeof tagName === 'string' ? tagName.trim() : '';
    if (!cleanTag) return false;
    const tagSet = this.#tags.get(cleanTag);
    if (!tagSet) return false;

    if (!target) {
      this.#tags.delete(cleanTag);
      return true;
    }

    const keys = this.resolve(target);
    let removed = false;
    for (const key of keys) {
      if (tagSet.delete(key)) removed = true;
    }
    if (tagSet.size === 0) this.#tags.delete(cleanTag);
    return removed;
  }

  getByTag(tagName) {
    const cleanTag = typeof tagName === 'string' ? tagName.trim() : '';
    if (!cleanTag) return [];
    const tagSet = this.#tags.get(cleanTag);
    if (!tagSet) return [];
    return Array.from(tagSet).filter(key => this.#instances.has(key));
  }

  getTags(targetKey) {
    if (!targetKey) return [];
    const result = [];
    for (const [tagName, tagSet] of this.#tags.entries()) {
      if (tagSet.has(targetKey)) result.push(tagName);
    }
    return result;
  }

  syncElement(targetKey, element) {
    if (!targetKey || element?.nodeType !== 1) return;
    const rawAttr = element.getAttribute?.('data-sremote-tag');
    if (rawAttr) {
      const parts = rawAttr
        .split(/[\s,]+/)
        .map(item => item.trim())
        .filter(Boolean);
      for (const part of parts) this.tag(targetKey, part);
    }
    const pending = this.#pendingElements.get(element);
    if (pending) {
      for (const part of pending) this.tag(targetKey, part);
      this.#pendingElements.delete(element);
    }
  }

  cleanupInstance(targetKey) {
    if (!targetKey) return;
    for (const [tagName, tagSet] of this.#tags.entries()) {
      tagSet.delete(targetKey);
      if (tagSet.size === 0) this.#tags.delete(tagName);
    }
  }
}
