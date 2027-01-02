import './core/constants.js';
import { initIframeAgent } from './iframe/index.js';
import { initParentController } from './parent/index.js';

(function SRemoteMain() {
  'use strict';

  if (window.top === window.self) {
    initParentController();
  } else {
    initIframeAgent();
  }
})();
