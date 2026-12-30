import { WARE } from '@brett-und-blatt/fabrik';
import { freezeForest, toCm, type HeightField, type Region } from '@brett-und-blatt/gelaende';
import { HEAP_TICKS, changeWare, createWorksite, openGrove, type Heap } from '@brett-und-blatt/werkort';
import { describe, expect, it } from 'vitest';
import { BAG_WARES, DigWork, deedHint, distance, heapAhead, tappedHeap, waresOf, type Deed, type WorkInput } from '../src';

const base: HeightField = { cm: () => toCm(10), surface: () => null, revision: () => 0 };
const region: Region = { id: 'wald', layer: 'group', owner: 'ich', tx: 0, tz: 0, tw: 1, th: 1 };
const feet = { x: 500, z: -300 };
const run = (work: DigWork, input: WorkInput, seconds: number): Deed[] => Array.from({ length: Math.round(seconds * 20) }, () => work.step(0.05, input)).flat();
const grab = (heap: Heap): WorkInput => ({ dig: true, dump: null, aim: { x: heap[0] / 10, z: heap[1] / 10 }, feet, heap });

function start(wood: number) {
  let ms = 1_000_000;
  const empty = createWorksite('ich');
  const site = { ...empty, bag: changeWare(empty.bag, WARE.wood, wood), groves: [openGrove(region, freezeForest(region, () => null), ms)] };
  const open = (w = site) => new DigWork(w, { base, strata: { version: 1, bands: () => [] }, clock: () => ms });
  return { work: open(), open, wait: (ticks: number) => void (ms += ticks * 50) };
}

describe('Abgelegte Waren', () => {
  it('bleiben neben der Figur liegen, auch nach dem Laden, und lassen sich überall aufheben', () => {
    const { work, open } = start(12);
    expect(work.drop(WARE.wood, 5, feet, 0.7)).toEqual({ kind: 'dropped', ware: WARE.wood, wares: 5 });
    work.drop(WARE.wood, 5, feet, 0.7);
    expect(work.heaps).toHaveLength(1);
    const again = open(work.snapshot() as never);
    const heap = again.heaps[0]!;
    expect(heap[3]).toBe(10);
    // Neben ihr, nicht dort, wo sie gleich weitergräbt.
    expect(heapAhead(again.heaps, feet, 0.7, false)).toBeNull();
    expect(heapAhead(again.heaps, feet, 0.7, true)).toBe(heap);
    expect(heapAhead(again.heaps, feet, 0.7 - Math.PI / 2, false)).toBe(heap);
    expect(tappedHeap(again.heaps, { x: heap[0] / 10 + 0.5, z: heap[1] / 10 }, feet)).toBe(heap);
    expect(run(again, grab(heap), 2)).toEqual([{ kind: 'picked', ware: WARE.wood, wares: 10, left: 0 }]);
    expect(waresOf(again.bag, 'wood')).toBe(12);
    expect(again.heaps).toEqual([]);
  });

  it('gehen nie verloren, wenn der Beutel zu voll ist', () => {
    const { work } = start(BAG_WARES);
    work.drop(WARE.wood, 5, feet, 0);
    const bag = changeWare(work.bag, WARE.iron, 3);
    const full = start(0).open({ ...work.snapshot(), bag } as never);
    expect(run(full, grab(full.heaps[0]!), 1)).toEqual([{ kind: 'picked', ware: WARE.wood, wares: 2, left: 3 }]);
    run(full, { ...grab(full.heaps[0]!), dig: false }, 0.1);
    expect(run(full, grab(full.heaps[0]!), 1)).toEqual([{ kind: 'bagFull' }]);
    expect(full.heaps[0]![3]).toBe(3);
  });

  it('liegen nach Sorten getrennt und sind nach sieben Tagen weg', () => {
    const { work, open, wait } = start(4);
    const rich = open({ ...work.snapshot(), bag: changeWare(work.bag, WARE.iron, 2) } as never);
    rich.drop(WARE.wood, 4, feet, 0);
    rich.drop(WARE.iron, 2, feet, 0);
    const [a, b] = rich.heaps.map((h) => ({ x: h[0] / 10, z: h[1] / 10 }));
    expect(distance(a!, b!)).toBeGreaterThanOrEqual(1);
    wait(HEAP_TICKS - 100);
    expect(rich.heaps).toHaveLength(2);
    wait(200);
    expect(rich.heaps).toEqual([]);
  });

  it('nennen dem Kind, was geschah', () => {
    expect(deedHint({ kind: 'dropped', ware: WARE.wood, wares: 1 })).toBe('1 Holz liegt neben dir und bleibt 7 Tage da.');
    expect(deedHint({ kind: 'picked', ware: WARE.wood, wares: 5, left: 2 })).toBe('5 Holz aufgehoben. 2 passen nicht mehr in den Beutel.');
    expect(start(0).work.drop(WARE.wood, 5, feet, 0)).toBeNull();
  });
});
