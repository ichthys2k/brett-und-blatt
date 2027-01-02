import { Rng } from '@brett-und-blatt/engine';
import { describe, expect, it } from 'vitest';
import { bodyDrawing, COLUMNS, countOf, countOptions, PAINT_KINDS, paintedCount, paintedFaces, paintOptions, RULE_OPTIONS, ROWS, ruleOf } from '../src/lib/wuerfelEcke';

describe('angemalter Würfel', () => {
  it('zählt wie das Durchzählen aller kleinen Würfel', () => {
    for (let n = 2; n <= 10; n++) {
      const counted = [0, 0, 0, 0];
      for (let x = 0; x < n; x++) for (let y = 0; y < n; y++) for (let z = 0; z < n; z++) counted[paintedFaces(n, x, y, z)]!++;
      for (const kind of PAINT_KINDS) expect(paintedCount(n, kind)).toBe(counted[kind]);
    }
  });

  it('bietet fünf verschiedene Zahlen mit der richtigen an', () => {
    const rng = Rng.fromSeed('wuerfel');
    for (let n = 3; n <= 10; n++)
      for (const kind of PAINT_KINDS) {
        const options = paintOptions(rng, n, kind);
        expect(new Set(options).size).toBe(5);
        expect(options).toContain(paintedCount(n, kind));
      }
  });
});

describe('n-Eck-Tabelle', () => {
  it('erfüllt Eulers Satz und bietet die richtige Zahl und Regel an', () => {
    for (const shape of ['Prisma', 'Pyramide'] as const)
      for (const n of ROWS) {
        expect(countOf(shape, 'Ecken', n) - countOf(shape, 'Kanten', n) + countOf(shape, 'Flächen', n)).toBe(2);
        for (const column of COLUMNS) {
          expect(countOptions(n)).toContain(countOf(shape, column, n));
          expect(RULE_OPTIONS).toContain(ruleOf(shape, column));
        }
      }
  });

  it('zeichnet so viele Ecken und Kanten, wie die Tabelle sagt', () => {
    for (const shape of ['Prisma', 'Pyramide'] as const)
      for (const n of ROWS) {
        const { lines, corners } = bodyDrawing(shape, n);
        expect(corners).toHaveLength(countOf(shape, 'Ecken', n));
        expect(lines).toHaveLength(countOf(shape, 'Kanten', n));
        expect(lines.some((l) => l.hidden)).toBe(true);
      }
  });
});
