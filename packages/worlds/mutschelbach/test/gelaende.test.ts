import { describe, expect, it } from 'vitest';
import { KACHEL, STUFEN, baueKachel, stufeFuer } from '../src/gelaende';
import { buildRelief } from '../src/relief';
import { seedNumber } from '../src/rng';
import { bodenFelder } from '../src/umland';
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
      expect(netz.indices.length).toBe(netz.dreiecke * 3);
      expect(netz.indices.every((i) => i < netz.positions.length / 3)).toBe(true);
    }
  });

  it('gibt Kachelnachbarn an der Naht dieselbe Normale und Farbe', () => {
    const links = baueKachel(relief, seed, 3, 9, 4);
    const rechts = baueKachel(relief, seed, 4, 9, 4);
    const w = KACHEL / 4 + 1;
    for (let j = 0; j < w; j += 1) {
      const a = (j * w + w - 1) * 3;
      const b = j * w * 3;
      expect(links.normals.subarray(a, a + 3)).toEqual(rechts.normals.subarray(b, b + 3));
      expect(links.colors.subarray(a, a + 3)).toEqual(rechts.colors.subarray(b, b + 3));
    }
  });

  it('lässt einen Weg auch auf grobem Gitter nicht abreißen', () => {
    // Quer zur Landstraße nach Süden liegt auf jeder Gitterweite mindestens ein Punkt im Weg.
    for (const zelle of STUFEN) {
      for (let versatz = 0; versatz < zelle; versatz += 0.5) {
        let weg = false;
        for (let x = versatz - 32; x <= 32; x += zelle) if (bodenFelder(seed, x, 200, 0, 0, zelle)[3] > 0) weg = true;
        expect(weg).toBe(true);
      }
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
