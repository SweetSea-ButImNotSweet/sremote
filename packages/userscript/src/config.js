import { events, logger as sharedLogger } from '@sremote/shared/internal';

import { unsafeWindow } from '$';
import { LOG_LEVEL } from './const.js';

// Create unified logger for userscript with dynamic level checking
export const logger = sharedLogger.create({ prefix: 'userscript', level: LOG_LEVEL, defaultLevel: sharedLogger.LEVELS.INFO });

export const pageWindow = typeof unsafeWindow !== 'undefined' ? unsafeWindow : window;

export const MEDIA_EVENTS = events.MEDIA_EVENTS;
