// ============================================================================
// SRemote User Configuration
// ============================================================================
export const VERSION = '5.0.0';
export const NS = 'sremote:';

export const LOG_LEVEL = 3; // 0: None, 1: Error/Warn, 2: Debug, 3: Full Log

// Attach to globalThis to prevent tree-shaking/inlining during bundling
globalThis.SREMOTE_CONFIG = { VERSION, NS, LOG_LEVEL };
// ============================================================================
