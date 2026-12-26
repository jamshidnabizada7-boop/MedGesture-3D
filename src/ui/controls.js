/**
 * controls.js
 *
 * Studio chrome controllers:
 * - Collapsible Anatomical Library Drawer with system filters
 * - Optional Developer & Graphics Inspector Drawer
 * - Light / Dark Medical Studio Theme toggle
 * - Compact Bottom Toolbar Popovers (Views, Dissect [Explode/Slice/Layers], 2D Adjust, Gestures)
 * - Minimal Anatomy Identification Quiz Bar
 * - Draggable & Collapsible Camera Preview PiP
 * - Empirical HCI Usability Evaluation Sheet
 */

const EVAL_STORAGE_KEY = 'medgesture_hci_eval_trials_v1';
const THEME_STORAGE_KEY = 'medgesture_theme_v1';

export class WorkspaceControls {
  constructor(handlers) {
    this.handlers = handlers;

    // Header & Drawers
    this.studioRoot = document.getElementById('app');
    this.btnLibraryToggle = document.getElementById('btn-library-toggle');
    this.btnLibraryClose = document.getElementById('btn-library-close');
    this.libraryDrawer = document.getElementById('library-drawer');
    this.systemFilters = document.getElementById('system-filters');
    this.catalogHeading = document.getElementById('catalog-heading');
    this.catalogCount = document.getElementById('catalog-count');
    this.assetList = document.getElementById('asset-list');

    this.btnDevToggle = document.getElementById('btn-dev-toggle');
    this.btnDevClose = document.getElementById('btn-dev-close');
    this.devDrawer = document.getElementById('dev-drawer');

    // Theme
    this.btnThemeToggle = document.getElementById('btn-theme-toggle');
    this.iconMoon = document.getElementById('icon-theme-moon');
    this.iconSun = document.getElementById('icon-theme-sun');

    // Mode & Input buttons
    this.btnMode3D = document.getElementById('btn-mode-3d');
    this.btnMode2D = document.getElementById('btn-mode-2d');
    this.inputButtons = Array.from(document.querySelectorAll('[data-input]'));

    // Popovers & triggers
    this.btnViewsPopover = document.getElementById('btn-views-popover');
    this.btnDissectPopover = document.getElementById('btn-dissect-popover');
    this.btnQuizToggle = document.getElementById('btn-quiz-toggle');
    this.btn2DPopover = document.getElementById('btn-2d-popover');
    this.btnGesturesPopover = document.getElementById('btn-gestures-popover');
    this.btnOpenTutorialFromGuide = document.getElementById('btn-open-tutorial-from-guide');

    this.popovers = {
      views: { btn: this.btnViewsPopover, el: document.getElementById('popover-views') },
      dissect: { btn: this.btnDissectPopover, el: document.getElementById('popover-dissect') },
      adjust2d: { btn: this.btn2DPopover, el: document.getElementById('popover-2d') },
      gestures: { btn: this.btnGesturesPopover, el: document.getElementById('popover-gestures') },
    };
    this.openPopoverKey = null;

    // 3D Views & Dissection controls
    this.presetButtons = Array.from(document.querySelectorAll('.view-chip'));
    this.btnToggleAxes = document.getElementById('btn-toggle-axes');
    this.guideFistDesc = document.getElementById('guide-fist-desc');

    this.sliderExplode = document.getElementById('slider-explode');
    this.valExplode = document.getElementById('val-explode');
    this.explodeNote = document.getElementById('explode-note');
    this.btnClipToggle = document.getElementById('btn-clip-toggle');
    this.axisButtons = Array.from(document.querySelectorAll('.axis-chip'));
    this.sliderClipPos = document.getElementById('slider-clip-pos');
    this.valClipPos = document.getElementById('val-clip-pos');
    this.layersSection = document.getElementById('layers-section');
    this.layerList = document.getElementById('layer-list');
    this.btnLayersAll = document.getElementById('btn-layers-all');
    this.btnDissectReset = document.getElementById('btn-dissect-reset');
    this.btnDissectClose = document.getElementById('btn-dissect-close');

    // Anatomy Quiz Panel elements
    this.quizPanel = document.getElementById('quiz-panel');
    this.quizProgressBadge = document.getElementById('quiz-progress-badge');
    this.quizScoreBadge = document.getElementById('quiz-score-badge');
    this.quizActiveBody = document.getElementById('quiz-active-body');
    this.quizResultsBody = document.getElementById('quiz-results-body');
    this.quizPrompt = document.getElementById('quiz-prompt');
    this.quizHintText = document.getElementById('quiz-hint-text');
    this.quizFeedbackBanner = document.getElementById('quiz-feedback-banner');
    this.quizPendingName = document.getElementById('quiz-pending-name');
    this.btnQuizHint = document.getElementById('btn-quiz-hint');
    this.btnQuizConfirm = document.getElementById('btn-quiz-confirm');
    this.btnQuizClose = document.getElementById('btn-quiz-close');
    this.btnQuizRestart = document.getElementById('btn-quiz-restart');
    this.btnQuizDone = document.getElementById('btn-quiz-done');
    this.quizFinalScore = document.getElementById('quiz-final-score');
    this.quizFinalPct = document.getElementById('quiz-final-pct');
    this.quizResultsList = document.getElementById('quiz-results-list');

    // 2D controls
    this.sliderBrightness = document.getElementById('slider-brightness');
    this.valBrightness = document.getElementById('val-brightness');
    this.sliderContrast = document.getElementById('slider-contrast');
    this.valContrast = document.getElementById('val-contrast');
    this.slider2DZoom = document.getElementById('slider-2d-zoom');
    this.val2DZoom = document.getElementById('val-2d-zoom');

    // Sensitivity & Camera PiP
    this.sliderSensitivity = document.getElementById('slider-sensitivity');
    this.valSensitivity = document.getElementById('val-sensitivity');
    this.btnCameraToggle = document.getElementById('btn-camera-toggle');
    this.btnGesturePause = document.getElementById('btn-gesture-pause');
    this.btnPipEnable = document.getElementById('btn-pip-enable');
    this.btnPipCalibrate = document.getElementById('btn-pip-calibrate');
    this.btnPipMirror = document.getElementById('btn-pip-mirror');
    this.btnPipCollapse = document.getElementById('btn-pip-collapse');
    this.cameraPip = document.getElementById('camera-pip');
    this.pipDragHandle = document.getElementById('pip-drag-handle');

    // Global & Toolbar actions
    this.btnCalibrate = document.getElementById('btn-calibrate');
    this.btnOnboarding = document.getElementById('btn-onboarding');
    this.btnFullscreen = document.getElementById('btn-fullscreen');
    this.btnPrevItem = document.getElementById('btn-prev-item');
    this.btnNextItem = document.getElementById('btn-next-item');
    this.btnZoomIn = document.getElementById('btn-zoom-in');
    this.btnZoomOut = document.getElementById('btn-zoom-out');
    this.btnResetView = document.getElementById('btn-reset-view');

    this.axesVisible = false;
    this.mirrored = true;
    this.libraryOpen = false;
    this.devOpen = false;
    this.clipEnabled = false;
    this.clipAxis = 'axial';
    this.activeFilter = 'All';
    this.currentLayers = [];
    this.layerStates = new Map();
    this.theme = this._loadSavedTheme();

    this._bindWorkspaceEvents();
    this._initDraggablePiP();
    this.applyTheme(this.theme, false);
    this.evaluation = new UsabilityEvaluationSheet();
  }

  _loadSavedTheme() {
    try {
      const saved = localStorage.getItem(THEME_STORAGE_KEY);
      if (saved === 'dark' || saved === 'light') return saved;
    } catch {
      // Ignore storage errors
    }
    return 'light';
  }

  applyTheme(theme, notify = true) {
    this.theme = theme === 'dark' ? 'dark' : 'light';
    document.documentElement.setAttribute('data-theme', this.theme);
    this.iconMoon?.classList.toggle('is-hidden', this.theme === 'dark');
    this.iconSun?.classList.toggle('is-hidden', this.theme === 'light');
    try {
      localStorage.setItem(THEME_STORAGE_KEY, this.theme);
    } catch {
      // Ignore storage errors
    }
    if (notify) this.handlers.onThemeChange?.(this.theme);
  }

  toggleTheme() {
    this.applyTheme(this.theme === 'light' ? 'dark' : 'light', true);
  }

  setLibraryOpen(open) {
    this.libraryOpen = Boolean(open);
    this.libraryDrawer?.classList.toggle('is-closed', !this.libraryOpen);
    this.studioRoot?.classList.toggle('is-library-open', this.libraryOpen);
    this.btnLibraryToggle?.classList.toggle('is-open', this.libraryOpen);
    this.btnLibraryToggle?.setAttribute('aria-expanded', String(this.libraryOpen));
  }

  toggleLibrary() {
    this.setLibraryOpen(!this.libraryOpen);
  }

  setDevOpen(open) {
    this.devOpen = Boolean(open);
    this.devDrawer?.classList.toggle('is-closed', !this.devOpen);
    this.studioRoot?.classList.toggle('is-dev-open', this.devOpen);
    this.btnDevToggle?.classList.toggle('is-active', this.devOpen);
    this.btnDevToggle?.setAttribute('aria-expanded', String(this.devOpen));
  }

  toggleDevInspector() {
    this.setDevOpen(!this.devOpen);
  }

  closeAllPopovers() {
    this.openPopoverKey = null;
    Object.values(this.popovers).forEach(({ btn, el }) => {
      el?.classList.add('is-hidden');
      btn?.classList.remove('is-active');
    });
  }

  togglePopover(key) {
    const next = this.openPopoverKey === key ? null : key;
    this.closeAllPopovers();
    if (next && this.popovers[next]) {
      this.openPopoverKey = next;
      this.popovers[next].el?.classList.remove('is-hidden');
      this.popovers[next].btn?.classList.add('is-active');
    }
  }

  setPipCollapsed(collapsed) {
    this.cameraPip?.classList.toggle('is-collapsed', Boolean(collapsed));
    if (this.btnPipCollapse) {
      this.btnPipCollapse.textContent = collapsed ? 'Show' : 'Hide';
    }
  }

  _initDraggablePiP() {
    if (!this.cameraPip || !this.pipDragHandle) return;
    let dragging = false;
    let startX = 0;
    let startY = 0;
    let origLeft = 0;
    let origTop = 0;

    this.pipDragHandle.addEventListener('pointerdown', (e) => {
      if (e.target.closest('button')) return;
      dragging = true;
      const rect = this.cameraPip.getBoundingClientRect();
      startX = e.clientX;
      startY = e.clientY;
      origLeft = rect.left;
      origTop = rect.top;

      this.cameraPip.style.left = `${origLeft}px`;
      this.cameraPip.style.top = `${origTop}px`;
      this.cameraPip.style.right = 'auto';
      this.cameraPip.style.bottom = 'auto';
      this.cameraPip.classList.add('is-dragging');
      this.cameraPip.dataset.userDragged = '1';
      try {
        this.pipDragHandle.setPointerCapture?.(e.pointerId);
      } catch {
        // Ignore when synthetic pointer events have no active pointer id
      }
    });

    window.addEventListener('pointermove', (e) => {
      if (!dragging) return;
      const dx = e.clientX - startX;
      const dy = e.clientY - startY;
      const pipW = this.cameraPip.offsetWidth;
      const pipH = this.cameraPip.offsetHeight;
      const margin = 10;

      const nextLeft = Math.min(
        Math.max(margin, origLeft + dx),
        Math.max(margin, window.innerWidth - pipW - margin)
      );
      const nextTop = Math.min(
        Math.max(60, origTop + dy),
        Math.max(60, window.innerHeight - pipH - margin)
      );

      this.cameraPip.style.left = `${nextLeft}px`;
      this.cameraPip.style.top = `${nextTop}px`;
    });

    window.addEventListener('pointerup', () => {
      if (!dragging) return;
      dragging = false;
      this.cameraPip.classList.remove('is-dragging');
    });
  }

  _bindWorkspaceEvents() {
    this.btnLibraryToggle?.addEventListener('click', () => this.toggleLibrary());
    this.btnLibraryClose?.addEventListener('click', () => this.setLibraryOpen(false));
    this.btnDevToggle?.addEventListener('click', () => this.toggleDevInspector());
    this.btnDevClose?.addEventListener('click', () => this.setDevOpen(false));
    this.btnThemeToggle?.addEventListener('click', () => this.toggleTheme());

    this.btnMode3D?.addEventListener('click', () => this.handlers.onModeChange('3d'));
    this.btnMode2D?.addEventListener('click', () => this.handlers.onModeChange('2d'));

    this.inputButtons.forEach((btn) => {
      btn.addEventListener('click', () => this.handlers.onInputModeChange(btn.dataset.input));
    });

    // Popover toggles
    this.btnViewsPopover?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.togglePopover('views');
    });
    this.btnDissectPopover?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.togglePopover('dissect');
    });
    this.btn2DPopover?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.togglePopover('adjust2d');
    });
    this.btnGesturesPopover?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.togglePopover('gestures');
    });
    this.btnOpenTutorialFromGuide?.addEventListener('click', () => {
      this.closeAllPopovers();
      this.handlers.onOpenOnboarding();
    });

    // Quiz controls
    this.btnQuizToggle?.addEventListener('click', () => this.handlers.onToggleQuiz?.());
    this.btnQuizClose?.addEventListener('click', () => this.handlers.onStopQuiz?.());
    this.btnQuizDone?.addEventListener('click', () => this.handlers.onStopQuiz?.());
    this.btnQuizRestart?.addEventListener('click', () => this.handlers.onRestartQuiz?.());
    this.btnQuizConfirm?.addEventListener('click', () => this.handlers.onConfirmQuiz?.());
    this.btnQuizHint?.addEventListener('click', () => {
      this.quizHintText?.classList.toggle('is-hidden');
    });

    // Click outside dismisses open popovers cleanly (except Dissect stays open while rotating 3D canvas!)
    document.addEventListener('pointerdown', (e) => {
      if (!this.openPopoverKey || this.openPopoverKey === 'dissect') return;
      if (!e.target.closest('.studio-toolbar-wrap') && !e.target.closest('#popover-dissect')) {
        this.closeAllPopovers();
      }
    });

    this.presetButtons.forEach((btn) => {
      btn.addEventListener('click', () => {
        const view = btn.dataset.view;
        this.setActivePreset(view);
        this.handlers.onPresetView(view);
      });
    });

    this.btnToggleAxes?.addEventListener('click', () => {
      this.axesVisible = !this.axesVisible;
      this.btnToggleAxes.setAttribute('aria-pressed', String(this.axesVisible));
      this.handlers.onToggleAxes(this.axesVisible);
    });

    // Dissection controls: Exploded View
    this.sliderExplode?.addEventListener('input', (e) => {
      const pct = Number(e.target.value);
      if (this.valExplode) this.valExplode.textContent = `${pct}%`;
      this.handlers.onExplodeChange?.(pct / 100);
    });

    // Dissection controls: Cross-Section Slicing
    this.btnClipToggle?.addEventListener('click', () => {
      this.clipEnabled = !this.clipEnabled;
      this._syncClipToggleUI();
      this.handlers.onClippingChange?.({
        enabled: this.clipEnabled,
        axis: this.clipAxis,
        position: Number(this.sliderClipPos?.value || 0),
      });
    });

    this.axisButtons.forEach((btn) => {
      btn.addEventListener('click', () => {
        this.clipAxis = btn.dataset.axis || 'axial';
        this.axisButtons.forEach((b) =>
          b.classList.toggle('is-active', b.dataset.axis === this.clipAxis)
        );
        if (!this.clipEnabled) {
          this.clipEnabled = true;
          this._syncClipToggleUI();
        }
        this.handlers.onClippingChange?.({
          enabled: this.clipEnabled,
          axis: this.clipAxis,
          position: Number(this.sliderClipPos?.value || 0),
        });
      });
    });

    this.sliderClipPos?.addEventListener('input', (e) => {
      const pos = Number(e.target.value);
      if (this.valClipPos) this.valClipPos.textContent = pos.toFixed(2);
      if (!this.clipEnabled) {
        this.clipEnabled = true;
        this._syncClipToggleUI();
      }
      this.handlers.onClippingChange?.({
        enabled: this.clipEnabled,
        axis: this.clipAxis,
        position: pos,
      });
    });

    this.btnLayersAll?.addEventListener('click', () => {
      this.resetLayerTogglesUI();
      this.handlers.onShowAllLayers?.();
    });

    this.btnDissectReset?.addEventListener('click', () => {
      this.resetDissectUI();
      this.handlers.onResetDissection?.();
    });

    this.btnDissectClose?.addEventListener('click', () => {
      this.closeAllPopovers();
    });

    // 2D sliders
    this.sliderBrightness?.addEventListener('input', (e) => {
      const val = Number(e.target.value);
      if (this.valBrightness) this.valBrightness.textContent = `${val}%`;
      this.handlers.onBrightnessChange(val);
    });

    this.sliderContrast?.addEventListener('input', (e) => {
      const val = Number(e.target.value);
      if (this.valContrast) this.valContrast.textContent = `${val}%`;
      this.handlers.onContrastChange(val);
    });

    this.slider2DZoom?.addEventListener('input', (e) => {
      const pct = Number(e.target.value);
      if (this.val2DZoom) this.val2DZoom.textContent = `${pct}%`;
      this.handlers.on2DZoomChange(pct / 100);
    });

    // Sensitivity
    this.sliderSensitivity?.addEventListener('input', (e) => {
      const val = Number(e.target.value);
      if (this.valSensitivity) this.valSensitivity.textContent = `${val.toFixed(1)}x`;
      this.handlers.onSensitivityChange(val);
    });

    // Camera & gesture controls
    this.btnCameraToggle?.addEventListener('click', () => this.handlers.onToggleCamera());
    this.btnPipEnable?.addEventListener('click', () => this.handlers.onToggleCamera());
    this.btnGesturePause?.addEventListener('click', () => this.handlers.onToggleGesturePause());
    this.btnPipCalibrate?.addEventListener('click', () => this.handlers.onStartCalibration());

    this.btnPipMirror?.addEventListener('click', () => {
      this.mirrored = !this.mirrored;
      this.btnPipMirror.classList.toggle('is-active', this.mirrored);
      this.handlers.onMirrorChange(this.mirrored);
    });

    this.btnPipCollapse?.addEventListener('click', () => {
      const collapsed = this.cameraPip?.classList.contains('is-collapsed');
      this.setPipCollapsed(!collapsed);
    });

    // Global & toolbar actions
    this.btnCalibrate?.addEventListener('click', () => this.handlers.onStartCalibration());
    this.btnOnboarding?.addEventListener('click', () => this.handlers.onOpenOnboarding());
    this.btnFullscreen?.addEventListener('click', () => this.handlers.onToggleFullscreen());
    this.btnPrevItem?.addEventListener('click', () => this.handlers.onPrevItem());
    this.btnNextItem?.addEventListener('click', () => this.handlers.onNextItem());
    this.btnZoomIn?.addEventListener('click', () => this.handlers.onZoomStep(0.15));
    this.btnZoomOut?.addEventListener('click', () => this.handlers.onZoomStep(-0.15));
    this.btnResetView?.addEventListener('click', () => this.handlers.onResetView());
  }

  _syncClipToggleUI() {
    if (!this.btnClipToggle) return;
    this.btnClipToggle.setAttribute('aria-pressed', String(this.clipEnabled));
    this.btnClipToggle.textContent = this.clipEnabled ? 'Active' : 'Off';
  }

  /**
   * Configures Dissect popover controls for the currently loaded 3D specimen.
   */
  configureDissectionForModel({ supportsExplode, layers = [] }) {
    if (this.sliderExplode) {
      this.sliderExplode.disabled = !supportsExplode;
      this.sliderExplode.value = '0';
    }
    if (this.valExplode) this.valExplode.textContent = '0%';
    this.explodeNote?.classList.toggle('is-hidden', Boolean(supportsExplode));

    this.clipEnabled = false;
    this.clipAxis = 'axial';
    this._syncClipToggleUI();
    this.axisButtons.forEach((b) =>
      b.classList.toggle('is-active', b.dataset.axis === 'axial')
    );
    if (this.sliderClipPos) this.sliderClipPos.value = '0';
    if (this.valClipPos) this.valClipPos.textContent = '0.00';

    this.currentLayers = layers;
    this.layerStates.clear();
    layers.forEach((l) => this.layerStates.set(l.id, true));

    this.layersSection?.classList.toggle('is-hidden', layers.length === 0);
    this._renderLayerButtons();
  }

  _renderLayerButtons() {
    if (!this.layerList) return;
    this.layerList.innerHTML = '';
    this.currentLayers.forEach((layer) => {
      const visible = this.layerStates.get(layer.id) !== false;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `layer-toggle-btn${visible ? '' : ' is-off'}`;
      btn.dataset.layerId = layer.id;
      btn.setAttribute('aria-pressed', String(visible));
      btn.innerHTML = `
        <span class="layer-toggle-left">
          <span class="layer-dot" aria-hidden="true"></span>
          <span>${layer.label}</span>
        </span>
        <span class="layer-state-text">${visible ? 'Visible' : 'Hidden'}</span>
      `;
      btn.addEventListener('click', () => {
        const next = !(this.layerStates.get(layer.id) !== false);
        this.layerStates.set(layer.id, next);
        this._renderLayerButtons();
        this.handlers.onLayerToggle?.(layer.id, next);
      });
      this.layerList.appendChild(btn);
    });
  }

  resetLayerTogglesUI() {
    this.currentLayers.forEach((l) => this.layerStates.set(l.id, true));
    this._renderLayerButtons();
  }

  resetDissectUI() {
    if (this.sliderExplode) this.sliderExplode.value = '0';
    if (this.valExplode) this.valExplode.textContent = '0%';
    this.clipEnabled = false;
    this._syncClipToggleUI();
    if (this.sliderClipPos) this.sliderClipPos.value = '0';
    if (this.valClipPos) this.valClipPos.textContent = '0.00';
    this.resetLayerTogglesUI();
  }

  /**
   * Renders the Anatomy Identification Quiz top-center floating panel from AnatomyQuizManager state.
   */
  renderQuizState(snapshot) {
    const active = snapshot && snapshot.state !== 'idle';
    this.quizPanel?.classList.toggle('is-hidden', !active);
    this.studioRoot?.classList.toggle('is-quiz-open', Boolean(active));
    this.btnQuizToggle?.classList.toggle('is-active', Boolean(active));

    if (!active) return;

    const total = snapshot.totalQuestions || 0;
    const qNum = Math.min(total, snapshot.questionIndex + 1);
    if (this.quizProgressBadge) {
      this.quizProgressBadge.textContent =
        snapshot.state === 'completed' ? 'Completed' : `${qNum} / ${total}`;
    }
    if (this.quizScoreBadge) {
      this.quizScoreBadge.textContent = `Score ${snapshot.score}/${total}`;
    }

    const isDone = snapshot.state === 'completed';
    this.quizActiveBody?.classList.toggle('is-hidden', isDone);
    this.quizResultsBody?.classList.toggle('is-hidden', !isDone);

    if (!isDone && snapshot.question) {
      if (this.quizPrompt) this.quizPrompt.textContent = snapshot.question.prompt;
      if (this.quizHintText) {
        this.quizHintText.textContent = snapshot.question.hint || '';
        // Collapse hint cleanly on each new fresh question
        if (!snapshot.pendingSelection && !snapshot.lastOutcome) {
          this.quizHintText.classList.add('is-hidden');
        }
      }

      if (snapshot.state === 'feedback' && snapshot.lastOutcome) {
        const out = snapshot.lastOutcome;
        if (this.quizFeedbackBanner) {
          this.quizFeedbackBanner.classList.remove('is-hidden', 'is-correct', 'is-wrong');
          this.quizFeedbackBanner.classList.add(out.correct ? 'is-correct' : 'is-wrong');
          this.quizFeedbackBanner.textContent = out.correct
            ? `Correct · ${out.expectedName}`
            : `Selected ${out.selectedName} · Target was ${out.expectedName}`;
        }
        if (this.btnQuizConfirm) {
          this.btnQuizConfirm.disabled = false;
          this.btnQuizConfirm.textContent = 'Next';
        }
      } else {
        this.quizFeedbackBanner?.classList.add('is-hidden');
        if (this.quizPendingName) {
          this.quizPendingName.textContent = snapshot.pendingSelection
            ? `${snapshot.pendingSelection.name} · Thumbs up or Confirm`
            : 'Point & pinch a structure (or click)';
        }
        if (this.btnQuizConfirm) {
          this.btnQuizConfirm.disabled = !snapshot.pendingSelection;
          this.btnQuizConfirm.textContent = 'Confirm';
        }
      }
    } else if (isDone) {
      if (this.quizFinalScore) {
        this.quizFinalScore.textContent = `${snapshot.score} / ${total}`;
      }
      if (this.quizFinalPct) {
        this.quizFinalPct.textContent = `${snapshot.accuracyPercent}% accuracy · Thumbs up to restart`;
      }
      if (this.quizResultsList) {
        this.quizResultsList.innerHTML = snapshot.history
          .map(
            (item) => `
            <li class="quiz-result-item">
              <span>${item.targetName}</span>
              <span class="quiz-result-mark ${item.correct ? 'is-pass' : 'is-fail'}">
                ${item.correct ? '✓ Correct' : `✗ ${item.selectedName}`}
              </span>
            </li>`
          )
          .join('');
      }
    }
  }

  /**
   * Renders filterable specimen library cards inside the collapsible Library Drawer.
   */
  renderCatalog(mode, items, selectedId, onSelect) {
    if (this.catalogHeading) {
      this.catalogHeading.textContent =
        mode === '3d' ? 'Anatomical Library' : 'Medical Imaging Library';
    }

    const systems = ['All', ...Array.from(new Set(items.map((i) => i.system || 'General')))];
    if (!systems.includes(this.activeFilter)) {
      this.activeFilter = 'All';
    }

    if (this.systemFilters) {
      this.systemFilters.innerHTML = '';
      systems.forEach((sys) => {
        const chip = document.createElement('button');
        chip.type = 'button';
        chip.className = `filter-chip${sys === this.activeFilter ? ' is-active' : ''}`;
        chip.textContent = sys;
        chip.addEventListener('click', () => {
          this.activeFilter = sys;
          this.renderCatalog(mode, items, selectedId, onSelect);
        });
        this.systemFilters.appendChild(chip);
      });
    }

    const filtered =
      this.activeFilter === 'All'
        ? items
        : items.filter((i) => (i.system || 'General') === this.activeFilter);

    if (this.catalogCount) {
      this.catalogCount.textContent = String(filtered.length);
    }
    if (!this.assetList) return;

    this.assetList.innerHTML = '';
    filtered.forEach((item) => {
      const li = document.createElement('li');
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `library-card${item.id === selectedId ? ' is-selected' : ''}`;
      btn.setAttribute('role', 'option');
      btn.setAttribute('aria-selected', String(item.id === selectedId));
      btn.dataset.assetId = item.id;

      const swatchStyle = item.accentSwatch
        ? `style="background:${item.accentSwatch}2e;border-color:${item.accentSwatch}88"`
        : '';
      const monogram = (item.system || item.modality || '3D').slice(0, 3).toUpperCase();
      const desc = item.description || item.subtitle;

      btn.innerHTML = `
        <span class="specimen-swatch" ${swatchStyle}>${monogram}</span>
        <span class="library-card-copy">
          <span class="library-card-top">
            <span class="library-card-title">${item.name}</span>
            <span class="library-card-tag">${item.system || item.modality || ''}</span>
          </span>
          <span class="library-card-desc">${desc}</span>
        </span>
      `;
      btn.addEventListener('click', () => onSelect(item.id));
      li.appendChild(btn);
      this.assetList.appendChild(li);
    });
  }

  setWorkspaceModeUI(mode) {
    const is3D = mode === '3d';
    this.activeFilter = 'All';
    this.closeAllPopovers();

    this.studioRoot?.classList.toggle('is-2d-mode', !is3D);
    this.btnMode3D?.classList.toggle('is-active', is3D);
    this.btnMode3D?.setAttribute('aria-selected', String(is3D));
    this.btnMode2D?.classList.toggle('is-active', !is3D);
    this.btnMode2D?.setAttribute('aria-selected', String(!is3D));

    this.btnViewsPopover?.classList.toggle('is-hidden', !is3D);
    this.btnDissectPopover?.classList.toggle('is-hidden', !is3D);
    this.btnQuizToggle?.classList.toggle('is-hidden', !is3D);
    this.btn2DPopover?.classList.toggle('is-hidden', is3D);

    if (this.guideFistDesc) {
      this.guideFistDesc.textContent = is3D
        ? 'Grab & rotate 3D model'
        : 'Adjust brightness / contrast';
    }
  }

  setInputModeUI(inputMode) {
    this.inputButtons.forEach((btn) => {
      btn.classList.toggle('is-active', btn.dataset.input === inputMode);
    });
  }

  setActivePreset(viewName) {
    this.presetButtons.forEach((btn) => {
      btn.classList.toggle('is-active', btn.dataset.view === viewName);
    });
  }

  sync2DSliders({ brightness, contrast, zoomPercent }) {
    if (this.sliderBrightness && brightness !== undefined) {
      this.sliderBrightness.value = String(brightness);
      if (this.valBrightness) this.valBrightness.textContent = `${brightness}%`;
    }
    if (this.sliderContrast && contrast !== undefined) {
      this.sliderContrast.value = String(contrast);
      if (this.valContrast) this.valContrast.textContent = `${contrast}%`;
    }
    if (this.slider2DZoom && zoomPercent !== undefined) {
      this.slider2DZoom.value = String(zoomPercent);
      if (this.val2DZoom) this.val2DZoom.textContent = `${zoomPercent}%`;
    }
  }

  setCameraRunningUI(isRunning, interactionActive) {
    if (this.btnGesturePause) {
      this.btnGesturePause.disabled = !isRunning;
      this.btnGesturePause.textContent = interactionActive ? 'Pause' : 'Resume';
    }
  }
}

/**
 * Interactive HCI Usability Evaluation Sheet for measuring actual comparative
 * performance between Mouse and Gesture modalities. Stores only real recorded trials.
 */
export class UsabilityEvaluationSheet {
  constructor() {
    this.modal = document.getElementById('eval-modal');
    this.btnOpen = document.getElementById('btn-eval');
    this.btnClose = document.getElementById('btn-eval-close');
    this.btnStart = document.getElementById('btn-eval-start');
    this.btnSuccess = document.getElementById('btn-eval-success');
    this.btnFail = document.getElementById('btn-eval-fail');
    this.btnClear = document.getElementById('btn-eval-clear');
    this.btnExportCsv = document.getElementById('btn-eval-export-csv');
    this.btnExportJson = document.getElementById('btn-eval-export-json');

    this.timerDisplay = document.getElementById('eval-timer-display');
    this.summaryText = document.getElementById('eval-summary-text');
    this.tbody = document.getElementById('eval-tbody');

    this.participantInput = document.getElementById('eval-participant');
    this.modalitySelect = document.getElementById('eval-modality');
    this.taskSelect = document.getElementById('eval-task-select');
    this.errorsInput = document.getElementById('eval-errors');
    this.accidentalInput = document.getElementById('eval-accidental');
    this.attemptsInput = document.getElementById('eval-attempts');
    this.satisfactionInput = document.getElementById('eval-satisfaction');

    this.trials = this._loadTrials();
    this.runningStartMs = null;
    this.timerInterval = null;

    this._bindEvents();
    this.renderTable();
  }

  _loadTrials() {
    try {
      const raw = localStorage.getItem(EVAL_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {
      // Ignore storage errors
    }
    return [];
  }

  _saveTrials() {
    try {
      localStorage.setItem(EVAL_STORAGE_KEY, JSON.stringify(this.trials));
    } catch {
      // Ignore storage errors
    }
  }

  _bindEvents() {
    this.btnOpen?.addEventListener('click', () => this.open());
    this.btnClose?.addEventListener('click', () => this.close());
    this.btnStart?.addEventListener('click', () => this.startTrial());
    this.btnSuccess?.addEventListener('click', () => this.finishTrial(true));
    this.btnFail?.addEventListener('click', () => this.finishTrial(false));

    this.btnClear?.addEventListener('click', () => {
      this.trials = [];
      this._saveTrials();
      this.renderTable();
    });

    this.btnExportCsv?.addEventListener('click', () => this.exportCSV());
    this.btnExportJson?.addEventListener('click', () => this.exportJSON());
  }

  open() {
    this.modal?.classList.remove('is-hidden');
  }

  close() {
    this.modal?.classList.add('is-hidden');
  }

  toggle() {
    this.modal?.classList.toggle('is-hidden');
  }

  startTrial() {
    this.runningStartMs = performance.now();
    if (this.btnStart) this.btnStart.disabled = true;
    if (this.btnSuccess) this.btnSuccess.disabled = false;
    if (this.btnFail) this.btnFail.disabled = false;

    if (this.timerInterval) clearInterval(this.timerInterval);
    this.timerInterval = setInterval(() => {
      const elapsedSec = (performance.now() - this.runningStartMs) / 1000;
      if (this.timerDisplay) {
        this.timerDisplay.textContent = `${elapsedSec.toFixed(1)} s`;
      }
    }, 100);
  }

  finishTrial(success) {
    if (this.runningStartMs === null) return;
    const elapsedSec = Number(((performance.now() - this.runningStartMs) / 1000).toFixed(2));
    clearInterval(this.timerInterval);
    this.timerInterval = null;
    this.runningStartMs = null;

    const trial = {
      participantId: (this.participantInput?.value || 'P01').trim(),
      task: this.taskSelect?.value || 'T1',
      modality: this.modalitySelect?.value || 'gesture',
      completionTimeSec: elapsedSec,
      success,
      interactionErrors: Math.max(0, Number(this.errorsInput?.value) || 0),
      accidentalGestures: Math.max(0, Number(this.accidentalInput?.value) || 0),
      attempts: Math.max(1, Number(this.attemptsInput?.value) || 1),
      satisfaction: Math.min(5, Math.max(1, Number(this.satisfactionInput?.value) || 3)),
      recordedAt: new Date().toISOString(),
    };

    this.trials.push(trial);
    this._saveTrials();
    this.renderTable();

    if (this.btnStart) this.btnStart.disabled = false;
    if (this.btnSuccess) this.btnSuccess.disabled = true;
    if (this.btnFail) this.btnFail.disabled = true;
    if (this.timerDisplay) this.timerDisplay.textContent = '00.0 s';
  }

  renderTable() {
    if (!this.tbody) return;
    if (this.summaryText) {
      this.summaryText.textContent = `${this.trials.length} trial${this.trials.length === 1 ? '' : 's'} recorded`;
    }

    if (this.trials.length === 0) {
      this.tbody.innerHTML =
        '<tr class="eval-empty-row"><td colspan="9">No trials recorded yet. Start a task above to measure real performance.</td></tr>';
      return;
    }

    this.tbody.innerHTML = this.trials
      .map(
        (t) => `
      <tr>
        <td>${t.participantId}</td>
        <td>${t.task}</td>
        <td>${t.modality}</td>
        <td>${t.completionTimeSec.toFixed(2)}</td>
        <td>${t.success ? 'Pass' : 'Fail'}</td>
        <td>${t.interactionErrors}</td>
        <td>${t.accidentalGestures}</td>
        <td>${t.attempts}</td>
        <td>${t.satisfaction}/5</td>
      </tr>`
      )
      .join('');
  }

  exportCSV() {
    const headers = [
      'participantId',
      'task',
      'modality',
      'completionTimeSec',
      'success',
      'interactionErrors',
      'accidentalGestures',
      'attempts',
      'satisfaction',
      'recordedAt',
    ];
    const rows = [
      headers.join(','),
      ...this.trials.map((t) => headers.map((h) => JSON.stringify(t[h])).join(',')),
    ];
    this._downloadFile(rows.join('\n'), 'hci-usability-evaluation.csv', 'text/csv');
  }

  exportJSON() {
    const payload = {
      project: 'Touchless Gesture-Controlled 3D Medical Imaging Workspace',
      exportedAt: new Date().toISOString(),
      trialCount: this.trials.length,
      trials: this.trials,
    };
    this._downloadFile(
      JSON.stringify(payload, null, 2),
      'hci-usability-evaluation.json',
      'application/json'
    );
  }

  _downloadFile(content, filename, mimeType) {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }
}
