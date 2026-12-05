/**
 * Tri-Dialect Event Mapping System for SRemote v4.3.
 * Supports:
 *  - 'html5'   : Classic HTML5 Media Events (default)
 *  - 'sremote' : Semantic SRemote Event Labels
 *  - 'vivid'   : Vivid BAD SQUAD Street-Music Dialect
 */

export const DEFAULT_EVENT_DIALECT = 'html5';
export const EVENT_DIALECTS = Object.freeze(['html5', 'sremote', 'vivid']);

/**
 * Canonical 15-group event table mapping HTML5 canonical events to Semantic and Vivid dialects.
 */
export const EVENT_DIALECT_TABLE = Object.freeze([
  { html5: ['play', 'playing'], sremote: 'play', vivid: 'drop' },
  { html5: ['pause'], sremote: 'pause', vivid: 'break' },
  { html5: ['seeking'], sremote: 'seek:start', vivid: 'scratch' },
  { html5: ['seeked'], sremote: 'seek:end', vivid: 'land' },
  { html5: ['canplay', 'canplaythrough'], sremote: 'ready', vivid: 'standby' },
  { html5: ['waiting', 'stalled'], sremote: 'buffering', vivid: 'catch-breath' },
  { html5: ['timeupdate'], sremote: 'progress', vivid: 'beat' },
  { html5: ['ended'], sremote: 'finish', vivid: 'complete' },
  { html5: ['error'], sremote: 'error', vivid: 'crash' },
  { html5: ['volumechange'], sremote: 'volume', vivid: 'gain' },
  { html5: ['ratechange'], sremote: 'speed', vivid: 'tempo' },
  { html5: ['loadstart'], sremote: 'load', vivid: 'cue' },
  { html5: ['loadedmetadata'], sremote: 'metadata', vivid: 'track-info' },
  { html5: ['progress'], sremote: 'buffer:update', vivid: 'preload' },
  { html5: ['emptied'], sremote: 'reset', vivid: 'clear' },
]);

const CANONICAL_HTML5_SET = new Set();
const DIALECT_TO_CANONICAL = {
  sremote: new Map(),
  vivid: new Map(),
};
const CANONICAL_TO_DIALECT = {
  sremote: new Map(),
  vivid: new Map(),
};

for (const row of EVENT_DIALECT_TABLE) {
  for (const canonical of row.html5) {
    CANONICAL_HTML5_SET.add(canonical);
    CANONICAL_TO_DIALECT.sremote.set(canonical, row.sremote);
    CANONICAL_TO_DIALECT.vivid.set(canonical, row.vivid);
  }
  DIALECT_TO_CANONICAL.sremote.set(row.sremote, row.html5);
  DIALECT_TO_CANONICAL.vivid.set(row.vivid, row.html5);
}

/**
 * Normalizes a dialect string to a supported value, defaulting to 'html5'.
 *
 * @param {string} [dialect]
 * @returns {'html5' | 'sremote' | 'vivid'}
 */
export function normalizeDialect(dialect) {
  const norm = String(dialect || '')
    .toLowerCase()
    .trim();
  return EVENT_DIALECTS.includes(norm) ? /** @type {'html5' | 'sremote' | 'vivid'} */ (norm) : DEFAULT_EVENT_DIALECT;
}

/**
 * Resolves any dialect or canonical event name to its underlying HTML5 canonical event name(s).
 * Supports zero-config cross-dialect aliases while resolving the 'progress' collision
 * strictly according to the active dialect ('sremote' -> timeupdate, 'html5'/'vivid' -> progress).
 *
 * @param {string} eventName
 * @param {'html5' | 'sremote' | 'vivid'} [dialect='html5']
 * @returns {string[]}
 */
export function resolveCanonicalEvents(eventName, dialect = DEFAULT_EVENT_DIALECT) {
  const ev = String(eventName || '')
    .toLowerCase()
    .trim();
  if (!ev || ev === '*') {
    return [ev];
  }

  const activeDialect = normalizeDialect(dialect);

  // Explicit collision guard for 'progress':
  // html5 'progress' = network buffer progress; sremote 'progress' = timeupdate.
  if (ev === 'progress') {
    return activeDialect === 'sremote' ? ['timeupdate'] : ['progress'];
  }

  if (activeDialect === 'html5') {
    if (CANONICAL_HTML5_SET.has(ev)) {
      return [ev];
    }
    return DIALECT_TO_CANONICAL.sremote.get(ev) || DIALECT_TO_CANONICAL.vivid.get(ev) || [ev];
  }

  const primaryHit = DIALECT_TO_CANONICAL[activeDialect]?.get(ev);
  if (primaryHit) {
    return primaryHit;
  }

  const secondaryDialect = activeDialect === 'sremote' ? 'vivid' : 'sremote';
  const secondaryHit = DIALECT_TO_CANONICAL[secondaryDialect]?.get(ev);
  if (secondaryHit) {
    return secondaryHit;
  }

  return [ev];
}

/**
 * Converts a canonical HTML5 event name into its equivalent label in the target dialect.
 *
 * @param {string} canonicalEvent
 * @param {'html5' | 'sremote' | 'vivid'} [dialect='html5']
 * @returns {string}
 */
export function toDialectEvent(canonicalEvent, dialect = DEFAULT_EVENT_DIALECT) {
  const ev = String(canonicalEvent || '')
    .toLowerCase()
    .trim();
  const activeDialect = normalizeDialect(dialect);
  if (activeDialect === 'html5' || !ev) {
    return ev;
  }
  return CANONICAL_TO_DIALECT[activeDialect]?.get(ev) || ev;
}
