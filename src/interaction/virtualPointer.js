/**
 * virtualPointer.js
 *
 * Complete touchless virtual-cursor interaction bridge for DOM controls and 3D WebGL raycasting.
 *
 * Ensures every control in MedGesture 3D is reliably operable via hand gestures alone:
 * - Magnetic proximity hit-testing (10px halo) around buttons, chips, cards, sliders & tabs
 * - Continuous Pinch-and-Drag scrubbing for range sliders (Explode, Cross-Section, 2D Adjust, Sensitivity)
 * - Touchless cycling for native <select> dropdowns & <input type="number"> controls
 * - Context-aware Two-Finger Drag scrolling over Library, Inspector, Layers, Quiz & Modals
 * - Auto-dismissal of temporary popovers when pinching outside them
 * - 5-point radial tolerance raycasting for slender 3D anatomical structures (coronaries, bronchi)
 * - Clear hover, press, and confirmation visual feedback states
 */

const INTERACTIVE_SELECTOR =
  'button:not(:disabled), input:not(:disabled), select:not(:disabled), [role="option"], [role="tab"]';

const SCROLLABLE_SELECTOR =
  '.library-list, .drawer-scroll, .layer-list, .quiz-results-list, .modal-body, .eval-table-wrap';

const PANEL_BLOCKER_SELECTOR =
  '.studio-header, .floating-drawer, .studio-toolbar-wrap, .popover-dissect, .camera-pip, .quiet-status-pill, .anatomy-info-card, .quiz-panel, .modal-backdrop';

const PROXIMITY_OFFSETS = [
  [0, 0],
  [9, 0],
  [-9, 0],
  [0, 9],
  [0, -9],
  [7, 7],
  [-7, 7],
  [7, -7],
  [-7, -7],
];

function clamp(val, min, max) {
  return Math.min(max, Math.max(min, val));
}

function getReadableLabel(el) {
  if (!el) return '';
  const aria = el.getAttribute('aria-label');
  if (aria) return aria.trim();

  if (el.tagName === 'INPUT' && el.id) {
    const lbl = document.querySelector(`label[for="${el.id}"]`);
    if (lbl?.textContent) return lbl.textContent.trim();
  }

  if (el.classList.contains('library-card')) {
    const title = el.querySelector('.library-card-title');
    if (title?.textContent) return title.textContent.trim();
  }

  if (el.classList.contains('layer-toggle-btn')) {
    const span = el.querySelector('.layer-toggle-left span:last-child');
    if (span?.textContent) return span.textContent.trim();
  }

  const text = (el.textContent || '').replace(/\s+/g, ' ').trim();
  if (text && text.length <= 28) return text;
  const titleAttr = el.getAttribute('title');
  if (titleAttr) return titleAttr.split('(')[0].trim();
  return '';
}

export class VirtualPointerController {
  constructor({
    scene3D,
    viewport3D,
    feedback,
    controls,
    getWorkspaceMode,
    isQuizActive,
    onClear3DSelection,
  }) {
    this.scene3D = scene3D;
    this.viewport3D = viewport3D;
    this.feedback = feedback;
    this.controls = controls;
    this.getWorkspaceMode = getWorkspaceMode;
    this.isQuizActive = isQuizActive;
    this.onClear3DSelection = onClear3DSelection;

    this.hoveredEl = null;
    this.activeSlider = null;
    this.pressTimer = null;
    this.last3DHoverMs = 0;
    this.last3DHoverX = -999;
    this.last3DHoverY = -999;
    this.last3DHoverInfo = null;
  }

  _clearHover() {
    if (this.hoveredEl) {
      this.hoveredEl.classList.remove('is-virtual-hover');
      this.hoveredEl = null;
    }
  }

  _setHover(el) {
    if (this.hoveredEl === el) return;
    this._clearHover();
    if (el) {
      this.hoveredEl = el;
      el.classList.add('is-virtual-hover');
    }
  }

  _flashPressed(el) {
    if (!el) return;
    el.classList.add('is-virtual-pressed');
    setTimeout(() => {
      el.classList.remove('is-virtual-pressed');
    }, 190);
  }

  /**
   * Resolves the top-most interactive DOM element at (x, y) with a 9px magnetic proximity halo
   * so mid-air fingertip aiming near button edges never misses into the background.
   */
  findTargetAt(x, y) {
    const directEl = document.elementFromPoint(x, y);
    if (directEl) {
      const directInteractive = directEl.closest(INTERACTIVE_SELECTOR);
      if (directInteractive) {
        return { el: directEl, interactive: directInteractive };
      }
    }

    // Probe a compact ring around (x, y) for nearby interactive controls (Fitts's Law assist)
    let bestInteractive = null;
    let bestDist = Infinity;

    for (let i = 1; i < PROXIMITY_OFFSETS.length; i++) {
      const [ox, oy] = PROXIMITY_OFFSETS[i];
      const probe = document.elementFromPoint(x + ox, y + oy);
      if (!probe) continue;
      const cand = probe.closest(INTERACTIVE_SELECTOR);
      if (!cand) continue;

      const r = cand.getBoundingClientRect();
      const clampedX = clamp(x, r.left, r.right);
      const clampedY = clamp(y, r.top, r.bottom);
      const edgeDist = Math.hypot(x - clampedX, y - clampedY);
      if (edgeDist < bestDist && edgeDist <= 11) {
        bestDist = edgeDist;
        bestInteractive = cand;
      }
    }

    return { el: directEl, interactive: bestInteractive };
  }

  _isOver3DCanvas(el) {
    if (this.getWorkspaceMode() !== '3d') return false;
    if (!el) return false;
    if (el.closest(PANEL_BLOCKER_SELECTOR)) return false;
    return el === this.scene3D.getCanvas() || el === this.viewport3D;
  }

  /**
   * Updates virtual cursor position, hover states (DOM + 3D), and target label.
   */
  move(x, y, visible, pinching = false) {
    if (!visible) {
      this.endSliderScrub();
      this._clearHover();
      this.last3DHoverInfo = null;
      this.feedback.setVirtualCursor(0, 0, false, false, false, '');
      return;
    }

    if (this.activeSlider) {
      this._setHover(this.activeSlider);
      const label = getReadableLabel(this.activeSlider);
      this.feedback.setVirtualCursor(x, y, true, true, true, label, true);
      return;
    }

    const { el, interactive } = this.findTargetAt(x, y);
    let overTarget = false;
    let cursorLabel = '';

    if (interactive) {
      this._setHover(interactive);
      overTarget = true;
      cursorLabel = getReadableLabel(interactive);
      this.last3DHoverInfo = null;
      if (this.getWorkspaceMode() === '3d') {
        this.scene3D.clearHover?.();
      }
    } else {
      this._clearHover();
      if (this._isOver3DCanvas(el)) {
        const now = performance.now();
        const moved = Math.hypot(x - this.last3DHoverX, y - this.last3DHoverY);
        if (now - this.last3DHoverMs >= 65 && moved >= 3) {
          this.last3DHoverMs = now;
          this.last3DHoverX = x;
          this.last3DHoverY = y;
          this.last3DHoverInfo = this.scene3D.hoverAtScreenPoint(x, y, false);
        }
        if (this.last3DHoverInfo) {
          overTarget = true;
          cursorLabel = this.isQuizActive()
            ? 'Pinch to select'
            : this.last3DHoverInfo.name;
        }
      } else {
        this.last3DHoverInfo = null;
      }
    }

    this.feedback.setVirtualCursor(x, y, true, pinching, overTarget, cursorLabel, false);
  }

  /**
   * Applies horizontal pointer X to a range slider accurately and emits input event.
   */
  _applySliderX(slider, screenX) {
    const rect = slider.getBoundingClientRect();
    const t = clamp((screenX - rect.left) / Math.max(rect.width, 1), 0, 1);
    const min = Number(slider.min || 0);
    const max = Number(slider.max || 100);
    const step = Number(slider.step || 1);
    const raw = min + t * (max - min);
    const snapped = Math.round((raw - min) / step) * step + min;
    const clamped = clamp(Number(snapped.toFixed(4)), min, max);
    if (String(clamped) !== slider.value) {
      slider.value = String(clamped);
      slider.dispatchEvent(new Event('input', { bubbles: true }));
    }
    return clamped;
  }

  scrubSlider(screenX) {
    if (!this.activeSlider) return false;
    this._applySliderX(this.activeSlider, screenX);
    return true;
  }

  endSliderScrub() {
    if (this.activeSlider) {
      this.activeSlider.classList.remove('is-virtual-pressed');
      this.activeSlider = null;
    }
  }

  /**
   * Executes a touchless Pinch selection at (x, y) over UI controls OR 3D anatomical meshes.
   */
  selectAt(x, y) {
    const { el, interactive } = this.findTargetAt(x, y);
    this.feedback.triggerCursorClickRipple?.();

    // Auto-dismiss temporary bottom popovers when pinching outside them
    const openKey = this.controls?.openPopoverKey;
    if (openKey && openKey !== 'dissect') {
      const targetCheck = interactive || el;
      if (!targetCheck?.closest('.studio-toolbar-wrap')) {
        this.controls.closeAllPopovers();
      }
    }

    if (interactive) {
      // 1. Range sliders: set value immediately AND engage smooth Pinch-and-Drag scrubbing
      if (interactive.tagName === 'INPUT' && interactive.type === 'range') {
        this.activeSlider = interactive;
        interactive.classList.add('is-virtual-pressed');
        this._applySliderX(interactive, x);
        return { kind: 'slider', scrubbingSlider: true, element: interactive };
      }

      // 2. Native <select> dropdowns: cycle cleanly to next option (since programmatic click cannot open OS popup)
      if (interactive.tagName === 'SELECT') {
        this._flashPressed(interactive);
        const count = interactive.options?.length || 0;
        if (count > 0) {
          interactive.selectedIndex = (interactive.selectedIndex + 1) % count;
          interactive.dispatchEvent(new Event('change', { bubbles: true }));
          const chosen = interactive.options[interactive.selectedIndex]?.textContent?.trim();
          if (chosen) this.feedback.showToast(chosen, 'info', 1400);
        }
        return { kind: 'select', scrubbingSlider: false, element: interactive };
      }

      // 3. Number inputs: increment cleanly within [min, max]
      if (interactive.tagName === 'INPUT' && interactive.type === 'number') {
        this._flashPressed(interactive);
        const min = interactive.min !== '' ? Number(interactive.min) : 0;
        const max = interactive.max !== '' ? Number(interactive.max) : 10;
        const cur = Number(interactive.value || min);
        const next = cur >= max ? min : cur + 1;
        interactive.value = String(next);
        interactive.dispatchEvent(new Event('input', { bubbles: true }));
        interactive.dispatchEvent(new Event('change', { bubbles: true }));
        return { kind: 'number', scrubbingSlider: false, element: interactive };
      }

      // 4. All buttons, tabs, library cards, layer toggles, quiz actions, close buttons
      this._flashPressed(interactive);
      interactive.click();
      return { kind: 'ui', scrubbingSlider: false, element: interactive };
    }

    // 5. 3D Anatomical Structure Raycast Picking (with radial tolerance for thin vessels/bronchi)
    if (this._isOver3DCanvas(el)) {
      const selected = this.scene3D.selectAtScreenPoint(x, y, true);
      if (selected) {
        return { kind: '3d', scrubbingSlider: false, structure: selected };
      }
      if (!this.isQuizActive()) {
        this.onClear3DSelection?.();
      }
      return { kind: 'canvas-empty', scrubbingSlider: false };
    }

    return { kind: 'none', scrubbingSlider: false };
  }

  /**
   * Context-aware Two-Finger Drag scrolling when hovering over scrollable drawers or modals.
   * Returns true if a UI list consumed the scroll so the 3D scene behind it stays steady.
   */
  scrollAt(x, y, deltaY) {
    const el = document.elementFromPoint(x, y);
    if (!el) return false;
    const scroller = el.closest(SCROLLABLE_SELECTOR);
    if (!scroller) return false;
    if (scroller.scrollHeight <= scroller.clientHeight + 2) return false;

    scroller.scrollTop += deltaY;
    return true;
  }
}
