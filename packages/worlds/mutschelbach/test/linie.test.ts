import { describe, expect, it } from 'vitest';
import { linienAbstand } from '../src/linie';

describe('Abstand zu einem Linienzug', () => {
  it('findet auch mit übersprungenen Bündeln genau den nächsten Abschnitt', () => {
    const linie = Array.from({ length: 40 }, (_, i) => [i * 17, Math.sin(i * 0.7) * 60] as const);
    const einzeln = (x: number, z: number) => Math.min(...linie.slice(1).map((b, i) => linienAbstand(x, z, [linie[i]!, b])));
    for (let x = -80; x <= 740; x += 23) for (let z = -140; z <= 140; z += 19) expect(linienAbstand(x, z, linie)).toBeCloseTo(einzeln(x, z), 9);
  });

  it('ist ohne Abschnitt unendlich weit', () => {
    expect(linienAbstand(0, 0, [[1, 1]])).toBe(Infinity);
  });
});
