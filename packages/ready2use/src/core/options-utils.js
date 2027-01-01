/**
 * Extracts `<prefix><field>` options into a flat `{ [field]: value }` object
 * for forwarding provider-specific flags to underlying player SDKs.
 *
 * @param {Record<string, any>} options
 * @param {string} prefix
 * @param {Set<string> | string[]} [excludeKeys=[]]
 * @returns {Record<string, any>}
 */
export function extractPrefixedOptions(options, prefix, excludeKeys = []) {
  if (!options || typeof options !== 'object') return {};
  const excluded = excludeKeys instanceof Set ? excludeKeys : new Set(excludeKeys);
  const extracted = {};

  for (const [key, value] of Object.entries(options)) {
    if (!key.startsWith(prefix) || value === undefined) continue;
    const field = key.slice(prefix.length);
    if (!field || excluded.has(field) || excluded.has(key)) continue;
    extracted[field] = value;
  }

  return extracted;
}
