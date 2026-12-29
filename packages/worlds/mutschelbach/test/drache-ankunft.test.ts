import { describe, expect, it } from 'vitest';
import { ABFLUG_AB, ABFLUG_DAUER, abflugLage, ankunftLage, ankunftSchritt, AUFSTIEG_AB, DAUER, DAUER_LUFT, fertig, figurGang, figurOrt, LANDUNG, SITZT_AB, neueAnkunft, type Ankunft } from '../src/drache/ankunft';
import type { Umgebung } from '../src/drache/flug';

const FLACH: Umgebung = { unter: () => 0, boden: () => 0, frei: () => true, hang: () => 0, grenze: 3000 };
const bei = (a: Ankunft, t: number, u = FLACH) => ankunftLage({ ...a, t }, u);

describe('Ankunft des Drachen', () => {
  it('kommt von hinten, fegt über den Kopf und setzt vor der Figur auf', () => {
    const a = neueAnkunft(0, 0, 0, 0, false);
    ankunftSchritt(a, FLACH, 0);
    expect(a.ziel).toEqual([0, 0, 7]);
    expect(bei(a, 0).z).toBeLessThan(-80);
    const ueber = bei(a, 1.15);
    expect(Math.hypot(ueber.x, ueber.z)).toBeLessThan(8);
    expect(ueber.y).toBeGreaterThan(4);
    const unten = bei(a, LANDUNG);
    expect([unten.x, unten.y, unten.z]).toEqual([0, 0, 7]);
    expect(unten.luft).toBe(false);
  });

  it('legt danach den Schwanz zur Figur, und sie läuft darüber in den Sattel', () => {
    const a = neueAnkunft(0, 0, 0, 1, false);
    ankunftSchritt(a, FLACH, 0);
    expect(Math.cos(bei(a, AUFSTIEG_AB).yaw - 1)).toBeCloseTo(1);
    expect(bei(a, AUFSTIEG_AB).schweifAb).toBe(1);
    expect(figurOrt({ ...a, t: 1 })).toEqual([0, 0, 0]);
    let vorher = figurOrt({ ...a, t: AUFSTIEG_AB });
    for (let t = AUFSTIEG_AB; t <= SITZT_AB; t += 1 / 60) {
      const p = figurOrt({ ...a, t });
      // Zu Fuß: keine Sprünge zwischen zwei Bildern.
      expect(Math.hypot(p[0] - vorher[0], p[1] - vorher[1], p[2] - vorher[2])).toBeLessThan(0.15);
      vorher = p;
    }
    const sattel = figurGang({ ...a, t: DAUER });
    expect(sattel.tut).toBe('sitzt');
    expect(Math.hypot(sattel.pos[0] - a.ziel[0], sattel.pos[2] - a.ziel[2])).toBeLessThan(0.5);
    expect(sattel.pos[1]).toBeGreaterThan(1.8);
  });

  it('fliegt nach dem Absteigen davon', () => {
    expect(abflugLage([0, 0, 0], 0, FLACH, ABFLUG_AB / 2)).toMatchObject({ x: 0, y: 0, z: 0, luft: false });
    const weg = abflugLage([0, 0, 0], 0, FLACH, ABFLUG_DAUER);
    expect(weg.z).toBeGreaterThan(60);
    expect(weg.y).toBeGreaterThan(15);
  });

  it('meldet jeden Augenblick genau einmal und bleibt über dem Gelände', () => {
    const berg: Umgebung = { ...FLACH, unter: (_, z) => (z < -20 ? 60 : 0) };
    const a = neueAnkunft(0, 0, 0, 0, false);
    const aus: string[] = [];
    while (!fertig(a)) {
      aus.push(...ankunftSchritt(a, berg, 1 / 60));
      const l = ankunftLage(a, berg);
      if (a.t < LANDUNG - 0.9) expect(l.y).toBeGreaterThanOrEqual(berg.unter(l.x, l.z));
    }
    expect(aus).toEqual(['vorbei', 'aufgesetzt', 'bruellen', 'aufsteigen']);
  });

  it('fängt die Figur in der Luft von unten auf', () => {
    const a = neueAnkunft(0, 200, 0, 0, true);
    expect(bei(a, 0).y).toBeLessThan(180);
    const da = bei(a, DAUER_LUFT);
    expect(Math.hypot(da.x, da.z)).toBeLessThan(0.1);
    expect(da.y).toBeCloseTo(198.8);
    expect(da.luft).toBe(true);
  });
});
