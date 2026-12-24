import { describe, expect, it } from 'vitest';
import { figureSvg, Rng } from '../src';
import { drawingTasks } from '../src/drawing-tasks';

describe('Zeichenaufgaben', () => {
  it('haben alle eine zeichenbare Musterlösung', () => {
    for (const task of drawingTasks(Rng.fromSeed('zeichnen'))) {
      expect(figureSvg(task.drawing!), task.question).toContain('<svg');
    }
  });
});
