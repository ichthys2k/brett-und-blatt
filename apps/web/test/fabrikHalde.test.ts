import { BUILDING, WARE, heightsFrom, saveFactory, tipTrouble } from '@brett-und-blatt/fabrik';
import { HEAP_STEP, heapCapacity } from '@brett-und-blatt/gelaende';
import { createWorksite, loadWorksite, saveWorksite } from '@brett-und-blatt/werkort';
import { DIG_VERSIONS, digPlace, holeSpielWelt } from '@brett-und-blatt/world-mutschelbach';
import { describe, expect, it } from 'vitest';
import { HANG, HEAP_FILLED, HEAP_KEEP, Hill, TAL, givesSoil, quarryRecipe, type Ground } from '@brett-und-blatt/fabrik-gelaende/hill';
import { restoreWorks, storeWorks } from '@brett-und-blatt/fabrik-gelaende/save';
import { applyMove } from '@brett-und-blatt/fabrik-gelaende/shared/factory';
import { isFactoryMove, type FactoryMove } from '@brett-und-blatt/fabrik-gelaende/shared/moves';
import { Works } from '@brett-und-blatt/fabrik-gelaende/works';

const ground: Ground = digPlace(holeSpielWelt());
const NOW = 1_800_000_000_000;
const cell = (x: number, y: number): number => y * HANG.side + x;
const HEAP = cell(46, 60);

const house = (hill: Hill, key: keyof typeof BUILDING, x: number, y: number, ware = -1, recipe?: number): string | null =>
  hill.build({ art: 'haus', type: BUILDING[key], feld: cell(x, y), ware, ...(recipe === undefined ? {} : { recipe }) });
const of = (hill: Hill, key: string) => [...hill.site.buildings.values()].find((b) => b.type.key === key)!;

/** Steinbruch mit Abraum, darunter eine Sortierweiche: Erde geradeaus zur Kippe an der Halde, der Stein zum Ziel. */
function soilWorks(): Works {
  const works = new Works(new Hill(ground), ground);
  const hill = works.hills[0]!;
  expect(hill.markHeap(HEAP, 4)).toBeNull();
  const heap = hill.heaps[0]!;
  expect(house(hill, 'quarry', 46, 40, -1, quarryRecipe(true))).toBeNull();
  expect(house(hill, 'sorter', 46, 46, WARE.soil)).toBeNull();
  expect(house(hill, 'tip', 46, heap.y - 2)).toBeNull();
  expect(house(hill, 'target', 56, 45)).toBeNull();
  expect(hill.connect(cell(46, 40), cell(46, 46))).toBeNull();
  expect(hill.connect(cell(46, 46), cell(46, heap.y - 2))).toBeNull();
  expect(hill.connect(cell(46, 46), cell(56, 45))).toBeNull();
  return works;
}

/** Höhe über dem Rand je Punkt der Halde. */
function rise(hill: Hill): number[] {
  const h = hill.heaps[0]!;
  const out: number[] = [];
  for (let b = h.y / 2; b <= (h.y + h.height) / 2; b++) for (let a = h.x / 2; a <= (h.x + h.width) / 2; a++) out.push(hill.cm(a, b) - hill.cm(h.x / 2, h.y / 2));
  return out;
}

const inStep = (hill: Hill): void => expect(hill.site.heights).toEqual(heightsFrom(hill.dig, hill.area.origin.i, hill.area.origin.j, hill.area.side, hill.area.side));

function roundTrip(works: Works): Works {
  const stored = storeWorks(createWorksite('mia'), works, DIG_VERSIONS, NOW);
  if (!stored.ok) throw new Error(stored.reason);
  const read = loadWorksite(saveWorksite(stored.worksite), DIG_VERSIONS);
  if (!read.ok) throw new Error(read.reason);
  const back = restoreWorks(read.worksite, ground, DIG_VERSIONS);
  if (!back.ok) throw new Error(back.reason);
  expect(back.emptied).toEqual([]);
  return back.works;
}

describe('Halde in der Fabrik im Gelände', () => {
  it('lässt die saubere Förderung die Vorgabe und nennt das Abraum-Rezept', () => {
    expect(quarryRecipe(true)).not.toBe(quarryRecipe(false));
    const hill = new Hill(ground);
    expect(house(hill, 'quarry', 46, 40)).toBeNull();
    expect(givesSoil(of(hill, 'quarry'))).toBe(false);
  });

  it('füllt sich über Sortierweiche und Kippe, wächst sichtbar und staut sich voll', () => {
    const works = soilWorks();
    const hill = works.hills[0]!;
    expect(hill.heaps).toMatchObject([{ width: 8, height: 8, amount: 0, limit: heapCapacity(4, 4) }]);
    expect(Math.max(...rise(hill).map(Math.abs))).toBeLessThanOrEqual(10);
    works.skip(20 * 300);
    const part = hill.heaps[0]!.amount;
    expect(part).toBeGreaterThan(5);
    expect(part).toBeLessThan(hill.heaps[0]!.limit);
    expect(Math.max(...rise(hill))).toBeGreaterThan(20);
    works.skip(20 * 1500);
    hill.pitState();
    const heap = hill.heaps[0]!;
    expect([heap.amount, tipTrouble(hill.site, of(hill, 'tip')), hill.trouble(of(hill, 'tip'))]).toEqual([heap.limit, 'full', 'full']);
    expect(Math.max(...rise(hill))).toBeGreaterThanOrEqual(HEAP_STEP * 2 - 10);
    expect(hill.explain(cell(46, heap.y - 2))).toContain('Die Halde ist voll');
    expect(hill.explain(HEAP)).toContain('Sie ist voll');
    expect(hill.trouble(of(hill, 'quarry'))).toBe('blocked');
    expect(of(hill, 'target').total).toBeGreaterThan(20);
    inStep(hill);
  });

  it('übersteht Sichern und Laden mit gleicher Form, ohne den Werkort zu ändern', () => {
    const works = soilWorks();
    works.skip(20 * 250);
    works.hills[0]!.pitState();
    const before = works.hills[0]!;
    const back = roundTrip(works).hills[0]!;
    expect(back.heaps).toEqual(before.heaps);
    expect(rise(back)).toEqual(rise(before));
    expect(back.pitState()).toEqual(before.pitState());
    inStep(back);
    expect(Object.keys(saveFactory(works.factory)).some((key) => key.includes('halde'))).toBe(false);
    back.skip(20 * 100);
    expect(back.heaps[0]!.amount).toBeGreaterThan(before.heaps[0]!.amount);
  });

  it('hält Häuser, Bahnen und Halden auseinander', () => {
    const hill = new Hill(ground);
    expect(hill.markHeap(HEAP, 4)).toBeNull();
    const heap = hill.heaps[0]!;
    expect(house(hill, 'store', heap.x + 2, heap.y + 2)).toBe(HEAP_KEEP);
    expect(hill.markHeap(cell(heap.x + 8, heap.y + 4), 4)).toBe('Hier liegt schon eine Halde.');
    expect(hill.level(cell(heap.x + 3, heap.y + 3))).toContain('Halde');
    expect(house(hill, 'tip', 20, 80)).toContain('Rand einer Halde');
    expect(house(hill, 'store', 20, 80)).toBeNull();
    expect(hill.foreseeHeap(cell(20, 80), 4)).not.toBeNull();
    expect(hill.foreseeHeap(cell(50, 30), 4)).toContain('Kalkstein');
    // Die Bahn geht außen herum.
    expect(house(hill, 'woodlot', heap.x + 2, heap.y - 4)).toBeNull();
    expect(house(hill, 'store', heap.x + 2, heap.y + heap.height + 2)).toBeNull();
    expect(hill.connect(cell(heap.x + 2, heap.y - 4), cell(heap.x + 2, heap.y + heap.height + 2))).toBeNull();
    for (let y = heap.y; y < heap.y + heap.height; y++) for (let x = heap.x; x < heap.x + heap.width; x++) expect(hill.site.lanes[cell(x, y) * 2]).toBe(0);
    inStep(hill);
  });

  it('lässt „Zurück“ nichts in eine Halde stellen', () => {
    const hill = new Hill(ground);
    expect(house(hill, 'store', 46, 60)).toBeNull();
    expect(hill.build({ art: 'abreissen', felder: [cell(46, 60)] })).toBeNull();
    expect(hill.markHeap(HEAP, 4)).toBeNull();
    expect(hill.undo()).toContain('Halde');
    expect(hill.site.buildings.size).toBe(0);
  });

  it('entfernt nur eine leere Halde: Erde verschwindet nie', () => {
    const works = soilWorks();
    const hill = works.hills[0]!;
    works.skip(20 * 300);
    const full = hill.heaps[0]!;
    expect(hill.removeHeap(full.id)).toBe(HEAP_FILLED);
    expect(hill.build({ art: 'abreissen', felder: [cell(46, full.y - 2)] })).toBeNull();
    expect(hill.undo()).toBeNull();
    expect(hill.heaps[0]!.amount).toBeGreaterThanOrEqual(full.amount);
    expect(hill.markHeap(cell(70, 80), 4)).toBeNull();
    expect(hill.removeHeap(hill.heaps[1]!.id)).toBeNull();
    expect(hill.heaps).toHaveLength(1);
  });

  it('trägt eine Halde mit dem Erdlader ab, dann lässt sie sich entfernen und der Platz bebauen', () => {
    const works = soilWorks();
    const hill = works.hills[0]!;
    works.skip(20 * 300);
    const heap = hill.heaps[0]!;
    // Kein Nachschub mehr: Der Steinbruch kommt weg.
    expect(hill.build({ art: 'abreissen', felder: [cell(46, 40), cell(46, heap.y - 2)] })).toBeNull();
    const before = hill.heaps[0]!.amount;
    expect(before).toBeGreaterThan(5);
    expect(house(hill, 'earth-loader', 20, 80)).toContain('Rand einer Halde');
    const [x, y] = [heap.x + heap.width, heap.y + 2];
    expect(house(hill, 'earth-loader', x, y)).toBeNull();
    works.skip(20);
    expect(hill.explain(cell(x, y))).toContain('Zieh eine Bahn');
    expect(hill.markHeap(cell(x + 14, y + 2), 4)).toBeNull();
    const other = hill.heaps[1]!;
    expect(house(hill, 'tip', other.x - 2, y)).toBeNull();
    expect(hill.connect(cell(x, y), cell(other.x - 2, y))).toBeNull();
    expect(Math.max(...rise(hill))).toBeGreaterThan(20);
    works.skip(20 * 120);
    expect(hill.heaps.map((h) => h.amount)).toEqual([0, before]);
    expect([hill.trouble(of(hill, 'earth-loader')), hill.explain(cell(x, y))]).toEqual([null, expect.stringContaining('Du kannst sie jetzt entfernen')]);
    // Der Haufen ist auch zu sehen weg.
    expect(Math.max(...rise(hill).map(Math.abs))).toBeLessThanOrEqual(10);
    inStep(hill);
    expect(roundTrip(works).hills[0]!.heaps).toEqual(hill.heaps);
    expect(hill.removeHeap(heap.id)).toBeNull();
    expect(hill.trouble(of(hill, 'earth-loader'))).toBe('noheap');
    expect(hill.explain(cell(x, y))).toContain('keine Halde');
    expect(house(hill, 'store', heap.x + 2, heap.y + 2)).toBeNull();
  });

  it('sagt beim Erdlader, wenn auf dieselbe Halde auch gekippt wird', () => {
    const works = soilWorks();
    const hill = works.hills[0]!;
    const heap = hill.heaps[0]!;
    const [x, y] = [heap.x + heap.width, heap.y + 2];
    expect(house(hill, 'earth-loader', x, y)).toBeNull();
    works.skip(20 * 300);
    expect(hill.explain(cell(x, y))).toContain('Auf dieselbe Halde schüttet auch eine Kippe');
  });

  it('nimmt den Erdlader als Zug in der gemeinsamen Fabrik an', () => {
    const works = soilWorks();
    const heap = works.hills[0]!.heaps[0]!;
    const move = { k: 'house', area: 0, type: BUILDING['earth-loader'], at: cell(heap.x + heap.width, heap.y + 2), ware: -1 };
    expect(isFactoryMove(move)).toBe(true);
    works.hills[0]!.site.stock[WARE.wood] = 10;
    const done = applyMove({ works, ms: NOW }, move as FactoryMove);
    expect(done).toMatchObject({ ok: true });
    expect(of(works.hills[0]!, 'earth-loader').deposit!.id).toBe(heap.id);
  });

  it('geht auch auf dem Talplatz, und ein stehender Steinbruch lässt sich umstellen', () => {
    const works = new Works(new Hill(ground), ground);
    const tal = works.hills[1]!;
    expect(tal.markHeap(20 * TAL.side + 30, 6)).toBeNull();
    expect(tal.heaps[0]!.limit).toBe(heapCapacity(6, 6));
    const hill = works.hills[0]!;
    expect(house(hill, 'quarry', 46, 40)).toBeNull();
    const id = of(hill, 'quarry').id;
    expect(works.setSoil({ area: 0, id }, true)).toBeNull();
    expect(givesSoil(of(hill, 'quarry'))).toBe(true);
    const back = roundTrip(works);
    expect(givesSoil(of(back.hills[0]!, 'quarry'))).toBe(true);
    expect(back.hills[1]!.heaps).toEqual(tal.heaps);
  });
});
