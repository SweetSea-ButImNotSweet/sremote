// Public SDK Entrypoint
export * from './client.js';
export { default } from './client.js';
export { showInstallModal } from './ui/install-modal.js';
export { SREMOTE_EVENTS, SREMOTE_ACTIONS, MEDIA_EVENTS, ERROR_CODE } from '@sremote/shared';

// Internal barrel re-exports bundled into dist/index.mjs
export * from './fluent/index.js';
export * from './drivers/index.js';
