import { logger } from '../core/config.js';
import { VERSION } from '../core/const.js';
import { t } from '../core/i18n.js';
import { GM, Storage } from '../core/storage.js';
import { normalizeOrigin } from '../core/utils.js';
import { exportUserscriptHostBridge } from './exporter.js';
import { createHostBridge } from './host-bridge.js';
import { createParentKernel } from './kernel.js';
import { registerMenuCommands } from './menu.js';

function registerBlockedPageMenu(currentOrigin, normOrigin) {
  try {
    if (!GM.register) return;
    GM.register(t('menuReset', { target: location.origin }), () => {
      Storage.permissions.remove(normOrigin);
      Storage.preferences.setBadgeHidden(normOrigin, false);
      alert(t('alertResetDone', { origin: currentOrigin }));
    });
    GM.register(t('menuClearAll'), () => {
      if (!confirm(t('confirmClearAll'))) return;
      Storage.clearAll();
      alert(t('alertClearDone'));
    });
  } catch {}
}

function syncStoredLogLevel() {
  try {
    const storedLogLevel = Storage.preferences.getLogLevel();
    if (storedLogLevel === null || storedLogLevel === undefined || storedLogLevel === '') return;
    const parsedLevel = Number(storedLogLevel);
    if (!Number.isNaN(parsedLevel) && parsedLevel >= -1) {
      logger.setLevel(parsedLevel);
    }
  } catch {}
}

export function initParentController() {
  const currentOrigin = location.origin;
  const normOrigin = normalizeOrigin(currentOrigin);

  const isBlockedInStore = Storage.permissions.get(normOrigin, '*') === 0 || Storage.permissions.get('*', normOrigin) === 0;
  if (isBlockedInStore) {
    logger.log(
      `%c[SRemote] THIS PAGE IS BLOCKED PERMANENTLY!%c\nOrigin '${currentOrigin}' is in the permanent deny list. SRemote execution is aborted.\nUse the Tampermonkey menu to reset permissions if needed.`,
      'background: #ef4444; color: #ffffff; font-size: 24px; font-weight: 900; padding: 6px 12px; border-radius: 4px;',
      'color: #f87171; font-size: 13px; font-weight: bold;',
    );
    registerBlockedPageMenu(currentOrigin, normOrigin);
    return null;
  }

  registerMenuCommands();
  logger.log(`%c[sremote v${VERSION}] Parent Controller Initialized`, 'background: #0f172a; color: #38bdf8; font-weight: bold; padding: 2px 6px;');
  syncStoredLogLevel();

  const kernel = createParentKernel();
  const hostBridge = createHostBridge({ kernel, logger, version: VERSION });
  const cleanupExport = exportUserscriptHostBridge(hostBridge, { version: VERSION, logger });
  kernel.onDestroy(cleanupExport);

  return { kernel, hostBridge };
}
