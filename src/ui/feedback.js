/**
 * feedback.js
 *
 * Unobtrusive clinical feedback, touchless virtual cursor, anatomy info card,
 * recognized-gesture indicator, and optional developer diagnostics layer.
 */

export class FeedbackUI {
  constructor() {
    this.statusDot = document.getElementById('status-dot');
    this.statusText = document.getElementById('status-text');
    this.pipStatusDot = document.getElementById('pip-status-dot');
    this.pipStatusLabel = document.getElementById('pip-status-label');

    // Unobtrusive top-bar recognized-gesture pill
    this.liveGesturePill = document.getElementById('live-gesture-pill');
    this.liveGestureDot = document.getElementById('live-gesture-dot');
    this.liveGestureText = document.getElementById('live-gesture-text');

    // Touchless virtual cursor overlay
    this.virtualCursor = document.getElementById('virtual-cursor');
    this.vcLabel = document.getElementById('vc-label');
    this.vcRipple = document.getElementById('vc-ripple');

    this.gestureName = document.getElementById('gesture-name');
    this.holdBarFill = document.getElementById('hold-bar-fill');
    this.actionToast = document.getElementById('action-toast');

    this.lockBanner = document.getElementById('lock-banner');
    this.lockBannerDot = document.getElementById('lock-banner-dot');
    this.lockBannerPrompt = document.getElementById('lock-banner-prompt');
    this.lockBarFill = document.getElementById('lock-bar-fill');
    this.btnLockUnlock = document.getElementById('btn-lock-unlock');

    this.gestureItems = Array.from(document.querySelectorAll('.gesture-ref-item[data-gesture]'));

    this.activeItemName = document.getElementById('active-item-name');
    this.activeItemSub = document.getElementById('active-item-sub');
    this.structureHoverPill = document.getElementById('structure-hover-pill');
    this.structureHoverName = document.getElementById('structure-hover-name');

    // Floating Anatomy Structure Info Card
    this.infoCard = document.getElementById('anatomy-info-card');
    this.infoLayerBadge = document.getElementById('info-layer-badge');
    this.infoStructureName = document.getElementById('info-structure-name');
    this.infoStructureFn = document.getElementById('info-structure-fn');
    this.infoStructureDesc = document.getElementById('info-structure-desc');
    this.btnInfoClose = document.getElementById('btn-info-close');
    this.btnInfoIsolate = document.getElementById('btn-info-isolate');
    this.btnInfoShowAll = document.getElementById('btn-info-show-all');

    this.loadingOverlay = document.getElementById('viewport-loading');
    this.loadingMessage = document.getElementById('loading-message');
    this.errorOverlay = document.getElementById('viewport-error');
    this.errorTitle = document.getElementById('error-title');
    this.errorDetail = document.getElementById('error-detail');
    this.btnErrorRetry = document.getElementById('btn-error-retry');

    this.pipPlaceholder = document.getElementById('pip-placeholder');
    this.pipPlaceholderText = document.getElementById('pip-placeholder-text');

    // Optional Developer Inspector fields
    this.devFps = document.getElementById('dev-fps');
    this.devTris = document.getElementById('dev-tris');
    this.devRot = document.getElementById('dev-rot');
    this.devZoom = document.getElementById('dev-zoom');
    this.devMatrix = document.getElementById('dev-matrix');
    this.devTracking = document.getElementById('dev-tracking');
    this.devControl = document.getElementById('dev-control');
    this.devGesture = document.getElementById('dev-gesture');
    this.devPalm = document.getElementById('dev-palm');

    this.toastTimer = null;
    this.retryHandler = null;
    this.unlockHandler = null;
    this.infoHandlers = {};

    this.btnErrorRetry?.addEventListener('click', () => {
      if (this.retryHandler) this.retryHandler();
    });

    this.btnLockUnlock?.addEventListener('click', () => {
      if (this.unlockHandler) this.unlockHandler();
    });

    this.btnInfoClose?.addEventListener('click', () => {
      this.hideStructureInfo();
      this.infoHandlers.onClose?.();
    });

    this.btnInfoIsolate?.addEventListener('click', () => {
      this.infoHandlers.onIsolate?.();
    });

    this.btnInfoShowAll?.addEventListener('click', () => {
      this.infoHandlers.onShowAll?.();
    });
  }

  setUnlockHandler(fn) {
    this.unlockHandler = fn;
  }

  setInfoCardHandlers(handlers) {
    this.infoHandlers = handlers || {};
  }

  /**
   * Positions and styles the touchless virtual cursor overlay, including hover target label
   * and slider scrubbing state. Automatically flips label left near right viewport edge.
   */
  setVirtualCursor(
    x,
    y,
    visible,
    pinching = false,
    overTarget = false,
    label = '',
    scrubbing = false
  ) {
    if (!this.virtualCursor) return;
    this.virtualCursor.classList.toggle('is-hidden', !visible);
    if (!visible) {
      this.vcLabel?.classList.add('is-hidden');
      return;
    }

    this.virtualCursor.style.transform = `translate3d(${Math.round(x)}px, ${Math.round(y)}px, 0)`;
    this.virtualCursor.classList.toggle('is-pinching', Boolean(pinching));
    this.virtualCursor.classList.toggle('is-hover-target', Boolean(overTarget));
    this.virtualCursor.classList.toggle('is-scrubbing', Boolean(scrubbing));

    if (this.vcLabel) {
      const cleanLabel = (label || '').trim();
      this.vcLabel.classList.toggle('is-hidden', !cleanLabel);
      if (cleanLabel) {
        this.vcLabel.textContent = cleanLabel;
        const nearRight = typeof window !== 'undefined' && x > window.innerWidth - 220;
        this.vcLabel.style.left = nearRight ? 'auto' : '34px';
        this.vcLabel.style.right = nearRight ? '34px' : 'auto';
      }
    }
  }

  /**
   * Plays a crisp expanding confirmation ring on the virtual cursor upon Pinch selection.
   */
  triggerCursorClickRipple() {
    if (!this.vcRipple) return;
    this.vcRipple.classList.remove('is-pop');
    // Force reflow so rapid consecutive clicks cleanly replay the animation
    void this.vcRipple.offsetWidth;
    this.vcRipple.classList.add('is-pop');
  }

  setLiveGesturePillVisible(visible) {
    this.liveGesturePill?.classList.toggle('is-hidden', !visible);
  }

  /**
   * Displays the floating Anatomy Info Card for a selected anatomical structure.
   */
  showStructureInfo(info, { isolated = false, canIsolate = true } = {}) {
    if (!this.infoCard || !info) return;
    if (this.infoLayerBadge) {
      this.infoLayerBadge.textContent = info.layerLabel || 'Anatomical structure';
    }
    if (this.infoStructureName) this.infoStructureName.textContent = info.name;
    if (this.infoStructureFn) this.infoStructureFn.textContent = info.fn;
    if (this.infoStructureDesc) this.infoStructureDesc.textContent = info.description;

    if (this.btnInfoIsolate) {
      this.btnInfoIsolate.classList.toggle('is-hidden', !canIsolate);
      this.btnInfoIsolate.textContent = isolated ? 'Show surrounding' : 'Isolate';
    }
    if (this.btnInfoShowAll) {
      this.btnInfoShowAll.classList.toggle('is-hidden', !isolated);
    }
    this.infoCard.classList.remove('is-hidden');
  }

  hideStructureInfo() {
    this.infoCard?.classList.add('is-hidden');
  }

  /**
   * Updates unified top-right camera pill & PiP header status dot.
   * tone: 'idle' | 'ready' | 'active' | 'paused' | 'alert'
   */
  setStatus(tone, text) {
    if (this.statusDot) this.statusDot.className = `live-dot dot-${tone}`;
    if (this.statusText) this.statusText.textContent = text;
    if (this.pipStatusDot) this.pipStatusDot.className = `live-dot dot-${tone}`;
    if (this.pipStatusLabel) this.pipStatusLabel.textContent = text;
    if (this.devTracking) this.devTracking.textContent = text;
  }

  setInteractionStatus(tone, text) {
    if (this.devControl) this.devControl.textContent = text;
    if (this.lockBannerDot) this.lockBannerDot.className = `live-dot dot-${tone}`;
  }

  setLockBanner(visible, promptText = '', holdProgress = 0, showUnlockButton = true) {
    if (!this.lockBanner) return;
    this.lockBanner.classList.toggle('is-hidden', !visible);
    if (visible && this.lockBannerPrompt && promptText) {
      this.lockBannerPrompt.textContent = promptText;
    }
    if (this.btnLockUnlock) {
      this.btnLockUnlock.classList.toggle('is-hidden', !showUnlockButton);
    }
    if (this.lockBarFill) {
      const pct = Math.round(Math.min(1, Math.max(0, holdProgress)) * 100);
      this.lockBarFill.style.width = `${pct}%`;
    }
  }

  setCameraOverlayVisible(visible, message = 'Webcam is off') {
    if (!this.pipPlaceholder) return;
    this.pipPlaceholder.classList.toggle('is-hidden', !visible);
    if (this.pipPlaceholderText) {
      this.pipPlaceholderText.textContent = message;
    }
  }

  setGestureFeedback({ gestureLabel, holdProgress = 0, activeGesture = 'NONE', confirmed = false }) {
    if (this.gestureName && gestureLabel !== undefined) {
      this.gestureName.textContent = gestureLabel;
    }
    if (this.liveGestureText && gestureLabel !== undefined) {
      this.liveGestureText.textContent = gestureLabel;
    }
    if (this.liveGestureDot) {
      const tone = confirmed
        ? 'ready'
        : activeGesture && activeGesture !== 'NONE'
          ? 'active'
          : 'idle';
      this.liveGestureDot.className = `live-dot dot-${tone}`;
    }
    if (this.devGesture && gestureLabel !== undefined) {
      this.devGesture.textContent = gestureLabel;
    }
    if (this.holdBarFill) {
      const pct = Math.round(Math.min(1, Math.max(0, holdProgress)) * 100);
      this.holdBarFill.style.width = `${pct}%`;
    }

    const normalizedKey =
      activeGesture === 'SWIPE_LEFT' || activeGesture === 'SWIPE_RIGHT'
        ? 'SWIPE'
        : activeGesture;

    this.gestureItems.forEach((item) => {
      const match = item.dataset.gesture === normalizedKey;
      item.classList.toggle('is-active-gesture', match && !confirmed);
      item.classList.toggle('is-confirm-gesture', match && confirmed);
    });
  }

  setHoveredStructure(label) {
    if (!this.structureHoverPill || !this.structureHoverName) return;
    const clean = (label || '').trim();
    this.structureHoverPill.classList.toggle('is-hidden', !clean);
    if (clean) this.structureHoverName.textContent = clean;
  }

  showToast(message, toneOrDuration = 'info', durationMs = 2000) {
    if (!this.actionToast) return;
    let tone = 'info';
    let duration = durationMs;
    if (typeof toneOrDuration === 'number') {
      duration = toneOrDuration;
    } else if (typeof toneOrDuration === 'string') {
      tone = toneOrDuration;
    }

    this.actionToast.textContent = message;
    this.actionToast.className = `action-toast toast-${tone} is-visible`;
    if (this.toastTimer) clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => {
      this.actionToast.classList.remove('is-visible');
    }, duration);
  }

  setActiveItemMeta(name, subtitle) {
    if (this.activeItemName) this.activeItemName.textContent = name;
    if (this.activeItemSub) this.activeItemSub.textContent = subtitle;
  }

  showLoading(message = 'Loading specimen...') {
    this.hideError();
    if (this.loadingMessage) this.loadingMessage.textContent = message;
    this.loadingOverlay?.classList.remove('is-hidden');
  }

  hideLoading() {
    this.loadingOverlay?.classList.add('is-hidden');
  }

  showError(title, detail, onRetry) {
    this.hideLoading();
    this.retryHandler = onRetry || null;
    if (this.errorTitle) this.errorTitle.textContent = title;
    if (this.errorDetail) this.errorDetail.textContent = detail;
    if (this.btnErrorRetry) {
      this.btnErrorRetry.classList.toggle('is-hidden', !onRetry);
    }
    this.errorOverlay?.classList.remove('is-hidden');
  }

  hideError() {
    this.errorOverlay?.classList.add('is-hidden');
    this.retryHandler = null;
  }

  update3DInspector({ rotXDeg, rotYDeg, zoomPercent, fps, stats, matrixElements }) {
    if (this.devFps && fps !== undefined) this.devFps.textContent = `${fps} fps`;
    if (this.devTris && stats) {
      this.devTris.textContent = stats.triangles.toLocaleString();
    }
    if (this.devRot) this.devRot.textContent = `${rotXDeg}° / ${rotYDeg}°`;
    if (this.devZoom) this.devZoom.textContent = `${zoomPercent}%`;

    if (this.devMatrix && Array.isArray(matrixElements) && matrixElements.length === 16) {
      const rows = [];
      for (let r = 0; r < 4; r++) {
        const vals = [];
        for (let c = 0; c < 4; c++) {
          const v = matrixElements[c * 4 + r];
          vals.push((Math.abs(v) < 0.005 ? 0 : v).toFixed(2).padStart(6, ' '));
        }
        rows.push(vals.join(' '));
      }
      this.devMatrix.textContent = rows.join('\n');
    }
  }

  update2DInspector({ zoomPercent, brightness, contrast }) {
    if (this.devRot) this.devRot.textContent = `B ${brightness}% / C ${contrast}%`;
    if (this.devZoom) this.devZoom.textContent = `${zoomPercent}%`;
  }

  updateCalibrationMetrics(profile) {
    if (!this.devPalm || !profile) return;
    this.devPalm.textContent = profile.calibrated
      ? `${(profile.baselinePalmSize * 100).toFixed(1)}% (cal)`
      : `${(profile.baselinePalmSize * 100).toFixed(1)}% (def)`;
  }
}
