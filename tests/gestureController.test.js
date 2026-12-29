import { describe, it, expect, vi } from 'vitest';
import { GestureRecognizer } from '../src/vision/gestureRecognizer.js';
import { HandCalibration } from '../src/vision/calibration.js';
import { OneEuroFilter2D } from '../src/vision/filters.js';
import { GestureController } from '../src/interaction/gestureController.js';
import { makeHand } from './helpers.js';

describe('GestureController Integration, Virtual Cursor, Pre-Pinch Freeze & Conflict Guards', () => {
  function setupController(initialMode = '3d', initialInput = 'hybrid') {
    let mode = initialMode;
    let input = initialInput;
    const actions = {
      rotate3D: vi.fn(),
      pan3D: vi.fn(),
      pan2D: vi.fn(),
      zoomByFactor: vi.fn(),
      adjust2DWindow: vi.fn(),
      updateVirtualCursor: vi.fn(),
      selectAtVirtualCursor: vi.fn(() => ({ scrubbingSlider: false })),
      scrubVirtualSlider: vi.fn(),
      endVirtualSliderScrub: vi.fn(),
      scrollAtPoint: vi.fn(() => false),
      confirmSelection: vi.fn(),
      resetView: vi.fn(),
      nextItem: vi.fn(),
      prevItem: vi.fn(),
      onToast: vi.fn(),
      onCalibrationProgress: vi.fn(),
    };

    const recognizer = new GestureRecognizer();
    const calibration = new HandCalibration();
    const controller = new GestureController({
      recognizer,
      calibration,
      getWorkspaceMode: () => mode,
      getInputMode: () => input,
      getViewportRect: () => ({ left: 0, top: 0, width: 1000, height: 800 }),
      actions,
      onStateChange: vi.fn(),
    });

    return {
      controller,
      calibration,
      actions,
      setMode: (m) => {
        mode = m;
        controller.onWorkspaceModeChanged();
      },
      setInput: (i) => {
        input = i;
      },
    };
  }

  it('blocks manipulation while paused and enables Closed-Fist grab & rotate after Open Palm resume', () => {
    const { controller, actions } = setupController('3d', 'hybrid');
    const fist = (cx, cy = 0.6) =>
      makeHand({
        cx,
        cy,
        indexExt: false,
        middleExt: false,
        ringExt: false,
        pinkyExt: false,
        thumbExt: false,
      });

    // While paused, fist movement must NOT rotate the 3D model
    controller.processFrame({ landmarks: [fist(0.4)], timestampMs: 100 });
    controller.processFrame({ landmarks: [fist(0.55)], timestampMs: 250 });
    expect(actions.rotate3D).not.toHaveBeenCalled();

    // Hold Open Palm steadily (~450ms) to activate
    controller.processFrame({ landmarks: [makeHand({ cx: 0.5, relaxedOpenThumb: true })], timestampMs: 500 });
    controller.processFrame({ landmarks: [makeHand({ cx: 0.5, relaxedOpenThumb: true })], timestampMs: 740 });
    controller.processFrame({ landmarks: [makeHand({ cx: 0.5, relaxedOpenThumb: true })], timestampMs: 990 });
    expect(controller.interactionActive).toBe(true);

    // Closed fist grab & move smoothly rotates after warmup anchor frame
    controller.processFrame({ landmarks: [fist(0.5, 0.6)], timestampMs: 1100 });
    controller.processFrame({ landmarks: [fist(0.5, 0.6)], timestampMs: 1190 });
    controller.processFrame({ landmarks: [fist(0.38, 0.54)], timestampMs: 1270 });
    expect(actions.rotate3D).toHaveBeenCalled();
  });

  it('drives smoothed virtual cursor with Index Finger and freezes pre-pinch target on PINCH select', () => {
    const { controller, actions } = setupController('3d', 'hybrid');
    controller.setInteractionActive(true, false);

    const pointAt = (cx, cy) =>
      makeHand({
        cx,
        cy,
        indexExt: true,
        middleExt: false,
        ringExt: false,
        pinkyExt: false,
        thumbExt: false,
      });

    // Aim steady index finger virtual cursor
    controller.processFrame({ landmarks: [pointAt(0.5, 0.65)], timestampMs: 1000 });
    controller.processFrame({ landmarks: [pointAt(0.5, 0.65)], timestampMs: 1050 });
    controller.processFrame({ landmarks: [pointAt(0.5, 0.65)], timestampMs: 1120 });
    controller.processFrame({ landmarks: [pointAt(0.5, 0.65)], timestampMs: 1200 });

    const aimCall = actions.updateVirtualCursor.mock.calls.at(-1);
    expect(aimCall[2]).toBe(true); // visible
    const aimedX = aimCall[0];
    const aimedY = aimCall[1];

    // Transition to Pinch (even if hand dips 8% downward while forming pinch!)
    const dippedPinch = makeHand({ cx: 0.5, cy: 0.73, pointerPinch: true });
    controller.processFrame({ landmarks: [dippedPinch], timestampMs: 1240 });
    controller.processFrame({ landmarks: [dippedPinch], timestampMs: 1320 });

    expect(actions.selectAtVirtualCursor).toHaveBeenCalledTimes(1);
    const [clickX, clickY] = actions.selectAtVirtualCursor.mock.calls[0];
    // Pre-pinch cursor freeze keeps click locked right at the aimed position!
    expect(Math.abs(clickX - aimedX)).toBeLessThan(3);
    expect(Math.abs(clickY - aimedY)).toBeLessThan(3);
    expect(actions.rotate3D).not.toHaveBeenCalled();
  });

  it('handles Two-Hand Spread zoom smoothly with ZERO unintended rotation or clicks', () => {
    const { controller, actions } = setupController('3d', 'hybrid');
    controller.setInteractionActive(true, false);

    const leftNear = makeHand({ cx: 0.38, cy: 0.6, mirrorX: true });
    const rightNear = makeHand({ cx: 0.62, cy: 0.6, mirrorX: false });
    const leftWide = makeHand({ cx: 0.22, cy: 0.6, mirrorX: true });
    const rightWide = makeHand({ cx: 0.78, cy: 0.6, mirrorX: false });
    const leftFist = makeHand({ cx: 0.22, cy: 0.6, indexExt: false, middleExt: false, ringExt: false, pinkyExt: false, thumbExt: false, mirrorX: true });

    // Spread two open hands apart -> zoom in
    controller.processFrame({ landmarks: [leftNear, rightNear], timestampMs: 1000 });
    controller.processFrame({ landmarks: [leftNear, rightNear], timestampMs: 1090 });
    controller.processFrame({ landmarks: [leftWide, rightWide], timestampMs: 1180 });

    // Staggered exit into single hand fist right away -> post-spread guard blocks rotation leak
    controller.processFrame({ landmarks: [leftFist, rightWide], timestampMs: 1250 });
    controller.processFrame({ landmarks: [leftFist], timestampMs: 1340 });

    expect(actions.zoomByFactor).toHaveBeenCalled();
    expect(actions.zoomByFactor.mock.calls[0][0]).toBeGreaterThan(0);
    expect(actions.rotate3D).not.toHaveBeenCalled();
    expect(actions.selectAtVirtualCursor).not.toHaveBeenCalled();
  });

  it('dispatches confirmSelection on sustained Thumbs Up and hides cursor cleanly on tracking loss', () => {
    const { controller, actions } = setupController('3d', 'hybrid');
    controller.setInteractionActive(true, false);

    const point = makeHand({ cx: 0.5, cy: 0.6, indexExt: true, middleExt: false, ringExt: false, pinkyExt: false, thumbExt: false });
    controller.processFrame({ landmarks: [point], timestampMs: 1000 });
    controller.processFrame({ landmarks: [point], timestampMs: 1060 });
    expect(controller.cursorVisible).toBe(true);

    // Tracking loss > 250ms hides virtual cursor cleanly
    controller.processFrame({ landmarks: [], timestampMs: 1450 });
    expect(controller.cursorVisible).toBe(false);

    // Thumbs up confirms selection
    const thumbs = makeHand({ indexExt: false, middleExt: false, ringExt: false, pinkyExt: false, thumbsUp: true });
    controller.processFrame({ landmarks: [thumbs], timestampMs: 1700 });
    controller.processFrame({ landmarks: [thumbs], timestampMs: 1930 });
    controller.processFrame({ landmarks: [thumbs], timestampMs: 2160 });
    expect(actions.confirmSelection).toHaveBeenCalledTimes(1);
  });

  it('prevents sudden rotation jump after tracking loss and hand re-entry at a distant position', () => {
    const { controller, actions } = setupController('3d', 'hybrid');
    controller.setInteractionActive(true, false);

    const fist = (cx) =>
      makeHand({ cx, indexExt: false, middleExt: false, ringExt: false, pinkyExt: false, thumbExt: false });

    controller.processFrame({ landmarks: [fist(0.3)], timestampMs: 1000 });
    controller.processFrame({ landmarks: [fist(0.3)], timestampMs: 1090 });

    // Tracking lost
    controller.processFrame({ landmarks: [], timestampMs: 1600 });

    // Re-enter far across frame -> warmup anchor frame prevents jump
    actions.rotate3D.mockClear();
    controller.processFrame({ landmarks: [fist(0.8)], timestampMs: 1700 });
    controller.processFrame({ landmarks: [fist(0.8)], timestampMs: 1790 });
    expect(actions.rotate3D).not.toHaveBeenCalled();
  });

  it('completes calibration sampling and updates profile baseline palm size', () => {
    const cal = new HandCalibration();
    cal.resetProfile();
    cal.startSampling();

    const outOfZone = cal.addSample(makeHand({ cx: 0.04, cy: 0.5, scale: 0.15 }));
    expect(outOfZone.outOfZone).toBe(true);
    expect(outOfZone.completed).toBe(false);

    let last;
    for (let i = 0; i < 24; i++) {
      last = cal.addSample(makeHand({ cx: 0.5, cy: 0.6, scale: 0.18 }));
    }
    expect(last.completed).toBe(true);
    expect(last.profile.calibrated).toBe(true);
    expect(last.profile.baselinePalmSize).toBeCloseTo(0.18, 2);
  });

  it('supports continuous Pinch-and-Drag slider scrubbing without triggering 3D rotation', () => {
    const { controller, actions } = setupController('3d', 'hybrid');
    controller.setInteractionActive(true, false);
    actions.selectAtVirtualCursor.mockReturnValueOnce({ scrubbingSlider: true });

    const pinchAt = (cx) => makeHand({ cx, cy: 0.65, pointerPinch: true });

    // Engage pinch on slider -> enters scrubbingSlider mode
    controller.processFrame({ landmarks: [pinchAt(0.5)], timestampMs: 1000 });
    controller.processFrame({ landmarks: [pinchAt(0.5)], timestampMs: 1080 });
    expect(controller.isScrubbingSlider).toBe(true);

    // Move pinched hand horizontally -> scrubs slider continuously, zero rotation!
    controller.processFrame({ landmarks: [pinchAt(0.42)], timestampMs: 1140 });
    controller.processFrame({ landmarks: [pinchAt(0.35)], timestampMs: 1200 });
    expect(actions.scrubVirtualSlider).toHaveBeenCalled();
    expect(actions.rotate3D).not.toHaveBeenCalled();

    // Release pinch -> cleanly ends slider scrub
    const open = makeHand({ cx: 0.35, cy: 0.65 });
    controller.processFrame({ landmarks: [open], timestampMs: 1320 });
    expect(controller.isScrubbingSlider).toBe(false);
    expect(actions.endVirtualSliderScrub).toHaveBeenCalled();
  });

  it('routes TWO_FINGER_DRAG to scroll hovered scrollable UI panels without panning 3D canvas', () => {
    const { controller, actions } = setupController('3d', 'hybrid');
    controller.setInteractionActive(true, false);
    actions.scrollAtPoint.mockReturnValue(true);

    const twoFinger = (cy) =>
      makeHand({
        cx: 0.82,
        cy,
        indexExt: true,
        middleExt: true,
        ringExt: false,
        pinkyExt: false,
        thumbExt: false,
      });

    controller.processFrame({ landmarks: [twoFinger(0.5)], timestampMs: 1000 });
    controller.processFrame({ landmarks: [twoFinger(0.5)], timestampMs: 1090 });
    controller.processFrame({ landmarks: [twoFinger(0.62)], timestampMs: 1170 });

    expect(actions.scrollAtPoint).toHaveBeenCalled();
    expect(actions.pan3D).not.toHaveBeenCalled();
  });

  it('attenuates resting cursor jitter while tracking brisk sweeps via OneEuroFilter2D', () => {
    const filter = new OneEuroFilter2D({ minCutoff: 1.35, beta: 0.0065 });
    let t = 0;
    filter.filter(500, 400, t);

    // Feed alternating +/- 6px high-frequency jitter around (500, 400)
    const outputs = [];
    for (let i = 1; i <= 10; i++) {
      t += 30;
      const jitter = i % 2 === 0 ? 6 : -6;
      outputs.push(filter.filter(500 + jitter, 400 - jitter, t));
    }
    const maxResidual = Math.max(...outputs.map((p) => Math.abs(p.x - 500)));
    expect(maxResidual).toBeLessThan(2.5);

    // Feed brisk sweep to x=900 -> converges rapidly
    let swept;
    for (let i = 1; i <= 8; i++) {
      t += 30;
      swept = filter.filter(900, 400, t);
    }
    expect(swept.x).toBeGreaterThan(840);
  });
});
