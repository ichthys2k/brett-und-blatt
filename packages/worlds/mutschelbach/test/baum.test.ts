// Probe `baum=neu`: Dreiecksbudgets je Stufe, gleiches Ergebnis bei gleichem Aufruf, Flächen richtig herum.
import { describe, expect, it } from 'vitest';
import { baumEigen, baumForm, dreiecke, type Art, type Ferne, type Guete } from '../src/baum/form';
import { NEUE_BAEUME, stufungFuer } from '../src/baum/wahl';

const BUDGET: Record<Guete, Record<Ferne, readonly [number, number]>> = {
  hoch: { nah: [800, 2000], mittel: [120, 250], fern: [30, 60] },
  normal: { nah: [400, 800], mittel: [120, 250], fern: [30, 60] },
  spar: { nah: [150, 300], mittel: [12, 40], fern: [12, 40] },
};
const ARTEN: readonly Art[] = ['buche', 'fichte'];

describe('Comic-Bäume', () => {
  it('sind ohne Testschalter aus', () => {
    expect(NEUE_BAEUME).toBe(false);
  });

  for (const art of ARTEN) {
    for (const [guete, stufen] of Object.entries(BUDGET) as [Guete, (typeof BUDGET)['hoch']][]) {
      for (const [ferne, [min, max]] of Object.entries(stufen) as [Ferne, readonly [number, number]][]) {
        it(`${art} ${guete} ${ferne}: ${min} bis ${max} Dreiecke`, () => {
          const g = baumForm(art, ferne, guete);
          expect(dreiecke(g)).toBeGreaterThanOrEqual(min);
          expect(dreiecke(g)).toBeLessThanOrEqual(max);
          for (const name of ['position', 'normal', 'color', 'aLeaf']) expect([...g.getAttribute(name).array].every(Number.isFinite)).toBe(true);
          expect([...baumForm(art, ferne, guete).getAttribute('position').array]).toEqual([...g.getAttribute('position').array]);
        });
      }
    }
  }

  it('zeigen mit fast allen Flächen in die Richtung ihrer Normalen', () => {
    for (const art of ARTEN) {
      const g = baumForm(art, 'nah', 'normal');
      const [p, n, index] = [g.getAttribute('position'), g.getAttribute('normal'), g.getIndex()!];
      let passt = 0;
      for (let t = 0; t < index.count; t += 3) {
        const [a, b, c] = [index.getX(t), index.getX(t + 1), index.getX(t + 2)];
        const u = [p.getX(b) - p.getX(a), p.getY(b) - p.getY(a), p.getZ(b) - p.getZ(a)] as const;
        const v = [p.getX(c) - p.getX(a), p.getY(c) - p.getY(a), p.getZ(c) - p.getZ(a)] as const;
        const f = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]] as const;
        const s = [0, 1, 2].reduce((sum, i) => sum + f[i]! * (n.getComponent(a, i) + n.getComponent(b, i) + n.getComponent(c, i)), 0);
        if (s > 0) passt += 1;
      }
      expect(passt / (index.count / 3)).toBeGreaterThan(0.9);
    }
  });

  it('unterscheiden sich je nach Stelle, immer gleich', () => {
    expect(baumEigen(12.5, -300)).toEqual(baumEigen(12.5, -300));
    expect(baumEigen(12.5, -300)).not.toEqual(baumEigen(18.7, -300));
  });

  it('wählen auf Spargeräten nur zwei Stufen', () => {
    expect(stufungFuer(true, true, 1)).toMatchObject({ guete: 'spar', nah: 24, mittel: 24 });
    expect(stufungFuer(false, true, 1)).toMatchObject({ nah: 26, mittel: 55 });
    expect(stufungFuer(false, false, 2).guete).toBe('hoch');
  });
});
