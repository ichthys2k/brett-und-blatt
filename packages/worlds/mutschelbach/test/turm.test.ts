import { describe, expect, it } from 'vitest';
import { buildWelt } from '../src/welt';
import { bauSperren } from '../src/bausperren';
import { BLOCK_B, SOCKEL, TAFEL, TURMPLATZ, TURM_PLAETZE, TURM_START, amTurmplatz, anTafel } from '../src/turm/platz';
import { TURM_STANDARD, turmSitzung } from '../src/turm/lauf';

describe('Turmplatz', () => {
  it('liegt auf freier, fast ebener Wiese', () => {
    const welt = buildWelt();
    const drin = welt.blocker.filter((b) => b.x1 > TURMPLATZ.x0 + 4 && b.x0 < TURMPLATZ.x1 - 4 && b.z1 > TURMPLATZ.z0 + 2 && b.z0 < TURMPLATZ.z1 - 2);
    expect(drin).toEqual([]);
    for (const [x, z] of [...SOCKEL, [TAFEL.x, TAFEL.z] as const]) expect(Math.abs(welt.relief.y(x, z))).toBeLessThan(0.6);
  });

  it('hat Sockel und Tafel auf dem Platz und ist für die Baustelle gesperrt', () => {
    expect(SOCKEL).toHaveLength(TURM_PLAETZE);
    for (const [x, z] of SOCKEL) expect(amTurmplatz(x, z)).toBe(true);
    expect(anTafel(TURM_START.x, TURM_START.z)).toBe(true);
    expect(bauSperren().some((s) => s.name === 'Turmplatz')).toBe(true);
  });

  it('deckt alle Sockel ab und lässt die gebaute Mauer im Süden frei', () => {
    for (const [, z] of SOCKEL) expect(z + BLOCK_B / 2 + 0.15).toBeLessThanOrEqual(TURMPLATZ.z1);
    // Südlichste freie Kante der in der Baustelle gebauten Mauer (Turmdächer, Stand 25.12.2026).
    expect(TURMPLATZ.z1).toBeLessThan(9.45);
  });

  it('beginnt eine Runde gegen Bots, ohne die Lösung zu verraten', () => {
    const sitzung = turmSitzung({ ...TURM_STANDARD, bots: 2, level: 'hard' }, 'probe');
    expect(sitzung.view(0).climbers).toHaveLength(3);
    expect(sitzung.legalMoves(0).map((m) => m.type)).toEqual(['pick', 'pick', 'pick']);
    expect(sitzung.submit(0, { type: 'pick', stage: 2 })).toBe(true);
    expect(sitzung.view(0).climbers[0]!.question?.answer).toBeNull();
    sitzung.dispose();
  });
});
