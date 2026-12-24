import { describe, expect, it } from 'vitest';
import { EFFEKT_MAX, EffektVorrat } from '../src/effekte/light';

describe('Effekte', () => {
  it('altern weg und überschreiten die Höchstzahl nie', () => {
    const v = new EffektVorrat({ zufall: () => 0.5 });
    for (let i = 0; i < 10; i += 1) v.konfetti([0, 1, 0]);
    expect(v.teilchen.length).toBeGreaterThan(0);
    expect(v.teilchen.length).toBeLessThanOrEqual(EFFEKT_MAX);
    for (let i = 0; i < 200; i += 1) v.schritt(0.05);
    expect(v.teilchen.length).toBe(0);
  });

  it('wackelt mit reduzierter Bewegung nicht', () => {
    const v = new EffektVorrat({ ruhig: true });
    v.stoss(1);
    expect(v.kameraVersatz(0.3).every((n) => n === 0)).toBe(true);
    const w = new EffektVorrat();
    w.stoss(1);
    expect(Math.hypot(...w.kameraVersatz(0.31))).toBeGreaterThan(0);
    for (let i = 0; i < 20; i += 1) w.schritt(0.05);
    expect(w.kameraVersatz(0.31).every((n) => n === 0)).toBe(true);
  });
});
