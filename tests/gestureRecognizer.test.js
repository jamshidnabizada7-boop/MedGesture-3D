import { describe, it, expect } from 'vitest';
import {
  GESTURES,
  LM,
  classifySingleHand,
  GestureRecognizer,
} from '../src/vision/gestureRecognizer.js';
import { makeHand } from './helpers.js';

describe('Single-Hand Geometric Posture Classification', () => {
  it('classifies POINTING (index finger virtual cursor) for both hands and returns INDEX_TIP cursorPoint', () => {
    const pointRight = makeHand({
      indexExt: true,
      middleExt: false,
      ringExt: false,
      pinkyExt: false,
      thumbExt: false,
    });
    const pointLeft = makeHand({
      mirrorX: true,
      indexExt: true,
      middleExt: false,
      ringExt: false,
      pinkyExt: false,
      thumbExt: false,
    });

    const resR = classifySingleHand(pointRight);
    const resL = classifySingleHand(pointLeft);
    expect(resR.gesture).toBe(GESTURES.POINTING);
    expect(resL.gesture).toBe(GESTURES.POINTING);
    expect(resR.cursorPoint.x).toBeCloseTo(pointRight[LM.INDEX_TIP].x, 5);
    expect(resR.cursorPoint.y).toBeCloseTo(pointRight[LM.INDEX_TIP].y, 5);
  });

  it('classifies precision PINCH, relaxed PINCH, and pointer-to-PINCH distinctly from CLOSED_FIST', () => {
    const pinchRight = makeHand({ pinch: true, middleExt: true, ringExt: true, pinkyExt: true });
    const pinchLeft = makeHand({ mirrorX: true, pinch: true, middleExt: true, ringExt: true, pinkyExt: true });
    const relaxedPinch = makeHand({ relaxedPinch: true });
    const pointerPinch = makeHand({ pointerPinch: true });

    expect(classifySingleHand(pinchRight).gesture).toBe(GESTURES.PINCH);
    expect(classifySingleHand(pinchLeft).gesture).toBe(GESTURES.PINCH);
    expect(classifySingleHand(relaxedPinch).gesture).toBe(GESTURES.PINCH);
    expect(classifySingleHand(pointerPinch).gesture).toBe(GESTURES.PINCH);
  });

  it('classifies CLOSED_FIST strictly and NEVER triggers on relaxed mid-transition hand', () => {
    const fistRight = makeHand({
      indexExt: false,
      middleExt: false,
      ringExt: false,
      pinkyExt: false,
      thumbExt: false,
    });
    const fistLeft = makeHand({
      mirrorX: true,
      indexExt: false,
      middleExt: false,
      ringExt: false,
      pinkyExt: false,
      thumbExt: false,
    });
    const transitioning = makeHand({ relaxedTransition: true, thumbExt: false });

    expect(classifySingleHand(fistRight).gesture).toBe(GESTURES.CLOSED_FIST);
    expect(classifySingleHand(fistLeft).gesture).toBe(GESTURES.CLOSED_FIST);
    expect(classifySingleHand(transitioning).gesture).toBe(GESTURES.NONE);
  });

  it('classifies OPEN_PALM for both hands and tolerates foreshortened pinky while paused', () => {
    const rightOpen = makeHand({ mirrorX: false });
    const leftOpen = makeHand({ mirrorX: true });
    const comfortableThumb = makeHand({ relaxedOpenThumb: true });
    const foreshortened = makeHand({ foreshortenedPinky: true, relaxedOpenThumb: true });

    expect(classifySingleHand(rightOpen).gesture).toBe(GESTURES.OPEN_PALM);
    expect(classifySingleHand(leftOpen).gesture).toBe(GESTURES.OPEN_PALM);
    expect(classifySingleHand(comfortableThumb).gesture).toBe(GESTURES.OPEN_PALM);
    expect(classifySingleHand(foreshortened, { isPaused: true }).gesture).toBe(GESTURES.OPEN_PALM);
  });

  it('classifies TWO_FINGER_DRAG distinctly from POINTING, OPEN_PALM, and PINCH', () => {
    const twoFinger = makeHand({
      indexExt: true,
      middleExt: true,
      ringExt: false,
      pinkyExt: false,
      thumbExt: false,
    });

    expect(classifySingleHand(twoFinger).gesture).toBe(GESTURES.TWO_FINGER_DRAG);
  });

  it('classifies THUMBS_UP distinctly from CLOSED_FIST for both hands', () => {
    const thumbsUpRight = makeHand({
      indexExt: false,
      middleExt: false,
      ringExt: false,
      pinkyExt: false,
      thumbsUp: true,
    });
    const thumbsUpLeft = makeHand({
      mirrorX: true,
      indexExt: false,
      middleExt: false,
      ringExt: false,
      pinkyExt: false,
      thumbsUp: true,
    });

    expect(classifySingleHand(thumbsUpRight).gesture).toBe(GESTURES.THUMBS_UP);
    expect(classifySingleHand(thumbsUpLeft).gesture).toBe(GESTURES.THUMBS_UP);
  });

  it('is scale-invariant across close and distant hand sizes', () => {
    const nearHand = makeHand({ scale: 0.28, pinch: true });
    const farHand = makeHand({ scale: 0.08, pinch: true });

    expect(classifySingleHand(nearHand).gesture).toBe(GESTURES.PINCH);
    expect(classifySingleHand(farHand).gesture).toBe(GESTURES.PINCH);
  });
});

describe('Temporal GestureRecognizer State Machine & Conflict Guards', () => {
  it('emits discrete SELECT exactly once per PINCH hold with cooldown', () => {
    const recognizer = new GestureRecognizer();
    const pinch = makeHand({ pointerPinch: true });
    const point = makeHand({ indexExt: true, middleExt: false, ringExt: false, pinkyExt: false, thumbExt: false });

    // Initial pinch frame -> not yet confirmed
    const f1 = recognizer.update([pinch], 1000, { interactionActive: true });
    expect(f1.discreteEvent).toBeNull();

    // After >= 65ms -> emits SELECT once
    const f2 = recognizer.update([pinch], 1080, { interactionActive: true });
    expect(f2.discreteEvent).toBe('SELECT');

    // Holding pinch longer MUST NOT spam SELECT
    const f3 = recognizer.update([pinch], 1200, { interactionActive: true });
    expect(f3.discreteEvent).toBeNull();

    // Release and immediately re-pinch within 450ms cooldown -> suppressed
    recognizer.update([point], 1280, { interactionActive: true });
    recognizer.update([pinch], 1340, { interactionActive: true });
    const tooFast = recognizer.update([pinch], 1420, { interactionActive: true });
    expect(tooFast.discreteEvent).toBeNull();

    // Release and re-pinch after cooldown -> fires SELECT cleanly again
    recognizer.update([point], 1500, { interactionActive: true });
    recognizer.update([pinch], 1600, { interactionActive: true });
    const secondClick = recognizer.update([pinch], 1680, { interactionActive: true });
    expect(secondClick.discreteEvent).toBe('SELECT');
  });

  it('uses stationary OPEN_PALM hold to toggle ACTIVATE (when paused) and PAUSE (when active) and tolerates 1-frame flicker', () => {
    const recognizer = new GestureRecognizer();
    const open = makeHand({ relaxedOpenThumb: true });
    const briefNoise = makeHand({ relaxedTransition: true, thumbExt: false });

    // While paused -> hold Open Palm ~450ms to ACTIVATE
    expect(recognizer.update([open], 1000, { interactionActive: false }).discreteEvent).toBeNull();
    const mid = recognizer.update([open], 1240, { interactionActive: false });
    expect(mid.holdProgress).toBeGreaterThan(0.45);
    // Brief 60ms flicker keeps hold progress
    const flicker = recognizer.update([briefNoise], 1300, { interactionActive: false });
    expect(flicker.holdProgress).toBeGreaterThan(0.45);
    const activated = recognizer.update([open], 1520, { interactionActive: false });
    expect(activated.discreteEvent).toBe('ACTIVATE');

    // Reset pose, wait past toggleCooldownMs, then hold stationary Open Palm while active -> PAUSE
    recognizer.update([briefNoise], 2100, { interactionActive: true });
    recognizer.update([open], 2700, { interactionActive: true });
    recognizer.update([open], 2900, { interactionActive: true });
    recognizer.update([open], 3100, { interactionActive: true });
    const paused = recognizer.update([open], 3260, { interactionActive: true });
    expect(paused.discreteEvent).toBe('PAUSE');
  });

  it('supports TWO_HAND_SPREAD zoom with both open palms and pinched hands while blocking single-hand conflict leaks', () => {
    const recognizer = new GestureRecognizer();
    const leftOpen = makeHand({ cx: 0.3, cy: 0.6, mirrorX: true });
    const rightOpen = makeHand({ cx: 0.7, cy: 0.6, mirrorX: false });
    const leftFist = makeHand({ cx: 0.3, cy: 0.6, indexExt: false, middleExt: false, ringExt: false, pinkyExt: false, thumbExt: false, mirrorX: true });

    // Two open hands -> TWO_HAND_SPREAD (and must NOT start Open Palm pause!)
    recognizer.update([leftOpen, rightOpen], 1000, { interactionActive: true });
    const spread = recognizer.update([leftOpen, rightOpen], 1100, { interactionActive: true });
    expect(spread.confirmedGesture).toBe(GESTURES.TWO_HAND_SPREAD);
    expect(spread.twoHandDistance).toBeGreaterThan(0.3);
    expect(spread.discreteEvent).toBeNull();

    // Mixed bimanual exit (one fist + one open) -> bimanual guard suppresses rotation leak
    const mixedExit = recognizer.update([leftFist, rightOpen], 1180, { interactionActive: true });
    expect(mixedExit.confirmedGesture).not.toBe(GESTURES.CLOSED_FIST);

    // Dropping right hand right after 2-hand spread (within 420ms guard) -> suppresses accidental fist/pause
    const postGuard = recognizer.update([leftFist], 1300, { interactionActive: true });
    expect(postGuard.confirmedGesture).not.toBe(GESTURES.CLOSED_FIST);
  });

  it('detects deliberate fast horizontal swipe without pausing and ignores slow hand drift', () => {
    const recognizer = new GestureRecognizer();

    // Fast horizontal sweep (mirrored: right movement decreases x)
    recognizer.update([makeHand({ cx: 0.76 })], 1000, { interactionActive: true, mirrored: true });
    recognizer.update([makeHand({ cx: 0.62 })], 1070, { interactionActive: true, mirrored: true });
    const swipe = recognizer.update([makeHand({ cx: 0.44 })], 1150, {
      interactionActive: true,
      mirrored: true,
    });
    expect(swipe.discreteEvent).toBe(GESTURES.SWIPE_RIGHT);

    // Return movement within cooldown is suppressed
    recognizer.update([makeHand({ cx: 0.46 })], 1300, { interactionActive: true, mirrored: true });
    recognizer.update([makeHand({ cx: 0.62 })], 1380, { interactionActive: true, mirrored: true });
    const blockedReturn = recognizer.update([makeHand({ cx: 0.78 })], 1460, {
      interactionActive: true,
      mirrored: true,
    });
    expect(blockedReturn.discreteEvent).toBeNull();
  });

  it('emits CONFIRM after sustained THUMBS_UP hold (~420ms)', () => {
    const recognizer = new GestureRecognizer();
    const thumbs = makeHand({
      indexExt: false,
      middleExt: false,
      ringExt: false,
      pinkyExt: false,
      thumbsUp: true,
    });

    expect(recognizer.update([thumbs], 1000, { interactionActive: true }).discreteEvent).toBeNull();
    expect(recognizer.update([thumbs], 1220, { interactionActive: true }).discreteEvent).toBeNull();
    expect(recognizer.update([thumbs], 1460, { interactionActive: true }).discreteEvent).toBe('CONFIRM');
  });

  it('blocks accidental PINCH clicks immediately after releasing CLOSED_FIST rotation (post-fist guard)', () => {
    const recognizer = new GestureRecognizer();
    const fist = makeHand({
      indexExt: false,
      middleExt: false,
      ringExt: false,
      pinkyExt: false,
      thumbExt: false,
    });
    const pinch = makeHand({ pointerPinch: true });

    // Confirm active fist grab/rotate
    recognizer.update([fist], 1000, { interactionActive: true });
    const activeFist = recognizer.update([fist], 1090, { interactionActive: true });
    expect(activeFist.confirmedGesture).toBe(GESTURES.CLOSED_FIST);

    // Immediately opening fist briefly passes near pinch -> MUST be suppressed within 300ms
    recognizer.update([pinch], 1160, { interactionActive: true });
    const accidental = recognizer.update([pinch], 1240, { interactionActive: true });
    expect(accidental.discreteEvent).toBeNull();

    // After 300ms guard expires, deliberate pinch fires SELECT cleanly
    recognizer.update([pinch], 1450, { interactionActive: true });
    const intentional = recognizer.update([pinch], 1530, { interactionActive: true });
    expect(intentional.discreteEvent).toBe('SELECT');
  });

  it('prevents duplicate SELECT clicks across brief 1-frame release flicker at pinch threshold', () => {
    const recognizer = new GestureRecognizer();
    const pinch = makeHand({ pointerPinch: true });
    const flicker = makeHand({ relaxedTransition: true, thumbExt: false });

    recognizer.update([pinch], 1000, { interactionActive: true });
    const first = recognizer.update([pinch], 1080, { interactionActive: true });
    expect(first.discreteEvent).toBe('SELECT');

    // Brief 50ms NONE noise while still pinching (> 450ms later) must NOT trigger a second click!
    recognizer.update([pinch], 1500, { interactionActive: true });
    recognizer.update([flicker], 1540, { interactionActive: true });
    recognizer.update([pinch], 1590, { interactionActive: true });
    const noDup = recognizer.update([pinch], 1670, { interactionActive: true });
    expect(noDup.discreteEvent).toBeNull();
  });

  it('handles tracking loss gracefully after grace window and recovers cleanly', () => {
    const recognizer = new GestureRecognizer();
    const fist = makeHand({ indexExt: false, middleExt: false, ringExt: false, pinkyExt: false, thumbExt: false });

    recognizer.update([fist], 1000, { interactionActive: true });
    const active = recognizer.update([fist], 1100, { interactionActive: true });
    expect(active.confirmedGesture).toBe(GESTURES.CLOSED_FIST);
    expect(active.trackingLost).toBe(false);

    const briefDrop = recognizer.update([], 1200, { interactionActive: true });
    expect(briefDrop.trackingLost).toBe(false);

    const lost = recognizer.update([], 1500, { interactionActive: true });
    expect(lost.trackingLost).toBe(true);
    expect(lost.confirmedGesture).toBe(GESTURES.NONE);

    const recovered = recognizer.update([fist], 1700, { interactionActive: true });
    expect(recovered.trackingLost).toBe(false);
    expect(recovered.handCount).toBe(1);
  });
});
