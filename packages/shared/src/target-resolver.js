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
    return {
      __normalizedTarget: true,
      kind: 'element',
      tag: null,
      element: classified.element || null,
      selector: null,
      adapter: null,
      raw: target,
    };
  }

  if (classified.kind === 'adapter') {
    return {
      __normalizedTarget: true,
      kind: 'adapter',
      tag: null,
      element: null,
      selector: null,
      adapter: classified.adapter || null,
      raw: target,
    };
  }

  if (classified.kind === 'selector') {
    let matchedElement = null;
    if (typeof document !== 'undefined') {
      try {
        matchedElement = document.querySelector(classified.selector);
      } catch {}
    }
    return {
      __normalizedTarget: true,
      kind: 'selector',
      tag: null,
      element: matchedElement,
      selector: classified.selector,
      adapter: null,
      raw: target,
    };
  }

  if (classified.kind === 'tag') {
    return {
      __normalizedTarget: true,
      kind: 'tag',
      tag: classified.value || null,
      element: null,
      selector: null,
      adapter: null,
      raw: target,
    };
  }

  return {
    __normalizedTarget: true,
    kind: classified.kind,
    tag: null,
    element: null,
    selector: null,
    adapter: null,
    raw: target,
  };
}
