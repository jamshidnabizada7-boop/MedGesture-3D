/**
 * gestureController.js
 *
 * Bridges recognized hand gestures to 3D MedicalScene, 2D MedicalImageViewer,
 * Virtual Cursor UI interaction (buttons, sliders, dropdowns, scrollable lists),
 * and Anatomy Quiz controls.
 *
 * Reliability & Ergonomics Upgrades:
 * - Velocity-adaptive 1€ (One-Euro) Filter on virtual cursor (zero steady jitter, instant sweep)
 * - Calibrated ergonomic reach box centered softly on user's neutral hand position
 * - Pre-Pinch Cursor Freeze (110ms lookback buffer) so finger dip during pinch never shifts clicks
 * - Continuous Pinch-and-Drag Slider Scrubbing on range inputs (Explode, Slice depth, 2D Adjust)
 * - Context-aware Two-Finger Drag (scrolls hovered Library/Inspector/Modal panels, else pans canvas)
 * - Clean anchor resets on every gesture switch & tracking loss
 */

import { GESTURES, GESTURE_LABELS } from '../vision/gestureRecognizer.js';
import { OneEuroFilter2D } from '../vision/filters.js';

const MAX_FRAME_ANCHOR_STEP = 0.085;
const MAX_FRAME_ZOOM_STEP = 0.09;

// Ergonomic active reach box span (matches comfortable shoulder/elbow range to 16:9 viewport)
const REACH_SPAN_X = 0.66;
const REACH_SPAN_Y = 0.56;
const CURSOR_PRE_PINCH_LOOKBACK_MS = 110;
const CURSOR_HISTORY_WINDOW_MS = 280;

function applySoftDeadZone(delta, deadZone) {
  const abs = Math.abs(delta);
  if (abs <= deadZone) return 0;
  return Math.sign(delta) * (abs - deadZone);
}

function clamp(val, min, max) {
  return Math.min(max, Math.max(min, val));
}

export class GestureController {
  constructor({
    recognizer,
    calibration,
    getWorkspaceMode,
    getInputMode,
    getViewportRect,
    actions,
    onStateChange,
  }) {
    this.recognizer = recognizer;
    this.calibration = calibration;
    this.getWorkspaceMode = getWorkspaceMode;
    this.getInputMode = getInputMode;
    this.getViewportRect =
      getViewportRect ||
      (() => ({
        left: 0,
        top: 0,
        width: typeof window !== 'undefined' ? window.innerWidth : 1280,
        height: typeof window !== 'undefined' ? window.innerHeight : 720,
      }));
    this.actions = actions;
    this.onStateChange = onStateChange;

    this.interactionActive = false;
    this.sensitivity = 1.0;

    // Virtual cursor state with 1€ Filter + pre-pinch stability buffer + slider scrub lock
    this.cursorFilter = new OneEuroFilter2D({ minCutoff: 1.35, beta: 0.0065, dCutoff: 1.0 });
    this.smoothedCursor = null; // { x, y } in screen pixels
    this.frozenPinchCursor = null;
    this.cursorHistory = []; // Array<{ x, y, t }>
    this.lastCursorSeenMs = -Infinity;
    this.cursorVisible = false;
    this.isScrubbingSlider = false;

    this._resetAnchors();
  }

  _resetAnchors() {
    this.activeContinuousGesture = GESTURES.NONE;
    this.smoothedAnchor = null;
    this.prevAnchor = null;
    this.smoothedTwoHandDist = null;
    this.prevTwoHandDist = null;
  }

  _endSliderScrubIfNeeded() {
    if (this.isScrubbingSlider) {
      this.isScrubbingSlider = false;
      this.actions.endVirtualSliderScrub?.();
    }
  }

  _hideCursor() {
    this._endSliderScrubIfNeeded();
    if (this.cursorVisible) {
      this.cursorVisible = false;
      this.actions.updateVirtualCursor?.(0, 0, false, false);
    }
    this.cursorFilter.reset();
    this.smoothedCursor = null;
    this.frozenPinchCursor = null;
    this.cursorHistory = [];
  }

  setSensitivity(value) {
    this.sensitivity = clamp(Number(value) || 1.0, 0.4, 2.0);
  }

  setInteractionActive(active, announce = true) {
    const next = Boolean(active);
    if (this.interactionActive === next) return;
    this.interactionActive = next;
    this._resetAnchors();
    if (!next) this._hideCursor();

    if (announce && this.actions.onToast) {
      this.actions.onToast(
        next ? 'Touchless control active' : 'Touchless control paused',
        next ? 'success' : 'warning'
      );
    }
    this._emitState({
      interactionActive: this.interactionActive,
      rawGesture: GESTURES.OPEN_PALM,
      gesture: GESTURES.OPEN_PALM,
      gestureLabel: next ? 'Active' : 'Paused',
      holdGesture: GESTURES.NONE,
      holdProgress: 0,
      trackingLost: false,
      handCount: 0,
    });
  }

  onWorkspaceModeChanged() {
    this._resetAnchors();
    this._hideCursor();
  }

  /**
   * Maps normalized MediaPipe hand coordinates (0..1) into full viewport pixels,
   * centered ergonomically on the user's calibrated neutral hand position.
   */
  _mapNormToScreen(pt, mirrored, calProfile = null) {
    const rect = this.getViewportRect();
    const rawX = mirrored ? 1 - pt.x : pt.x;
    const rawY = pt.y;

    const calCenterX = calProfile?.calibrated
      ? clamp(mirrored ? 1 - calProfile.neutralCenterX : calProfile.neutralCenterX, 0.38, 0.62)
      : 0.5;
    const calCenterY = calProfile?.calibrated
      ? clamp(calProfile.neutralCenterY, 0.36, 0.62)
      : 0.5;

    const minX = calCenterX - REACH_SPAN_X * 0.5;
    const minY = calCenterY - REACH_SPAN_Y * 0.5;

    const normX = clamp((rawX - minX) / REACH_SPAN_X, 0, 1);
    const normY = clamp((rawY - minY) / REACH_SPAN_Y, 0, 1);

    return {
      x: rect.left + normX * rect.width,
      y: rect.top + normY * rect.height,
    };
  }

  _lookupStablePrePinchCursor(timestampMs) {
    if (this.cursorHistory.length === 0) return this.smoothedCursor;
    const targetTime = timestampMs - CURSOR_PRE_PINCH_LOOKBACK_MS;
    let best = this.cursorHistory[0];
    for (let i = 0; i < this.cursorHistory.length; i++) {
      if (this.cursorHistory[i].t <= targetTime) {
        best = this.cursorHistory[i];
      } else {
        break;
      }
    }
    return { x: best.x, y: best.y };
  }

  processFrame({ landmarks, timestampMs, mirrored = true }) {
    const inputMode = this.getInputMode();
    if (inputMode === 'mouse') {
      this._resetAnchors();
      this._hideCursor();
      return null;
    }

    if (this.calibration.isSampling) {
      this._resetAnchors();
      this._hideCursor();
      if (landmarks && landmarks.length > 0) {
        const calResult = this.calibration.addSample(landmarks[0]);
        if (this.actions.onCalibrationProgress) {
          this.actions.onCalibrationProgress(calResult);
        }
      }
      return null;
    }

    const calProfile = this.calibration.getProfile();
    const frame = this.recognizer.update(landmarks, timestampMs, {
      interactionActive: this.interactionActive,
      calibration: calProfile,
      mirrored,
    });

    if (frame.trackingLost) {
      this._resetAnchors();
      this._hideCursor();
      this._emitState({
        interactionActive: this.interactionActive,
        rawGesture: GESTURES.NONE,
        gesture: GESTURES.NONE,
        gestureLabel: 'No hand detected',
        holdGesture: GESTURES.NONE,
        holdProgress: 0,
        trackingLost: true,
        handCount: 0,
      });
      return frame;
    }

    // Handle discrete transitions and actions
    if (frame.discreteEvent === 'ACTIVATE') {
      this.setInteractionActive(true, true);
    } else if (frame.discreteEvent === 'PAUSE') {
      this.setInteractionActive(false, true);
    } else if (frame.discreteEvent === 'CONFIRM') {
      if (!this.interactionActive) {
        this.setInteractionActive(true, true);
      } else {
        this._resetAnchors();
        this._endSliderScrubIfNeeded();
        this.actions.confirmSelection?.();
      }
    } else if (frame.discreteEvent === 'SELECT' && this.interactionActive) {
      const targetPt =
        this.frozenPinchCursor ||
        (frame.cursorPoint ? this._mapNormToScreen(frame.cursorPoint, mirrored, calProfile) : null) ||
        this.smoothedCursor;

      if (targetPt) {
        this.cursorVisible = true;
        this.actions.updateVirtualCursor?.(targetPt.x, targetPt.y, true, true);
        const selectResult = this.actions.selectAtVirtualCursor?.(targetPt.x, targetPt.y);
        if (selectResult?.scrubbingSlider) {
          this.isScrubbingSlider = true;
        }
      }
    } else if (frame.discreteEvent === GESTURES.SWIPE_RIGHT && this.interactionActive) {
      this._resetAnchors();
      this._hideCursor();
      this.actions.nextItem?.();
      this.actions.onToast?.('Next specimen (Swipe Right)', 'info');
    } else if (frame.discreteEvent === GESTURES.SWIPE_LEFT && this.interactionActive) {
      this._resetAnchors();
      this._hideCursor();
      this.actions.prevItem?.();
      this.actions.onToast?.('Previous specimen (Swipe Left)', 'info');
    }

    // Virtual cursor update, pre-pinch freeze, and continuous slider scrubbing
    if (this.interactionActive) {
      this._updateVirtualCursorState(frame, timestampMs, mirrored, calProfile);
    } else {
      this._hideCursor();
    }

    // Process continuous model manipulation ONLY when active and NOT scrubbing a slider
    if (
      this.interactionActive &&
      !this.isScrubbingSlider &&
      frame.anchorValid &&
      frame.confirmedGesture !== GESTURES.POINTING
    ) {
      this._handleContinuousGesture(frame, calProfile, mirrored);
    } else {
      this._resetAnchors();
    }

    const displayLabel = this._resolveGestureLabel(frame);
    this._emitState({
      interactionActive: this.interactionActive,
      rawGesture: frame.rawGesture,
      gesture: frame.confirmedGesture,
      gestureLabel: displayLabel,
      holdGesture: frame.holdGesture,
      holdProgress: frame.holdProgress,
      trackingLost: false,
      handCount: frame.handCount,
      actionPrompt: this._resolveActionPrompt(frame),
    });

    return frame;
  }

  _updateVirtualCursorState(frame, timestampMs, mirrored, calProfile) {
    if (frame.rawGesture === GESTURES.PINCH) {
      // If pinching a slider, allow smooth horizontal scrubbing while held!
      if (this.isScrubbingSlider && frame.pinchHeld && frame.cursorPoint) {
        const rawPt = this._mapNormToScreen(frame.cursorPoint, mirrored, calProfile);
        const filtered = this.cursorFilter.filter(rawPt.x, rawPt.y, timestampMs);
        this.smoothedCursor = filtered;
        this.cursorVisible = true;
        const lockedY = this.frozenPinchCursor ? this.frozenPinchCursor.y : filtered.y;
        this.actions.scrubVirtualSlider?.(filtered.x);
        this.actions.updateVirtualCursor?.(filtered.x, lockedY, true, true);
        return;
      }

      // Freeze cursor on initial pinch frames using pre-pinch stable coordinates
      if (!this.frozenPinchCursor) {
        if (timestampMs - this.lastCursorSeenMs < 450 && this.cursorHistory.length > 0) {
          this.frozenPinchCursor = this._lookupStablePrePinchCursor(timestampMs);
        } else if (frame.cursorPoint) {
          this.frozenPinchCursor = this._mapNormToScreen(frame.cursorPoint, mirrored, calProfile);
        }
      }
      if (this.frozenPinchCursor) {
        this.cursorVisible = true;
        this.actions.updateVirtualCursor?.(
          this.frozenPinchCursor.x,
          this.frozenPinchCursor.y,
          true,
          true
        );
      }
      return;
    }

    this._endSliderScrubIfNeeded();
    this.frozenPinchCursor = null;

    if (
      frame.confirmedGesture === GESTURES.POINTING &&
      frame.rawGesture === GESTURES.POINTING &&
      frame.cursorPoint
    ) {
      const target = this._mapNormToScreen(frame.cursorPoint, mirrored, calProfile);
      const filtered = this.cursorFilter.filter(target.x, target.y, timestampMs);

      if (!this.smoothedCursor) {
        this.smoothedCursor = { ...filtered };
      } else {
        // Tiny sub-pixel deadband (1.4px) eliminates residual resting tremor completely
        const movePx = Math.hypot(
          filtered.x - this.smoothedCursor.x,
          filtered.y - this.smoothedCursor.y
        );
        if (movePx > 1.4) {
          this.smoothedCursor = { ...filtered };
        }
      }

      this.lastCursorSeenMs = timestampMs;
      this.cursorHistory.push({
        x: this.smoothedCursor.x,
        y: this.smoothedCursor.y,
        t: timestampMs,
      });
      const cutoff = timestampMs - CURSOR_HISTORY_WINDOW_MS;
      while (this.cursorHistory.length > 1 && this.cursorHistory[0].t < cutoff) {
        this.cursorHistory.shift();
      }

      this.cursorVisible = true;
      this.actions.updateVirtualCursor?.(
        this.smoothedCursor.x,
        this.smoothedCursor.y,
        true,
        false
      );
      return;
    }

    // Keep cursor alive briefly during clean transition POINTING -> NONE -> PINCH
    const inTransitionWindow =
      frame.rawGesture === GESTURES.NONE &&
      timestampMs - this.lastCursorSeenMs < 260 &&
      this.smoothedCursor !== null;

    if (!inTransitionWindow) {
      this._hideCursor();
    }
  }

  _handleContinuousGesture(frame, calProfile, mirrored) {
    const g = frame.confirmedGesture;
    const isContinuous =
      g === GESTURES.CLOSED_FIST ||
      g === GESTURES.TWO_HAND_SPREAD ||
      g === GESTURES.TWO_FINGER_DRAG;

    if (!isContinuous) {
      this._resetAnchors();
      return;
    }

    if (g !== this.activeContinuousGesture) {
      this._resetAnchors();
      this.activeContinuousGesture = g;
    }

    const deadZone = calProfile.deadZone ?? 0.0042;
    const mode = this.getWorkspaceMode();
    const xSign = mirrored ? -1 : 1;

    if (g === GESTURES.TWO_HAND_SPREAD && frame.twoHandDistance !== null) {
      if (this.smoothedTwoHandDist === null) {
        this.smoothedTwoHandDist = frame.twoHandDistance;
        this.prevTwoHandDist = frame.twoHandDistance;
        return;
      }

      const rawStep = Math.abs(frame.twoHandDistance - this.smoothedTwoHandDist);
      const alpha = rawStep > 0.025 ? 0.5 : 0.28;
      this.smoothedTwoHandDist +=
        (frame.twoHandDistance - this.smoothedTwoHandDist) * alpha;

      const rawDelta = clamp(
        this.smoothedTwoHandDist - this.prevTwoHandDist,
        -MAX_FRAME_ZOOM_STEP,
        MAX_FRAME_ZOOM_STEP
      );
      this.prevTwoHandDist = this.smoothedTwoHandDist;

      const deltaDist = applySoftDeadZone(rawDelta, deadZone * 1.2);
      if (deltaDist !== 0) {
        const zoomFactor = deltaDist * 3.6 * this.sensitivity;
        this.actions.zoomByFactor?.(zoomFactor);
      }
      return;
    }

    if (!frame.primaryAnchor) return;

    if (!this.smoothedAnchor) {
      this.smoothedAnchor = { ...frame.primaryAnchor };
      this.prevAnchor = { ...frame.primaryAnchor };
      return;
    }

    const stepMag = Math.hypot(
      frame.primaryAnchor.x - this.smoothedAnchor.x,
      frame.primaryAnchor.y - this.smoothedAnchor.y
    );
    const alpha = stepMag > 0.025 ? 0.52 : 0.3;

    this.smoothedAnchor.x += (frame.primaryAnchor.x - this.smoothedAnchor.x) * alpha;
    this.smoothedAnchor.y += (frame.primaryAnchor.y - this.smoothedAnchor.y) * alpha;

    const rawDx = clamp(
      (this.smoothedAnchor.x - this.prevAnchor.x) * xSign,
      -MAX_FRAME_ANCHOR_STEP,
      MAX_FRAME_ANCHOR_STEP
    );
    const rawDy = clamp(
      this.smoothedAnchor.y - this.prevAnchor.y,
      -MAX_FRAME_ANCHOR_STEP,
      MAX_FRAME_ANCHOR_STEP
    );
    this.prevAnchor = { ...this.smoothedAnchor };

    const dx = applySoftDeadZone(rawDx, deadZone);
    const dy = applySoftDeadZone(rawDy, deadZone);
    if (dx === 0 && dy === 0) return;

    if (g === GESTURES.CLOSED_FIST) {
      if (mode === '3d') {
        this.actions.rotate3D?.(
          dx * 4.8 * this.sensitivity,
          dy * 4.0 * this.sensitivity
        );
      } else {
        this.actions.adjust2DWindow?.(
          -dy * 240 * this.sensitivity,
          dx * 240 * this.sensitivity
        );
      }
    } else if (g === GESTURES.TWO_FINGER_DRAG) {
      // Allow Two-Finger Drag to scroll an open hovered scrollable panel (Library / Inspector / Modal)
      const anchorScreen = this._mapNormToScreen(frame.primaryAnchor, mirrored, calProfile);
      const consumedByScroll = this.actions.scrollAtPoint?.(
        anchorScreen.x,
        anchorScreen.y,
        dy * 950 * this.sensitivity
      );
      if (consumedByScroll) return;

      if (mode === '3d') {
        this.actions.pan3D?.(
          dx * 3.4 * this.sensitivity,
          -dy * 3.0 * this.sensitivity
        );
      } else {
        this.actions.pan2D?.(
          dx * 920 * this.sensitivity,
          dy * 780 * this.sensitivity
        );
      }
    }
  }

  _resolveGestureLabel(frame) {
    if (this.isScrubbingSlider) {
      return 'Pinch · Adjusting slider';
    }
    if (frame.holdGesture === GESTURES.OPEN_PALM && frame.holdProgress > 0) {
      return this.interactionActive
        ? 'Open palm (pausing...)'
        : 'Open palm (resuming...)';
    }
    if (frame.holdGesture === GESTURES.THUMBS_UP && frame.holdProgress > 0) {
      return 'Thumbs up (confirming...)';
    }

    const shown =
      frame.confirmedGesture !== GESTURES.NONE
        ? frame.confirmedGesture
        : frame.rawGesture;

    if (shown === GESTURES.CLOSED_FIST && this.getWorkspaceMode() === '2d') {
      return 'Fist · Brightness / Contrast';
    }
    return GESTURE_LABELS[shown] || 'Neutral hand';
  }

  _resolveActionPrompt(frame) {
    if (!this.interactionActive) {
      if (frame.holdGesture === GESTURES.OPEN_PALM && frame.holdProgress > 0) {
        return `Keep holding Open Palm to resume... ${Math.round(frame.holdProgress * 100)}%`;
      }
      return 'Touchless paused · Hold Open Palm steadily (~0.5s) to resume';
    }
    if (frame.holdGesture === GESTURES.OPEN_PALM && frame.holdProgress > 0) {
      return `Hold Open Palm steady to pause... ${Math.round(frame.holdProgress * 100)}%`;
    }
    if (frame.holdGesture === GESTURES.THUMBS_UP && frame.holdProgress > 0) {
      return `Hold Thumbs Up to confirm... ${Math.round(frame.holdProgress * 100)}%`;
    }
    return '';
  }

  _emitState(state) {
    if (this.onStateChange) {
      this.onStateChange(state);
    }
  }
}
