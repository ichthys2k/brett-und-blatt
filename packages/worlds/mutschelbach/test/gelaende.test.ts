import { describe, expect, it } from 'vitest';
import { KACHEL, STUFEN, baueKachel, stufeFuer } from '../src/gelaende';
import { buildRelief } from '../src/relief';
import { seedNumber } from '../src/rng';
import { SPAWN, WELT_SEED } from '../src/spec';

const relief = buildRelief(WELT_SEED);
const seed = seedNumber(WELT_SEED);

describe('Gelände-Netz', () => {
  it('baut je Stufe die erwartete Dreieckszahl ohne ungültige Werte', () => {
    for (const stufe of STUFEN) {
      const n = KACHEL / stufe;
      const netz = baueKachel(relief, seed, 0, 5, stufe);
      expect(netz.dreiecke).toBe(2 * n * n + 8 * n);
      expect(netz.positions.every(Number.isFinite)).toBe(true);
      expect(netz.colors.every((c) => c >= 0 && c <= 1)).toBe(true);
    }
  });

  it('bleibt rund um die Figur im Dreiecksbudget (Handy)', () => {
    let summe = 0;
    const weite = 820;
    for (let cx = Math.floor((SPAWN[0] - weite) / KACHEL); cx <= Math.floor((SPAWN[0] + weite) / KACHEL); cx += 1) {
      for (let cz = Math.floor((SPAWN[1] - weite) / KACHEL); cz <= Math.floor((SPAWN[1] + weite) / KACHEL); cz += 1) {
        const dist = Math.hypot((cx + 0.5) * KACHEL - SPAWN[0], (cz + 0.5) * KACHEL - SPAWN[1]);
        if (dist > weite) continue;
        const n = KACHEL / stufeFuer(dist);
        summe += 2 * n * n + 8 * n;
      }
    }
    expect(summe).toBeLessThan(110_000);
  });

  it('Echaz ist schmal: wenige Meter Wasser breit', () => {
    let breite = 0;
    for (let x = -5; x <= 5; x += 0.5) if (relief.y(300 + x * 0, 316 + x) < -0.45) breite += 0.5;
    expect(breite).toBeLessThan(14);
    expect(breite).toBeGreaterThan(3);
  });
});

describe('Gelände mit Feinarbeit', () => {
  it('nimmt das Meterraster nur nahe bearbeitetem Gelände', async () => {
    const { kachelStufe } = await import('../src/gelaende');
    const mit = { ...relief, bearbeitet: () => true };
    expect(kachelStufe(mit, 0, 0, 30)).toBe(1);
    expect(kachelStufe(mit, 0, 0, 200)).toBe(4);
    expect(kachelStufe(relief, 0, 0, 30)).toBe(2);
  });
});
