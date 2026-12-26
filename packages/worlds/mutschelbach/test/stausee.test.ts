import { describe, expect, it } from 'vitest';
import { LAKE_CREST } from '@brett-und-blatt/game-tower-climb';
import { DAMM_HOEHE, GRUND_Y, KRONE_Y, SEE, SEEWEG, imStausee, seeLage, seePunkt, stauseeHoehe } from '../src/stausee/form';
import { SEE_PLAETZE, SEE_SOCKEL, SEE_START, STOCK_H } from '../src/stausee/platz';
import { ACHALM } from '../src/geografie';
import { buildRelief } from '../src/relief';
import { seeConfig, SEE_STANDARD, seeSitzung } from '../src/stausee/lauf';

describe('Stausee', () => {
  it('lässt alles außerhalb unberührt und liegt nordöstlich der Achalm, abseits der Stadt', () => {
    expect(stauseeHoehe(0, 0, 7)).toBe(7);
    expect(stauseeHoehe(SEE.x + 300, SEE.z, 33)).toBe(33);
    for (let grad = 0; grad < 360; grad += 5) {
      const [x, z] = seePunkt((grad * Math.PI) / 180, 8);
      expect(Math.hypot(x, z)).toBeGreaterThan(500);
      expect(Math.hypot(x - ACHALM.x, z - ACHALM.z)).toBeGreaterThan(150);
    }
  });

  it('hat einen flachen Grund und eine Krone, die 24 Stockwerke darüber liegt', () => {
    expect(stauseeHoehe(SEE.x, SEE.z, 40)).toBeCloseTo(GRUND_Y);
    const [x, z] = seePunkt(Math.PI, 4);
    expect(stauseeHoehe(x, z, 40)).toBeCloseTo(KRONE_Y);
    expect(STOCK_H * LAKE_CREST).toBeCloseTo(DAMM_HOEHE);
  });

  it('hat 32 Turmplätze im Becken mit Abstand zueinander', () => {
    expect(SEE_SOCKEL).toHaveLength(SEE_PLAETZE);
    for (const [i, [x, z]] of SEE_SOCKEL.entries()) {
      expect(seeLage(x, z).d).toBeLessThan(-15);
      for (const [a, b] of SEE_SOCKEL.slice(i + 1)) expect(Math.hypot(x - a, z - b)).toBeGreaterThan(3);
    }
    expect(imStausee(SEE_START.x, SEE_START.z, 0)).toBe(true);
  });

  it('ist auf dem Weg hinauf zu Fuß begehbar', () => {
    const relief = buildRelief();
    for (let i = 1; i < SEEWEG.length; i += 1) {
      const [ax, az] = SEEWEG[i - 1]!;
      const [bx, bz] = SEEWEG[i]!;
      const n = Math.ceil(Math.hypot(bx - ax, bz - az) / 2);
      for (let k = 0; k < n; k += 1) {
        const p = (t: number) => relief.y(ax + (bx - ax) * t, az + (bz - az) * t);
        expect(Math.abs(p((k + 1) / n) - p(k / n))).toBeLessThan(1.6);
      }
    }
  });

  it('startet eine Runde mit 32 Plätzen', () => {
    const wahl = { ...SEE_STANDARD, bots: 99 };
    expect(seeConfig(wahl, 's').seats).toHaveLength(SEE_PLAETZE);
    const s = seeSitzung(wahl, 's');
    expect(s.view(0).climbers).toHaveLength(SEE_PLAETZE);
    expect(s.view(0).lake).toBeDefined();
    s.dispose();
  });
});
