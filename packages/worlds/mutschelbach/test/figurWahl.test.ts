import { describe, expect, it } from 'vitest';
import { FIGUR_TOLERANZ, figurUnter, type FigurAufSchirm } from '../src/ui/figurWahl';

const figur = (id: string, x: number, tiefe: number): FigurAufSchirm => ({ id, kopf: [x, 100], fuss: [x, 200], tiefe });

describe('Figur antippen', () => {
  it('trifft Kopf, Bauch und Füße, nicht daneben', () => {
    for (const y of [100, 150, 200]) expect(figurUnter(300, y, [figur('a', 300, 5)])).toBe('a');
    expect(figurUnter(300 + FIGUR_TOLERANZ + 20, 150, [figur('a', 300, 5)])).toBeNull();
  });

  it('nimmt bei Überdeckung die nähere Figur', () => {
    expect(figurUnter(300, 150, [figur('fern', 300, 12), figur('nah', 305, 4)])).toBe('nah');
  });
});
