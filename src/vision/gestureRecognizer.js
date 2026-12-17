/**
 * gestureRecognizer.js
 *
 * Pure geometric hand-gesture classification and temporal stabilization engine.
 * Works with MediaPipe 21-point normalized hand landmarks (0..1 image coordinates).
 *
 * Gesture vocabulary (disjoint, conflict-free):
 * - POINTING        : Index finger extended (virtual cursor)
 * - PINCH           : Thumb + index tips together away from palm (SELECT click + slider scrub)
 * - CLOSED_FIST     : All 4 fingers tightly curled + thumb tucked (grab & rotate 3D model)
 * - TWO_HAND_SPREAD : Two open or pinched hands moving apart/together (zoom in/out)
 * - TWO_FINGER_DRAG : Index + middle extended (pan viewport / scroll hovered panels)
 * - OPEN_PALM       : All fingers open held steady (pause when active / resume when paused)
 * - THUMBS_UP       : 4 fingers curled + thumb vertical upward (confirm selection / quiz)
 * - SWIPE_LEFT/RIGHT: Fast deliberate horizontal open-palm sweep (switch model/scan)
 *
 * Conflict & false-activation guards:
 * - Scale-invariant (normalized by palmSize) and chirality-invariant (left/right hands).
 * - Relaxed neutral band prevents transition poses from misfiring CLOSED_FIST.
 * - Post-fist pinch guard (300ms) prevents opening a fist from accidentally firing PINCH click.
 * - Single-frame glitch guard + pinch release debounce (95ms) prevents duplicate clicks.
 * - Bimanual anti-conflict guard + 420ms post-zoom guard suppresses rotation/clicks/pauses.
 * - Stationary velocity gating separates steady OPEN_PALM pauses from fast horizontal swipes.
 */

export const GESTURES = {
  NONE: 'NONE',
  POINTING: 'POINTING',
  PINCH: 'PINCH',
  CLOSED_FIST: 'CLOSED_FIST',
  TWO_HAND_SPREAD: 'TWO_HAND_SPREAD',
  TWO_FINGER_DRAG: 'TWO_FINGER_DRAG',
  OPEN_PALM: 'OPEN_PALM',
  THUMBS_UP: 'THUMBS_UP',
  SWIPE_LEFT: 'SWIPE_LEFT',
  SWIPE_RIGHT: 'SWIPE_RIGHT',
};

export const GESTURE_LABELS = {
  [GESTURES.NONE]: 'Neutral hand',
  [GESTURES.POINTING]: 'Index cursor',
  [GESTURES.PINCH]: 'Pinch select',
  [GESTURES.CLOSED_FIST]: 'Fist · Grab & rotate',
  [GESTURES.TWO_HAND_SPREAD]: 'Two-hand zoom',
  [GESTURES.TWO_FINGER_DRAG]: 'Two-finger pan',
  [GESTURES.OPEN_PALM]: 'Open palm',
  [GESTURES.THUMBS_UP]: 'Thumbs up',
  [GESTURES.SWIPE_LEFT]: 'Swipe left',
  [GESTURES.SWIPE_RIGHT]: 'Swipe right',
};

export const LM = {
  WRIST: 0,
  THUMB_CMC: 1,
  THUMB_MCP: 2,
  THUMB_IP: 3,
  THUMB_TIP: 4,
  INDEX_MCP: 5,
  INDEX_PIP: 6,
  INDEX_DIP: 7,
  INDEX_TIP: 8,
  MIDDLE_MCP: 9,
  MIDDLE_PIP: 10,
  MIDDLE_DIP: 11,
  MIDDLE_TIP: 12,
  RING_MCP: 13,
  RING_PIP: 14,
  RING_DIP: 15,
  RING_TIP: 16,
  PINKY_MCP: 17,
  PINKY_PIP: 18,
  PINKY_DIP: 19,
  PINKY_TIP: 20,
};

export function dist2D(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

export function jointAngleDeg(a, b, c) {
  const ux = a.x - b.x;
  const uy = a.y - b.y;
  const vx = c.x - b.x;
  const vy = c.y - b.y;
  const magU = Math.hypot(ux, uy);
  const magV = Math.hypot(vx, vy);
  if (magU < 1e-6 || magV < 1e-6) return 180;
  const cos = Math.min(1, Math.max(-1, (ux * vx + uy * vy) / (magU * magV)));
  return (Math.acos(cos) * 180) / Math.PI;
}

export function computePalmSize(landmarks) {
  if (!landmarks || landmarks.length < 21) return 0;
  return Math.max(dist2D(landmarks[LM.WRIST], landmarks[LM.MIDDLE_MCP]), 0.02);
}

export function getPalmCenter(landmarks) {
  return {
    x:
      (landmarks[LM.WRIST].x +
        landmarks[LM.INDEX_MCP].x +
        landmarks[LM.MIDDLE_MCP].x +
        landmarks[LM.PINKY_MCP].x) *
      0.25,
    y:
      (landmarks[LM.WRIST].y +
        landmarks[LM.INDEX_MCP].y +
        landmarks[LM.MIDDLE_MCP].y +
        landmarks[LM.PINKY_MCP].y) *
      0.25,
  };
}

export function getPinchCenter(landmarks) {
  return {
    x: (landmarks[LM.THUMB_TIP].x + landmarks[LM.INDEX_TIP].x) * 0.5,
    y: (landmarks[LM.THUMB_TIP].y + landmarks[LM.INDEX_TIP].y) * 0.5,
  };
}

export function analyzeFinger(landmarks, mcpIdx, pipIdx, dipIdx, tipIdx, palmSize, isPinky = false) {
  const wrist = landmarks[LM.WRIST];
  const palmCenter = getPalmCenter(landmarks);
  const mcp = landmarks[mcpIdx];
  const pip = landmarks[pipIdx];
  const dip = landmarks[dipIdx];
  const tip = landmarks[tipIdx];

  const tipToWrist = dist2D(tip, wrist);
  const pipToWrist = dist2D(pip, wrist);
  const mcpToWrist = dist2D(mcp, wrist);
  const tipToPalm = dist2D(tip, palmCenter);
  const pipAngle = jointAngleDeg(mcp, pip, dip);
  const dipAngle = jointAngleDeg(pip, dip, tip);

  const minMcpRatio = isPinky ? 1.15 : 1.24;
  const extended =
    tipToWrist > pipToWrist * 1.05 &&
    tipToWrist > mcpToWrist * minMcpRatio &&
    pipAngle > 132;

  const curled =
    !extended &&
    (tipToWrist < pipToWrist * 1.03 ||
      pipAngle < 126 ||
      tipToPalm < palmSize * 0.92);

  const tightlyCurled =
    !extended &&
    tipToPalm < palmSize * 0.92 &&
    (tipToWrist < pipToWrist * 0.96 || (pipAngle < 112 && dipAngle < 145));

  return { extended, curled, tightlyCurled, pipAngle, tipToWrist, pipToWrist, tipToPalm };
}

export function isFingerExtended(landmarks, tipIdx, pipIdx, mcpIdx) {
  const palmSize = computePalmSize(landmarks);
  const dipIdx = tipIdx - 1;
  return analyzeFinger(landmarks, mcpIdx, pipIdx, dipIdx, tipIdx, palmSize, mcpIdx === LM.PINKY_MCP).extended;
}

export function isFingerCurled(landmarks, tipIdx, pipIdx, mcpIdx) {
  const palmSize = computePalmSize(landmarks);
  const dipIdx = tipIdx - 1;
  return analyzeFinger(landmarks, mcpIdx, pipIdx, dipIdx, tipIdx, palmSize, mcpIdx === LM.PINKY_MCP).curled;
}

export function analyzeThumb(landmarks, palmSize) {
  const cmc = landmarks[LM.THUMB_CMC];
  const mcp = landmarks[LM.THUMB_MCP];
  const ip = landmarks[LM.THUMB_IP];
  const tip = landmarks[LM.THUMB_TIP];
  const indexMcp = landmarks[LM.INDEX_MCP];
  const indexPip = landmarks[LM.INDEX_PIP];
  const middleMcp = landmarks[LM.MIDDLE_MCP];
  const pinkyMcp = landmarks[LM.PINKY_MCP];

  const tipToPinkyMcp = dist2D(tip, pinkyMcp);
  const ipToPinkyMcp = dist2D(ip, pinkyMcp);
  const tipToIndexMcp = dist2D(tip, indexMcp);
  const tipToIndexPip = dist2D(tip, indexPip);
  const tipToIndexTip = dist2D(tip, landmarks[LM.INDEX_TIP]);
  const thumbStraightAngle = jointAngleDeg(cmc, mcp, tip);

  const upFromMcp = mcp.y - tip.y;
  const upFromIndexMcp = indexMcp.y - tip.y;
  const upFromMiddleMcp = middleMcp.y - tip.y;
  const horizFromMcp = Math.abs(tip.x - mcp.x);

  const pointingUp =
    tip.y < ip.y &&
    upFromMcp > palmSize * 0.32 &&
    upFromMcp > horizFromMcp * 0.95 &&
    upFromIndexMcp > palmSize * 0.22 &&
    upFromMiddleMcp > palmSize * 0.2 &&
    tipToIndexTip > palmSize * 0.48 &&
    thumbStraightAngle > 125;

  const extended =
    pointingUp ||
    (tipToPinkyMcp > ipToPinkyMcp * 1.03 &&
      tipToIndexMcp > palmSize * 0.34);

  const notTuckedAcrossPalm =
    tipToPinkyMcp > palmSize * 0.72 && tipToIndexMcp > palmSize * 0.28;

  const tuckedForFist =
    !pointingUp &&
    (tipToIndexPip < palmSize * 0.88 ||
      tipToIndexMcp < palmSize * 0.68 ||
      tipToPinkyMcp < ipToPinkyMcp * 1.06);

  return {
    pointingUp,
    extended,
    notTuckedAcrossPalm,
    tuckedForFist,
    tipToIndexMcp,
    tipToPinkyMcp,
  };
}

export function isThumbExtended(landmarks, palmSize) {
  return analyzeThumb(landmarks, palmSize).extended;
}

/**
 * Classifies a single hand's static posture into a mutually exclusive gesture category.
 */
export function classifySingleHand(landmarks, options = {}) {
  if (!landmarks || landmarks.length < 21) {
    return {
      gesture: GESTURES.NONE,
      confidence: 0,
      pinchRatio: 1,
      palmSize: 0,
      anchor: { x: 0.5, y: 0.5 },
      palmCenter: { x: 0.5, y: 0.5 },
      cursorPoint: null,
      isTwoHandSpreadCandidate: false,
      isSwipeHandShape: false,
      extendedCount: 0,
    };
  }

  const palmSize = computePalmSize(landmarks);
  const wasPinching = Boolean(options.wasPinching);
  const wasTwoHandSpread = Boolean(options.wasTwoHandSpread);
  const isPaused = Boolean(options.isPaused);

  const pinchThreshold = wasPinching
    ? (options.pinchReleaseThreshold ?? 0.48)
    : (options.pinchEngageThreshold ?? 0.38);

  const spreadPinchThreshold = wasTwoHandSpread ? 0.54 : 0.44;

  const pinchDist = dist2D(landmarks[LM.THUMB_TIP], landmarks[LM.INDEX_TIP]);
  const pinchRatio = pinchDist / palmSize;

  const index = analyzeFinger(landmarks, LM.INDEX_MCP, LM.INDEX_PIP, LM.INDEX_DIP, LM.INDEX_TIP, palmSize, false);
  const middle = analyzeFinger(landmarks, LM.MIDDLE_MCP, LM.MIDDLE_PIP, LM.MIDDLE_DIP, LM.MIDDLE_TIP, palmSize, false);
  const ring = analyzeFinger(landmarks, LM.RING_MCP, LM.RING_PIP, LM.RING_DIP, LM.RING_TIP, palmSize, false);
  const pinky = analyzeFinger(landmarks, LM.PINKY_MCP, LM.PINKY_PIP, LM.PINKY_DIP, LM.PINKY_TIP, palmSize, true);
  const thumb = analyzeThumb(landmarks, palmSize);

  const palmCenter = getPalmCenter(landmarks);
  const pinchCenter = getPinchCenter(landmarks);
  const indexTip = { x: landmarks[LM.INDEX_TIP].x, y: landmarks[LM.INDEX_TIP].y };

  const extendedCount =
    Number(index.extended) +
    Number(middle.extended) +
    Number(ring.extended) +
    Number(pinky.extended);
  const curledCount =
    Number(index.curled) +
    Number(middle.curled) +
    Number(ring.curled) +
    Number(pinky.curled);
  const nonIndexCurledCount =
    Number(middle.curled) + Number(ring.curled) + Number(pinky.curled);
  const tightlyCurledCount =
    Number(index.tightlyCurled) +
    Number(middle.tightlyCurled) +
    Number(ring.tightlyCurled) +
    Number(pinky.tightlyCurled);

  const otherExtendedCount =
    Number(middle.extended) + Number(ring.extended) + Number(pinky.extended);
  const otherNotTightlyCurledCount =
    Number(!middle.tightlyCurled) + Number(!ring.tightlyCurled) + Number(!pinky.tightlyCurled);

  const isTightFistShape = tightlyCurledCount === 4 && thumb.tuckedForFist && !thumb.pointingUp;
  const pinchAwayFromPalm = dist2D(pinchCenter, palmCenter) > palmSize * 0.48;

  const isPinchShape =
    pinchRatio < pinchThreshold &&
    !thumb.pointingUp &&
    !isTightFistShape &&
    pinchAwayFromPalm &&
    (!index.tightlyCurled || otherExtendedCount >= 1 || otherNotTightlyCurledCount >= 2);

  const isTwoHandSpreadCandidate =
    !isTightFistShape &&
    !thumb.pointingUp &&
    (extendedCount >= 2 ||
      (pinchRatio < spreadPinchThreshold && pinchAwayFromPalm));

  const isSwipeHandShape =
    extendedCount >= 3 &&
    !index.curled &&
    !middle.curled &&
    !ring.curled &&
    pinchRatio > 0.48;

  // 1. THUMBS_UP: All 4 fingers curled and thumb clearly pointing vertically upward
  if (curledCount === 4 && thumb.pointingUp) {
    return {
      gesture: GESTURES.THUMBS_UP,
      confidence: 0.92,
      pinchRatio,
      palmSize,
      anchor: palmCenter,
      palmCenter,
      cursorPoint: null,
      isTwoHandSpreadCandidate: false,
      isSwipeHandShape: false,
      extendedCount,
    };
  }

  // 2. PINCH: Thumb & index tips together away from palm (select / UI click / slider scrub)
  if (isPinchShape) {
    const confidence = Math.min(1, Math.max(0.76, 1 - pinchRatio / (pinchThreshold * 1.45)));
    return {
      gesture: GESTURES.PINCH,
      confidence,
      pinchRatio,
      palmSize,
      anchor: pinchCenter,
      palmCenter,
      cursorPoint: pinchCenter,
      isTwoHandSpreadCandidate: true,
      isSwipeHandShape: false,
      extendedCount,
    };
  }

  // 3. CLOSED_FIST: Strictly all 4 fingers tightly curled into palm AND thumb tucked (Grab & Rotate)
  if (isTightFistShape) {
    return {
      gesture: GESTURES.CLOSED_FIST,
      confidence: 0.93,
      pinchRatio,
      palmSize,
      anchor: palmCenter,
      palmCenter,
      cursorPoint: null,
      isTwoHandSpreadCandidate: false,
      isSwipeHandShape: false,
      extendedCount,
    };
  }

  // 4. POINTING: Index finger extended, other 3 fingers NOT extended (at least 2 clearly curled
  //    and middle clearly retracted below index tip so natural slightly loose fingers never drop out).
  const pointerMinPinch = wasPinching ? 0.48 : 0.44;
  if (
    index.extended &&
    !middle.extended &&
    !ring.extended &&
    !pinky.extended &&
    nonIndexCurledCount >= 2 &&
    middle.tipToWrist < index.tipToWrist * 0.88 &&
    pinchRatio > pointerMinPinch
  ) {
    return {
      gesture: GESTURES.POINTING,
      confidence: 0.92,
      pinchRatio,
      palmSize,
      anchor: indexTip,
      palmCenter,
      cursorPoint: indexTip,
      isTwoHandSpreadCandidate: false,
      isSwipeHandShape: false,
      extendedCount,
    };
  }

  // 5. TWO_FINGER_DRAG: Index & middle extended, ring & pinky curled, not pinching (Pan / Scroll)
  if (
    index.extended &&
    middle.extended &&
    ring.curled &&
    pinky.curled &&
    pinchRatio > pinchThreshold * 1.25
  ) {
    const twoFingerAnchor = {
      x: (landmarks[LM.INDEX_TIP].x + landmarks[LM.MIDDLE_TIP].x) * 0.5,
      y: (landmarks[LM.INDEX_TIP].y + landmarks[LM.MIDDLE_TIP].y) * 0.5,
    };
    return {
      gesture: GESTURES.TWO_FINGER_DRAG,
      confidence: 0.9,
      pinchRatio,
      palmSize,
      anchor: twoFingerAnchor,
      palmCenter,
      cursorPoint: null,
      isTwoHandSpreadCandidate: true,
      isSwipeHandShape: false,
      extendedCount,
    };
  }

  // 6. OPEN_PALM: Open hand facing camera, not pinching (Steady Pause / Resume)
  const openFingersMatch = isPaused
    ? index.extended && middle.extended && ring.extended && !pinky.curled
    : index.extended && middle.extended && ring.extended && pinky.extended;

  if (
    openFingersMatch &&
    thumb.notTuckedAcrossPalm &&
    pinchRatio > 0.48
  ) {
    return {
      gesture: GESTURES.OPEN_PALM,
      confidence: 0.95,
      pinchRatio,
      palmSize,
      anchor: palmCenter,
      palmCenter,
      cursorPoint: null,
      isTwoHandSpreadCandidate: true,
      isSwipeHandShape: true,
      extendedCount,
    };
  }

  return {
    gesture: GESTURES.NONE,
    confidence: 0.2,
    pinchRatio,
    palmSize,
    anchor: palmCenter,
    palmCenter,
    cursorPoint: null,
    isTwoHandSpreadCandidate,
    isSwipeHandShape,
    extendedCount,
  };
}

/**
 * Stateful temporal gesture stabilizer with full anti-conflict and anti-double-click protection.
 */
export class GestureRecognizer {
  constructor(config = {}) {
    this.config = {
      confidenceThreshold: config.confidenceThreshold ?? 0.72,
      pointingConfirmMs: config.pointingConfirmMs ?? 35,
      continuousConfirmMs: config.continuousConfirmMs ?? 70,
      pinchConfirmMs: config.pinchConfirmMs ?? 65,
      pinchReleaseGraceMs: config.pinchReleaseGraceMs ?? 95,
      selectCooldownMs: config.selectCooldownMs ?? 450,
      postFistPinchGuardMs: config.postFistPinchGuardMs ?? 300,
      activateHoldMs: config.activateHoldMs ?? 450,
      pauseHoldMs: config.pauseHoldMs ?? 520,
      confirmHoldMs: config.confirmHoldMs ?? 420,
      holdFlickerGraceMs: config.holdFlickerGraceMs ?? 130,
      pauseMaxPalmVelocity: config.pauseMaxPalmVelocity ?? 0.42,
      postManipulationPauseGuardMs: config.postManipulationPauseGuardMs ?? 340,
      postTwoHandSpreadGuardMs: config.postTwoHandSpreadGuardMs ?? 420,
      swipeWindowMs: config.swipeWindowMs ?? 360,
      swipeMinDistance: config.swipeMinDistance ?? 0.20,
      swipeMinVelocity: config.swipeMinVelocity ?? 0.58,
      swipeDominanceRatio: config.swipeDominanceRatio ?? 1.9,
      swipeFlickerGraceMs: config.swipeFlickerGraceMs ?? 120,
      swipeCooldownMs: config.swipeCooldownMs ?? 1050,
      confirmCooldownMs: config.confirmCooldownMs ?? 950,
      toggleCooldownMs: config.toggleCooldownMs ?? 1100,
      trackingLossGraceMs: config.trackingLossGraceMs ?? 250,
    };

    this.reset();
  }

  reset() {
    this.rawCandidate = GESTURES.NONE;
    this.candidateSinceMs = 0;
    this.confirmedGesture = GESTURES.NONE;
    this.wasPinching = false;
    this.wasTwoHandSpread = false;
    this.lastTimestampMs = null;
    this.lastSeenHandMs = 0;
    this.lastManipulationMs = -Infinity;
    this.lastFistActiveMs = -Infinity;
    this.lastTwoHandSpreadMs = -Infinity;

    // Discrete PINCH select latch with release debounce
    this.pinchActive = false;
    this.pinchAccumMs = 0;
    this.pinchReleaseMs = 0;
    this.pinchTriggeredForCurrentPose = false;
    this.pinchHeld = false;
    this.lastSelectMs = -Infinity;

    // Flicker-tolerant hold state
    this.activeHoldGesture = GESTURES.NONE;
    this.holdAccumMs = 0;
    this.holdFlickerMs = 0;
    this.holdTriggeredForCurrentPose = false;
    this.prevPauseAnchor = null;

    // Swipe trajectory history
    this.palmHistory = [];
    this.lastSwipeShapeMs = -Infinity;
    this.lastSwipeMs = -Infinity;
    this.lastConfirmMs = -Infinity;
    this.lastToggleMs = -Infinity;
  }

  _resetHoldState() {
    this.activeHoldGesture = GESTURES.NONE;
    this.holdAccumMs = 0;
    this.holdFlickerMs = 0;
    this.holdTriggeredForCurrentPose = false;
    this.prevPauseAnchor = null;
  }

  _resetPinchState() {
    this.pinchActive = false;
    this.pinchAccumMs = 0;
    this.pinchReleaseMs = 0;
    this.pinchTriggeredForCurrentPose = false;
    this.pinchHeld = false;
  }

  update(handsLandmarks, timestampMs, context = {}) {
    const interactionActive = Boolean(context.interactionActive);
    const pinchEngage = context.calibration?.pinchEngageThreshold ?? 0.38;
    const pinchRelease = context.calibration?.pinchReleaseThreshold ?? 0.48;
    const dtMs =
      this.lastTimestampMs !== null
        ? Math.min(250, Math.max(0, timestampMs - this.lastTimestampMs))
        : 0;
    this.lastTimestampMs = timestampMs;

    if (!handsLandmarks || handsLandmarks.length === 0) {
      const elapsedSinceHand = timestampMs - this.lastSeenHandMs;
      const trackingLost =
        this.lastSeenHandMs === 0 || elapsedSinceHand > this.config.trackingLossGraceMs;
      if (trackingLost) {
        this.rawCandidate = GESTURES.NONE;
        this.confirmedGesture = GESTURES.NONE;
        this.wasPinching = false;
        this.wasTwoHandSpread = false;
        this._resetPinchState();
        this.palmHistory = [];
        this._resetHoldState();
      }
      return {
        rawGesture: GESTURES.NONE,
        confirmedGesture: GESTURES.NONE,
        discreteEvent: null,
        holdProgress: 0,
        holdGesture: GESTURES.NONE,
        pinchHeld: false,
        handCount: 0,
        trackingLost,
        primaryAnchor: null,
        cursorPoint: null,
        anchorValid: false,
        twoHandDistance: null,
        confidence: 0,
      };
    }

    this.lastSeenHandMs = timestampMs;

    const handResults = handsLandmarks.slice(0, 2).map((lm) =>
      classifySingleHand(lm, {
        wasPinching: this.wasPinching,
        wasTwoHandSpread: this.wasTwoHandSpread,
        isPaused: !interactionActive,
        pinchEngageThreshold: pinchEngage,
        pinchReleaseThreshold: pinchRelease,
      })
    );

    let rawGesture = GESTURES.NONE;
    let confidence = 0;
    let primaryAnchor = handResults[0].anchor;
    let cursorPoint = handResults[0].cursorPoint;
    let twoHandDistance = null;
    const inPostTwoHandGuard =
      timestampMs - this.lastTwoHandSpreadMs < this.config.postTwoHandSpreadGuardMs;
    const inPostFistPinchGuard =
      timestampMs - this.lastFistActiveMs < this.config.postFistPinchGuardMs;

    // 1. Two-hand spread zoom priority & bimanual conflict suppression
    if (handResults.length >= 2) {
      if (!interactionActive) {
        const unlockHand = handResults.find(
          (h) => h.gesture === GESTURES.OPEN_PALM || h.gesture === GESTURES.THUMBS_UP
        );
        if (unlockHand && unlockHand.confidence >= this.config.confidenceThreshold) {
          rawGesture = unlockHand.gesture;
          confidence = unlockHand.confidence;
          primaryAnchor = unlockHand.anchor;
          cursorPoint = null;
        }
      } else {
        const bothSpread =
          handResults[0].isTwoHandSpreadCandidate && handResults[1].isTwoHandSpreadCandidate;
        if (bothSpread) {
          rawGesture = GESTURES.TWO_HAND_SPREAD;
          confidence = 0.92;
          twoHandDistance = dist2D(handResults[0].palmCenter, handResults[1].palmCenter);
          primaryAnchor = {
            x: (handResults[0].palmCenter.x + handResults[1].palmCenter.x) * 0.5,
            y: (handResults[0].palmCenter.y + handResults[1].palmCenter.y) * 0.5,
          };
          cursorPoint = null;
          this.lastTwoHandSpreadMs = timestampMs;
        } else {
          rawGesture = GESTURES.NONE;
          confidence = 0;
          cursorPoint = null;
        }
      }
    } else {
      const single = handResults[0];
      if (single.confidence >= this.config.confidenceThreshold) {
        const blockedAfterSpread =
          inPostTwoHandGuard &&
          (single.gesture === GESTURES.CLOSED_FIST ||
            single.gesture === GESTURES.PINCH ||
            single.gesture === GESTURES.OPEN_PALM);
        const blockedPinchAfterFist =
          inPostFistPinchGuard && single.gesture === GESTURES.PINCH;

        if (blockedAfterSpread || blockedPinchAfterFist) {
          rawGesture = GESTURES.NONE;
          confidence = 0;
          cursorPoint = null;
        } else {
          rawGesture = single.gesture;
          confidence = single.confidence;
          primaryAnchor = single.anchor;
          cursorPoint = single.cursorPoint;
        }
      }
    }

    this.wasTwoHandSpread = rawGesture === GESTURES.TWO_HAND_SPREAD;
    this.wasPinching = rawGesture === GESTURES.PINCH;

    // 2. Deliberate fast horizontal swipe (single open hand while active)
    let discreteEvent = null;
    const isSwipeEligible =
      interactionActive &&
      handResults.length === 1 &&
      !inPostTwoHandGuard &&
      handResults[0].isSwipeHandShape &&
      rawGesture === GESTURES.OPEN_PALM;

    if (isSwipeEligible) {
      this.lastSwipeShapeMs = timestampMs;
      const palmPt = handResults[0].palmCenter;
      this.palmHistory.push({ x: palmPt.x, y: palmPt.y, t: timestampMs });
      const cutoff = timestampMs - this.config.swipeWindowMs;
      while (this.palmHistory.length > 0 && this.palmHistory[0].t < cutoff) {
        this.palmHistory.shift();
      }

      if (
        this.palmHistory.length >= 3 &&
        timestampMs - this.lastSwipeMs >= this.config.swipeCooldownMs
      ) {
        const oldest = this.palmHistory[0];
        const newest = this.palmHistory[this.palmHistory.length - 1];
        const dx = newest.x - oldest.x;
        const dy = newest.y - oldest.y;
        const absDx = Math.abs(dx);
        const absDy = Math.abs(dy);
        const dtSec = Math.max((newest.t - oldest.t) / 1000, 0.04);
        const velocityX = absDx / dtSec;

        if (
          absDx >= this.config.swipeMinDistance &&
          velocityX >= this.config.swipeMinVelocity &&
          absDx >= absDy * this.config.swipeDominanceRatio
        ) {
          const mirrored = context.mirrored !== false;
          const userMovedRight = mirrored ? dx < 0 : dx > 0;
          discreteEvent = userMovedRight ? GESTURES.SWIPE_RIGHT : GESTURES.SWIPE_LEFT;
          this.lastSwipeMs = timestampMs;
          this.palmHistory = [];
          this._resetHoldState();
        }
      }
    } else if (
      timestampMs - this.lastSwipeShapeMs > this.config.swipeFlickerGraceMs ||
      rawGesture !== GESTURES.NONE
    ) {
      this.palmHistory = [];
    }

    // 3. Discrete rising-edge SELECT + continuous pinchHeld latch (for slider scrubbing)
    if (interactionActive && rawGesture === GESTURES.PINCH && !discreteEvent) {
      this.pinchReleaseMs = 0;
      if (!this.pinchActive) {
        this.pinchActive = true;
        this.pinchAccumMs = 0;
      } else {
        this.pinchAccumMs += dtMs;
      }

      if (this.pinchAccumMs >= this.config.pinchConfirmMs) {
        this.pinchHeld = true;
        this.confirmedGesture = GESTURES.PINCH;
        if (
          !this.pinchTriggeredForCurrentPose &&
          timestampMs - this.lastSelectMs >= this.config.selectCooldownMs
        ) {
          discreteEvent = 'SELECT';
          this.pinchTriggeredForCurrentPose = true;
          this.lastSelectMs = timestampMs;
        }
      }
    } else if (rawGesture !== GESTURES.PINCH) {
      // Tolerate brief 1-frame NONE flicker during pinch release so noisy boundaries never double-click
      if (
        this.pinchActive &&
        rawGesture === GESTURES.NONE &&
        this.pinchReleaseMs + dtMs <= this.config.pinchReleaseGraceMs
      ) {
        this.pinchReleaseMs += dtMs;
      } else {
        this._resetPinchState();
      }
    }

    // 4. Flicker-tolerant hold progression for Open Palm (Pause/Resume) & Thumbs Up (Confirm)
    let targetHoldGesture = GESTURES.NONE;
    let targetHoldDuration = 0;

    if (!discreteEvent && rawGesture === GESTURES.OPEN_PALM) {
      if (!interactionActive) {
        targetHoldGesture = GESTURES.OPEN_PALM;
        targetHoldDuration = this.config.activateHoldMs;
      } else if (
        timestampMs - this.lastManipulationMs >= this.config.postManipulationPauseGuardMs
      ) {
        let palmVelocity = 0;
        if (this.prevPauseAnchor && timestampMs - this.prevPauseAnchor.t <= 250) {
          const stepDtSec = Math.max((timestampMs - this.prevPauseAnchor.t) / 1000, 0.02);
          palmVelocity = dist2D(primaryAnchor, this.prevPauseAnchor) / stepDtSec;
        }
        this.prevPauseAnchor = { x: primaryAnchor.x, y: primaryAnchor.y, t: timestampMs };
        if (palmVelocity <= this.config.pauseMaxPalmVelocity) {
          targetHoldGesture = GESTURES.OPEN_PALM;
          targetHoldDuration = this.config.pauseHoldMs;
        }
      }
    } else if (!discreteEvent && rawGesture === GESTURES.THUMBS_UP) {
      targetHoldGesture = GESTURES.THUMBS_UP;
      targetHoldDuration = this.config.confirmHoldMs;
    }

    let holdProgress = 0;
    let holdGesture = GESTURES.NONE;

    if (targetHoldGesture !== GESTURES.NONE) {
      if (this.activeHoldGesture !== targetHoldGesture) {
        this.activeHoldGesture = targetHoldGesture;
        this.holdAccumMs = 0;
        this.holdFlickerMs = 0;
        this.holdTriggeredForCurrentPose = false;
      } else {
        this.holdAccumMs = Math.min(targetHoldDuration, this.holdAccumMs + dtMs);
        this.holdFlickerMs = 0;
      }

      holdGesture = this.activeHoldGesture;
      holdProgress = targetHoldDuration > 0 ? this.holdAccumMs / targetHoldDuration : 0;

      if (this.holdAccumMs >= targetHoldDuration && !this.holdTriggeredForCurrentPose) {
        if (
          targetHoldGesture === GESTURES.OPEN_PALM &&
          timestampMs - this.lastToggleMs >= this.config.toggleCooldownMs
        ) {
          this.confirmedGesture = GESTURES.OPEN_PALM;
          discreteEvent = interactionActive ? 'PAUSE' : 'ACTIVATE';
          this.lastToggleMs = timestampMs;
          this.holdTriggeredForCurrentPose = true;
        } else if (
          targetHoldGesture === GESTURES.THUMBS_UP &&
          timestampMs - this.lastConfirmMs >= this.config.confirmCooldownMs
        ) {
          this.confirmedGesture = GESTURES.THUMBS_UP;
          discreteEvent = 'CONFIRM';
          this.lastConfirmMs = timestampMs;
          this.holdTriggeredForCurrentPose = true;
        }
      }
    } else if (this.activeHoldGesture !== GESTURES.NONE) {
      if (
        rawGesture === GESTURES.NONE &&
        this.holdFlickerMs + dtMs <= this.config.holdFlickerGraceMs
      ) {
        this.holdFlickerMs += dtMs;
        holdGesture = this.activeHoldGesture;
        const denom =
          this.activeHoldGesture === GESTURES.THUMBS_UP
            ? this.config.confirmHoldMs
            : interactionActive
              ? this.config.pauseHoldMs
              : this.config.activateHoldMs;
        holdProgress = denom > 0 ? this.holdAccumMs / denom : 0;
      } else {
        this._resetHoldState();
      }
    }

    // 5. Temporal debouncing for continuous gestures
    if (rawGesture !== this.rawCandidate) {
      this.rawCandidate = rawGesture;
      this.candidateSinceMs = timestampMs;

      if (
        this.confirmedGesture === GESTURES.POINTING ||
        this.confirmedGesture === GESTURES.CLOSED_FIST ||
        this.confirmedGesture === GESTURES.TWO_HAND_SPREAD ||
        this.confirmedGesture === GESTURES.TWO_FINGER_DRAG ||
        this.confirmedGesture === GESTURES.PINCH ||
        rawGesture === GESTURES.NONE
      ) {
        this.confirmedGesture = GESTURES.NONE;
      }
    }

    const heldMs = timestampMs - this.candidateSinceMs;
    if (rawGesture === GESTURES.POINTING) {
      if (heldMs >= this.config.pointingConfirmMs) {
        this.confirmedGesture = GESTURES.POINTING;
      }
    } else if (
      rawGesture === GESTURES.CLOSED_FIST ||
      rawGesture === GESTURES.TWO_HAND_SPREAD ||
      rawGesture === GESTURES.TWO_FINGER_DRAG ||
      rawGesture === GESTURES.PINCH ||
      rawGesture === GESTURES.OPEN_PALM
    ) {
      const reqMs =
        rawGesture === GESTURES.PINCH
          ? this.config.pinchConfirmMs
          : this.config.continuousConfirmMs;
      if (heldMs >= reqMs) {
        this.confirmedGesture = rawGesture;
      }
    }

    // Track active manipulation timestamps AFTER confirmation so even brief grabs are guarded
    if (
      interactionActive &&
      rawGesture === this.confirmedGesture &&
      (this.confirmedGesture === GESTURES.CLOSED_FIST ||
        this.confirmedGesture === GESTURES.TWO_HAND_SPREAD ||
        this.confirmedGesture === GESTURES.TWO_FINGER_DRAG)
    ) {
      this.lastManipulationMs = timestampMs;
      if (this.confirmedGesture === GESTURES.CLOSED_FIST) {
        this.lastFistActiveMs = timestampMs;
      }
    }

    const anchorValid =
      rawGesture === this.confirmedGesture &&
      (this.confirmedGesture === GESTURES.POINTING ||
        this.confirmedGesture === GESTURES.CLOSED_FIST ||
        this.confirmedGesture === GESTURES.TWO_HAND_SPREAD ||
        this.confirmedGesture === GESTURES.TWO_FINGER_DRAG);

    return {
      rawGesture,
      confirmedGesture:
        discreteEvent === GESTURES.SWIPE_LEFT || discreteEvent === GESTURES.SWIPE_RIGHT
          ? discreteEvent
          : this.confirmedGesture,
      discreteEvent,
      holdProgress,
      holdGesture,
      pinchHeld: this.pinchHeld,
      handCount: handResults.length,
      trackingLost: false,
      primaryAnchor,
      cursorPoint,
      anchorValid,
      twoHandDistance,
      confidence,
    };
  }
}
