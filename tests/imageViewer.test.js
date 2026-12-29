import { describe, it, expect } from 'vitest';
import { ImageViewState, IMAGE_LIMITS } from '../src/workspace/imageViewer.js';

describe('2D Medical ImageViewState', () => {
  it('initializes to neutral clinical defaults', () => {
    const state = new ImageViewState();
    expect(state.getReadout()).toEqual({
      zoomPercent: 100,
      brightness: 100,
      contrast: 100,
      panX: 0,
      panY: 0,
    });
  });

  it('clamps magnification zoom within safe limits', () => {
    const state = new ImageViewState();
    for (let i = 0; i < 40; i++) state.zoomByFactor(0.2);
    expect(state.zoom).toBeLessThanOrEqual(IMAGE_LIMITS.maxZoom);

    for (let i = 0; i < 40; i++) state.zoomByFactor(-0.2);
    expect(state.zoom).toBeGreaterThanOrEqual(IMAGE_LIMITS.minZoom);
  });

  it('clamps brightness, contrast, and pan, and resets cleanly', () => {
    const state = new ImageViewState();
    state.adjustBrightness(500);
    state.adjustContrast(-500);
    state.panBy(5000, -5000);

    expect(state.brightness).toBe(IMAGE_LIMITS.maxBrightness);
    expect(state.contrast).toBe(IMAGE_LIMITS.minContrast);
    expect(state.panX).toBeLessThanOrEqual(IMAGE_LIMITS.maxPanPixels);
    expect(state.panY).toBeGreaterThanOrEqual(-IMAGE_LIMITS.maxPanPixels);

    state.reset();
    expect(state.brightness).toBe(100);
    expect(state.contrast).toBe(100);
    expect(state.zoom).toBe(1.0);
    expect(state.panX).toBe(0);
    expect(state.panY).toBe(0);
  });
});
