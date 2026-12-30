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
