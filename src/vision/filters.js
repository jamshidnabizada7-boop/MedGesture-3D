/**
 * filters.js
 *
 * Velocity-adaptive 1€ (One-Euro) Low-Pass Filter (Casiez et al., CHI 2012).
 *
 * Why 1€ Filter for touchless virtual cursors:
 * - When the user's fingertip holds steady over a small anatomical structure or UI button,
 *   the cutoff frequency drops to `minCutoff` (strong jitter suppression).
 * - When the user sweeps swiftly across the screen (e.g., Library -> Toolbar),
 *   the cutoff scales linearly with velocity (`beta * |dx/dt|`) for near-zero latency.
 */

function smoothingFactor(dtSec, cutoffHz) {
  const r = 2 * Math.PI * cutoffHz * dtSec;
  return r / (r + 1);
}

export class OneEuroFilter {
  constructor({ minCutoff = 1.35, beta = 0.0065, dCutoff = 1.0 } = {}) {
    this.minCutoff = minCutoff;
    this.beta = beta;
    this.dCutoff = dCutoff;
    this.reset();
  }

  reset() {
    this.xPrev = null;
    this.dxPrev = 0;
    this.tPrevMs = null;
  }

  filter(value, timestampMs) {
    if (this.xPrev === null || this.tPrevMs === null) {
      this.xPrev = value;
      this.dxPrev = 0;
      this.tPrevMs = timestampMs;
      return value;
    }

    const dtSec = Math.max(0.008, Math.min(0.2, (timestampMs - this.tPrevMs) / 1000));
    this.tPrevMs = timestampMs;

    const dx = (value - this.xPrev) / dtSec;
    const alphaD = smoothingFactor(dtSec, this.dCutoff);
    const edx = alphaD * dx + (1 - alphaD) * this.dxPrev;
    this.dxPrev = edx;

    const cutoff = this.minCutoff + this.beta * Math.abs(edx);
    const alpha = smoothingFactor(dtSec, cutoff);
    const filtered = alpha * value + (1 - alpha) * this.xPrev;
    this.xPrev = filtered;
    return filtered;
  }
}

export class OneEuroFilter2D {
  constructor(options = {}) {
    this.fx = new OneEuroFilter(options);
    this.fy = new OneEuroFilter(options);
  }

  reset() {
    this.fx.reset();
    this.fy.reset();
  }

  filter(x, y, timestampMs) {
    return {
      x: this.fx.filter(x, timestampMs),
      y: this.fy.filter(y, timestampMs),
    };
  }
}
