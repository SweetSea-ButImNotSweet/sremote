/**
 * SRemote Demo - Developer Test Harness Controller
 *
 * Implements 6 fully-isolated iframe slots driven by window.sremote API.
 * Uses consistent iframe templates, proactive instance ID pre-assignment via
 * name / data-sremote-id / SRemote API, consolidated Play/Pause toggle,
 * responsive seek slider with dynamic time format alignment, and per-slot state isolation.
 */

(function initSRemoteDemo() {
  'use strict';

  // Dynamic resolver for SRemote API
  function getSRemoteApi() {
    if (typeof window === 'undefined') return null;
    if (window.sremote && !window.sremote.isDummy) return window.sremote;
    if (window.SRemoteWrapper?.sremote && !window.SRemoteWrapper.sremote.isDummy) return window.SRemoteWrapper.sremote;
    if (window.SRemote && !window.SRemote.isDummy) return window.SRemote;
    return window.sremote || null;
  }

  // Proxy object ensuring sremoteApi.method() always dynamically targets the latest active API
  const sremoteApi = new Proxy(
    {},
    {
      get(target, prop) {
        const api = getSRemoteApi();
        if (!api) return undefined;
        const val = api[prop];
        if (typeof val === 'function') return val.bind(api);
        return val;
      },
    },
  );

  // Constants
  const TOTAL_SLOTS = 6;
  const IFRAME_ALLOW_POLICY = 'autoplay; clipboard-write; encrypted-media; picture-in-picture; web-share';

  /**
   * Fully Generalized Adaptive Time Formatter.
   * Dynamically aligns digit width and zero-padding between currentTime and duration
   * for any time scale: seconds, minutes, hours, 10h, 100h, 1000h, ...:
   *
   * - Under 10 mins:         m:ss / m:ss             (e.g., 1:10 / 5:50)
   * - 10 mins to < 1 hour:   mm:ss / mm:ss           (e.g., 01:10 / 10:50)
   * - 1 hour to < 10 hours:  h:mm:ss / h:mm:ss       (e.g., 0:01:10 / 1:50:50)
   * - 10h to < 100h:         hh:mm:ss / hh:mm:ss     (e.g., 01:10:00 / 10:00:00)
   * - 100h to < 1000h:       hhh:mm:ss / hhh:mm:ss   (e.g., 001:10:00 / 100:00:00)
   * - 1000h+:                hhhh:mm:ss / hhhh:mm:ss (e.g., 0001:10:00 / 1000:00:00)
   */
  function formatTime(seconds, referenceDuration = 0) {
    if (typeof seconds !== 'number' || isNaN(seconds) || seconds < 0) {
      seconds = 0;
    }
    const maxSecs = Math.max(seconds, referenceDuration || 0);
    const totalSecs = Math.floor(seconds);

    const hrs = Math.floor(totalSecs / 3600);
    const mins = Math.floor((totalSecs % 3600) / 60);
    const secs = totalSecs % 60;

    const pad2 = n => String(n).padStart(2, '0');

    // If total scale is 1 hour or more (>= 3600s)
    if (maxSecs >= 3600) {
      const maxHrs = Math.floor(maxSecs / 3600);
      const hourDigits = String(maxHrs).length; // 1 digit for <10h, 2 digits for <100h, 3 for <1000h, etc.
      const formattedHrs = hourDigits > 1 ? String(hrs).padStart(hourDigits, '0') : String(hrs);
      return `${formattedHrs}:${pad2(mins)}:${pad2(secs)}`;
    }

    // If total scale is 10 minutes to < 1 hour (600s - 3599s)
    if (maxSecs >= 600) {
      return `${pad2(mins)}:${pad2(secs)}`;
    }

    // Under 10 minutes (< 600s)
    return `${mins}:${pad2(secs)}`;
  }

  // Individual Slot Controller Class
  class SlotController {
    constructor(slotNumber) {
      this.slotNumber = slotNumber;
      this.instanceId = `slot_${slotNumber}`;
      this.currentUrl = '';
      this.iframeEl = null;
      this.isUserSeeking = false;

      // State
      this.connectionStatus = 'idle'; // 'idle' | 'loading' | 'connected' | 'disconnected' | 'error'
      this.mediaState = { paused: true, currentTime: 0, duration: 0, volume: 1, muted: false, playbackRate: 1, mediaType: null };

      // Cache DOM Elements
      this.dom = {
        panel: document.getElementById(`slot-panel-${slotNumber}`),
        badge: document.getElementById(`badge-${slotNumber}`),
        urlInput: document.getElementById(`url-input-${slotNumber}`),
        loadBtn: document.getElementById(`load-btn-${slotNumber}`),
        iframeContainer: document.getElementById(`iframe-container-${slotNumber}`),
        seekRange: document.getElementById(`seek-range-${slotNumber}`),
        timeVal: document.getElementById(`time-val-${slotNumber}`),
        toggleBtn: document.getElementById(`toggle-btn-${slotNumber}`),
        seekBackBtn: document.getElementById(`seek-back-btn-${slotNumber}`),
        seekFwdBtn: document.getElementById(`seek-fwd-btn-${slotNumber}`),
        muteBtn: document.getElementById(`mute-btn-${slotNumber}`),
        pipBtn: document.getElementById(`pip-btn-${slotNumber}`),
        fsBtn: document.getElementById(`fs-btn-${slotNumber}`),
        volRange: document.getElementById(`vol-range-${slotNumber}`),
        volVal: document.getElementById(`vol-val-${slotNumber}`),
        rateSelect: document.getElementById(`rate-select-${slotNumber}`),
        connState: document.getElementById(`conn-state-${slotNumber}`),
        mediaState: document.getElementById(`media-state-${slotNumber}`),
      };

      this.bindEvents();
    }

    bindEvents() {
      // Load button click
      this.dom.loadBtn.addEventListener('click', () => {
        const url = this.dom.urlInput.value.trim();
        if (url) {
          this.loadUrl(url);
        }
      });

      // Enter key in URL input
      this.dom.urlInput.addEventListener('keydown', e => {
        if (e.key === 'Enter') {
          e.preventDefault();
          this.dom.loadBtn.click();
        }
      });

      // Consolidated Play / Pause Toggle
      this.dom.toggleBtn.addEventListener('click', () => this.sendSRemoteCommand('toggle'));

      // Seek -10s / +10s
      this.dom.seekBackBtn.addEventListener('click', () => this.sendSRemoteCommand('seek', -10));
      this.dom.seekFwdBtn.addEventListener('click', () => this.sendSRemoteCommand('seek', 10));

      // Interactive Seek Slider
      this.dom.seekRange.addEventListener('input', e => {
        this.isUserSeeking = true;
        const targetTime = parseFloat(e.target.value) || 0;
        const dur = this.mediaState.duration || 0;
        const formattedCur = formatTime(targetTime, dur);
        const formattedDur = dur > 0 ? formatTime(dur, dur) : '--:--';
        this.dom.timeVal.textContent = `${formattedCur} / ${formattedDur}`;
      });

      this.dom.seekRange.addEventListener('change', e => {
        const targetTime = parseFloat(e.target.value) || 0;
        this.sendSRemoteCommand('seekTo', targetTime);
        setTimeout(() => {
          this.isUserSeeking = false;
        }, 300);
      });

      // Mute / Unmute
      this.dom.muteBtn.addEventListener('click', () => {
        const nextMuted = !this.mediaState.muted;
        this.sendSRemoteCommand('mute', nextMuted);
      });

      // PiP
      this.dom.pipBtn.addEventListener('click', () => this.sendSRemoteCommand('pip'));

      // Fullscreen (delegated directly on iframe container or iframe)
      this.dom.fsBtn.addEventListener('click', () => {
        if (this.iframeEl) {
          if (document.fullscreenElement) {
            document.exitFullscreen?.().catch(() => {});
          } else {
            this.iframeEl.requestFullscreen?.().catch(() => {});
          }
        }
      });

      this.isUserChangingVol = false;
      this.volThrottleTimer = null;

      // Volume Range slider (Throttled real-time input + change)
      this.dom.volRange.addEventListener('input', e => {
        this.isUserChangingVol = true;
        const vol = parseFloat(e.target.value);
        this.dom.volVal.textContent = `${Math.round(vol * 100)}%`;

        // Throttle postMessage commands while sliding to prevent frame stutter
        if (!this.volThrottleTimer) {
          this.sendSRemoteCommand('volume', vol);
          this.volThrottleTimer = setTimeout(() => {
            this.volThrottleTimer = null;
            // Send latest value if still dragging
            const latestVol = parseFloat(this.dom.volRange.value);
            this.sendSRemoteCommand('volume', latestVol);
          }, 60);
        }
      });

      this.dom.volRange.addEventListener('change', e => {
        const vol = parseFloat(e.target.value);
        this.sendSRemoteCommand('volume', vol);
        setTimeout(() => {
          this.isUserChangingVol = false;
        }, 200);
      });

      // Playback Rate
      this.dom.rateSelect.addEventListener('change', e => {
        const rate = parseFloat(e.target.value);
        this.sendSRemoteCommand('playbackRate', rate);
      });
    }

    /**
     * Helper to get translated string safely
     */
    t(key, params) {
      if (window.i18n && typeof window.i18n.t === 'function') {
        return window.i18n.t(key, params);
      }
      return key;
    }

    /**
     * Creates and attaches a fresh <iframe> element according to standard template.
     * Proactively assigns instanceId to window.name, data-sremote-id, and sremote.assignId.
     */
    loadUrl(url) {
      this.currentUrl = url;
      this.setConnectionStatus('loading', this.t('status.conn_loading'));
      this.setControlsEnabled(false);

      // 1. Remove existing iframe from DOM
      this.dom.iframeContainer.innerHTML = '';

      // 2. Create uniform iframe element with exact policy attributes
      const iframe = document.createElement('iframe');
      iframe.className = 'slot-iframe';
      iframe.title = `Slot ${this.slotNumber} Media Frame`;
      iframe.allow = IFRAME_ALLOW_POLICY;
      iframe.setAttribute('allowfullscreen', '');
      iframe.setAttribute('loading', 'lazy');

      // Proactively embed instanceId into iframe attributes (Recognized by SRemote Iframe Agent & Parent Controller)
      iframe.name = `sremote_id=${encodeURIComponent(this.instanceId)}`;
      iframe.setAttribute('data-sremote-id', this.instanceId);
      iframe.src = url;

      this.iframeEl = iframe;
      this.dom.iframeContainer.appendChild(iframe);

      // 3. Pre-assign ID in SRemote Parent Controller
      if (sremoteApi?.instances?.assign) {
        sremoteApi.instances.assign(iframe, this.instanceId);
      } else if (sremoteApi && typeof sremoteApi.assignId === 'function') {
        sremoteApi.assignId(iframe, this.instanceId);
      }

      // 4. Multi-stage Handshake Discovery (Immediate + DOMContentLoaded + window.onload + Periodic Handshake Retries)
      // Attempt immediate handshake in case iframe is already evaluating
      this.triggerHandshake();

      // Attempt to listen directly to iframe contentWindow DOMContentLoaded (works for same-origin or local demo frames)
      try {
        iframe.contentWindow?.addEventListener?.('DOMContentLoaded', () => {
          if (this.iframeEl !== iframe) return;
          this.triggerHandshake();
        });
      } catch {}

      // Full iframe window load event
      iframe.addEventListener('load', () => {
        if (this.iframeEl !== iframe) return; // Discard stale load events
        this.triggerHandshake();
      });

      // Clear any prior handshake retry timer
      if (this.handshakeRetryTimer) {
        clearInterval(this.handshakeRetryTimer);
        this.handshakeRetryTimer = null;
      }

      // For slow-loading players like SoundCloud widget / Spotify / Dailymotion:
      // Send handshake retries at increasing intervals until connection is accepted or times out
      let retryCount = 0;
      const maxRetries = 15; // Retry for ~15 seconds
      this.handshakeRetryTimer = setInterval(() => {
        if (this.iframeEl !== iframe || this.connectionStatus === 'connected') {
          clearInterval(this.handshakeRetryTimer);
          this.handshakeRetryTimer = null;
          return;
        }

        retryCount++;
        this.triggerHandshake();

        if (retryCount >= maxRetries) {
          clearInterval(this.handshakeRetryTimer);
          this.handshakeRetryTimer = null;
        }
      }, 1000);
    }

    triggerHandshake() {
      const api = getSRemoteApi();
      if (!api || typeof api.hello !== 'function') {
        this.setConnectionStatus('loading', this.t('status.conn_loading'));
        return;
      }

      try {
        if (api.instances?.setMultiMode) {
          api.instances.setMultiMode(true);
        } else if (typeof api.setMultiMode === 'function') {
          api.setMultiMode(true);
        }

        // 1. Broad hello across all frames (ensures cross-origin iframes receive handshake)
        api.hello({ multiMode: true });

        // 2. Targeted hello directly to this iframe if accessible
        if (this.iframeEl?.contentWindow) {
          try {
            api.hello({ target: this.iframeEl.contentWindow, multiMode: true });
          } catch {}
        }
        console.log(`%c[Slot ${this.slotNumber}] Handshake hello dispatched`, 'color: #3b82f6;');
      } catch (err) {
        console.warn(`[Slot ${this.slotNumber}] Handshake trigger error:`, err);
      }
    }

    sendSRemoteCommand(action, value) {
      const api = getSRemoteApi();
      if (!api) {
        console.warn(`[Slot ${this.slotNumber}] sremote SDK not found.`);
        return;
      }

      try {
        switch (action) {
          case 'play':
            api.play(this.instanceId);
            break;
          case 'pause':
            api.pause(this.instanceId);
            break;
          case 'toggle':
            api.toggle(this.instanceId);
            break;
          case 'seek':
            api.seek(value, this.instanceId);
            break;
          case 'seekTo':
            api.seekTo(value, this.instanceId);
            break;
          case 'volume':
            api.volume(value, this.instanceId);
            break;
          case 'mute':
            api.mute(value, this.instanceId);
            break;
          case 'playbackRate':
          case 'speed':
            if (typeof api.speed === 'function') {
              api.speed(value, this.instanceId);
            } else if (typeof api.rate === 'function') {
              api.rate(value, this.instanceId);
            } else if (typeof api.playbackRate === 'function') {
              api.playbackRate(value, this.instanceId);
            }
            break;
          case 'pip':
            if (typeof api.pip === 'function') {
              api.pip(undefined, this.instanceId);
            }
            break;
          default:
            console.warn(`[Slot ${this.slotNumber}] Unknown command action: ${action}`);
        }
      } catch (e) {
        console.error(`[Slot ${this.slotNumber}] Error sending command '${action}':`, e);
      }
    }

    // Handle incoming events from SRemote for this slot
    onSRemoteEvent(event, data) {
      const ev = String(event || '').toLowerCase();

      if (ev === 'accept') {
        this.setConnectionStatus('connected', this.t('status.conn_connected', { instanceId: this.instanceId }));
        this.setControlsEnabled(true);
        if (data.mediaType) {
          this.mediaState.mediaType = data.mediaType;
        }
        if (data.state) {
          this.updateMediaState(data.state);
        }
        return;
      }

      if (ev === 'disconnect' || ev === 'mediadisconnected') {
        const reason = data?.reason || ev;
        this.setConnectionStatus('disconnected', this.t('status.conn_disconnected', { reason }));
        this.setControlsEnabled(false);
        this.dom.mediaState.textContent = this.t('status.media_detached');
        return;
      }

      // If we receive any playback or media event while controls are still disabled, enable them
      if (this.dom.toggleBtn.disabled) {
        this.setConnectionStatus('connected', this.t('status.conn_connected', { instanceId: this.instanceId }));
        this.setControlsEnabled(true);
      }

      // Media State Events
      if (data?.state) {
        this.updateMediaState(data.state);
      }

      // Special event status notifications
      if (ev === 'error') {
        this.dom.mediaState.textContent = this.t('status.media_error');
        this.dom.badge.className = 'slot-badge badge-error';
        this.dom.badge.textContent = this.t('badge.error');
      } else if (ev === 'waiting' || ev === 'stalled') {
        this.dom.mediaState.textContent = this.t('status.media_buffering');
      } else if (ev === 'ended') {
        this.mediaState.paused = true;
        this.dom.toggleBtn.textContent = this.t('controls.play');
        this.dom.mediaState.textContent = this.t('status.media_ended');
      }
    }

    updateMediaState(state) {
      if (!state) return;
      Object.assign(this.mediaState, state);

      // 1. Play / Pause indicator & Toggle button text
      const isPaused = Boolean(state.paused);
      const isEnded = Boolean(state.ended);
      this.dom.toggleBtn.textContent = isPaused ? this.t('controls.play') : this.t('controls.pause');

      let statusStr = isEnded ? this.t('status.media_ended') : isPaused ? this.t('status.media_paused') : this.t('status.media_playing');

      if (this.mediaState.mediaType) {
        statusStr += ` [${this.mediaState.mediaType}]`;
      }
      this.dom.mediaState.textContent = statusStr;

      // 2. Time, Duration & Seek Slider
      const cur = typeof state.currentTime === 'number' ? state.currentTime : 0;
      const dur = typeof state.duration === 'number' ? state.duration : 0;

      if (!this.isUserSeeking) {
        const formattedCur = formatTime(cur, dur);
        const formattedDur = dur > 0 ? formatTime(dur, dur) : '--:--';
        this.dom.timeVal.textContent = `${formattedCur} / ${formattedDur}`;

        if (dur > 0) {
          this.dom.seekRange.max = String(dur);
          this.dom.seekRange.value = String(cur);
        } else {
          this.dom.seekRange.max = '0';
          this.dom.seekRange.value = '0';
        }
      }

      // 3. Volume
      if (typeof state.volume === 'number' && !this.isUserChangingVol) {
        this.dom.volRange.value = state.volume;
        this.dom.volVal.textContent = `${Math.round(state.volume * 100)}%`;
      }

      // 4. Mute status button text
      if (typeof state.muted === 'boolean') {
        this.dom.muteBtn.textContent = state.muted ? this.t('controls.unmute') : this.t('controls.mute');
      }

      // 5. Playback rate
      if (typeof state.playbackRate === 'number') {
        this.dom.rateSelect.value = String(state.playbackRate);
      }
    }

    setConnectionStatus(status, text) {
      this.connectionStatus = status;
      this.dom.connState.textContent = text;

      // Update badge class
      this.dom.badge.className = 'slot-badge';
      switch (status) {
        case 'connected':
          this.dom.badge.classList.add('badge-ready');
          this.dom.badge.textContent = this.t('badge.ready');
          break;
        case 'loading':
          this.dom.badge.classList.add('badge-waiting');
          this.dom.badge.textContent = this.t('badge.loading');
          break;
        case 'error':
        case 'disconnected':
          this.dom.badge.classList.add('badge-error');
          this.dom.badge.textContent = status === 'error' ? this.t('badge.error') : this.t('badge.disconnected');
          break;
        default:
          this.dom.badge.classList.add('badge-idle');
          this.dom.badge.textContent = this.t('badge.idle');
      }
    }

    setControlsEnabled(enabled) {
      const isDis = !enabled;
      this.dom.toggleBtn.disabled = isDis;
      this.dom.seekBackBtn.disabled = isDis;
      this.dom.seekFwdBtn.disabled = isDis;
      this.dom.seekRange.disabled = isDis;
      this.dom.muteBtn.disabled = isDis;
      this.dom.pipBtn.disabled = isDis;
      this.dom.fsBtn.disabled = isDis;
      this.dom.volRange.disabled = isDis;
      this.dom.rateSelect.disabled = isDis;
    }

    /**
     * Refresh text when language changed
     */
    refreshLanguage() {
      // Re-apply connection status string
      switch (this.connectionStatus) {
        case 'connected':
          this.setConnectionStatus('connected', this.t('status.conn_connected', { instanceId: this.instanceId }));
          break;
        case 'loading':
          this.setConnectionStatus('loading', this.t('status.conn_loading'));
          break;
        case 'error':
          this.setConnectionStatus('error', this.t('status.conn_error_userscript'));
          break;
        case 'disconnected':
          this.setConnectionStatus('disconnected', this.t('status.conn_disconnected', { reason: 'detached' }));
          break;
        default:
          this.setConnectionStatus('idle', this.t('status.conn_idle'));
      }

      // Re-apply media state text & button texts
      if (this.connectionStatus === 'connected') {
        this.updateMediaState(this.mediaState);
      } else {
        this.dom.mediaState.textContent = this.t('status.media_none');
      }
    }
  }

  // Pure template builder for a single slot panel
  function buildSlotPanelHtml(slotNumber) {
    const isFirstSlot = slotNumber === 1;
    const defaultUrl = isFirstSlot ? '../../docs/demo-frames/sample-player.html' : '';
    const placeholderKey = isFirstSlot ? 'slot.placeholder_slot1' : 'slot.placeholder_empty';
    const placeholderText = isFirstSlot
      ? 'Chưa tải iframe. Nhấn "Load" để nạp.'
      : 'Chưa tải iframe. Nhập URL và nhấn "Load".';

    return `
      <section class="slot-panel" id="slot-panel-${slotNumber}" aria-labelledby="slot-heading-${slotNumber}">
        <div class="slot-header">
          <h2 class="slot-title" id="slot-heading-${slotNumber}" data-i18n="slot.title" data-i18n-params='{"number":${slotNumber}}'>Slot ${slotNumber}</h2>
          <span class="slot-badge badge-idle" id="badge-${slotNumber}" data-i18n="badge.idle">Chưa nạp</span>
        </div>

        <form class="slot-url-row" id="form-${slotNumber}" onsubmit="return false;">
          <label for="url-input-${slotNumber}" class="visually-hidden" data-i18n="slot.url_label" data-i18n-params='{"number":${slotNumber}}'>URL iframe Slot ${slotNumber}</label>
          <input
            type="url"
            id="url-input-${slotNumber}"
            class="url-input"
            data-i18n-placeholder="slot.url_placeholder"
            placeholder="Nhập URL iframe..."
            value="${defaultUrl}"
            autocomplete="off"
            spellcheck="false"
          >
          <button type="button" class="btn btn-primary" id="load-btn-${slotNumber}" data-i18n="slot.btn_load">Load</button>
        </form>

        <div class="iframe-container" id="iframe-container-${slotNumber}">
          <div class="iframe-placeholder" id="placeholder-${slotNumber}" data-i18n="${placeholderKey}">${placeholderText}</div>
        </div>

        <div class="slot-controls">
          <div class="seek-row">
            <label for="seek-range-${slotNumber}" class="slider-label" data-i18n="controls.seek_label">Tua:</label>
            <input type="range" id="seek-range-${slotNumber}" class="slider-input seek-slider" min="0" max="0" step="0.1" value="0" disabled>
            <span class="slider-val time-val" id="time-val-${slotNumber}">0:00 / 0:00</span>
          </div>

          <div class="controls-row" id="controls-${slotNumber}">
            <button type="button" class="btn btn-ctrl btn-toggle" id="toggle-btn-${slotNumber}" data-i18n="controls.play" disabled>▶ Play</button>
            <button type="button" class="btn btn-ctrl" id="seek-back-btn-${slotNumber}" data-i18n="controls.seek_back" disabled>-10s</button>
            <button type="button" class="btn btn-ctrl" id="seek-fwd-btn-${slotNumber}" data-i18n="controls.seek_fwd" disabled>+10s</button>
            <button type="button" class="btn btn-ctrl" id="mute-btn-${slotNumber}" data-i18n="controls.mute" disabled>Mute</button>
            <button type="button" class="btn btn-ctrl" id="pip-btn-${slotNumber}" data-i18n="controls.pip" disabled>PiP</button>
            <button type="button" class="btn btn-ctrl" id="fs-btn-${slotNumber}" data-i18n="controls.fullscreen" disabled>Fullscreen</button>
          </div>

          <div class="sliders-row">
            <div class="slider-group vol-group">
              <label for="vol-range-${slotNumber}" class="slider-label" data-i18n="controls.vol_label">Vol:</label>
              <input type="range" id="vol-range-${slotNumber}" class="slider-input" min="0" max="1" step="0.01" value="1" disabled>
              <span class="slider-val" id="vol-val-${slotNumber}">100%</span>
            </div>

            <div class="slider-group rate-group">
              <label for="rate-select-${slotNumber}" class="slider-label" data-i18n="controls.rate_label">Tốc độ:</label>
              <select id="rate-select-${slotNumber}" class="select-input" disabled>
                <option value="0.5">0.5x</option>
                <option value="0.75">0.75x</option>
                <option value="1" selected>1.0x</option>
                <option value="1.25">1.25x</option>
                <option value="1.5">1.5x</option>
                <option value="2">2.0x</option>
              </select>
            </div>
          </div>
        </div>

        <div class="status-panel" id="status-panel-${slotNumber}" aria-live="polite">
          <div class="status-row">
            <span class="status-label" data-i18n="status.connection_label">Kết nối:</span>
            <span class="status-text" id="conn-state-${slotNumber}">Chờ nạp iframe</span>
          </div>
          <div class="status-row">
            <span class="status-label" data-i18n="status.media_label">Media:</span>
            <span class="status-text" id="media-state-${slotNumber}">--</span>
          </div>
        </div>
      </section>`;
  }

  function renderSlotPanels(totalSlots = TOTAL_SLOTS, container = typeof document !== 'undefined' ? document.getElementById('slots-grid') : null) {
    const html = Array.from({ length: totalSlots }, (_, idx) => buildSlotPanelHtml(idx + 1)).join('\n');
    if (container) {
      container.innerHTML = html;
    }
    return html;
  }

  // Expose pure helpers for unit tests
  globalThis.__SREMOTE_SANDBOX__ = {
    TOTAL_SLOTS,
    formatTime,
    buildSlotPanelHtml,
    renderSlotPanels,
  };

  // Orchestrator: Render slot panels before DOM element caching & listener binding
  const slots = [];
  if (typeof document !== 'undefined') {
    renderSlotPanels(TOTAL_SLOTS);
    for (let i = 1; i <= TOTAL_SLOTS; i++) {
      slots.push(new SlotController(i));
    }
  }

  // Setup Global SRemote Event Dispatcher
  function setupSRemoteListener() {
    const api = getSRemoteApi();
    if (!api || typeof api.on !== 'function') {
      // Retry in case userscript or client initializes slightly after DOMContentLoaded
      setTimeout(setupSRemoteListener, 150);
      return;
    }

    // Force multiMode across SRemote parent controller
    api.setMultiMode?.(true);

    // Register wildcard listener to capture all lifecycle & media events
    api.on('*', payload => {
      const event = payload.event;
      const instanceId = payload.instanceId;

      if (instanceId) {
        // 1. Direct match by pre-assigned slot id (slot_1, slot_2, ...)
        const matchedSlot = slots.find(s => s.instanceId === instanceId);
        if (matchedSlot) {
          matchedSlot.onSRemoteEvent(event, payload);
          return;
        }

        // 2. Match via api.getIframe(instanceId)
        if (typeof api.getIframe === 'function') {
          try {
            const ifr = api.getIframe(instanceId);
            if (ifr) {
              const slotByIfr = slots.find(s => s.iframeEl === ifr);
              if (slotByIfr) {
                slotByIfr.instanceId = instanceId; // Sync instance ID if dynamic
                slotByIfr.onSRemoteEvent(event, payload);
                return;
              }
            }
          } catch {}
        }
      }

      // 3. Fallback: If only 1 slot has an active iframe, route to that slot
      const activeSlots = slots.filter(s => !!s.iframeEl);
      if (activeSlots.length === 1) {
        if (instanceId) {
          activeSlots[0].instanceId = instanceId;
        }
        activeSlots[0].onSRemoteEvent(event, payload);
        return;
      }

      // 4. Fallback for accept event without matched slot: check existing iframes in list()
      if (action === 'accept' && typeof api.list === 'function') {
        try {
          const list = api.list();
          for (const item of list) {
            const ifr = api.getIframe?.(item.instanceId);
            if (ifr) {
              const s = slots.find(slot => slot.iframeEl === ifr);
              if (s) {
                s.instanceId = item.instanceId;
                s.onSRemoteEvent('accept', item);
              }
            }
          }
        } catch {}
      }
    });

    // Periodic state synchronization check (re-enables controls if instance is already accepted/ready)
    setInterval(() => {
      if (typeof api?.list === 'function') {
        try {
          const list = api.list();
          for (const item of list) {
            if (!item.instanceId) continue;
            let targetSlot = slots.find(s => s.instanceId === item.instanceId);
            if (!targetSlot && typeof api.getIframe === 'function') {
              const ifr = api.getIframe(item.instanceId);
              if (ifr) {
                targetSlot = slots.find(s => s.iframeEl === ifr);
                if (targetSlot) targetSlot.instanceId = item.instanceId;
              }
            }
            if (targetSlot && targetSlot.connectionStatus !== 'connected') {
              targetSlot.onSRemoteEvent('accept', item);
            }
          }
        } catch {}
      }
    }, 1000);

    console.log('%c[SRemote Demo] Connected to SRemote SDK client', 'color: #10b981; font-weight: bold;');
  }

  // Setup Global Toolbar & Exclusive Mode Controller
  function setupGlobalToolbar() {
    const exclusiveBtnGroup = document.getElementById('exclusive-btn-group');
    const globalPlayAllBtn = document.getElementById('global-play-all');
    const globalPauseAllBtn = document.getElementById('global-pause-all');
    const globalMuteAllBtn = document.getElementById('global-mute-all');
    const globalUnmuteAllBtn = document.getElementById('global-unmute-all');
    const slotFilterSelect = document.getElementById('slot-filter-select');

    // 1. Exclusive Mode Selection Handler (Tắt, Auto, Slot 1..6)
    if (exclusiveBtnGroup) {
      const buttons = exclusiveBtnGroup.querySelectorAll('.btn-exclusive');
      buttons.forEach(btn => {
        btn.addEventListener('click', () => {
          buttons.forEach(b => b.classList.remove('active'));
          btn.classList.add('active');

          const rawMode = btn.dataset.mode;
          let mode = null;
          if (rawMode === 'auto') {
            mode = 'auto';
          } else if (rawMode && rawMode !== 'null') {
            mode = rawMode; // e.g. 'slot_1', 'slot_2', ...
          }

          if (sremoteApi && typeof sremoteApi.setExclusive === 'function') {
            try {
              sremoteApi.setExclusive(mode);
              console.log(`%c[SRemote Demo] Exclusive mode set to: ${mode}`, 'color: #0366d6; font-weight: bold;');
            } catch (err) {
              console.error('[SRemote Demo] Error setting exclusive mode:', err);
            }
          }
        });
      });
    }

    // 3. Global Play All
    if (globalPlayAllBtn) {
      globalPlayAllBtn.addEventListener('click', () => {
        slots.forEach(slot => {
          if (slot.connectionStatus === 'connected') {
            slot.sendSRemoteCommand('play');
          }
        });
      });
    }

    // 4. Global Pause All
    if (globalPauseAllBtn) {
      globalPauseAllBtn.addEventListener('click', () => {
        if (sremoteApi && typeof sremoteApi.pauseAll === 'function') {
          sremoteApi.pauseAll();
        } else {
          slots.forEach(slot => {
            if (slot.connectionStatus === 'connected') {
              slot.sendSRemoteCommand('pause');
            }
          });
        }
      });
    }

    // 5. Global Mute All
    if (globalMuteAllBtn) {
      globalMuteAllBtn.addEventListener('click', () => {
        slots.forEach(slot => {
          if (slot.connectionStatus === 'connected') {
            slot.sendSRemoteCommand('mute', true);
          }
        });
      });
    }

    // 6. Global Unmute All
    if (globalUnmuteAllBtn) {
      globalUnmuteAllBtn.addEventListener('click', () => {
        slots.forEach(slot => {
          if (slot.connectionStatus === 'connected') {
            slot.sendSRemoteCommand('mute', false);
          }
        });
      });
    }

    // 7. Slot Display Filter
    if (slotFilterSelect) {
      slotFilterSelect.addEventListener('change', () => {
        const val = slotFilterSelect.value;
        slots.forEach((slot, index) => {
          const slotNum = index + 1;
          let isVisible = true;

          if (val === '1-3') {
            isVisible = slotNum >= 1 && slotNum <= 3;
          } else if (val === '4-6') {
            isVisible = slotNum >= 4 && slotNum <= 6;
          } else if (val === 'active') {
            isVisible = slot.connectionStatus === 'connected' || slot.connectionStatus === 'loading';
          }

          if (isVisible) {
            slot.dom.panel.classList.remove('hidden');
          } else {
            slot.dom.panel.classList.add('hidden');
          }
        });
      });
    }
  }

  // Initialize
  if (typeof document !== 'undefined') {
    document.addEventListener('DOMContentLoaded', () => {
    setupSRemoteListener();
    setupGlobalToolbar();

    // Listen for language changes and refresh all slots dynamic content
    window.i18n?.onLanguageChange(() => {
      slots.forEach(slot => slot.refreshLanguage());
    });

    // 1. Auto-load Slot 1 prefilled URL
    const slot1 = slots[0];
    if (slot1 && slot1.dom.urlInput.value) {
      slot1.loadUrl(slot1.dom.urlInput.value.trim());
    }

    // 2. Trigger independent standalone sremote.hello() handshake once DOM is fully ready
    const broadcastInitialHello = () => {
      const api = getSRemoteApi();
      if (api && typeof api.hello === 'function') {
        try {
          api.setMultiMode?.(true);
          api.hello({ multiMode: true });
          console.log('%c[SRemote Demo] Broadcasted standalone sremote.hello() successfully', 'color: #0366d6;');
        } catch (err) {
          console.warn('[SRemote Demo] Failed to broadcast sremote.hello():', err);
        }
      }
    };

    broadcastInitialHello();
    window.addEventListener('sremote:ready', broadcastInitialHello, { once: true });
      // Also retry after 300ms in case userscript injects slightly after DOMContentLoaded
      setTimeout(broadcastInitialHello, 300);
    });
  }
})();
