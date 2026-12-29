import { BUILDING, factoryFingerprint, saveFactory } from '@brett-und-blatt/fabrik';
import { createWorksite, loadWorksite, saveWorksite } from '@brett-und-blatt/werkort';
import { DIG_VERSIONS, digPlace, holeSpielWelt } from '@brett-und-blatt/world-mutschelbach';
import { describe, expect, it } from 'vitest';
import { HANG, Hill, INTAKE_KEEP, TAL, type Ground } from '@brett-und-blatt/fabrik-gelaende/hill';
import { restoreWorks, storeWorks } from '@brett-und-blatt/fabrik-gelaende/save';
import { Works, exampleWorks } from '@brett-und-blatt/fabrik-gelaende/works';
import { factorySolids } from '../src/console/fabrikGelaende/worldSolids';

const ground: Ground = digPlace(holeSpielWelt());
const NOW = 1_800_000_000_000;
const cell = (x: number, y: number): number => y * HANG.side + x;
/** Weit entlang des Hangs, auf der Höhe der Quelle. */
const END = cell(64, 54);

const channels = (hill: Hill) => [...hill.site.buildings.values()].filter((b) => b.type.key === 'channel');
const of = (hill: Hill, key: string) => [...hill.site.buildings.values()].find((b) => b.type.key === key)!;

/** Setzt das Haus an die erste Stelle, an der es geht und `ok` passt. */
function place(works: Works, key: keyof typeof BUILDING, ok: (hill: Hill, at: number) => boolean): number {
  const hill = works.hills[0]!;
  for (let y = 30; y < 75; y++) for (let x = 20; x < 100; x++) {
    const at = hill.foresee(BUILDING[key], cell(x, y));
    if (typeof at === 'string' || at.at !== cell(x, y) || !ok(hill, at.at)) continue;
    expect(works.build(0, { art: 'haus', type: BUILDING[key], feld: at.at, ware: -1 })).toBeNull();
    return at.at;
  }
  throw new Error(`Kein Platz für ${key}`);
}

/** Graben, Wasserrad daran, Steinmetz am Rad. */
function mill(): Works {
  const works = new Works(new Hill(ground), ground);
  expect(works.dig(0, END)).toBeNull();
  place(works, 'undershot-wheel', (hill, at) => Math.hypot(at % HANG.side - 48, Math.floor(at / HANG.side) - 51) > 5 && hill.dryReason(at, BUILDING['undershot-wheel']) === null);
  const wheel = of(works.hills[0]!, 'undershot-wheel');
  place(works, 'stonemason', (hill, at) => {
    const [x, y] = [at % HANG.side - (wheel.at % HANG.side), Math.floor(at / HANG.side) - Math.floor(wheel.at / HANG.side)];
    return (Math.abs(x) === 2 && Math.abs(y) < 2) || (Math.abs(y) === 2 && Math.abs(x) < 2);
  });
  return works;
}

describe('Fabrik im Gelände: Graben und Wasserrad (D6)', () => {
  it('die Quelle ist da, unten im Tal nicht', () => {
    const works = new Works(new Hill(ground), ground);
    expect(works.hills[0]!.intake).toBe(cell(48, 51));
    expect(works.hills[1]!.intake).toBeNull();
    expect(works.hills[1]!.ditch(20 * TAL.side + 20)).toContain('keine Quelle');
    expect(works.hills[0]!.foresee(BUILDING.stonemason, cell(48, 51))).toBe(INTAKE_KEEP);
  });

  it('gräbt nur eben oder bergab und das Wasser kommt überall an', () => {
    const works = new Works(new Hill(ground), ground);
    const hill = works.hills[0]!;
    expect(works.dig(0, END)).toBeNull();
    const all = channels(hill);
    expect(all.length).toBeGreaterThan(10);
    expect(all.every((b) => b.flow > 0)).toBe(true);
    const spring = hill.site.heights![hill.intake!]!;
    expect(all.every((b) => hill.site.heights![b.at]! <= spring)).toBe(true);
    expect(hill.explain(END)).toContain('Das Wasser fließt');
    expect(hill.ditch(cell(56, 110))).toContain('bergauf');
    expect(works.undo()).toBeNull();
    expect(channels(hill)).toEqual([]);
  });

  it('das Rad bekommt Wasser, der Steinmetz daneben läuft mit Kraft', () => {
    const works = mill();
    const hill = works.hills[0]!;
    const wheel = of(hill, 'undershot-wheel');
    expect(wheel.flow).toBeGreaterThanOrEqual(4);
    expect(wheel.points).toBe(8);
    expect(of(hill, 'stonemason').powered).toBe(true);
    expect(hill.explain(of(hill, 'stonemason').at)).toContain('Wasserkraft');
    expect(hill.dryWheels).toBe(0);
  });

  it('sagt, warum ein Rad stillsteht', () => {
    const works = mill();
    const hill = works.hills[0]!;
    const wheel = of(hill, 'undershot-wheel');
    // Den Graben an der Quelle unterbrechen.
    const spring = channels(hill).filter((b) => [1, -1, HANG.side, -HANG.side].includes(b.at - hill.intake!)).map((b) => b.at);
    expect(works.build(0, { art: 'abreissen', felder: spring })).toBeNull();
    expect(wheel.flow).toBe(0);
    expect(hill.trouble(wheel)).toBe('dry');
    expect(hill.explain(wheel.at)).toContain('trocken');
    expect(hill.dryReason(cell(100, 10), BUILDING['undershot-wheel'])).toContain('Kein Graben');
  });

  it('übersteht Speichern und Laden, ohne neues Format', () => {
    const works = mill();
    works.skip(1_000);
    const stored = storeWorks(createWorksite('mia'), works, DIG_VERSIONS, NOW);
    if (!stored.ok) throw new Error(stored.reason);
    const read = loadWorksite(saveWorksite(stored.worksite), DIG_VERSIONS);
    if (!read.ok) throw new Error(read.reason);
    const r = restoreWorks(read.worksite, ground, DIG_VERSIONS);
    if (!r.ok) throw new Error(r.reason);
    expect(r.emptied).toEqual([]);
    expect(factoryFingerprint(r.works.factory)).toEqual(factoryFingerprint(works.factory));
    expect(r.works.hills[0]!.pitState()).toEqual(works.hills[0]!.pitState());
    expect(of(r.works.hills[0]!, 'undershot-wheel').points).toBe(8);
    expect(of(r.works.hills[0]!, 'stonemason').powered).toBe(true);
    expect(saveFactory(r.works.factory)).toEqual(saveFactory(works.factory));
  });

  it('lädt einen älteren Stand mit Gebautem auf der Quelle ohne sie', () => {
    const hill = new Hill(ground, { ...HANG, spec: { ...HANG.spec, streams: [] } });
    const works = new Works(hill, ground);
    expect(works.build(0, { art: 'haus', type: BUILDING.store, feld: cell(48, 50), ware: -1 })).toBeNull();
    const stored = storeWorks(createWorksite('mia'), works, DIG_VERSIONS, NOW);
    if (!stored.ok) throw new Error(stored.reason);
    const r = restoreWorks(stored.worksite, ground, DIG_VERSIONS);
    if (!r.ok) throw new Error(r.reason);
    expect(r.works.hills[0]!.intake).toBeNull();
    expect(r.works.hills[0]!.site.buildings.size).toBe(1);
  });

  it('Gräben sind in der offenen Welt kein Hindernis', () => {
    const works = new Works(new Hill(ground), ground);
    works.dig(0, END);
    const solids = factorySolids(() => works, () => ({ x: 0, z: 0 }), 32);
    let n = 0;
    for (let ix = 0; ix < 60; ix++) for (let iz = 0; iz < 60; iz++) n += solids.at(ix, iz).length;
    expect(n).toBe(0);
  });
});

describe('Fabrik im Gelände: Graben in der Beispielfabrik', () => {
  it('lässt sich zwischen den Bahnen graben, ein Rad findet Platz', () => {
    const works = exampleWorks(ground);
    expect(works.dig(0, END)).toBeNull();
    expect(channels(works.hills[0]!).every((b) => b.flow > 0)).toBe(true);
    place(works, 'undershot-wheel', (hill, at) => hill.dryReason(at, BUILDING['undershot-wheel']) === null);
    expect(of(works.hills[0]!, 'undershot-wheel').points).toBe(8);
  });
});
