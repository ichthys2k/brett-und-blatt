import { describe, expect, it } from 'vitest';
import { SITZ_FIGUR, SPUR, amSeil, imUmlauf, inKabine, kabineZu, stuetzenBis, trasse, umlaufLaenge } from '../src/schlitten/gondel';

const t = trasse((x, z) => Math.max(0, z - 966) * 0.5 + 0 * x);

describe('Seilbahn', () => {
  it('führt den Umlauf ohne Sprünge um beide Räder', () => {
    const ganz = umlaufLaenge(t);
    let vorher = imUmlauf(t, -1);
    for (let w = 0; w < ganz + 1; w += 1) {
      const k = imUmlauf(t, w);
      expect(Math.hypot(k.x - vorher.x, k.y - vorher.y, k.z - vorher.z)).toBeLessThan(2);
      expect(Math.abs(Math.sin((k.dreh - vorher.dreh) / 2))).toBeLessThan(0.3);
      vorher = k;
    }
  });

  it('hängt die Kabine seitlich genau am Seil', () => {
    const mitte = amSeil(t, 100);
    const k = imUmlauf(t, 100);
    expect(Math.hypot(k.x - mitte.x, k.z - mitte.z)).toBeCloseTo(SPUR);
    expect(k.y).toBeCloseTo(mitte.y);
  });

  it('findet zu einem sitzenden Mitspieler die Kabine', () => {
    for (const w of [20, t.laenge / 2, t.laenge - 20]) {
      const k = kabineZu(t, inKabine(imUmlauf(t, w), SITZ_FIGUR))!;
      expect(Math.hypot(k.x - imUmlauf(t, w).x, k.z - imUmlauf(t, w).z)).toBeLessThan(1);
    }
    expect(kabineZu(t, [0, 0, 0])).toBeNull();
  });

  it('zählt die Stützen beim Vorbeifahren', () => {
    expect(stuetzenBis(t, 0)).toBe(0);
    expect(stuetzenBis(t, t.laenge)).toBe(t.punkte.length - 2);
  });
});
