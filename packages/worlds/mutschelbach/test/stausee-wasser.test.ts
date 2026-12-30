import { describe, expect, it } from 'vitest';
import { GREIF_STATIONEN, buildWelt, greifHorste } from '../src';
import { GRUND_Y, INNEN, KRONE_Y, SEE, seeLage } from '../src/stausee/form';
import { SEE_HOECHSTE, SEE_SOCKEL, STOCK_H, seeSpiegel } from '../src/stausee/platz';

const runde = { aktiv: true, reitet: false, wasserIst: 6 };

describe('Stausee', () => {
  it('hat keinen Greifenhorst im Becken oder auf der Innenwand', () => {
    const plaetze = GREIF_STATIONEN.find((s) => s.id === 'stausee')!.plaetze;
    for (const [x, z] of plaetze) expect(seeLage(x, z).d).toBeGreaterThan(INNEN + 2);
  });

  it('zeigt den Horst oben auf der Dammkrone', () => {
    const horst = greifHorste(buildWelt()).find((h) => h.id === 'stausee')!;
    expect([horst.x, horst.z]).toEqual([886, -24]);
    expect(horst.y).toBe(KRONE_Y);
  }, 60_000);

  it('hat während einer Runde für Ausgeschiedene schwimmbares Wasser', () => {
    const [x, z] = SEE_SOCKEL[0]!;
    expect(seeSpiegel(runde, x, z)).toBeCloseTo(GRUND_Y + 6 * STOCK_H);
    expect(seeSpiegel({ ...runde, wasserIst: 99 }, x, z)).toBeCloseTo(GRUND_Y + SEE_HOECHSTE * STOCK_H);
  });

  it('hat keines ohne Runde, ohne Wasser, außerhalb oder für die Figur auf ihrem Turm', () => {
    expect(seeSpiegel({ ...runde, aktiv: false }, SEE.x, SEE.z)).toBeNull();
    expect(seeSpiegel({ ...runde, reitet: true }, SEE.x, SEE.z)).toBeNull();
    expect(seeSpiegel({ ...runde, wasserIst: -3 }, SEE.x, SEE.z)).toBeNull();
    expect(seeSpiegel(runde, SEE.x + 80, SEE.z)).toBeNull();
  });
});
