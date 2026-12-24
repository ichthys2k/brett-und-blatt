import { describe, expect, it } from 'vitest';
import { baueBiome } from '../src/biome';
import { BIOME } from '../src/biome/index';
import { fernOrte, FernKacheln } from '../src/fernKacheln';
import { Kollision } from '../src/kollision';
import { LANDSCHAFTEN } from '../src/landschaften';
import { baueNebenTore } from '../src/nebenwelt/tore';
import { WASSER_Y } from '../src/relief';
import { LEBENSARTEN, TIER_REVIERE, stelleTiere, tierLage, tierRaum } from '../src/tiere';
import { buildWelt } from '../src/welt';

const welt = buildWelt();
const zierde = [...baueBiome(welt, BIOME).blocker, ...fernOrte(welt).blocker, ...baueNebenTore(welt).blocker];
const fern = new FernKacheln(welt);
const raum = tierRaum(welt, zierde, fern);
const fest = new Kollision([...welt.blocker, ...zierde]);
const alle = TIER_REVIERE.map((r) => ({ r, tiere: stelleTiere(r, raum) }));

describe('Tiere in den Ländern (#2426)', () => {
  it('haben eindeutige Kennungen, liegen in ihrem Land und finden alle einen Platz', () => {
    expect(new Set(TIER_REVIERE.map((r) => r.id)).size).toBe(TIER_REVIERE.length);
    for (const { r, tiere } of alle) {
      const g = LANDSCHAFTEN.find((l) => l.id === r.land)!.gebiet;
      expect(tiere.length, r.id).toBe(r.n);
      for (const t of tiere) expect(t.x >= g.x0 && t.x <= g.x1 && t.z >= g.z0 && t.z <= g.z1, r.id).toBe(true);
    }
  });

  it('geben den Ländern ihre Tiere', () => {
    const je = (land: string) => [...new Set(TIER_REVIERE.filter((r) => r.land === land).map((r) => r.form))].sort();
    expect(je('echaz-auen')).toEqual(['ente', 'fisch', 'frosch', 'otter']);
    expect(je('sonnensteine')).toEqual(['eidechse', 'schildkroete', 'schlange']);
    expect(je('wueste')).toEqual(['eidechse', 'fennek', 'skorpion']);
  });

  it('bleiben auf ihrer ganzen Runde außerhalb von Bauten und am Boden bzw. im Wasser', () => {
    for (const { r, tiere } of alle) {
      const art = LEBENSARTEN[r.form];
      for (const t of tiere) {
        for (let sek = 0; sek < 200; sek += 0.7) {
          const l = tierLage(t, sek, raum.relief);
          const boden = raum.relief.y(l.x, l.z);
          if (art.ort === 'luft') {
            expect(l.y - boden, r.id).toBeGreaterThan(8);
            continue;
          }
          expect(fest.blocked(l.x, l.z, 0), r.id).toBe(false);
          expect(fern.belegt(l.x, l.z, 0), r.id).toBe(false);
          if (art.ort === 'wasser') {
            expect(boden, r.id).toBeLessThan(WASSER_Y - 0.3);
            expect(l.y, r.id).toBeGreaterThan(WASSER_Y - 0.4);
          } else {
            expect(boden, r.id).toBeGreaterThan(WASSER_Y);
            expect(l.y - boden, r.id).toBeGreaterThanOrEqual(-1e-6);
            expect(l.y - boden, r.id).toBeLessThan(0.5);
          }
        }
      }
    }
  }, 60_000);

  it('sind deterministisch und weichen Gebautem', () => {
    const r = TIER_REVIERE.find((e) => e.id === 'sonnensteine-eidechse-1')!;
    expect(stelleTiere(r, raum)).toEqual(alle.find((a) => a.r === r)!.tiere);
    const bemalt = tierRaum({ ...welt, relief: { ...welt.relief, boden: () => 'weg' as const } }, zierde);
    expect(stelleTiere(r, bemalt)).toEqual([]);
    const haus = { kit: 'fantasy-town-kit', model: 'planks', pos: [r.x, 0, r.z] as [number, number, number], scale: 8, from: 'bau' };
    const mit = stelleTiere(r, tierRaum({ ...welt, teile: [...welt.teile, haus] }, zierde));
    for (const t of mit) expect(Math.abs(t.x - r.x) > 4 || Math.abs(t.z - r.z) > 4).toBe(true);
  });
});
