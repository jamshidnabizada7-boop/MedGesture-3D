/**
 * mouseController.js
 *
 * Accessible mouse, pointer, wheel, and keyboard controls providing a complete
 * conventional alternative for every action in 3D Anatomy and 2D Imaging modes.
 */

export class MouseController {
  constructor({ viewportElement, getWorkspaceMode, getInputMode, actions }) {
    this.viewport = viewportElement;
    this.getWorkspaceMode = getWorkspaceMode;
    this.getInputMode = getInputMode;
    this.actions = actions;

    this.isDragging = false;
    this.dragButton = 0;
    this.shiftDrag = false;
    this.lastX = 0;
    this.lastY = 0;

    this._onPointerDown = this._onPointerDown.bind(this);
    this._onPointerMove = this._onPointerMove.bind(this);
    this._onPointerUp = this._onPointerUp.bind(this);
    this._onWheel = this._onWheel.bind(this);
    this._onDoubleClick = this._onDoubleClick.bind(this);
    this._onContextMenu = this._onContextMenu.bind(this);
    this._onKeyDown = this._onKeyDown.bind(this);

    this._bind();
  }

  _bind() {
    this.viewport.addEventListener('pointerdown', this._onPointerDown);
    window.addEventListener('pointermove', this._onPointerMove);
    window.addEventListener('pointerup', this._onPointerUp);
    this.viewport.addEventListener('wheel', this._onWheel, { passive: false });
    this.viewport.addEventListener('dblclick', this._onDoubleClick);
    this.viewport.addEventListener('contextmenu', this._onContextMenu);
    window.addEventListener('keydown', this._onKeyDown);
  }

  _isPointerTargetOverlay(target) {
    return Boolean(
      target.closest(
        '.studio-header, .floating-drawer, .studio-toolbar-wrap, .popover-dissect, .camera-pip, .quiet-status-pill, .anatomy-info-card, .quiz-panel, .viewport-overlay, .modal-backdrop, button, input, select'
      )
    );
  }

  _onPointerDown(e) {
    if (this._isPointerTargetOverlay(e.target)) return;
    if (this.getInputMode() === 'gesture' && e.button !== 0) return;

    this.isDragging = true;
    this.dragButton = e.button;
    this.shiftDrag = e.shiftKey;
    this.lastX = e.clientX;
    this.lastY = e.clientY;
    this.viewport.style.cursor = 'grabbing';
  }

  _onPointerMove(e) {
    if (!this.isDragging) return;

    const dx = e.clientX - this.lastX;
    const dy = e.clientY - this.lastY;
    this.lastX = e.clientX;
    this.lastY = e.clientY;

    const mode = this.getWorkspaceMode();
    const isSecondary =
      this.dragButton === 2 || this.dragButton === 1 || this.shiftDrag || e.shiftKey;

    if (mode === '3d') {
      if (isSecondary) {
        this.actions.pan3D?.(dx * 0.0052, -dy * 0.0052);
      } else {
        this.actions.rotate3D?.(dx * 0.0085, dy * 0.0085);
      }
    } else {
      if (isSecondary) {
        this.actions.adjust2DWindow?.(-dy * 0.65, dx * 0.65);
      } else {
        this.actions.pan2D?.(dx, dy);
      }
    }
  }

  _onPointerUp() {
    if (!this.isDragging) return;
    this.isDragging = false;
    this.viewport.style.cursor = '';
  }

  _onWheel(e) {
    if (this._isPointerTargetOverlay(e.target)) return;
    e.preventDefault();
    const factor = e.deltaY < 0 ? 0.1 : -0.1;
    this.actions.zoomByFactor?.(factor);
  }

  _onDoubleClick(e) {
    if (this._isPointerTargetOverlay(e.target)) return;
    this.actions.resetView?.();
    this.actions.onToast?.('View reset', 'info');
  }

  _onContextMenu(e) {
    if (!this._isPointerTargetOverlay(e.target)) {
      e.preventDefault();
    }
  }

  _onKeyDown(e) {
    const tag = e.target?.tagName?.toLowerCase();
    if (tag === 'input' || tag === 'textarea' || tag === 'select') return;

    switch (e.key) {
      case 'Escape':
        this.actions.closeOverlays?.();
        break;
      case 'l':
      case 'L':
        this.actions.toggleLibrary?.();
        break;
      case 'x':
      case 'X':
        this.actions.toggleDissect?.();
        break;
      case 'q':
      case 'Q':
        this.actions.toggleQuiz?.();
        break;
      case 'Enter':
        this.actions.confirmSelection?.();
        break;
      case 'd':
      case 'D':
        this.actions.toggleDevInspector?.();
        break;
      case 't':
      case 'T':
        this.actions.toggleTheme?.();
        break;
      case 'r':
      case 'R':
        this.actions.resetView?.();
        this.actions.onToast?.('View reset', 'info');
        break;
      case 'f':
      case 'F':
        this.actions.toggleFullscreen?.();
        break;
      case 'c':
      case 'C':
        this.actions.startCalibration?.();
        break;
      case 'e':
      case 'E':
        this.actions.toggleEvaluation?.();
        break;
      case 'm':
      case 'M':
        this.actions.toggleWorkspaceMode?.();
        break;
      case '?':
        this.actions.openOnboarding?.();
        break;
      case ' ':
        e.preventDefault();
        this.actions.toggleGesturePause?.();
        break;
      case 'ArrowLeft':
      case '[':
        this.actions.prevItem?.();
        break;
      case 'ArrowRight':
      case ']':
        this.actions.nextItem?.();
        break;
      case '+':
      case '=':
        this.actions.zoomByFactor?.(0.14);
        break;
      case '-':
      case '_':
        this.actions.zoomByFactor?.(-0.14);
        break;
      case '1':
        this.actions.setPresetView?.('front');
        break;
      case '2':
        this.actions.setPresetView?.('rear');
        break;
      case '3':
        this.actions.setPresetView?.('left');
        break;
      case '4':
        this.actions.setPresetView?.('right');
        break;
      case '5':
        this.actions.setPresetView?.('top');
        break;
      case '6':
        this.actions.setPresetView?.('bottom');
        break;
      default:
        break;
    }
  }

  dispose() {
    this.viewport.removeEventListener('pointerdown', this._onPointerDown);
    window.removeEventListener('pointermove', this._onPointerMove);
    window.removeEventListener('pointerup', this._onPointerUp);
    this.viewport.removeEventListener('wheel', this._onWheel);
    this.viewport.removeEventListener('dblclick', this._onDoubleClick);
    this.viewport.removeEventListener('contextmenu', this._onContextMenu);
    window.removeEventListener('keydown', this._onKeyDown);
  }
}
