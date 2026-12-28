import { describe, expect, it } from 'vitest';
import { buildRelief } from '../src/relief';
import { TRAUF_H, traufAnteil, traufFelsen, traufKante, traufProfil, traufWald } from '../src/trauf';

describe('Albtrauf', () => {
  it('hat flachen Fuß, steile Wand und ebene Hochfläche', () => {
    expect(traufProfil(0, -150)).toBe(0);
    expect(traufProfil(0, -6) - traufProfil(0, -16)).toBeGreaterThan(15);
    expect(traufProfil(0, 30)).toBeCloseTo(TRAUF_H, 5);
  });

  it('lässt die Steige ohne Wand hinauf', () => {
    for (let d = -150; d < 40; d += 4) expect(traufProfil(-430, d + 4) - traufProfil(-430, d)).toBeLessThan(4);
  });

  it('ändert den Umkreis der Stadt und das Land hinter der Kante nicht', () => {
    for (let x = -900; x <= 900; x += 20) {
      for (let z = 0; z <= 1400; z += 20) if (Math.hypot(x, z) <= 950 || z - traufKante(x) >= 150) expect(traufAnteil(x, z), `${x}/${z}`).toBe(0);
    }
  });

  it('stellt Wald und Felsen nur an den Trauf und die Berge davor, überall gleich', () => {
    const wald = traufWald();
    const felsen = traufFelsen();
    expect(wald.length).toBeGreaterThan(3000);
    expect(wald.length).toBeLessThan(9000);
    expect(felsen.length).toBeGreaterThan(20);
    expect(traufWald()).toEqual(wald);
    const r = buildRelief();
    // Die Felsen zeigen hangabwärts; in engen Tälern liegt gegenüber schon der nächste Hang.
    const richtig = felsen.filter((f) => r.y(f.x - f.vor[0] * 18, f.z - f.vor[1] * 18) > r.y(f.x + f.vor[0] * 25, f.z + f.vor[1] * 25) + 10);
    expect(richtig.length / felsen.length).toBeGreaterThan(0.85);
  });
});
