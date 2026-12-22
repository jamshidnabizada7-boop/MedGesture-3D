/**
 * transformations.js
 *
 * Explicit 3D Computer Graphics transformation utilities for MedGesture 3D.
 *
 * Demonstrates core Computer Graphics concepts:
 * - Right-handed 3D Cartesian coordinate system (+X right, +Y up, +Z toward viewer)
 * - 4x4 Homogeneous Transformation Matrices: Translation (T), Rotation (R), Scale (S)
 * - Composite Model Matrix: M = T * R * S
 * - Viewport-safe pan & zoom bounds so specimens never disappear off-screen or clip near plane
 * - Frame-rate-independent damped interpolation & smooth model entrance animation
 * - Canonical anatomical view presets (Front, Rear, Left, Right, Top, Bottom)
 */

import * as THREE from 'three';

export const TRANSFORM_LIMITS = {
  minScale: 0.42,
  maxScale: 3.1,
  maxPanX: 1.75,
  maxPanY: 1.35,
  maxPitch: Math.PI * 0.85,
  maxFrameDeltaRotation: 0.32,
  maxFrameDeltaPan: 0.30,
  maxFrameDeltaScaleFactor: 0.22,
};

/**
 * Standard anatomical viewing orientations in radians around X (pitch) and Y (yaw).
 */
export const ANATOMICAL_VIEWS = {
  front: { label: 'Anterior (Front)', rotX: 0, rotY: 0, rotZ: 0 },
  rear: { label: 'Posterior (Rear)', rotX: 0, rotY: Math.PI, rotZ: 0 },
  left: { label: 'Left Lateral', rotX: 0, rotY: -Math.PI / 2, rotZ: 0 },
  right: { label: 'Right Lateral', rotX: 0, rotY: Math.PI / 2, rotZ: 0 },
  top: { label: 'Superior (Top)', rotX: Math.PI / 2, rotY: 0, rotZ: 0 },
  bottom: { label: 'Inferior (Bottom)', rotX: -Math.PI / 2, rotY: 0, rotZ: 0 },
};

export function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

/**
 * Builds an explicit 4x4 homogeneous Model Matrix M = T * R * S.
 */
export function composeModelMatrix(state) {
  const translationMatrix = new THREE.Matrix4().makeTranslation(
    state.panX,
    state.panY,
    state.panZ ?? 0
  );

  const euler = new THREE.Euler(state.rotX, state.rotY, state.rotZ ?? 0, 'YXZ');
  const rotationMatrix = new THREE.Matrix4().makeRotationFromEuler(euler);

  const scaleMatrix = new THREE.Matrix4().makeScale(
    state.scale,
    state.scale,
    state.scale
  );

  // M = T * R * S (scale in local space, rotate about anatomical center, translate in world)
  return new THREE.Matrix4()
    .multiply(translationMatrix)
    .multiply(rotationMatrix)
    .multiply(scaleMatrix);
}

/**
 * Manages target and smoothly interpolated (damped) 3D transform state for the active model.
 */
export class TransformState {
  constructor(initialScale = 1.0) {
    this.baseScale = initialScale;
    this.target = this._createDefaultState(initialScale);
    this.current = this._createDefaultState(initialScale);
    this.smoothingFactor = 0.16;
    this.lastMatrix = composeModelMatrix(this.current);
  }

  _createDefaultState(scale = 1.0) {
    return {
      rotX: 0,
      rotY: 0,
      rotZ: 0,
      panX: 0,
      panY: 0,
      panZ: 0,
      scale,
    };
  }

  /**
   * Computes viewport-safe pan limits that adapt smoothly with zoom so the specimen
   * always remains reachable inside the camera frustum.
   */
  _getEffectivePanBounds() {
    const scaleBias = clamp(this.target.scale, 0.7, 2.2);
    return {
      x: Math.min(TRANSFORM_LIMITS.maxPanX, 1.05 * scaleBias),
      y: Math.min(TRANSFORM_LIMITS.maxPanY, 0.85 * scaleBias),
    };
  }

  rotateBy(deltaYawY, deltaPitchX) {
    const safeYaw = clamp(
      deltaYawY,
      -TRANSFORM_LIMITS.maxFrameDeltaRotation,
      TRANSFORM_LIMITS.maxFrameDeltaRotation
    );
    const safePitch = clamp(
      deltaPitchX,
      -TRANSFORM_LIMITS.maxFrameDeltaRotation,
      TRANSFORM_LIMITS.maxFrameDeltaRotation
    );

    this.target.rotY += safeYaw;
    this.target.rotX = clamp(
      this.target.rotX + safePitch,
      -TRANSFORM_LIMITS.maxPitch,
      TRANSFORM_LIMITS.maxPitch
    );
  }

  panBy(deltaX, deltaY) {
    const safeX = clamp(
      deltaX,
      -TRANSFORM_LIMITS.maxFrameDeltaPan,
      TRANSFORM_LIMITS.maxFrameDeltaPan
    );
    const safeY = clamp(
      deltaY,
      -TRANSFORM_LIMITS.maxFrameDeltaPan,
      TRANSFORM_LIMITS.maxFrameDeltaPan
    );

    const bounds = this._getEffectivePanBounds();
    this.target.panX = clamp(this.target.panX + safeX, -bounds.x, bounds.x);
    this.target.panY = clamp(this.target.panY + safeY, -bounds.y, bounds.y);
  }

  zoomByFactor(factorDelta) {
    const safeDelta = clamp(
      factorDelta,
      -TRANSFORM_LIMITS.maxFrameDeltaScaleFactor,
      TRANSFORM_LIMITS.maxFrameDeltaScaleFactor
    );
    const nextScale = this.target.scale * (1 + safeDelta);
    this.target.scale = clamp(
      nextScale,
      TRANSFORM_LIMITS.minScale,
      TRANSFORM_LIMITS.maxScale
    );

    // Re-clamp pan when zooming out so the model gently glides back into safe viewport bounds
    const bounds = this._getEffectivePanBounds();
    this.target.panX = clamp(this.target.panX, -bounds.x, bounds.x);
    this.target.panY = clamp(this.target.panY, -bounds.y, bounds.y);
  }

  setScale(scale) {
    this.target.scale = clamp(
      scale,
      TRANSFORM_LIMITS.minScale,
      TRANSFORM_LIMITS.maxScale
    );
    const bounds = this._getEffectivePanBounds();
    this.target.panX = clamp(this.target.panX, -bounds.x, bounds.x);
    this.target.panY = clamp(this.target.panY, -bounds.y, bounds.y);
  }

  setPresetView(viewName) {
    const preset = ANATOMICAL_VIEWS[viewName];
    if (!preset) return false;
    this.target.rotX = preset.rotX;
    this.target.rotY = preset.rotY;
    this.target.rotZ = preset.rotZ;
    this.target.panX = 0;
    this.target.panY = 0;
    return true;
  }

  /**
   * Plays a subtle scale-in entrance transition when swapping anatomical models.
   */
  triggerEntranceTransition() {
    this.target = this._createDefaultState(this.baseScale);
    this.current = {
      ...this._createDefaultState(this.baseScale * 0.9),
      rotY: -0.14,
    };
  }

  reset(immediate = false) {
    this.target = this._createDefaultState(this.baseScale);
    if (immediate) {
      this.current = this._createDefaultState(this.baseScale);
    }
  }

  step(deltaSeconds = 1 / 60) {
    const dt = clamp(deltaSeconds, 0.001, 0.1);
    const alpha = 1 - Math.pow(1 - this.smoothingFactor, dt * 60);

    this.current.rotX += (this.target.rotX - this.current.rotX) * alpha;
    this.current.rotY += (this.target.rotY - this.current.rotY) * alpha;
    this.current.rotZ += (this.target.rotZ - this.current.rotZ) * alpha;
    this.current.panX += (this.target.panX - this.current.panX) * alpha;
    this.current.panY += (this.target.panY - this.current.panY) * alpha;
    this.current.panZ += (this.target.panZ - this.current.panZ) * alpha;
    this.current.scale += (this.target.scale - this.current.scale) * alpha;

    this.lastMatrix = composeModelMatrix(this.current);
    return this.lastMatrix;
  }

  getReadout() {
    const radToDeg = (r) => Math.round(((r * 180) / Math.PI) % 360);
    return {
      rotXDeg: radToDeg(this.current.rotX),
      rotYDeg: radToDeg(this.current.rotY),
      zoomPercent: Math.round((this.current.scale / this.baseScale) * 100),
      panX: Number(this.current.panX.toFixed(2)),
      panY: Number(this.current.panY.toFixed(2)),
      matrixElements: Array.from(this.lastMatrix.elements),
    };
  }
}

/**
 * Normalizes any loaded Three.js Object3D so its largest bounding-box dimension
 * equals `targetSize` units and its post-scale geometric center sits at (0, 0, 0).
 */
export function normalizeObjectToCanonicalBounds(object3D, targetSize = 2.2) {
  object3D.updateMatrixWorld(true);
  const initialBox = new THREE.Box3().setFromObject(object3D);
  const size = new THREE.Vector3();
  initialBox.getSize(size);

  const maxDim = Math.max(size.x, size.y, size.z);
  const fitScale = maxDim > 0.0001 ? targetSize / maxDim : 1.0;

  const wrapper = new THREE.Group();
  wrapper.name = 'NormalizedSpecimenWrapper';
  object3D.scale.multiplyScalar(fitScale);
  wrapper.add(object3D);
  wrapper.updateMatrixWorld(true);

  const scaledBox = new THREE.Box3().setFromObject(wrapper);
  const scaledCenter = new THREE.Vector3();
  scaledBox.getCenter(scaledCenter);
  object3D.position.sub(scaledCenter);
  wrapper.updateMatrixWorld(true);

  const finalBox = new THREE.Box3().setFromObject(wrapper);
  const finalSize = new THREE.Vector3();
  finalBox.getSize(finalSize);

  return {
    wrapper,
    originalSize: size,
    finalSize,
    minY: finalBox.min.y,
    fitScale,
  };
}
