// Public SDK Entrypoint

export { ERROR_CODE, MEDIA_EVENTS, SREMOTE_ACTIONS, SREMOTE_EVENTS } from '@sremote/shared';
export * from './client.js';
export { default } from './client.js';
export * from './drivers/index.js';

// Internal barrel re-exports bundled into dist/index.mjs
export * from './fluent/index.js';
export { showInstallModal } from './ui/install-modal.js';
