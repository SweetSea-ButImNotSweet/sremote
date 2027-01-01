import { dom } from './dom/dom-hunter.js';

/**
 * Classifies a raw target input once at the boundary so drivers, fluent wrappers,
 * and tag managers share identical target semantics without duplicate parsing.
 *
 * @param {*} target
 * @returns {{ kind: 'default' | 'all' | 'element' | 'selector' | 'tag' | 'adapter', element?: Element, selector?: string, value?: string, adapter?: Object }}
 */
export function classifyTarget(target) {
  if (!target) {
    return { kind: 'default' };
  }

  if (target === 'all') {
    return { kind: 'all' };
  }

  if (typeof target === 'object') {
    if (target.nodeType === 1) {
      return { kind: 'element', element: target };
    }
    return { kind: 'adapter', adapter: target };
  }

  if (typeof target === 'string') {
    const trimmed = target.trim();
    if (!trimmed) return { kind: 'default' };
    if (trimmed === 'all') return { kind: 'all' };
    if (trimmed.startsWith('#') || trimmed.startsWith('.') || trimmed.includes('[') || trimmed.includes(' ')) {
      return { kind: 'selector', selector: trimmed };
    }
    return { kind: 'tag', value: trimmed };
  }

  return { kind: 'default' };
}

/**
 * Normalizes a raw target input once at the entry boundary (including CSS selector lookup),
 * returning an idempotent descriptor consumed by all drivers without duplicate DOM queries.
 *
 * @param {*} target
 * @returns {{ __normalizedTarget: true, kind: 'default' | 'all' | 'element' | 'selector' | 'tag' | 'adapter', tag: string|null, element: Element|null, selector: string|null, adapter: Object|null, raw: * }}
 */
export function normalizeTarget(target) {
  if (target && typeof target === 'object' && target.__normalizedTarget === true) {
    return target;
  }

  const classified = classifyTarget(target);
  if (classified.kind === 'element') {
    return { __normalizedTarget: true, kind: 'element', tag: null, element: classified.element || null, selector: null, adapter: null, raw: target };
  }

  if (classified.kind === 'adapter') {
    return { __normalizedTarget: true, kind: 'adapter', tag: null, element: null, selector: null, adapter: classified.adapter || null, raw: target };
  }

  if (classified.kind === 'selector' || classified.kind === 'tag') {
    const rawValue = classified.kind === 'selector' ? classified.selector : classified.value;
    let matchedElement = null;
    if (rawValue && typeof document !== 'undefined') {
      try {
        matchedElement = document.querySelector(rawValue);
      } catch {}
    }
    return {
      __normalizedTarget: true,
      kind: classified.kind,
      tag: rawValue || null,
      element: matchedElement,
      selector: rawValue || null,
      adapter: null,
      raw: target,
    };
  }

  return { __normalizedTarget: true, kind: classified.kind, tag: null, element: null, selector: null, adapter: null, raw: target };
}

function resolveAdapterEntry(instances, targetAdapter) {
  if (!targetAdapter || !instances) return null;
  if (instances.has(targetAdapter)) {
    const entry = instances.get(targetAdapter);
    if (entry?.source === 'adapter') return { source: 'adapter', instance: entry.adapter || targetAdapter, targetKey: targetAdapter };
  }
  for (const [key, entry] of instances.entries()) {
    if (entry?.source === 'adapter' && (entry.adapter === targetAdapter || entry.rawAdapter === targetAdapter)) {
      return { source: 'adapter', instance: entry.adapter || targetAdapter, targetKey: key };
    }
  }
  return null;
}

function resolveClaimedElement(instances, element) {
  const claim = dom.getAdapterClaim(element);
  if (!claim?.adapter || !instances) return null;
  for (const [key, entry] of instances.entries()) {
    if (entry?.source !== 'adapter') continue;
    const adapter = entry.adapter;
    if (key === claim.adapter || adapter === claim.adapter || entry.rawAdapter === claim.adapter || (adapter && Object.getPrototypeOf(adapter) === claim.adapter)) {
      return { source: 'adapter', instance: adapter, targetKey: key };
    }
  }
  return null;
}

/**
 * Unified target resolver executed once before dispatching to drivers.
 * Priority: `default` (only-one) -> `adapter` -> `tag` -> `element` / `querySelector`.
 *
 * @param {*} target
 * @param {Object} [options={}]
 * @returns {{ source: 'adapter' | 'dom' | 'bridge', instance: any, targetKey: any } | { ambiguous: true, count: number } | null}
 */
export function resolveTarget(target, options = {}) {
  const { instanceManager = null, scanDOM = true, isCrossOriginIframe = null } = options;
  const descriptor = normalizeTarget(target);
  const instances = instanceManager?.instances || null;

  if (descriptor.adapter) {
    return resolveAdapterEntry(instances, descriptor.adapter);
  }

  if (descriptor.tag && instanceManager?.tagManager && instances) {
    const taggedKeys = instanceManager.tagManager.getByTag(descriptor.tag) || [];
    const matched = taggedKeys.filter(key => instances.has(key));
    if (matched.length > 1) {
      return { ambiguous: true, count: matched.length };
    }
    if (matched.length === 1) {
      const key = matched[0];
      const entry = instances.get(key);
      if (entry?.source === 'adapter') {
        return { source: 'adapter', instance: entry.adapter, targetKey: key };
      }
      if (entry?.source === 'dom' && scanDOM && entry.element) {
        const mediaEl = dom.resolve(entry.element);
        if (mediaEl && !dom.getAdapterClaim(mediaEl)) {
          return { source: 'dom', instance: mediaEl, targetKey: mediaEl };
        }
      }
      return { source: entry?.source || 'bridge', instance: entry?.element || null, targetKey: key };
    }
  }

  if (descriptor.tag && typeof document !== 'undefined' && typeof document.getElementById === 'function' && scanDOM) {
    const byId = document.getElementById(descriptor.tag);
    if (byId) {
      const claimed = resolveClaimedElement(instances, byId);
      if (claimed) return claimed;
      if (!isCrossOriginIframe?.(byId)) {
        const mediaEl = dom.resolve(byId);
        if (mediaEl && !dom.getAdapterClaim(mediaEl)) {
          return { source: 'dom', instance: mediaEl, targetKey: mediaEl };
        }
      }
    }
  }

  if (descriptor.element) {
    const claimed = resolveClaimedElement(instances, descriptor.element);
    if (claimed) return claimed;
    if (isCrossOriginIframe?.(descriptor.element)) {
      return { source: 'bridge', instance: null, targetKey: descriptor.element };
    }
    if (scanDOM) {
      const mediaEl = dom.resolve(descriptor.element);
      if (mediaEl && !dom.getAdapterClaim(mediaEl)) {
        return { source: 'dom', instance: mediaEl, targetKey: mediaEl };
      }
    }
    return null;
  }

  if (descriptor.kind === 'default') {
    const adapterEntries = [];
    if (instances) {
      for (const [key, entry] of instances.entries()) {
        if (entry?.source === 'adapter' && entry.adapter) {
          adapterEntries.push({ source: 'adapter', instance: entry.adapter, targetKey: key });
        }
      }
    }
    const unclaimedDom = scanDOM && typeof document !== 'undefined' ? dom.findAll().filter(el => !dom.getAdapterClaim(el)) : [];
    const totalCount = adapterEntries.length + unclaimedDom.length;
    if (totalCount > 1) {
      return { ambiguous: true, count: totalCount };
    }
    if (adapterEntries.length === 1) {
      return adapterEntries[0];
    }
    if (unclaimedDom.length === 1) {
      const mediaEl = dom.resolve(unclaimedDom[0]);
      return mediaEl ? { source: 'dom', instance: mediaEl, targetKey: mediaEl } : null;
    }
  }

  return null;
}
