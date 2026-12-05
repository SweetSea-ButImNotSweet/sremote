/**
 * Tri-Dialect Event Mapping System for SRemote v4.3.
 * Separates unambiguous internal Canonical Event IDs from public Dialect Event Names:
 *  - 'html5'   : Classic HTML5 Media Events (default)
 *  - 'sremote' : Semantic SRemote Event Labels
 *  - 'vivid'   : Vivid BAD SQUAD Street-Music Dialect
 */

export const DEFAULT_EVENT_DIALECT = 'html5';
export const EVENT_DIALECTS = Object.freeze(['html5', 'sremote', 'vivid']);

export const CANONICAL_EVENTS = Object.freeze({
  PLAY: 'play',
  PLAYING: 'playing',
  PAUSE: 'pause',
  SEEKING: 'seeking',
  SEEKED: 'seeked',
  CAN_PLAY: 'canplay',
  CAN_PLAY_THROUGH: 'canplaythrough',
  WAITING: 'waiting',
  STALLED: 'stalled',
  TIME_UPDATE: 'timeupdate',
  ENDED: 'ended',
  ERROR: 'error',
  VOLUME_CHANGE: 'volumechange',
  RATE_CHANGE: 'ratechange',
  LOAD_START: 'loadstart',
  LOADED_METADATA: 'loadedmetadata',
  BUFFER_PROGRESS: 'buffer:progress',
  EMPTIED: 'emptied',
});

/**
 * Canonical 15-group event table mapping unambiguous internal Canonical Event IDs
 * to Semantic ('sremote') and Vivid ('vivid') dialects.
 */
export const EVENT_DIALECT_TABLE = Object.freeze([
  { canonical: [CANONICAL_EVENTS.PLAY, CANONICAL_EVENTS.PLAYING], html5: [CANONICAL_EVENTS.PLAY, CANONICAL_EVENTS.PLAYING], sremote: 'play', vivid: 'drop' },
  { canonical: [CANONICAL_EVENTS.PAUSE], html5: [CANONICAL_EVENTS.PAUSE], sremote: 'pause', vivid: 'break' },
  { canonical: [CANONICAL_EVENTS.SEEKING], html5: [CANONICAL_EVENTS.SEEKING], sremote: 'seek:start', vivid: 'scratch' },
  { canonical: [CANONICAL_EVENTS.SEEKED], html5: [CANONICAL_EVENTS.SEEKED], sremote: 'seek:end', vivid: 'land' },
  {
    canonical: [CANONICAL_EVENTS.CAN_PLAY, CANONICAL_EVENTS.CAN_PLAY_THROUGH],
    html5: [CANONICAL_EVENTS.CAN_PLAY, CANONICAL_EVENTS.CAN_PLAY_THROUGH],
    sremote: 'ready',
    vivid: 'standby',
  },
  { canonical: [CANONICAL_EVENTS.WAITING, CANONICAL_EVENTS.STALLED], html5: [CANONICAL_EVENTS.WAITING, CANONICAL_EVENTS.STALLED], sremote: 'buffering', vivid: 'catch-breath' },
  { canonical: [CANONICAL_EVENTS.TIME_UPDATE], html5: [CANONICAL_EVENTS.TIME_UPDATE], sremote: 'progress', vivid: 'beat' },
  { canonical: [CANONICAL_EVENTS.ENDED], html5: [CANONICAL_EVENTS.ENDED], sremote: 'finish', vivid: 'complete' },
  { canonical: [CANONICAL_EVENTS.ERROR], html5: [CANONICAL_EVENTS.ERROR], sremote: 'error', vivid: 'crash' },
  { canonical: [CANONICAL_EVENTS.VOLUME_CHANGE], html5: [CANONICAL_EVENTS.VOLUME_CHANGE], sremote: 'volume', vivid: 'gain' },
  { canonical: [CANONICAL_EVENTS.RATE_CHANGE], html5: [CANONICAL_EVENTS.RATE_CHANGE], sremote: 'speed', vivid: 'tempo' },
  { canonical: [CANONICAL_EVENTS.LOAD_START], html5: [CANONICAL_EVENTS.LOAD_START], sremote: 'load', vivid: 'cue' },
  { canonical: [CANONICAL_EVENTS.LOADED_METADATA], html5: [CANONICAL_EVENTS.LOADED_METADATA], sremote: 'metadata', vivid: 'track-info' },
  { canonical: [CANONICAL_EVENTS.BUFFER_PROGRESS], html5: ['progress'], sremote: 'buffer:update', vivid: 'preload' },
  { canonical: [CANONICAL_EVENTS.EMPTIED], html5: [CANONICAL_EVENTS.EMPTIED], sremote: 'reset', vivid: 'clear' },
]);

const CANONICAL_ID_SET = new Set();
const DIALECT_TO_CANONICAL = { sremote: new Map(), vivid: new Map() };
const CANONICAL_TO_DIALECT = { html5: new Map(), sremote: new Map(), vivid: new Map() };

for (const row of EVENT_DIALECT_TABLE) {
  row.canonical.forEach((canonicalId, idx) => {
    CANONICAL_ID_SET.add(canonicalId);
    CANONICAL_TO_DIALECT.html5.set(canonicalId, row.html5[idx] || row.html5[0] || canonicalId);
    CANONICAL_TO_DIALECT.sremote.set(canonicalId, row.sremote);
    CANONICAL_TO_DIALECT.vivid.set(canonicalId, row.vivid);
  });
  DIALECT_TO_CANONICAL.sremote.set(row.sremote, row.canonical);
  DIALECT_TO_CANONICAL.vivid.set(row.vivid, row.canonical);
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
 * Resolves any dialect or canonical event name to its underlying Canonical Event ID(s).
 * Supports zero-config cross-dialect aliases while resolving the 'progress' collision
 * strictly according to the active/source dialect ('sremote' -> 'timeupdate', 'html5'/'vivid' -> 'buffer:progress').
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
  // html5 'progress' = network buffer progress ('buffer:progress'); sremote 'progress' = 'timeupdate'.
  if (ev === 'progress') {
    return activeDialect === 'sremote' ? [CANONICAL_EVENTS.TIME_UPDATE] : [CANONICAL_EVENTS.BUFFER_PROGRESS];
  }

  if (activeDialect === 'html5') {
    if (CANONICAL_ID_SET.has(ev)) {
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
 * Resolves a raw incoming event name + source dialect to a single primary Canonical Event ID for ingress.
 *
 * @param {string} eventName
 * @param {'html5' | 'sremote' | 'vivid'} [sourceDialect='html5']
 * @returns {string}
 */
export function resolvePrimaryCanonical(eventName, sourceDialect = DEFAULT_EVENT_DIALECT) {
  const resolved = resolveCanonicalEvents(eventName, sourceDialect);
  return (
    resolved[0] ||
    String(eventName || '')
      .toLowerCase()
      .trim()
  );
}

/**
 * Converts a Canonical Event ID into its public label in the target dialect.
 *
 * @param {string} canonicalId
 * @param {'html5' | 'sremote' | 'vivid'} [dialect='html5']
 * @returns {string}
 */
export function toDialectEvent(canonicalId, dialect = DEFAULT_EVENT_DIALECT) {
  const ev = String(canonicalId || '')
    .toLowerCase()
    .trim();
  if (!ev) return ev;
  const activeDialect = normalizeDialect(dialect);
  return CANONICAL_TO_DIALECT[activeDialect]?.get(ev) || ev;
}
