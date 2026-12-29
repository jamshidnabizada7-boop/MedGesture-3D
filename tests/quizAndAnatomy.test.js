import { describe, it, expect, vi, afterEach } from 'vitest';
import {
  getStructureInfo,
  getModelLayers,
  QUIZ_BANKS,
} from '../src/workspace/anatomyData.js';
import { AnatomyQuizManager } from '../src/workspace/quizManager.js';

describe('Anatomical Metadata Database & Layer Definitions', () => {
  it('resolves clinical names, layers, functions, and descriptions for Brain, Heart, and Lungs FMA nodes', () => {
    const cerebellum = getStructureInfo('brain', 'cerebellum');
    expect(cerebellum.name).toBe('Cerebellum');
    expect(cerebellum.layerId).toBe('hindbrain');
    expect(cerebellum.fn.length).toBeGreaterThan(20);
    expect(cerebellum.description.length).toBeGreaterThan(20);

    const aorta = getStructureInfo('heart', 'aortic-arch');
    expect(aorta.name).toBe('Aortic Arch');
    expect(aorta.layerId).toBe('vessels');

    const trachea = getStructureInfo('lungs', 'FMA7394');
    expect(trachea.name).toBe('Trachea');
    expect(trachea.layerId).toBe('airways');

    const rib = getStructureInfo('ribcage', 'rib_left_5');
    expect(rib.name).toBe('Left Rib 5');
    expect(rib.layerId).toBe('ribs');

    const femur = getStructureInfo('skeleton', 'Femur_l');
    expect(femur.name).toBe('Left Femur');
    expect(femur.layerId).toBe('lower-limbs');

    const skull = getStructureInfo('skull', 'CraniumMesh');
    expect(skull.name).toBe('Human Cranium & Mandible');
  });

  it('defines structured anatomical layers for every multi-part specimen', () => {
    expect(getModelLayers('brain').length).toBe(4);
    expect(getModelLayers('heart').length).toBe(3);
    expect(getModelLayers('lungs').length).toBe(3);
    expect(getModelLayers('ribcage').length).toBe(3);
    expect(getModelLayers('skeleton').length).toBe(4);
    expect(getModelLayers('skull').length).toBe(0);
  });

  it('provides verified quiz banks mapped to real GLB structure IDs', () => {
    for (const modelId of ['brain', 'heart', 'lungs', 'ribcage', 'skeleton']) {
      expect(QUIZ_BANKS[modelId].length).toBeGreaterThanOrEqual(4);
      for (const q of QUIZ_BANKS[modelId]) {
        expect(q.acceptedIds.length).toBeGreaterThan(0);
        const resolved = getStructureInfo(modelId, q.acceptedIds[0]);
        expect(resolved.name.length).toBeGreaterThan(2);
      }
    }
  });
});

describe('AnatomyQuizManager Gesture-Driven Lifecycle', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('completes a full quiz run with score tracking, immediate feedback, and restart via confirm', () => {
    vi.useFakeTimers();
    const snapshots = [];
    const quiz = new AnatomyQuizManager({
      onStateChange: (snap) => snapshots.push(snap),
    });

    expect(quiz.isModelQuizSupported('brain')).toBe(true);
    expect(quiz.isModelQuizSupported('skull')).toBe(false);

    expect(quiz.start('heart')).toBe(true);
    const total = quiz.getSnapshot().totalQuestions;
    expect(total).toBe(5);
    expect(quiz.getSnapshot().state).toBe('question');

    // Confirm without selecting anything returns null
    expect(quiz.confirmAnswer()).toBeNull();

    // Answer Q1..Q4 correctly, Q5 intentionally wrong
    for (let i = 0; i < total; i++) {
      const q = quiz.getCurrentQuestion();
      const chosenId = i < total - 1 ? q.acceptedIds[0] : 'wrong-structure-id';
      const chosenName = i < total - 1 ? q.targetName : 'Wrong Structure';

      expect(quiz.selectStructure({ id: chosenId, name: chosenName })).toBe(true);
      const outcome = quiz.confirmAnswer();
      expect(outcome.correct).toBe(i < total - 1);
      expect(quiz.getSnapshot().state).toBe('feedback');

      // Advance cleanly via auto-advance timer
      vi.advanceTimersByTime(1750);
    }

    const done = quiz.getSnapshot();
    expect(done.state).toBe('completed');
    expect(done.score).toBe(total - 1);
    expect(done.accuracyPercent).toBe(Math.round(((total - 1) / total) * 100));
    expect(done.history.length).toBe(total);

    // Thumbs Up confirm on completed screen restarts cleanly!
    const restartRes = quiz.confirmAnswer();
    expect(restartRes.restarted).toBe(true);
    expect(quiz.getSnapshot().state).toBe('question');
    expect(quiz.getSnapshot().score).toBe(0);
    expect(quiz.getSnapshot().questionIndex).toBe(0);
  });
});
