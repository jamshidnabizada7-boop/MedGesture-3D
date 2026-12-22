/**
 * imageViewer.js
 *
 * Interactive 2D Medical Image Viewer rendered onto an HTML5 Canvas.
 * Supports smooth zoom, pan, brightness/contrast windowing, reset,
 * and next/previous educational scan switching via mouse, keyboard, or hand gestures.
 */

export const MEDICAL_IMAGES = [
  {
    id: 'chest-xray',
    name: 'Chest Radiograph (PA)',
    system: 'X-Ray',
    subtitle: 'X-Ray · Posteroanterior Thorax (De-identified)',
    modality: 'CR / X-RAY',
    plane: 'PA Erect',
    url: './assets/images/chest_xray_pa.png',
    license: 'CC0 Public Domain (NIH Clinical Center ChestX-ray8 via torchxrayvision)',
  },
  {
    id: 'thoracic-ct',
    name: 'Thoracic CT Slice',
    system: 'CT',
    subtitle: 'CT · Axial Pulmonary Window (De-identified)',
    modality: 'CT',
    plane: 'Axial',
    url: './assets/images/thoracic_ct_axial.jpg',
    license: 'CC BY-NC-SA (IEEE8023 Medical Imaging Collection, Educational Use)',
  },
  {
    id: 'brain-mri-flair',
    name: 'Brain MRI (FLAIR)',
    system: 'MRI',
    subtitle: 'MRI · Axial Ventricular FLAIR (De-identified)',
    modality: 'MRI',
    plane: 'Axial FLAIR',
    url: './assets/images/brain_mri_axial.jpg',
    license: 'CC0 1.0 Public Domain (Brain MRI Open Dataset)',
  },
  {
    id: 'brain-mri-t2',
    name: 'Brain MRI (T2 Axial)',
    system: 'MRI',
    subtitle: 'MRI · Axial T2-Weighted Parenchyma (De-identified)',
    modality: 'MRI',
    plane: 'Axial T2',
    url: './assets/images/brain_mri_coronal.jpg',
    license: 'CC0 1.0 Public Domain (Brain MRI Open Dataset)',
  },
];

export const IMAGE_LIMITS = {
  minZoom: 0.5,
  maxZoom: 4.5,
  minBrightness: 30,
  maxBrightness: 220,
  minContrast: 30,
  maxContrast: 250,
  maxPanPixels: 1400,
};

function clamp(v, min, max) {
  return Math.min(max, Math.max(min, v));
}

/**
 * Pure state container for 2D medical image viewing (unit-testable without DOM).
 */
export class ImageViewState {
  constructor() {
    this.reset();
  }

  reset() {
    this.zoom = 1.0;
    this.panX = 0;
    this.panY = 0;
    this.brightness = 100;
    this.contrast = 100;
  }

  setZoom(nextZoom) {
    this.zoom = clamp(nextZoom, IMAGE_LIMITS.minZoom, IMAGE_LIMITS.maxZoom);
  }

  zoomByFactor(factorDelta) {
    const safeDelta = clamp(factorDelta, -0.25, 0.25);
    this.setZoom(this.zoom * (1 + safeDelta));
  }

  panBy(dx, dy) {
    const limit = IMAGE_LIMITS.maxPanPixels * this.zoom;
    this.panX = clamp(this.panX + dx, -limit, limit);
    this.panY = clamp(this.panY + dy, -limit, limit);
  }

  setBrightness(value) {
    this.brightness = Math.round(
      clamp(value, IMAGE_LIMITS.minBrightness, IMAGE_LIMITS.maxBrightness)
    );
  }

  adjustBrightness(delta) {
    this.setBrightness(this.brightness + delta);
  }

  setContrast(value) {
    this.contrast = Math.round(
      clamp(value, IMAGE_LIMITS.minContrast, IMAGE_LIMITS.maxContrast)
    );
  }

  adjustContrast(delta) {
    this.setContrast(this.contrast + delta);
  }

  getReadout() {
    return {
      zoomPercent: Math.round(this.zoom * 100),
      brightness: this.brightness,
      contrast: this.contrast,
      panX: Math.round(this.panX),
      panY: Math.round(this.panY),
    };
  }
}

export class MedicalImageViewer {
  constructor(canvas, container) {
    this.canvas = canvas;
    this.container = container;
    this.ctx = canvas.getContext('2d');
    this.state = new ImageViewState();
    this.imageCache = new Map();
    this.activeImage = null;
    this.activeDescriptor = null;
    this.onStateChange = null;

    this.resizeObserver = new ResizeObserver(() => {
      this.resize();
      this.render();
    });
    this.resizeObserver.observe(this.container);
    this.resize();
  }

  resize() {
    const width = this.container.clientWidth;
    const height = this.container.clientHeight;
    if (width <= 0 || height <= 0) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = Math.floor(width * dpr);
    this.canvas.height = Math.floor(height * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.viewportWidth = width;
    this.viewportHeight = height;
  }

  async loadImage(descriptor) {
    if (!descriptor || !descriptor.url) {
      throw new Error('Invalid medical image descriptor.');
    }

    let img = this.imageCache.get(descriptor.id);
    if (!img) {
      img = await new Promise((resolve, reject) => {
        const el = new Image();
        el.crossOrigin = 'anonymous';
        el.onload = () => resolve(el);
        el.onerror = () =>
          reject(new Error(`Unable to load medical scan "${descriptor.name}" (${descriptor.url}).`));
        el.src = descriptor.url;
      });
      this.imageCache.set(descriptor.id, img);
    }

    this.activeImage = img;
    this.activeDescriptor = descriptor;
    this.state.reset();
    this.resize();
    this.render();
    this._emitChange();
  }

  zoomByFactor(factorDelta) {
    this.state.zoomByFactor(factorDelta);
    this.render();
    this._emitChange();
  }

  setZoom(zoom) {
    this.state.setZoom(zoom);
    this.render();
    this._emitChange();
  }

  panBy(dx, dy) {
    this.state.panBy(dx, dy);
    this.render();
    this._emitChange();
  }

  setBrightness(value) {
    this.state.setBrightness(value);
    this.render();
    this._emitChange();
  }

  adjustBrightness(delta) {
    this.state.adjustBrightness(delta);
    this.render();
    this._emitChange();
  }

  setContrast(value) {
    this.state.setContrast(value);
    this.render();
    this._emitChange();
  }

  adjustContrast(delta) {
    this.state.adjustContrast(delta);
    this.render();
    this._emitChange();
  }

  resetView() {
    this.state.reset();
    this.render();
    this._emitChange();
  }

  _emitChange() {
    if (this.onStateChange) {
      this.onStateChange(this.state.getReadout());
    }
  }

  render() {
    if (!this.ctx || !this.viewportWidth || !this.viewportHeight) return;
    const ctx = this.ctx;
    const w = this.viewportWidth;
    const h = this.viewportHeight;

    ctx.save();
    ctx.filter = 'none';
    // Dedicated clinical darkroom lightbox canvas preserves radiological grayscale contrast
    ctx.fillStyle = '#0e1116';
    ctx.fillRect(0, 0, w, h);

    if (!this.activeImage) {
      ctx.restore();
      return;
    }

    // Fit image inside viewport with comfortable margin for floating studio chrome
    const padding = 88;
    const availW = Math.max(w - padding * 2, 140);
    const availH = Math.max(h - padding * 2, 140);
    const fitScale = Math.min(
      availW / this.activeImage.naturalWidth,
      availH / this.activeImage.naturalHeight
    );

    const drawW = this.activeImage.naturalWidth * fitScale * this.state.zoom;
    const drawH = this.activeImage.naturalHeight * fitScale * this.state.zoom;
    const drawX = (w - drawW) / 2 + this.state.panX;
    const drawY = (h - drawH) / 2 + this.state.panY;

    ctx.filter = `brightness(${this.state.brightness}%) contrast(${this.state.contrast}%)`;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(this.activeImage, drawX, drawY, drawW, drawH);

    // Subtle hairline plate border
    ctx.filter = 'none';
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
    ctx.lineWidth = 1;
    ctx.strokeRect(drawX - 0.5, drawY - 0.5, drawW + 1, drawH + 1);

    // Subtle clinical metadata watermark (bottom-left above chrome, unobtrusive)
    if (this.activeDescriptor) {
      ctx.font = '11px "IBM Plex Mono", monospace';
      ctx.fillStyle = 'rgba(226, 232, 240, 0.65)';
      ctx.textAlign = 'right';
      ctx.fillText(
        `${this.activeDescriptor.modality} · ${this.activeDescriptor.plane}`,
        w - 22,
        82
      );
      ctx.fillStyle = 'rgba(148, 163, 184, 0.72)';
      ctx.fillText(
        `W/L ${this.state.contrast}% / ${this.state.brightness}% · ${Math.round(this.state.zoom * 100)}%`,
        w - 22,
        98
      );
    }

    ctx.restore();
  }

  dispose() {
    this.resizeObserver?.disconnect();
  }
}
