/**
 * calibration.js
 *
 * Measures a user's resting neutral palm size and workspace bounds over a short
 * sampling window (~1 second) so gesture thresholds and movement dead zones
 * adapt to the user's hand size and distance from the webcam.
 */

import { computePalmSize, getPalmCenter } from './gestureRecognizer.js';

const STORAGE_KEY = 'medgesture_calibration_v2';

export const DEFAULT_CALIBRATION = {
  calibrated: false,
  baselinePalmSize: 0.14,
  neutralCenterX: 0.5,
  neutralCenterY: 0.5,
  pinchEngageThreshold: 0.38,
  pinchReleaseThreshold: 0.48,
  deadZone: 0.0042,
  timestamp: null,
};

export class HandCalibration {
  constructor() {
    this.profile = this._loadSavedProfile();
    this.isSampling = false;
    this.samples = [];
    this.requiredSamples = 24;
  }

  _loadSavedProfile() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return { ...DEFAULT_CALIBRATION };
      const parsed = JSON.parse(raw);
      if (
        typeof parsed.baselinePalmSize === 'number' &&
        parsed.baselinePalmSize > 0.04 &&
        parsed.baselinePalmSize < 0.6
      ) {
        return { ...DEFAULT_CALIBRATION, ...parsed };
      }
    } catch {
      // Ignore storage errors in restricted contexts or unit tests
    }
    return { ...DEFAULT_CALIBRATION };
  }

  _saveProfile() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.profile));
    } catch {
      // Ignore storage errors
    }
  }

  startSampling() {
    this.isSampling = true;
    this.samples = [];
  }

  cancelSampling() {
    this.isSampling = false;
    this.samples = [];
  }

  /**
   * Feeds a live hand frame into the calibration collector.
   * Returns { progress: 0..1, completed: boolean, outOfZone?: boolean, profile }
   */
  addSample(landmarks) {
    if (!this.isSampling || !landmarks || landmarks.length < 21) {
      return {
        progress: this.samples.length / this.requiredSamples,
        completed: false,
        profile: this.profile,
      };
    }

    const palmSize = computePalmSize(landmarks);
    const center = getPalmCenter(landmarks);

    // Reject frames where hand is clipped near edges or too small
    const insideTrackingZone =
      center.x >= 0.12 &&
      center.x <= 0.88 &&
      center.y >= 0.12 &&
      center.y <= 0.88 &&
      palmSize >= 0.06;

    if (!insideTrackingZone) {
      return {
        progress: this.samples.length / this.requiredSamples,
        completed: false,
        outOfZone: true,
        profile: this.profile,
      };
    }

    this.samples.push({ palmSize, x: center.x, y: center.y });
    const progress = Math.min(1, this.samples.length / this.requiredSamples);

    if (this.samples.length >= this.requiredSamples) {
      this._finalizeCalibration();
      return { progress: 1, completed: true, profile: this.profile };
    }

    return { progress, completed: false, outOfZone: false, profile: this.profile };
  }

  _finalizeCalibration() {
    const count = this.samples.length;
    const avgPalm = this.samples.reduce((sum, s) => sum + s.palmSize, 0) / count;
    const avgX = this.samples.reduce((sum, s) => sum + s.x, 0) / count;
    const avgY = this.samples.reduce((sum, s) => sum + s.y, 0) / count;

    // Scale deadZone smoothly with measured palm size so far/near users get consistent stability
    const scaleFactor = Math.min(1.45, Math.max(0.75, avgPalm / 0.14));

    this.profile = {
      calibrated: true,
      baselinePalmSize: Number(avgPalm.toFixed(4)),
      neutralCenterX: Number(avgX.toFixed(4)),
      neutralCenterY: Number(avgY.toFixed(4)),
      pinchEngageThreshold: 0.38,
      pinchReleaseThreshold: 0.48,
      deadZone: Number((0.004 * scaleFactor).toFixed(5)),
      timestamp: new Date().toISOString(),
    };

    this.isSampling = false;
    this.samples = [];
    this._saveProfile();
  }

  resetProfile() {
    this.profile = { ...DEFAULT_CALIBRATION };
    this.isSampling = false;
    this.samples = [];
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {
      // Ignore storage errors
    }
  }

  getProfile() {
    return { ...this.profile };
  }
}
