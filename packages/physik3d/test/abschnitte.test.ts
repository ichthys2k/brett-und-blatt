import { describe, expect, it } from 'vitest';
import { planSections } from '../src/sectionsLight';

const cfg = { size: 100, radius: 100, near: 30, keep: 150 };
const geladen = (keys: string[]) => new Map(keys.map((k) => [k, true]));

describe('Abschnitte planen (#2250)', () => {
  it('lädt am Start alles im Umkreis, unterwegs Nahes sofort und höchstens einen fernen dazu', () => {
    expect(planSections(cfg, 50, 50, new Map(), true).load).toHaveLength(9);
    // Mitten in (0,0): nur der eigene ist nah, dazu genau ein ferner.
    expect(planSections(cfg, 50, 50, new Map()).load.map((l) => l.key)).toContain('0,0');
    expect(planSections(cfg, 50, 50, new Map()).load).toHaveLength(2);
    // Kurz vor der Ecke: alle vier nahen.
    const ecke = planSections(cfg, 90, 90, new Map()).load.map((l) => l.key);
    expect(ecke).toEqual(expect.arrayContaining(['0,0', '1,0', '0,1', '1,1']));
  });

  it('entlädt erst jenseits von keep', () => {
    expect(planSections(cfg, 240, 50, geladen(['0,0'])).unload).toEqual([]);
    expect(planSections(cfg, 260, 50, geladen(['0,0'])).unload).toEqual(['0,0']);
    expect(planSections(cfg, Number.NaN, 50, geladen(['0,0']))).toEqual({ load: [], unload: [] });
  });
});
