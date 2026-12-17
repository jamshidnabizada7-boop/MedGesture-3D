/**
 * handTracker.js
 *
 * Real-time client-side hand tracking powered by MediaPipe Tasks Vision (HandLandmarker)
 * and the browser Webcam API (getUserMedia).
 *
 * Reliability, privacy & performance design:
 * - Locally bundled WASM runtime (./wasm) and model (./models/hand_landmarker.task).
 * - Strictly monotonic integer frame timestamps for reliable detectForVideo() inference.
 * - Nearest-neighbor hand-index stabilization prevents primary/secondary hand swapping.
 * - Automatic GPU-to-CPU delegate fallback for broad laptop compatibility.
 * - Draws real-time 21-point skeletons + active cursor tracking zone onto the PiP overlay.
 */

import { FilesetResolver, HandLandmarker } from '@mediapipe/tasks-vision';
import { LM, getPalmCenter, dist2D } from './gestureRecognizer.js';

const HAND_CONNECTIONS = [
  [0, 1], [1, 2], [2, 3], [3, 4],       // Thumb
  [0, 5], [5, 6], [6, 7], [7, 8],       // Index
  [5, 9], [9, 10], [10, 11], [11, 12],  // Middle
  [9, 13], [13, 14], [14, 15], [15, 16],// Ring
  [13, 17], [17, 18], [18, 19], [19, 20],// Pinky
  [0, 17],                              // Palm base
];

export class HandTracker {
  constructor({ videoElement, canvasElement, onResults, onStatusChange }) {
    this.video = videoElement;
    this.canvas = canvasElement;
    this.ctx = canvasElement.getContext('2d');
    this.onResults = onResults;
    this.onStatusChange = onStatusChange;

    this.handLandmarker = null;
    this.stream = null;
    this.isRunning = false;
    this.isInitializing = false;
    this.mirrored = true;
    this.rafId = null;
    this.lastVideoTime = -1;
    this.lastDetectTimestamp = 0;
    this.lastMediaPipeTs = 0;
    this.minDetectIntervalMs = 28; // ~35 Hz CV inference for low-latency cursor + cool thermals
    this.prevPrimaryPalm = null;
    this.showActiveZone = true;
  }

  /**
   * Initializes MediaPipe HandLandmarker once using local WASM & .task files.
   */
  async initModel() {
    if (this.handLandmarker) return this.handLandmarker;

    this._emitStatus('loading', 'Loading hand tracking model...');
    const vision = await FilesetResolver.forVisionTasks('./wasm');

    const baseModelOptions = {
      modelAssetPath: './models/hand_landmarker.task',
    };

    try {
      this.handLandmarker = await HandLandmarker.createFromOptions(vision, {
        baseOptions: { ...baseModelOptions, delegate: 'GPU' },
        runningMode: 'VIDEO',
        numHands: 2,
        minHandDetectionConfidence: 0.58,
        minHandPresenceConfidence: 0.58,
        minTrackingConfidence: 0.55,
      });
    } catch {
      this.handLandmarker = await HandLandmarker.createFromOptions(vision, {
        baseOptions: { ...baseModelOptions, delegate: 'CPU' },
        runningMode: 'VIDEO',
        numHands: 2,
        minHandDetectionConfidence: 0.58,
        minHandPresenceConfidence: 0.58,
        minTrackingConfidence: 0.55,
      });
    }

    return this.handLandmarker;
  }

  async start() {
    if (this.isRunning || this.isInitializing) return true;
    this.isInitializing = true;

    try {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        throw new Error(
          'Webcam API is unavailable in this browser context. Open via localhost or HTTPS, or switch to Mouse mode.'
        );
      }

      this._emitStatus('requesting', 'Requesting webcam access...');

      this.stream = await navigator.mediaDevices.getUserMedia({
        video: {
          width: { ideal: 640 },
          height: { ideal: 480 },
          frameRate: { ideal: 30, max: 30 },
          facingMode: 'user',
        },
        audio: false,
      });

      this.video.srcObject = this.stream;
      await this.video.play();

      await this.initModel();

      this.isRunning = true;
      this.isInitializing = false;
      this.lastVideoTime = -1;
      this.prevPrimaryPalm = null;
      this._emitStatus('running', 'Webcam active');
      this._loop();
      return true;
    } catch (err) {
      this.isInitializing = false;
      this.stop();
      const friendlyMessage = this._formatCameraError(err);
      this._emitStatus('error', friendlyMessage);
      throw new Error(friendlyMessage);
    }
  }

  stop() {
    this.isRunning = false;
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    if (this.stream) {
      this.stream.getTracks().forEach((track) => track.stop());
      this.stream = null;
    }
    if (this.video) {
      this.video.srcObject = null;
    }
    this.prevPrimaryPalm = null;
    this._clearOverlay();
    this._emitStatus('stopped', 'Camera off');
  }

  setMirrored(mirrored) {
    this.mirrored = Boolean(mirrored);
    this.video.classList.toggle('is-mirrored', this.mirrored);
  }

  /**
   * Preserves consistent hand ordering across frames via nearest-neighbor palm matching
   * so the primary cursor hand does not swap unpredictably when a second hand enters.
   */
  _stabilizeHandOrder(landmarksList, handednessList) {
    if (!landmarksList || landmarksList.length === 0) {
      this.prevPrimaryPalm = null;
      return { landmarks: [], handednesses: [] };
    }

    if (landmarksList.length === 1) {
      this.prevPrimaryPalm = getPalmCenter(landmarksList[0]);
      return { landmarks: landmarksList, handednesses: handednessList || [] };
    }

    const p0 = getPalmCenter(landmarksList[0]);
    const p1 = getPalmCenter(landmarksList[1]);

    if (this.prevPrimaryPalm) {
      const d0 = dist2D(p0, this.prevPrimaryPalm);
      const d1 = dist2D(p1, this.prevPrimaryPalm);
      if (d1 + 0.02 < d0) {
        this.prevPrimaryPalm = p1;
        return {
          landmarks: [landmarksList[1], landmarksList[0]],
          handednesses:
            handednessList && handednessList.length >= 2
              ? [handednessList[1], handednessList[0]]
              : handednessList || [],
        };
      }
    }

    this.prevPrimaryPalm = p0;
    return { landmarks: landmarksList, handednesses: handednessList || [] };
  }

  _loop() {
    if (!this.isRunning) return;
    this.rafId = requestAnimationFrame(() => this._loop());

    if (
      !this.handLandmarker ||
      this.video.readyState < 2 ||
      this.video.videoWidth === 0
    ) {
      return;
    }

    const now = performance.now();
    if (now - this.lastDetectTimestamp < this.minDetectIntervalMs) {
      return;
    }
    if (this.video.currentTime === this.lastVideoTime) {
      return;
    }

    this.lastVideoTime = this.video.currentTime;
    this.lastDetectTimestamp = now;
    const mpTimestamp = Math.max(this.lastMediaPipeTs + 1, Math.floor(now));
    this.lastMediaPipeTs = mpTimestamp;

    try {
      const results = this.handLandmarker.detectForVideo(this.video, mpTimestamp);
      const { landmarks, handednesses } = this._stabilizeHandOrder(
        results?.landmarks ?? [],
        results?.handednesses ?? []
      );

      this._drawOverlay(landmarks);

      if (this.onResults) {
        this.onResults({
          landmarks,
          handednesses,
          timestampMs: now,
          mirrored: this.mirrored,
        });
      }
    } catch {
      // Skip occasional transient video decode hiccups without crashing loop
    }
  }

  _clearOverlay() {
    if (!this.ctx || !this.canvas) return;
    this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
  }

  _drawOverlay(handsLandmarks) {
    const width = this.canvas.clientWidth || 248;
    const height = this.canvas.clientHeight || 186;
    if (this.canvas.width !== width || this.canvas.height !== height) {
      this.canvas.width = width;
      this.canvas.height = height;
    }

    const ctx = this.ctx;
    ctx.clearRect(0, 0, width, height);

    // Subtle ergonomic active reach zone guide so users see full-screen mapping bounds
    if (this.showActiveZone) {
      ctx.save();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
      ctx.lineWidth = 1;
      ctx.setLineDash([4, 4]);
      ctx.strokeRect(width * 0.17, height * 0.22, width * 0.66, height * 0.56);
      ctx.restore();
    }

    if (!handsLandmarks || handsLandmarks.length === 0) return;

    handsLandmarks.forEach((landmarks, handIdx) => {
      const accent = handIdx === 0 ? '#14b8a6' : '#f59e0b';
      const toX = (nx) => (this.mirrored ? (1 - nx) * width : nx * width);
      const toY = (ny) => ny * height;

      ctx.strokeStyle = accent;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      for (const [startIdx, endIdx] of HAND_CONNECTIONS) {
        const a = landmarks[startIdx];
        const b = landmarks[endIdx];
        ctx.moveTo(toX(a.x), toY(a.y));
        ctx.lineTo(toX(b.x), toY(b.y));
      }
      ctx.stroke();

      for (let i = 0; i < landmarks.length; i++) {
        const pt = landmarks[i];
        const isIndexTip = i === LM.INDEX_TIP;
        const isThumbTip = i === LM.THUMB_TIP;
        ctx.beginPath();
        ctx.arc(
          toX(pt.x),
          toY(pt.y),
          isIndexTip ? 4.2 : isThumbTip ? 3.5 : 2.1,
          0,
          Math.PI * 2
        );
        ctx.fillStyle = isIndexTip ? '#2dd4bf' : isThumbTip ? '#ffffff' : accent;
        ctx.fill();
      }
    });
  }

  _formatCameraError(err) {
    const name = err?.name || '';
    if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
      return 'Camera permission denied. Allow camera access in your browser bar and retry, or switch to Mouse mode.';
    }
    if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
      return 'No webcam found. Connect a camera or use Mouse mode.';
    }
    if (name === 'NotReadableError' || name === 'TrackStartError') {
      return 'Webcam is busy in another application. Close the other app and retry.';
    }
    return err?.message || 'Unable to initialize webcam hand tracking.';
  }

  _emitStatus(state, message) {
    if (this.onStatusChange) {
      this.onStatusChange({ state, message });
    }
  }

  dispose() {
    this.stop();
    this.handLandmarker?.close?.();
    this.handLandmarker = null;
  }
}
