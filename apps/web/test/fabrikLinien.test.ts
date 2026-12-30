import { BUILDING, WARE } from '@brett-und-blatt/fabrik';
import { digPlace, holeSpielWelt } from '@brett-und-blatt/world-mutschelbach';
import { describe, expect, it } from 'vitest';
import { hausGeometrie } from '../src/console/echazwerk/haeuser';
import { HANG, Hill, TAL, type Ground } from '@brett-und-blatt/fabrik-gelaende/hill';
import { newDraft } from '../src/console/fabrikGelaende/Transport';
import { LINE_VEHICLES, Works, exampleWorks, type Draft, type StoreRef } from '@brett-und-blatt/fabrik-gelaende/works';

const ground: Ground = digPlace(holeSpielWelt());

function build(works: Works, area: number, key: keyof typeof BUILDING, x: number, y: number, ware = -1): StoreRef {
  const side = works.hills[area]!.area.side;
  expect(works.build(area, { art: 'haus', type: BUILDING[key], feld: y * side + x, ware })).toBeNull();
  const site = works.hills[area]!.site;
  return { area, id: site.owner[y * side + x]! };
}

/** Oben ein Stapelplatz am Steinbruch, unten einer beim Steinmetz. */
function quarryWorks(): { works: Works; from: StoreRef; to: StoreRef } {
  const works = new Works(new Hill(ground), ground);
  build(works, 0, 'quarry', 46, 40);
  const from = build(works, 0, 'stack-yard', 46, 44);
  const to = build(works, 1, 'stack-yard', 22, 14);
  build(works, 1, 'stonemason', 26, 14);
  return { works, from, to };
}

const draftFor = (from: StoreRef, to: StoreRef, part: Partial<Draft> = {}): Draft =>
  ({ from, to, ware: WARE.limestone, vehicle: 'donkey', count: 2, partial: false, ...part });

describe('Linien im Gelände', () => {
  it('legt den Talplatz als zweiten Werkort tiefer an den Hang', () => {
    const works = exampleWorks(ground);
    const [hang, tal] = [works.hills[0]!, works.hills[1]!];
    expect(works.factory.sites.map((s) => s.id)).toEqual([hang.site.id, tal.site.id]);
    expect(tal.site.tick).toBeLessThanOrEqual(hang.site.tick);
    const mean = (hill: Hill): number => hill.site.heights!.reduce((a, b) => a + b, 0) / hill.site.heights!.length;
    expect(mean(hang) - mean(tal)).toBeGreaterThan(1000);
    expect(tal.foresee(BUILDING.quarry, 10 * TAL.side + 10)).toMatch('Kalkstein');
    expect(works.stores().map((s) => s.name)).toEqual(['Hang: Lager 1', 'Talplatz: Stapelplatz 1']);
  });

  it('bringt Ware von oben nach unten, und der Träger reicht sie dem Steinmetz', () => {
    const { works, from, to } = quarryWorks();
    works.skip(20 * 120);
    expect(works.store(from)!.input[WARE.limestone]).toBeGreaterThan(5);
    expect(works.saveLine(draftFor(from, to))).toBeNull();
    expect(works.lines()).toHaveLength(1);
    works.skip(20 * 600);
    const mason = [...works.hills[1]!.site.buildings.values()].find((b) => b.type.key === 'stonemason')!;
    expect(works.hills[1]!.site.consumed[WARE.limestone]).toBeGreaterThan(5);
    expect(mason.total).toBeGreaterThan(0);
    expect(works.served(to)).toBe(1);
  });

  it('fährt bergauf länger als bergab, und der Ochsenwagen lädt mehr als der Träger', () => {
    const { works, from, to } = quarryWorks();
    // Der Kahn fährt nur zwischen Anlegern (`fabrikWasser.test.ts`).
    for (const vehicle of LINE_VEHICLES.filter((v) => v !== 'barge' && v !== 'griffin')) {
      const t = works.travel(from, to, vehicle)!;
      expect(t.back).toBeGreaterThan(t.there);
    }
    expect(works.travel(from, to, 'porter')!.there).toBeGreaterThan(works.travel(from, to, 'donkey')!.there);
    const load = (vehicle: Draft['vehicle']): number => (works.spec(draftFor(from, to, { vehicle })) as { capacity: number }).capacity;
    expect([load('porter'), load('donkey'), load('ox-cart')]).toEqual([5, 10, 30]);
  });

  it('nennt, wo es eng ist, und stellt Linien um und entfernt sie', () => {
    const { works, from, to } = quarryWorks();
    expect(works.saveLine(draftFor(from, to, { ware: WARE.wood }))).toBeNull();
    let line = works.lines()[0]!;
    expect(works.state(line)).toEqual({ text: 'Am Start fehlt Holz.', good: false });
    works.skip(20 * 60);
    expect(works.saveLine(draftFor(from, to, { partial: true, vehicle: 'porter', count: 3 }), line)).toBeNull();
    line = works.lines()[0]!;
    expect(line.draft).toEqual(draftFor(from, to, { partial: true, vehicle: 'porter', count: 3 }));
    works.skip(20);
    expect(works.state(works.lines()[0]!).good).toBe(true);
    expect(works.sort(to, WARE.wood)).toBeNull();
    expect(works.state(works.lines()[0]!).text).toBe('Das Ziel nimmt nur Holz an.');
    works.removeLine(works.lines()[0]!);
    expect(works.lines()).toEqual([]);
    works.skip(20 * 600);
  });

  it('zieht eine Linie auf den anderen Platz um, wenn der Start wechselt', () => {
    const { works, from, to } = quarryWorks();
    expect(works.saveLine(draftFor(from, to))).toBeNull();
    expect(works.saveLine(draftFor(to, from), works.lines()[0]!)).toBeNull();
    expect(works.lines().map((l) => l.area)).toEqual([1]);
  });

  it('verlangt zwei Lager auf verschiedenen Plätzen', () => {
    const works = new Works(new Hill(ground), ground);
    const a = build(works, 0, 'stack-yard', 20, 80);
    const b = build(works, 0, 'warehouse', 30, 80);
    expect(newDraft(works)).toBeNull();
    expect(works.spec(draftFor(a, b))).toMatch('anderen Platz');
    const c = build(works, 1, 'stack-yard', 10, 10);
    expect(newDraft(works, b)).toMatchObject({ from: b, to: c });
  });

  it('meldet ein abgerissenes Lager und läuft nach „Zurück“ weiter', () => {
    const { works, from, to } = quarryWorks();
    works.skip(20 * 60);
    expect(works.saveLine(draftFor(from, to, { partial: true }))).toBeNull();
    const at = works.store(to)!.at;
    expect(works.build(1, { art: 'abreissen', felder: [at] })).toBeNull();
    expect(works.state(works.lines()[0]!).text).toMatch('Am Ziel steht kein Lager mehr');
    works.skip(20 * 600);
    expect(works.undo()).toBeNull();
    expect(works.state(works.lines()[0]!).text).not.toMatch('kein Lager');
  });

  it('nimmt „Zurück“ über beide Plätze in der Reihenfolge des Bauens', () => {
    const works = new Works(new Hill(ground), ground);
    build(works, 0, 'stack-yard', 20, 80);
    build(works, 1, 'stack-yard', 10, 10);
    expect(works.undo()).toBeNull();
    expect(works.hills.map((h) => h.site.buildings.size)).toEqual([1, 0]);
    expect(works.undo()).toBeNull();
    expect(works.hills.map((h) => h.site.buildings.size)).toEqual([0, 0]);
    expect(works.undo()).toMatch('nichts');
    expect([works.redo(), works.redo()]).toEqual([null, null]);
    expect(works.hills.map((h) => h.site.buildings.size)).toEqual([1, 1]);
  });

  it('sortiert beim Bauen und gibt Stapelplatz und Lagerhaus eigene Gestalten', () => {
    const works = new Works(new Hill(ground), ground);
    const a = build(works, 0, 'warehouse', 20, 80, WARE.wood);
    expect(works.store(a)!.filter).toBe(WARE.wood);
    const shape = (key: keyof typeof BUILDING, level: 0 | 2): string => Array.from(hausGeometrie(BUILDING[key], level).getAttribute('position').array).join();
    for (const level of [0, 2] as const) expect(new Set([shape('stack-yard', level), shape('warehouse', level), shape('store', level), shape('target', level)]).size).toBe(4);
    for (const key of ['stack-yard', 'warehouse'] as const) expect(hausGeometrie(BUILDING[key], 2).getAttribute('position').count / 3).toBeLessThanOrEqual(40);
  });

  it('zeichnet den Verlauf alle 2 m bis zum Ziel', () => {
    const { works, from, to } = quarryWorks();
    const { samples } = works.course(from, to);
    expect(samples.length).toBeGreaterThan(40);
    for (let i = 1; i < samples.length; i++) expect(samples[i]!.s - samples[i - 1]!.s).toBeLessThanOrEqual(201);
    expect(samples[0]!.x).toBeGreaterThan(HANG.corner.x * 100);
    expect(samples.at(-1)!.z).toBeGreaterThan(TAL.corner.z * 100);
  });
});
