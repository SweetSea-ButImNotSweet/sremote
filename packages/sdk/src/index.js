// Public SDK Entrypoint

export { ERROR_CODE, MEDIA_EVENTS, SREMOTE_ACTIONS, SREMOTE_EVENTS } from '@sremote/shared/public';
export { createSRemote, default, SRemoteClient, sremote } from './client.js';
export { showInstallModal } from './ui/install-modal.js';
