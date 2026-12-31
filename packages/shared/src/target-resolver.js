/**
 * Classifies a raw target input once at the boundary so drivers, fluent wrappers,
 * and tag managers share identical target semantics without duplicate parsing.
 *
 * @param {*} target
 * @returns {{ kind: 'default' | 'all' | 'element' | 'selector' | 'id_or_tag', element?: Element, id?: string|null, selector?: string, value?: string }}
 */
export function classifyTarget(target) {
  if (!target) {
    return { kind: 'default' };
  }

  if (target === 'all') {
    return { kind: 'all' };
  }

  if (typeof target === 'object' && target.nodeType === 1) {
    const id = target.getAttribute?.('data-sremote-id') || target.id || null;
    return { kind: 'element', element: target, id };
  }

  if (typeof target === 'string') {
    const trimmed = target.trim();
    if (!trimmed) return { kind: 'default' };
    if (trimmed === 'all') return { kind: 'all' };
    if (trimmed.startsWith('#') || trimmed.startsWith('.') || trimmed.includes('[') || trimmed.includes(' ')) {
      return { kind: 'selector', selector: trimmed };
    }
    return { kind: 'id_or_tag', value: trimmed };
  }

  return { kind: 'default' };
}

/**
 * Normalizes a raw target input once at the entry boundary (including CSS selector lookup),
 * returning an idempotent descriptor consumed by all drivers without duplicate DOM queries.
 *
 * @param {*} target
 * @returns {{ __normalizedTarget: true, kind: 'default' | 'all' | 'element' | 'selector' | 'id_or_tag', id: string|null, element: Element|null, selector: string|null, raw: * }}
 */
export function normalizeTarget(target) {
  if (target && typeof target === 'object' && target.__normalizedTarget === true) {
    return target;
  }

  const classified = classifyTarget(target);
  if (classified.kind === 'element') {
    return { __normalizedTarget: true, kind: 'element', id: classified.id || null, element: classified.element || null, selector: null, raw: target };
  }

  if (classified.kind === 'selector') {
    let matchedElement = null;
    if (typeof document !== 'undefined') {
      try {
        matchedElement = document.querySelector(classified.selector);
      } catch {}
    }
    const elementId = matchedElement?.getAttribute?.('data-sremote-id') || matchedElement?.id || null;
    return { __normalizedTarget: true, kind: 'selector', id: elementId, element: matchedElement, selector: classified.selector, raw: target };
  }

  if (classified.kind === 'id_or_tag') {
    return { __normalizedTarget: true, kind: 'id_or_tag', id: classified.value || null, element: null, selector: null, raw: target };
  }

  return { __normalizedTarget: true, kind: classified.kind, id: null, element: null, selector: null, raw: target };
}
