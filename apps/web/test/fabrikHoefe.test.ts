/* Höfe in der Fabrik (#2577): Zäune und Ackerstücke geben den Hof-Häusern ihre Zahl. */
import { BUILDING } from '@brett-und-blatt/fabrik';
import { createWorksite } from '@brett-und-blatt/werkort';
import { DIG_VERSIONS, digPlace, holeSpielWelt } from '@brett-und-blatt/world-mutschelbach';
import { describe, expect, it } from 'vitest';
import { applyMove, openFactory, putFactory, type SharedFactory } from '@brett-und-blatt/fabrik-gelaende/shared/factory';

const welt = holeSpielWelt();
const ground = digPlace(welt.relief.abbau ? { ...welt, relief: welt.relief.abbau.grund } : welt);
const NOW = 1_700_000_000_000;

function open(): SharedFactory {
  const opened = openFactory(createWorksite('gruppe'), ground, DIG_VERSIONS, NOW, 'empty');
  if (!opened.ok) throw new Error(opened.reason);
  return opened.factory;
}

/** Ecke eines freien, baubaren Quadrats dieser Seite auf dem ersten Platz, auf dem es eines gibt. */
function free(f: SharedFactory, size: number): { area: number; at: (x: number, y: number) => number } {
  for (let area = 0; area < f.works.hills.length; area++) {
    const hill = f.works.hills[area]!;
    const { side } = hill.area;
    for (let y0 = 2; y0 + size < side - 2; y0++) for (let x0 = 2; x0 + size < side - 2; x0++) {
      const at = (x: number, y: number) => (y0 + y) * side + x0 + x;
      let ok = true;
      for (let y = 0; y < size && ok; y++) for (let x = 0; x < size && ok; x++) {
        const cell = at(x, y);
        ok = !hill.site.blocked[cell] && !hill.site.owner[cell] && !hill.water.includes(cell) && cell !== hill.intake
          && typeof hill.foresee(BUILDING.shaft, cell) !== 'string';
      }
      // Auch das Haus muss dort stehen können.
      const house = ok && hill.foresee(BUILDING['sheep-pen'], at(1, 1));
      if (house && typeof house !== 'string' && house.at === at(1, 1)) return { area, at };
    }
  }
  throw new Error('Kein freier Platz.');
}

/** Rand eines Quadrats mit `size` Feldern Seite. */
const ring = (at: (x: number, y: number) => number, size: number): number[] =>
  Array.from({ length: size }, (_, i) => [at(i, 0), at(i, size - 1), at(0, i), at(size - 1, i)]).flat();

const houseOf = (f: SharedFactory, area: number, type: number) => [...f.works.hills[area]!.site.buildings.values()].find((b) => b.type.id === type)!;

describe('Höfe', () => {
  it('ein geschlossener Zaun gibt dem Schafgehege Tiere, eine Lücke nimmt sie wieder', () => {
    const f = open();
    const { area, at } = free(f, 10);
    expect(applyMove(f, { k: 'house', area, type: BUILDING['sheep-pen'], at: at(1, 1), ware: -1 })).toMatchObject({ ok: true });
    expect(houseOf(f, area, BUILDING['sheep-pen']).herd).toBe(0);
    expect(applyMove(f, { k: 'shafts', area, cells: ring(at, 10), type: BUILDING.fence })).toMatchObject({ ok: true });
    // 8 × 8 innen, 4 Felder belegt das Haus: 60 Felder, 6 je Schaf.
    expect(houseOf(f, area, BUILDING['sheep-pen']).herd).toBe(10);
    const gap = applyMove(f, { k: 'demolish', area, cells: [at(5, 0)] });
    if (!gap.ok || !gap.undo) throw new Error('kein Abriss');
    expect(houseOf(f, area, BUILDING['sheep-pen']).herd).toBe(0);
    expect(applyMove(f, gap.undo)).toMatchObject({ ok: true });
    expect(houseOf(f, area, BUILDING['sheep-pen']).herd).toBe(10);
    // Gespeichert und geladen bleibt die Zahl.
    const stored = putFactory(createWorksite('gruppe'), f, DIG_VERSIONS);
    if (!stored.ok) throw new Error('nicht gesichert');
    const again = openFactory(stored.worksite, ground, DIG_VERSIONS, NOW, 'empty');
    if (!again.ok) throw new Error(again.reason);
    expect(houseOf(again.factory, area, BUILDING['sheep-pen']).herd).toBe(10);
  });

  it('der bestellte Acker zählt die Ackerstücke, die an ihm hängen', () => {
    const f = open();
    const { area, at } = free(f, 8);
    expect(applyMove(f, { k: 'house', area, type: BUILDING['farm-field'], at: at(1, 1), ware: -1 })).toMatchObject({ ok: true });
    const cells = [at(3, 1), at(4, 1), at(5, 1), at(3, 2), at(6, 6)];
    expect(applyMove(f, { k: 'shafts', area, cells, type: BUILDING['field-plot'] })).toMatchObject({ ok: true });
    expect(houseOf(f, area, BUILDING['farm-field']).herd).toBe(4);
  });
});
