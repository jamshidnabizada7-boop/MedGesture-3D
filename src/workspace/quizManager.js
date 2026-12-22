/**
 * quizManager.js
 *
 * Interactive Anatomy Identification Quiz state machine.
 * Designed to be completed entirely via hand gestures:
 * - Index finger points at 3D anatomical structures
 * - Pinch selects a structure (stages answer)
 * - Thumbs Up confirms the staged answer (or restarts when finished)
 * Also works identically via mouse click + Confirm button / Enter key.
 */

import { QUIZ_BANKS } from './anatomyData.js';

export class AnatomyQuizManager {
  constructor({ onStateChange } = {}) {
    this.onStateChange = onStateChange;
    this.state = 'idle'; // 'idle' | 'question' | 'feedback' | 'completed'
    this.modelId = null;
    this.questions = [];
    this.currentIndex = 0;
    this.score = 0;
    this.pendingSelection = null; // { id, name }
    this.lastOutcome = null; // { correct, selectedName, expectedName, acceptedIds }
    this.history = [];
    this.advanceTimer = null;
  }

  isModelQuizSupported(modelId) {
    return Array.isArray(QUIZ_BANKS[modelId]) && QUIZ_BANKS[modelId].length > 0;
  }

  isActive() {
    return this.state !== 'idle';
  }

  start(modelId) {
    const bank = QUIZ_BANKS[modelId];
    if (!bank || bank.length === 0) {
      return false;
    }

    this._clearTimer();
    this.modelId = modelId;
    this.questions = bank.map((q) => ({ ...q }));
    this.currentIndex = 0;
    this.score = 0;
    this.pendingSelection = null;
    this.lastOutcome = null;
    this.history = [];
    this.state = 'question';
    this._emit();
    return true;
  }

  restart() {
    if (!this.modelId) return false;
    return this.start(this.modelId);
  }

  stop() {
    this._clearTimer();
    this.state = 'idle';
    this.pendingSelection = null;
    this.lastOutcome = null;
    this._emit();
  }

  getCurrentQuestion() {
    if (this.state !== 'question' && this.state !== 'feedback') return null;
    return this.questions[this.currentIndex] || null;
  }

  /**
   * Stages a picked 3D anatomical structure as the student's candidate answer.
   */
  selectStructure(structureInfo) {
    if (this.state !== 'question' || !structureInfo?.id) return false;
    this.pendingSelection = {
      id: structureInfo.id,
      name: structureInfo.name,
    };
    this._emit();
    return true;
  }

  /**
   * Confirms the currently staged answer (via Thumbs Up gesture, Confirm button, or Enter).
   * Returns outcome object or null if nothing was staged.
   */
  confirmAnswer() {
    if (this.state === 'completed') {
      this.restart();
      return { restarted: true };
    }

    if (this.state === 'feedback') {
      this.nextQuestion();
      return { advanced: true };
    }

    if (this.state !== 'question' || !this.pendingSelection) {
      return null;
    }

    const q = this.questions[this.currentIndex];
    const correct = q.acceptedIds.includes(this.pendingSelection.id);
    if (correct) this.score += 1;

    this.lastOutcome = {
      correct,
      selectedId: this.pendingSelection.id,
      selectedName: this.pendingSelection.name,
      expectedName: q.targetName,
      acceptedIds: [...q.acceptedIds],
    };

    this.history.push({
      questionId: q.id,
      targetName: q.targetName,
      selectedName: this.pendingSelection.name,
      correct,
    });

    this.state = 'feedback';
    this._emit();

    // Auto-advance cleanly after 1.7s so gesture users don't get stuck
    this._clearTimer();
    this.advanceTimer = setTimeout(() => {
      if (this.state === 'feedback') {
        this.nextQuestion();
      }
    }, 1700);

    return this.lastOutcome;
  }

  nextQuestion() {
    this._clearTimer();
    if (this.state !== 'feedback') return;

    this.pendingSelection = null;
    this.lastOutcome = null;

    if (this.currentIndex + 1 >= this.questions.length) {
      this.state = 'completed';
    } else {
      this.currentIndex += 1;
      this.state = 'question';
    }
    this._emit();
  }

  getSnapshot() {
    const total = this.questions.length;
    return {
      state: this.state,
      modelId: this.modelId,
      questionIndex: this.currentIndex,
      totalQuestions: total,
      question: this.getCurrentQuestion(),
      pendingSelection: this.pendingSelection,
      lastOutcome: this.lastOutcome,
      score: this.score,
      accuracyPercent: total > 0 ? Math.round((this.score / total) * 100) : 0,
      history: [...this.history],
    };
  }

  _clearTimer() {
    if (this.advanceTimer !== null) {
      clearTimeout(this.advanceTimer);
      this.advanceTimer = null;
    }
  }

  _emit() {
    if (this.onStateChange) {
      this.onStateChange(this.getSnapshot());
    }
  }
}
