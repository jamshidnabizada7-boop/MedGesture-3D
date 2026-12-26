/**
 * main.js
 *
 * Application entrypoint for MedGesture 3D — Touchless Anatomical Visualization Studio.
 * Coordinates:
 * - Studio Three.js WebGL viewport (scene.js + modelLoader.js + transformations.js + anatomyData.js)
 * - Interactive anatomy features: 3D raycast picking, Info Card, Exploded View, Cross-Section, Layers
 * - Gesture-first Anatomy Identification Quiz (quizManager.js)
 * - 2D medical image viewer (imageViewer.js)
 * - Local MediaPipe webcam hand tracking (handTracker.js + gestureRecognizer.js + calibration.js)
 * - Virtual Cursor + Pinch UI/3D click + Closed-Fist grab/rotate + Two-Hand Spread zoom
 * - Mouse & Keyboard complete alternatives, Light/Dark themes, Tutorial, and HCI Evaluation Sheet
 */

import { MedicalScene } from './workspace/scene.js';
import { ModelLoader, ANATOMICAL_MODELS } from './workspace/modelLoader.js';
import { AnatomyQuizManager } from './workspace/quizManager.js';
import { MedicalImageViewer, MEDICAL_IMAGES } from './workspace/imageViewer.js';
import { HandTracker } from './vision/handTracker.js';
import { GestureRecognizer } from './vision/gestureRecognizer.js';
import { HandCalibration } from './vision/calibration.js';
import { GestureController } from './interaction/gestureController.js';
import { MouseController } from './interaction/mouseController.js';
import { VirtualPointerController } from './interaction/virtualPointer.js';
import { FeedbackUI } from './ui/feedback.js';
import { OnboardingManager } from './ui/onboarding.js';
import { WorkspaceControls } from './ui/controls.js';

class MedicalWorkspaceApp {
  constructor() {
    this.workspaceMode = '3d'; // '3d' | '2d'
    this.inputMode = 'hybrid'; // 'hybrid' | 'gesture' | 'mouse'
    this.currentModelIndex = 0;
    this.currentImageIndex = 0;
    this.loadSequenceId = 0;
    this.lastInspectorUpdate = 0;
    this.selectedStructure = null;
    this.virtualHoveredEl = null;

    this.viewportStage = document.getElementById('viewport-stage');
    this.viewport3D = document.getElementById('viewport-3d');
    this.viewport2D = document.getElementById('viewport-2d');
    this.imageCanvas = document.getElementById('image-viewer-canvas');
    this.videoEl = document.getElementById('webcam-video');
    this.landmarkCanvas = document.getElementById('landmark-canvas');

    this._initModules();
    this._bootstrap();
  }

  _initModules() {
    this.feedback = new FeedbackUI();
    this.modelLoader = new ModelLoader();
    this.scene3D = new MedicalScene(this.viewport3D);
    this.imageViewer = new MedicalImageViewer(this.imageCanvas, this.viewport2D);
    this.recognizer = new GestureRecognizer();
    this.calibration = new HandCalibration();

    this.quiz = new AnatomyQuizManager({
      onStateChange: (snapshot) => {
        this.controls?.renderQuizState(snapshot);
        if (snapshot.state === 'question' && !snapshot.pendingSelection) {
          this.scene3D.clearSelection();
        }
      },
    });

    // Update optional Developer Inspector smoothly (~12Hz) when open
    this.scene3D.onTransformReadout = (readout) => {
      if (this.workspaceMode !== '3d' || !this.controls?.devOpen) return;
      const now = performance.now();
      if (now - this.lastInspectorUpdate > 85) {
        this.lastInspectorUpdate = now;
        this.feedback.update3DInspector(readout);
      }
    };

    // Hover sub-structure highlight readout
    this.scene3D.onStructureHover = (label) => {
      if (this.workspaceMode === '3d') {
        // During Quiz, avoid leaking exact target names on hover? Wait: showing hovered structure
        // lets students verify which mesh their virtual cursor is pointing at before pinching,
        // or we can show "Anatomical structure" during quiz so the quiz actually tests recall!
        if (this.quiz.isActive()) {
          this.feedback.setHoveredStructure(label ? 'Structure targeted · Pinch to select' : '');
        } else {
          this.feedback.setHoveredStructure(label);
        }
      }
    };

    // 3D structure selection (from either mouse click or virtual-cursor Pinch)
    this.scene3D.onStructureSelect = (info) => {
      if (this.workspaceMode !== '3d' || !info) return;
      this.selectedStructure = info;

      if (this.quiz.isActive()) {
        this.feedback.hideStructureInfo();
        if (this.quiz.selectStructure(info)) {
          this.feedback.showToast(`Selected: ${info.name} — Thumbs up to confirm`, 'info', 1800);
        }
      } else {
        this._showSelectedInfoCard();
      }
    };

    this.feedback.setInfoCardHandlers({
      onClose: () => {
        this.selectedStructure = null;
        this.scene3D.clearSelection();
      },
      onIsolate: () => {
        if (!this.selectedStructure) return;
        const isolated = this.scene3D.toggleIsolateStructure(this.selectedStructure.id);
        this._showSelectedInfoCard();
        this.feedback.showToast(
          isolated
            ? `Isolated ${this.selectedStructure.name}`
            : 'Showing all visible layers',
          'info',
          1500
        );
      },
      onShowAll: () => {
        this.scene3D.showAllLayers();
        this.controls.resetLayerTogglesUI();
        this._showSelectedInfoCard();
        this.feedback.showToast('All anatomical layers visible', 'info', 1400);
      },
    });

    this.imageViewer.onStateChange = (readout) => {
      if (this.workspaceMode === '2d') {
        this.feedback.update2DInspector(readout);
      }
      this.controls.sync2DSliders(readout);
    };

    const sharedActions = {
      rotate3D: (dyaw, dpitch) => this.scene3D.rotateBy(dyaw, dpitch),
      pan3D: (dx, dy) => this.scene3D.panBy(dx, dy),
      pan2D: (dx, dy) => this.imageViewer.panBy(dx, dy),
      zoomByFactor: (factor) => {
        if (this.workspaceMode === '3d') {
          this.scene3D.zoomByFactor(factor);
        } else {
          this.imageViewer.zoomByFactor(factor);
        }
      },
      adjust2DWindow: (dBrightness, dContrast) => {
        this.imageViewer.adjustBrightness(dBrightness);
        this.imageViewer.adjustContrast(dContrast);
      },
      updateVirtualCursor: (x, y, visible, pinching) =>
        this.virtualPointer?.move(x, y, visible, pinching),
      selectAtVirtualCursor: (x, y) => this.virtualPointer?.selectAt(x, y),
      scrubVirtualSlider: (screenX) => this.virtualPointer?.scrubSlider(screenX),
      endVirtualSliderScrub: () => this.virtualPointer?.endSliderScrub(),
      scrollAtPoint: (x, y, dy) => this.virtualPointer?.scrollAt(x, y, dy),
      confirmSelection: () => this.confirmCurrentSelection(),
      resetView: () => this.resetCurrentView(),
      nextItem: () => this.stepActiveItem(1),
      prevItem: () => this.stepActiveItem(-1),
      setPresetView: (view) => this.applyPresetView(view),
      toggleFullscreen: () => this.toggleFullscreen(),
      startCalibration: () => this.startCalibration(),
      toggleEvaluation: () => this.controls.evaluation.toggle(),
      toggleWorkspaceMode: () =>
        this.setWorkspaceMode(this.workspaceMode === '3d' ? '2d' : '3d'),
      toggleLibrary: () => this.controls.toggleLibrary(),
      toggleDissect: () => {
        if (this.workspaceMode === '3d') {
          this.controls.togglePopover('dissect');
        }
      },
      toggleQuiz: () => this.toggleQuizMode(),
      toggleDevInspector: () => {
        this.controls.toggleDevInspector();
        if (this.controls.devOpen && this.workspaceMode === '3d') {
          this.feedback.update3DInspector({
            ...this.scene3D.transform.getReadout(),
            fps: Math.round(this.scene3D.fpsSmoothed),
            stats: this.scene3D.activeStats,
          });
        }
      },
      toggleTheme: () => this.controls.toggleTheme(),
      closeOverlays: () => {
        this.controls.closeAllPopovers();
        this.controls.setLibraryOpen(false);
        this.controls.setDevOpen(false);
        this.feedback.hideStructureInfo();
        this.scene3D.clearSelection();
        this.selectedStructure = null;
      },
      openOnboarding: () => this.onboarding.open(1),
      toggleGesturePause: () => this.toggleGesturePause(),
      onToast: (msg, tone) => this.feedback.showToast(msg, tone || 'info'),
      onCalibrationProgress: (calRes) => this._handleCalibrationProgress(calRes),
    };

    this.gestureController = new GestureController({
      recognizer: this.recognizer,
      calibration: this.calibration,
      getWorkspaceMode: () => this.workspaceMode,
      getInputMode: () => this.inputMode,
      getViewportRect: () => this.viewportStage.getBoundingClientRect(),
      actions: sharedActions,
      onStateChange: (state) => this._handleGestureStateUpdate(state),
    });

    this.mouseController = new MouseController({
      viewportElement: this.viewportStage,
      getWorkspaceMode: () => this.workspaceMode,
      getInputMode: () => this.inputMode,
      actions: sharedActions,
    });

    this.handTracker = new HandTracker({
      videoElement: this.videoEl,
      canvasElement: this.landmarkCanvas,
      onResults: (frame) => {
        this.onboarding.updateHandDetected(frame.landmarks.length > 0);
        this.gestureController.processFrame(frame);
      },
      onStatusChange: (status) => this._handleTrackerStatus(status),
    });
    this.handTracker.setMirrored(true);

    this.onboarding = new OnboardingManager({
      onEnableCamera: () => this.enableCamera(),
      onUseMouseOnly: () => this.setInputMode('mouse'),
      onStartCalibration: () => this.startCalibration(),
      onFinish: () => {},
    });

    this.controls = new WorkspaceControls({
      onModeChange: (mode) => this.setWorkspaceMode(mode),
      onInputModeChange: (inputMode) => this.setInputMode(inputMode),
      onThemeChange: (theme) => {
        this.scene3D.setTheme(theme);
        this.feedback.showToast(
          theme === 'dark' ? 'Dark studio theme' : 'Medical light theme',
          'info',
          1400
        );
      },
      onPresetView: (view) => this.applyPresetView(view),
      onToggleAxes: (visible) => this.scene3D.setHelpersVisible(visible),
      onExplodeChange: (amount) => this.scene3D.setExplodeAmount(amount),
      onClippingChange: (cfg) => this.scene3D.setClipping(cfg),
      onLayerToggle: (layerId, visible) => {
        this.scene3D.setLayerVisibility(layerId, visible);
        if (this.selectedStructure && !this.scene3D.selectedMesh) {
          this.feedback.hideStructureInfo();
          this.selectedStructure = null;
        }
      },
      onShowAllLayers: () => {
        this.scene3D.showAllLayers();
        this.feedback.showToast('All anatomical layers visible', 'info', 1400);
      },
      onResetDissection: () => {
        this.scene3D.setExplodeAmount(0);
        this.scene3D.setClipping({ enabled: false, position: 0 });
        this.scene3D.showAllLayers();
        this.feedback.showToast('Dissection reset', 'info', 1400);
      },
      onToggleQuiz: () => this.toggleQuizMode(),
      onStopQuiz: () => this.stopQuizMode(),
      onRestartQuiz: () => {
        if (this.quiz.restart()) {
          this.scene3D.clearSelection();
          this.feedback.showToast('Quiz restarted', 'info', 1400);
        }
      },
      onConfirmQuiz: () => this._handleQuizConfirm(),
      onBrightnessChange: (val) => this.imageViewer.setBrightness(val),
      onContrastChange: (val) => this.imageViewer.setContrast(val),
      on2DZoomChange: (zoom) => this.imageViewer.setZoom(zoom),
      onSensitivityChange: (val) => this.gestureController.setSensitivity(val),
      onToggleCamera: () => this.toggleCamera(),
      onToggleGesturePause: () => this.toggleGesturePause(),
      onMirrorChange: (mirrored) => this.handTracker.setMirrored(mirrored),
      onStartCalibration: () => this.startCalibration(),
      onOpenOnboarding: () => this.onboarding.open(1),
      onToggleFullscreen: () => this.toggleFullscreen(),
      onPrevItem: () => this.stepActiveItem(-1),
      onNextItem: () => this.stepActiveItem(1),
      onZoomStep: (delta) => sharedActions.zoomByFactor(delta),
      onResetView: () => {
        this.resetCurrentView();
        this.feedback.showToast('View reset', 'info');
      },
    });

    this.virtualPointer = new VirtualPointerController({
      scene3D: this.scene3D,
      viewport3D: this.viewport3D,
      feedback: this.feedback,
      controls: this.controls,
      getWorkspaceMode: () => this.workspaceMode,
      isQuizActive: () => this.quiz.isActive(),
      onClear3DSelection: () => {
        this.selectedStructure = null;
        this.scene3D.clearSelection();
        this.feedback.hideStructureInfo();
      },
    });
  }

  async _bootstrap() {
    this.feedback.setUnlockHandler(() => {
      if (this.handTracker.isRunning && !this.gestureController.interactionActive) {
        this.gestureController.setInteractionActive(true, true);
        this.controls.setCameraRunningUI(true, true);
      }
    });

    this.scene3D.setTheme(this.controls.theme);
    this.scene3D.start();

    this.controls.setWorkspaceModeUI(this.workspaceMode);
    this.controls.setInputModeUI(this.inputMode);
    this.controls.setCameraRunningUI(false, false);
    this.controls.setPipCollapsed(true);

    this.feedback.setStatus('idle', 'Touchless off');
    this.feedback.setInteractionStatus('idle', 'Mouse ready');
    this.feedback.setLiveGesturePillVisible(false);
    this.feedback.setLockBanner(false);
    this.feedback.setGestureFeedback({ gestureLabel: 'Standby', holdProgress: 0 });
    this.feedback.updateCalibrationMetrics(this.calibration.getProfile());

    this._renderActiveCatalog();
    await this.selectModelByIndex(0);

    if (this.onboarding.shouldAutoOpen()) {
      this.onboarding.open(1);
    }

    window.__MEDGESTURE_APP__ = this;
  }

  // --- Virtual Cursor Compatibility Helpers ---

  _handleVirtualCursorMove(x, y, visible, pinching) {
    return this.virtualPointer?.move(x, y, visible, pinching);
  }

  _handleVirtualCursorSelect(x, y) {
    return this.virtualPointer?.selectAt(x, y);
  }

  // --- Structure Info Card & Confirm Selection (Thumbs Up / Enter) ---

  _showSelectedInfoCard() {
    if (!this.selectedStructure) return;
    this.feedback.showStructureInfo(this.selectedStructure, {
      isolated: this.scene3D.isolatedStructureId === this.selectedStructure.id,
      canIsolate: this.scene3D.activeParts.length > 1,
    });
  }

  confirmCurrentSelection() {
    if (this.quiz.isActive()) {
      this._handleQuizConfirm();
      return;
    }

    if (this.workspaceMode === '3d' && this.selectedStructure) {
      if (this.scene3D.activeParts.length > 1) {
        const isolated = this.scene3D.toggleIsolateStructure(this.selectedStructure.id);
        this._showSelectedInfoCard();
        this.feedback.showToast(
          isolated
            ? `Confirmed & isolated: ${this.selectedStructure.name}`
            : `Confirmed · All layers restored`,
          'success',
          1700
        );
      } else {
        this.feedback.showToast(`Confirmed: ${this.selectedStructure.name}`, 'success', 1600);
      }
      return;
    }

    this.feedback.showToast('Point & pinch a structure first to confirm', 'info', 1600);
  }

  // --- Anatomy Quiz Mode ---

  async toggleQuizMode() {
    if (this.workspaceMode !== '3d') return;
    if (this.quiz.isActive()) {
      this.stopQuizMode();
      return;
    }

    let descriptor = ANATOMICAL_MODELS[this.currentModelIndex];
    if (!this.quiz.isModelQuizSupported(descriptor.id)) {
      // Automatically switch to Human Brain if user launches Quiz on single-mesh Skull
      const brainIdx = ANATOMICAL_MODELS.findIndex((m) => m.id === 'brain');
      if (brainIdx >= 0) {
        this.feedback.showToast('Switched to Human Brain for Anatomy Quiz', 'info', 1800);
        await this.selectModelByIndex(brainIdx);
        descriptor = ANATOMICAL_MODELS[this.currentModelIndex];
      }
    }

    this.controls.closeAllPopovers();
    this.feedback.hideStructureInfo();
    this.selectedStructure = null;
    this.scene3D.clearSelection();
    this.scene3D.showAllLayers();
    this.controls.resetLayerTogglesUI();

    if (this.quiz.start(descriptor.id)) {
      this.feedback.showToast(
        `${descriptor.name} quiz started — Point, Pinch & Thumbs Up`,
        'success',
        2200
      );
    }
  }

  stopQuizMode() {
    if (!this.quiz.isActive()) return;
    this.quiz.stop();
    this.scene3D.clearSelection();
    this.feedback.setHoveredStructure('');
    this.feedback.showToast('Quiz closed', 'info', 1300);
  }

  _handleQuizConfirm() {
    const snap = this.quiz.getSnapshot();
    if (snap.state === 'question' && !snap.pendingSelection) {
      this.feedback.showToast('Point & pinch a structure first', 'warning', 1600);
      return;
    }

    const result = this.quiz.confirmAnswer();
    if (!result) return;

    if (result.restarted) {
      this.scene3D.clearSelection();
      this.feedback.showToast('Quiz restarted', 'info', 1400);
      return;
    }

    if (result.advanced) {
      this.scene3D.clearSelection();
      return;
    }

    if (result.correct) {
      this.scene3D.flashStructuresByIds(result.acceptedIds, '#16a34a', 1500);
      this.feedback.showToast(`Correct · ${result.expectedName}`, 'success', 1500);
    } else {
      this.scene3D.flashStructuresByIds([result.selectedId], '#dc2626', 1500);
      this.scene3D.flashStructuresByIds(result.acceptedIds, '#16a34a', 1500);
      this.feedback.showToast(`Target was ${result.expectedName}`, 'alert', 1600);
    }
  }

  // --- Catalog, Mode Switching & Specimen Loading ---

  _renderActiveCatalog() {
    if (this.workspaceMode === '3d') {
      const active = ANATOMICAL_MODELS[this.currentModelIndex];
      this.controls.renderCatalog('3d', ANATOMICAL_MODELS, active.id, (id) => {
        const idx = ANATOMICAL_MODELS.findIndex((m) => m.id === id);
        if (idx >= 0) this.selectModelByIndex(idx);
      });
    } else {
      const active = MEDICAL_IMAGES[this.currentImageIndex];
      this.controls.renderCatalog('2d', MEDICAL_IMAGES, active.id, (id) => {
        const idx = MEDICAL_IMAGES.findIndex((img) => img.id === id);
        if (idx >= 0) this.selectImageByIndex(idx);
      });
    }
  }

  async setWorkspaceMode(mode) {
    if (mode !== '3d' && mode !== '2d') return;
    if (this.workspaceMode === mode) return;

    if (mode === '2d' && this.quiz.isActive()) {
      this.quiz.stop();
    }

    this.workspaceMode = mode;
    this.gestureController.onWorkspaceModeChanged();
    this.controls.setWorkspaceModeUI(mode);

    this.viewport3D.classList.toggle('is-hidden', mode !== '3d');
    this.viewport2D.classList.toggle('is-hidden', mode !== '2d');
    this.feedback.setHoveredStructure('');
    this.feedback.hideStructureInfo();
    this.selectedStructure = null;
    this._renderActiveCatalog();

    if (mode === '3d') {
      this.scene3D.resize();
      const active = ANATOMICAL_MODELS[this.currentModelIndex];
      this.feedback.setActiveItemMeta(active.name, active.subtitle);
      if (!this.scene3D.activeDescriptor) {
        await this.selectModelByIndex(this.currentModelIndex);
      }
    } else {
      this.imageViewer.resize();
      await this.selectImageByIndex(this.currentImageIndex);
    }
  }

  setInputMode(inputMode) {
    if (!['hybrid', 'gesture', 'mouse'].includes(inputMode)) return;
    this.inputMode = inputMode;
    this.controls.setInputModeUI(inputMode);

    if (inputMode === 'mouse') {
      if (this.handTracker.isRunning) {
        this.handTracker.stop();
      }
      this.gestureController.setInteractionActive(false, false);
      this._handleVirtualCursorMove(0, 0, false, false);
      this.controls.setPipCollapsed(true);
      this.feedback.setLiveGesturePillVisible(false);
      this.feedback.setStatus('idle', 'Mouse only');
      this.feedback.setInteractionStatus('idle', 'Mouse only');
      this.feedback.setLockBanner(false);
      this.feedback.setGestureFeedback({ gestureLabel: 'Mouse', holdProgress: 0 });
      this.feedback.showToast('Mouse & keyboard mode', 'info');
    } else if (!this.handTracker.isRunning) {
      this.feedback.setInteractionStatus(
        'idle',
        inputMode === 'gesture' ? 'Camera needed' : 'Mouse ready'
      );
      this.feedback.showToast(
        inputMode === 'gesture'
          ? 'Gesture mode — enable camera to track'
          : 'Hybrid mode active',
        'info'
      );
    }
  }

  async selectModelByIndex(index) {
    const safeIdx =
      ((index % ANATOMICAL_MODELS.length) + ANATOMICAL_MODELS.length) %
      ANATOMICAL_MODELS.length;
    this.currentModelIndex = safeIdx;
    const descriptor = ANATOMICAL_MODELS[safeIdx];

    const wasQuizActive = this.quiz.isActive();
    if (wasQuizActive) {
      this.quiz.stop();
    }

    this._renderActiveCatalog();
    this.controls.setActivePreset('front');
    this.feedback.setActiveItemMeta(descriptor.name, descriptor.subtitle);
    this.feedback.setHoveredStructure('');
    this.feedback.hideStructureInfo();
    this.selectedStructure = null;

    const requestId = ++this.loadSequenceId;
    this.feedback.showLoading(`Loading ${descriptor.name}...`);

    try {
      const loaded = await this.modelLoader.loadModel(descriptor);
      if (requestId !== this.loadSequenceId) return;
      this.scene3D.setModel(loaded);
      this.controls.configureDissectionForModel({
        supportsExplode: loaded.descriptor.supportsExplode,
        layers: loaded.layers || [],
      });
      this.feedback.hideLoading();
      this.feedback.hideError();

      if (wasQuizActive && this.quiz.isModelQuizSupported(descriptor.id)) {
        this.quiz.start(descriptor.id);
      }

      if (this.controls.devOpen) {
        this.feedback.update3DInspector({
          ...this.scene3D.transform.getReadout(),
          fps: Math.round(this.scene3D.fpsSmoothed),
          stats: this.scene3D.activeStats,
        });
      }
    } catch (err) {
      if (requestId !== this.loadSequenceId) return;
      this.feedback.showError(
        `Could not load ${descriptor.name}`,
        err.message,
        () => this.selectModelByIndex(safeIdx)
      );
    }
  }

  async selectImageByIndex(index) {
    const safeIdx =
      ((index % MEDICAL_IMAGES.length) + MEDICAL_IMAGES.length) %
      MEDICAL_IMAGES.length;
    this.currentImageIndex = safeIdx;
    const descriptor = MEDICAL_IMAGES[safeIdx];
    this._renderActiveCatalog();
    this.feedback.setActiveItemMeta(descriptor.name, descriptor.subtitle);

    const requestId = ++this.loadSequenceId;
    this.feedback.showLoading(`Loading ${descriptor.name}...`);

    try {
      await this.imageViewer.loadImage(descriptor);
      if (requestId !== this.loadSequenceId) return;
      this.feedback.hideLoading();
      this.feedback.hideError();
    } catch (err) {
      if (requestId !== this.loadSequenceId) return;
      this.feedback.showError(
        `Could not load ${descriptor.name}`,
        err.message,
        () => this.selectImageByIndex(safeIdx)
      );
    }
  }

  stepActiveItem(delta) {
    if (this.workspaceMode === '3d') {
      this.selectModelByIndex(this.currentModelIndex + delta);
    } else {
      this.selectImageByIndex(this.currentImageIndex + delta);
    }
  }

  applyPresetView(viewName) {
    if (this.workspaceMode !== '3d') return;
    if (this.scene3D.setPresetView(viewName)) {
      this.controls.setActivePreset(viewName);
      this.feedback.showToast(
        `View · ${viewName.charAt(0).toUpperCase() + viewName.slice(1)}`,
        'info',
        1400
      );
    }
  }

  resetCurrentView() {
    if (this.workspaceMode === '3d') {
      this.scene3D.resetView();
      this.scene3D.clearSelection();
      this.selectedStructure = null;
      this.feedback.hideStructureInfo();
      this.controls.setActivePreset('front');
      this.controls.resetDissectUI();
    } else {
      this.imageViewer.resetView();
    }
  }

  // --- Camera, Calibration & Gesture State ---

  async toggleCamera() {
    if (this.handTracker.isRunning) {
      this.handTracker.stop();
      this.calibration.cancelSampling();
      this.onboarding.showCalibrationGuide(false);
      this.gestureController.setInteractionActive(false, false);
      this._handleVirtualCursorMove(0, 0, false, false);
      this.controls.setCameraRunningUI(false, false);
      this.controls.setPipCollapsed(true);
      this.feedback.setLiveGesturePillVisible(false);
      this.feedback.setCameraOverlayVisible(true, 'Webcam is off');
      this.feedback.setStatus('idle', 'Touchless off');
      this.feedback.setInteractionStatus('idle', 'Mouse ready');
      this.feedback.setLockBanner(false);
      this.feedback.setGestureFeedback({ gestureLabel: 'Standby', holdProgress: 0 });
      this.feedback.showToast('Webcam disabled', 'info');
    } else {
      await this.enableCamera();
    }
  }

  async enableCamera() {
    if (this.inputMode === 'mouse') {
      this.inputMode = 'hybrid';
      this.controls.setInputModeUI('hybrid');
    }

    try {
      this.controls.setPipCollapsed(false);
      this.feedback.setCameraOverlayVisible(true, 'Initializing webcam & MediaPipe...');
      await this.handTracker.start();
      this.feedback.setCameraOverlayVisible(false);
      this.onboarding.setCameraReady(true);
      this.controls.setCameraRunningUI(true, this.gestureController.interactionActive);
      this.feedback.setLiveGesturePillVisible(true);
      this.feedback.setStatus('paused', 'Paused · waiting');
      this.feedback.setInteractionStatus('paused', 'Paused');
      this.feedback.setLockBanner(
        !this.gestureController.interactionActive,
        'Touchless paused · Hold open palm (~0.5s) to resume',
        0,
        true
      );
      this.feedback.setGestureFeedback({ gestureLabel: 'No hand', holdProgress: 0 });
      this.feedback.showToast('Camera active — hold open palm to begin', 'info');
      return true;
    } catch (err) {
      this.feedback.setCameraOverlayVisible(true, err.message);
      this.onboarding.setCameraReady(false, err.message);
      this.controls.setCameraRunningUI(false, false);
      this.feedback.setLiveGesturePillVisible(false);
      this.feedback.setStatus('alert', 'Camera unavailable');
      this.feedback.setInteractionStatus('idle', 'Mouse ready');
      this.feedback.setLockBanner(false);
      this.feedback.showToast('Camera unavailable — Mouse mode active', 'alert', 3200);
      return false;
    }
  }

  toggleGesturePause() {
    if (!this.handTracker.isRunning) return;
    const next = !this.gestureController.interactionActive;
    this.gestureController.setInteractionActive(next, true);
    this.controls.setCameraRunningUI(true, next);
  }

  async startCalibration() {
    if (!this.handTracker.isRunning) {
      const ok = await this.enableCamera();
      if (!ok) return;
    }
    this.controls.setPipCollapsed(false);
    this.calibration.startSampling();
    this.onboarding.showCalibrationGuide(true);
    this.feedback.setLockBanner(false);
    this.feedback.setStatus('active', 'Calibrating...');
    this.feedback.setInteractionStatus('active', 'Calibrating');
    this.feedback.showToast('Hold open hand steady inside the camera box', 'info');
  }

  _handleCalibrationProgress(calResult) {
    this.onboarding.updateCalibrationProgress(calResult);
    if (calResult.completed) {
      this.feedback.updateCalibrationMetrics(calResult.profile);
      this.gestureController.setInteractionActive(true, false);
      this.controls.setCameraRunningUI(true, true);
      this.feedback.setStatus('ready', 'Touchless active');
      this.feedback.setInteractionStatus('ready', 'Active');
      this.feedback.setLockBanner(false);
      this.feedback.showToast('Hand calibrated — touchless control active', 'success');
    }
  }

  _handleTrackerStatus({ state, message }) {
    if (state === 'loading' || state === 'requesting') {
      this.feedback.setStatus('active', message);
    } else if (state === 'stopped') {
      this.feedback.setStatus('idle', 'Touchless off');
      this.feedback.setLiveGesturePillVisible(false);
      this.feedback.setInteractionStatus(
        'idle',
        this.inputMode === 'mouse' ? 'Mouse only' : 'Mouse ready'
      );
      this.feedback.setLockBanner(false);
      this.controls.setCameraRunningUI(false, false);
    } else if (state === 'error') {
      this.feedback.setStatus('alert', 'Camera unavailable');
      this.feedback.setLiveGesturePillVisible(false);
      this.feedback.setLockBanner(false);
      this.controls.setCameraRunningUI(false, false);
    }
  }

  _handleGestureStateUpdate(state) {
    const activeGesture =
      state.gesture && state.gesture !== 'NONE'
        ? state.gesture
        : state.rawGesture || 'NONE';

    this.feedback.setGestureFeedback({
      gestureLabel: state.gestureLabel,
      holdProgress: state.holdProgress,
      activeGesture,
      confirmed: Boolean(state.gesture && state.gesture !== 'NONE' && state.interactionActive),
    });

    // Feed live gestures into Interactive Tutorial Step 3 if currently open
    if (state.gesture && state.gesture !== 'NONE') {
      this.onboarding.recordLiveGestureForPractice(state.gesture);
    } else if (state.rawGesture && state.rawGesture !== 'NONE' && state.holdProgress > 0.35) {
      this.onboarding.recordLiveGestureForPractice(state.rawGesture);
    }

    this.controls.setCameraRunningUI(this.handTracker.isRunning, state.interactionActive);

    if (!this.handTracker.isRunning || this.calibration.isSampling) return;

    if (state.trackingLost || state.handCount === 0) {
      this.feedback.setStatus('alert', 'Tracking lost');
    } else if (!state.interactionActive) {
      this.feedback.setStatus('paused', 'Touchless paused');
    } else {
      const handsTxt = state.handCount === 2 ? '2 hands' : '1 hand';
      this.feedback.setStatus('ready', `Active · ${handsTxt}`);
    }

    // Quiet floating status pill: shown when paused, or briefly while holding Open Palm / Thumbs Up
    if (!state.interactionActive) {
      this.feedback.setInteractionStatus('paused', 'Paused');
      const prompt =
        state.actionPrompt || 'Touchless paused · Hold open palm (~0.5s) to resume';
      const resumeProgress =
        state.holdGesture === 'OPEN_PALM' ? state.holdProgress : 0;
      this.feedback.setLockBanner(true, prompt, resumeProgress, true);
    } else if (
      (state.holdGesture === 'OPEN_PALM' || state.holdGesture === 'THUMBS_UP') &&
      state.holdProgress > 0.08
    ) {
      this.feedback.setInteractionStatus('active', 'Holding...');
      this.feedback.setLockBanner(true, state.actionPrompt, state.holdProgress, false);
    } else {
      this.feedback.setInteractionStatus('ready', 'Active');
      this.feedback.setLockBanner(false);
    }
  }

  async toggleFullscreen() {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
        this.feedback.showToast('Fullscreen active', 'info', 1400);
      } else {
        await document.exitFullscreen();
        this.feedback.showToast('Exited fullscreen', 'info', 1400);
      }
    } catch {
      this.feedback.showToast('Fullscreen unavailable in this browser context', 'warning');
    }
  }
}

document.addEventListener('DOMContentLoaded', () => {
  new MedicalWorkspaceApp();
});
