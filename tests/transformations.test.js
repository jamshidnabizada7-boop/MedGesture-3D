import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import {
  TransformState,
  TRANSFORM_LIMITS,
  composeModelMatrix,
  normalizeObjectToCanonicalBounds,
} from '../src/workspace/transformations.js';

describe('3D Transformation Matrices & TransformState', () => {
  it('composes an accurate 4x4 Model Matrix M = T * R * S', () => {
    const matrix = composeModelMatrix({
      panX: 1.25,
      panY: -0.75,
      panZ: 0.5,
      rotX: 0,
      rotY: 0,
      rotZ: 0,
      scale: 2.0,
    });

    const e = matrix.elements; // Column-major 4x4 layout in Three.js
    // Diagonal scale elements
    expect(e[0]).toBeCloseTo(2.0, 5);
    expect(e[5]).toBeCloseTo(2.0, 5);
    expect(e[10]).toBeCloseTo(2.0, 5);
    // Translation column (indices 12, 13, 14)
    expect(e[12]).toBeCloseTo(1.25, 5);
    expect(e[13]).toBeCloseTo(-0.75, 5);
    expect(e[14]).toBeCloseTo(0.5, 5);
  });

  it('enforces zoom limits and prevents per-frame jump spikes', () => {
    const state = new TransformState(1.0);

    // Excessive single-frame zoom in must be clamped
    state.zoomByFactor(10.0);
    expect(state.target.scale).toBeCloseTo(1 + TRANSFORM_LIMITS.maxFrameDeltaScaleFactor, 5);

    // Repeated zooming in never exceeds maxScale
    for (let i = 0; i < 40; i++) state.zoomByFactor(0.2);
    expect(state.target.scale).toBeLessThanOrEqual(TRANSFORM_LIMITS.maxScale);

    // Repeated zooming out never drops below minScale
    for (let i = 0; i < 40; i++) state.zoomByFactor(-0.2);
    expect(state.target.scale).toBeGreaterThanOrEqual(TRANSFORM_LIMITS.minScale);
  });

  it('clamps pan and pitch within safe ergonomic viewport bounds', () => {
    const state = new TransformState(1.0);
    for (let i = 0; i < 40; i++) {
      state.panBy(0.3, -0.3);
      state.rotateBy(0.1, 0.3);
    }

    expect(state.target.panX).toBeLessThanOrEqual(TRANSFORM_LIMITS.maxPanX);
    expect(state.target.panY).toBeGreaterThanOrEqual(-TRANSFORM_LIMITS.maxPanY);
    expect(state.target.rotX).toBeLessThanOrEqual(TRANSFORM_LIMITS.maxPitch);
  });

  it('supports all 6 canonical anatomical view presets and smooth damping convergence', () => {
    const state = new TransformState(1.0);
    const views = ['front', 'rear', 'left', 'right', 'top', 'bottom'];

    for (const view of views) {
      expect(state.setPresetView(view)).toBe(true);
    }
    expect(state.setPresetView('nonexistent')).toBe(false);

    state.setPresetView('left');
    for (let i = 0; i < 90; i++) {
      state.step(1 / 60);
    }
    expect(state.current.rotY).toBeCloseTo(-Math.PI / 2, 2);

    state.reset(true);
    expect(state.current.rotX).toBe(0);
    expect(state.current.rotY).toBe(0);
    expect(state.current.scale).toBe(1.0);
  });

  it('normalizes an arbitrarily sized & offset nested mesh into canonical bounds centered at origin', () => {
    // Nested group simulating glTF CT hierarchy with non-zero local child offset & millimeter scale
    const root = new THREE.Group();
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.2, 0.05));
    mesh.position.set(0.3, 0.85, -0.4);
    root.add(mesh);

    const { wrapper, fitScale } = normalizeObjectToCanonicalBounds(root, 2.0);
    expect(fitScale).toBeCloseTo(10.0, 3);

    wrapper.updateMatrixWorld(true);
    const normalizedBox = new THREE.Box3().setFromObject(wrapper);
    const size = new THREE.Vector3();
    const center = new THREE.Vector3();
    normalizedBox.getSize(size);
    normalizedBox.getCenter(center);

    expect(Math.max(size.x, size.y, size.z)).toBeCloseTo(2.0, 3);
    expect(center.length()).toBeLessThan(0.001);
  });
});
