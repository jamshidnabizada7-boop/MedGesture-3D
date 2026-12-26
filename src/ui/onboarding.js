/**
 * onboarding.js
 *
 * Interactive 4-step Touchless Gesture Tutorial & Calibration flow:
 * 1. Enable local webcam tracking (or explore with mouse only)
 * 2. Quick 1-second neutral hand scale calibration
 * 3. Live Interactive Gesture Practice Lab (cards verify automatically from real hand gestures)
 * 4. Studio shortcuts summary & entry
 */

const ONBOARDING_SEEN_KEY = 'medgesture_tutorial_seen_v2';

export class OnboardingManager {
  constructor({ onEnableCamera, onUseMouseOnly, onStartCalibration, onFinish }) {
    this.onEnableCamera = onEnableCamera;
    this.onUseMouseOnly = onUseMouseOnly;
    this.onStartCalibration = onStartCalibration;
    this.onFinish = onFinish;

    this.modal = document.getElementById('onboarding-modal');
    this.stepNumEl = document.getElementById('onb-step-num');
    this.dots = Array.from(document.querySelectorAll('.tutorial-steps-bar .step-pill'));
    this.panes = [1, 2, 3, 4].map((n) => document.getElementById(`onb-step-${n}`));

    this.btnSkip = document.getElementById('btn-onb-skip');
    this.btnBack = document.getElementById('btn-onb-back');
    this.btnNext = document.getElementById('btn-onb-next');
    this.btnEnableCam = document.getElementById('btn-onb-enable-cam');
    this.btnMouseOnly = document.getElementById('btn-onb-mouse-only');
    this.btnStartCal = document.getElementById('btn-onb-start-cal');

    this.camStatusEl = document.getElementById('onb-cam-status');
    this.handDetectEl = document.getElementById('onb-hand-detect-status');
    this.calStatusEl = document.getElementById('onb-cal-status');
    this.calFillEl = document.getElementById('onb-cal-fill');
    this.readySummaryEl = document.getElementById('onb-ready-summary');

    // Interactive practice cards
    this.practiceCards = Array.from(document.querySelectorAll('.practice-card[data-practice]'));
    this.practiceCounterEl = document.getElementById('tutorial-practice-count');
    this.verifiedGestures = new Set();

    // In-PiP calibration guide elements
    this.pipCalGuide = document.getElementById('calibration-guide');
    this.pipCalPrompt = document.getElementById('calibration-prompt');
    this.pipCalFill = document.getElementById('cal-bar-fill');

    this.currentStep = 1;
    this.totalSteps = 4;
    this.isOpen = false;
    this.cameraReady = false;

    this._bindEvents();
  }

  _bindEvents() {
    this.btnSkip?.addEventListener('click', () => this.close(true));

    this.btnBack?.addEventListener('click', () => {
      if (this.currentStep > 1) this.goToStep(this.currentStep - 1);
    });

    this.btnNext?.addEventListener('click', () => {
      if (this.currentStep < this.totalSteps) {
        this.goToStep(this.currentStep + 1);
      } else {
        this.close(true);
      }
    });

    this.btnEnableCam?.addEventListener('click', async () => {
      if (this.camStatusEl) {
        this.camStatusEl.textContent = 'Requesting camera permission...';
        this.camStatusEl.classList.remove('is-ready');
      }
      const ok = await this.onEnableCamera?.();
      if (ok) {
        this.setCameraReady(true);
        this.goToStep(2);
      }
    });

    this.btnMouseOnly?.addEventListener('click', () => {
      this.onUseMouseOnly?.();
      this.close(true);
    });

    this.btnStartCal?.addEventListener('click', () => {
      this.onStartCalibration?.();
    });
  }

  shouldAutoOpen() {
    try {
      return localStorage.getItem(ONBOARDING_SEEN_KEY) !== '1';
    } catch {
      return false;
    }
  }

  open(step = 1) {
    this.isOpen = true;
    this.modal?.classList.remove('is-hidden');
    this.goToStep(step);
  }

  close(markSeen = true) {
    this.isOpen = false;
    this.modal?.classList.add('is-hidden');
    if (markSeen) {
      try {
        localStorage.setItem(ONBOARDING_SEEN_KEY, '1');
      } catch {
        // Ignore storage errors
      }
    }
    this.onFinish?.();
  }

  goToStep(step) {
    this.currentStep = Math.min(this.totalSteps, Math.max(1, step));
    if (this.stepNumEl) this.stepNumEl.textContent = String(this.currentStep);

    this.panes.forEach((pane, idx) => {
      pane?.classList.toggle('is-hidden', idx + 1 !== this.currentStep);
    });

    this.dots.forEach((dot, idx) => {
      dot.classList.toggle('is-active', idx + 1 <= this.currentStep);
    });

    if (this.btnBack) this.btnBack.disabled = this.currentStep === 1;
    if (this.btnNext) {
      this.btnNext.textContent =
        this.currentStep === this.totalSteps ? 'Enter studio' : 'Next';
    }
  }

  setCameraReady(ready, errorMsg = '') {
    this.cameraReady = ready;
    if (!this.camStatusEl) return;
    if (ready) {
      this.camStatusEl.textContent = 'Webcam active and ready for calibration.';
      this.camStatusEl.classList.add('is-ready');
    } else if (errorMsg) {
      this.camStatusEl.textContent = errorMsg;
      this.camStatusEl.classList.remove('is-ready');
    } else {
      this.camStatusEl.textContent = 'Camera is currently off.';
      this.camStatusEl.classList.remove('is-ready');
    }
  }

  updateHandDetected(detected) {
    if (!this.handDetectEl) return;
    if (detected) {
      this.handDetectEl.textContent = 'Hand detected in tracking zone. Ready to calibrate.';
      this.handDetectEl.classList.add('is-ready');
    } else {
      this.handDetectEl.textContent = 'Waiting for hand detection in camera preview...';
      this.handDetectEl.classList.remove('is-ready');
    }
  }

  /**
   * Feeds live recognized gesture states into Step 3's Interactive Gesture Practice Lab.
   */
  recordLiveGestureForPractice(gesture) {
    if (!this.isOpen || this.currentStep !== 3) return;
    if (!gesture || gesture === 'NONE') return;

    const card = this.practiceCards.find((c) => c.dataset.practice === gesture);
    if (!card || this.verifiedGestures.has(gesture)) return;

    this.verifiedGestures.add(gesture);
    card.classList.add('is-verified');
    const badge = card.querySelector('.practice-badge');
    if (badge) badge.textContent = 'Verified ✓';

    if (this.practiceCounterEl) {
      this.practiceCounterEl.textContent = `${this.verifiedGestures.size} / ${this.practiceCards.length} verified`;
    }
  }

  showCalibrationGuide(visible) {
    this.pipCalGuide?.classList.toggle('is-hidden', !visible);
    if (visible && this.pipCalFill) this.pipCalFill.style.width = '0%';
    if (visible && this.calFillEl) this.calFillEl.style.width = '0%';
  }

  updateCalibrationProgress({ progress, completed, outOfZone, profile }) {
    const pct = Math.round(progress * 100);
    if (this.pipCalFill) this.pipCalFill.style.width = `${pct}%`;
    if (this.calFillEl) this.calFillEl.style.width = `${pct}%`;

    if (completed) {
      this.showCalibrationGuide(false);
      const summary = `Calibrated (palm scale ${(profile.baselinePalmSize * 100).toFixed(1)}%). Ready for touchless control.`;
      if (this.calStatusEl) {
        this.calStatusEl.textContent = summary;
        this.calStatusEl.classList.add('is-ready');
      }
      if (this.readySummaryEl) {
        this.readySummaryEl.textContent = summary;
      }
      if (this.isOpen && this.currentStep === 2) {
        this.goToStep(3);
      }
      return;
    }

    const msg = outOfZone
      ? 'Move hand closer to center of camera frame'
      : `Sampling neutral hand scale... ${pct}%`;

    if (this.pipCalPrompt) this.pipCalPrompt.textContent = msg;
    if (this.calStatusEl) {
      this.calStatusEl.textContent = msg;
      this.calStatusEl.classList.remove('is-ready');
    }
  }
}
