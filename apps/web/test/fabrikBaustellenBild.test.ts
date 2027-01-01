/* Was man von den Baustellen sieht: Träger und Lasttiere aus den Fuhren, Gerüst und Stapel. */
import { BUILDING, WARE, changeStock } from '@brett-und-blatt/fabrik';
import { setzeBaustelle, beliefere, lagerOrt, starteAnlieferung } from '@brett-und-blatt/fabrik-gelaende/baustellen';
import { Erdarbeit } from '@brett-und-blatt/fabrik-gelaende/erdarbeit';
import { stelleEin } from '@brett-und-blatt/fabrik-gelaende/fuhren';
import { openFactory } from '@brett-und-blatt/fabrik-gelaende/shared/factory';
import { createWorksite } from '@brett-und-blatt/werkort';
import { DIG_VERSIONS, cityPlace } from '@brett-und-blatt/world-mutschelbach/stadt-boden';
import { describe, expect, it } from 'vitest';
import { BuildScene } from '../src/console/fabrikGelaende/buildScene';
import { CarrierScene } from '../src/console/fabrikGelaende/carrierScene';
import { carriersOf } from '../src/console/fabrikGelaende/carriers';

function site() {
  const r = openFactory(createWorksite('probe'), cityPlace(), DIG_VERSIONS, 1_800_000_000_000, 'empty');
  if (!r.ok) throw new Error(r.reason);
  const { works } = r.factory;
  const hill = works.hills[0]!;
  const scene = new BuildScene(works);
  const place = (): void => {
    starteAnlieferung(works);
    changeStock(hill.site, WARE.wood, 50);
    const no = setzeBaustelle(works, hill, { type: BUILDING.sawmill, at: 60 * hill.area.side + 60, ware: -1 }, { count: () => 0, take: () => 0 }, '');
    if (no) throw new Error(no);
  };
  const run = (ticks: number): void => {
    works.run(hill.site.tick + ticks);
    beliefere(works);
  };
  return { works, hill, scene, place, run };
}

describe('Baustellen im Bild', () => {
  it('zeigt ohne Anlieferung nichts', () => {
    const { works, scene } = site();
    scene.update();
    expect([scene.root.count, scene.root.visible, carriersOf(works, 0).length]).toEqual([0, false, 0]);
  });

  it('zeigt Gerüst, Arbeiter beim Baulager, dann unterwegs mit Last', () => {
    const { works, hill, scene, place, run } = site();
    place();
    scene.update();
    const empty = scene.root.count;
    expect(empty).toBeGreaterThan(8);
    expect(carriersOf(works, hill.site.tick).map((c) => [c.vehicle, c.walking])).toEqual([['porter', false], ['porter', false], ['donkey', false], ['donkey', false]]);
    let loaded = false;
    let grown = false;
    for (let s = 0; s < 60 && hill.baustellen.length > 0; s++) {
      run(20);
      loaded ||= carriersOf(works, hill.site.tick + 0.5).some((c) => c.ware === WARE.wood);
      scene.update();
      grown ||= hill.baustellen.length > 0 && scene.root.count > empty;
    }
    expect([loaded, grown, hill.baustellen.length]).toEqual([true, true, 0]);
  });

  it('stellt Wartende nebeneinander, auch die größten Karren berühren sich nicht', () => {
    const { works, hill } = site();
    starteAnlieferung(works);
    for (let n = 0; n < 6; n++) stelleEin(works.fuhrwerk!, 6, { i: 100, j: 100 });
    const spots = carriersOf(works, hill.site.tick);
    // Der Ochsenkarren ist gezeichnet 4,4 m lang (x) und 1,5 m breit (z).
    spots.forEach((a, i) => spots.slice(i + 1).forEach((b) => expect(Math.abs(a.x - b.x) > 4.4 || Math.abs(a.z - b.z) > 1.5).toBe(true)));
    expect(new Set(spots.slice(0, 4).map((c) => c.x)).size).toBe(1);
    // Geht einer los, bleiben die anderen stehen.
    works.fuhrwerk!.arbeiter[0]!.fuhre = { auftrag: 0, phase: 'holen', von: { i: 90, j: 90 }, zu: { i: 90, j: 90 }, menge: 0, ab: 0, an: 1000 };
    expect(carriersOf(works, hill.site.tick).filter((c) => !c.walking)).toEqual(spots.slice(1));
  });

  it('zeigt Arbeiter an Geländeaufträgen mit Erde beladen und den Haufen, aus dem sie holen', () => {
    const { works, hill, scene } = site();
    starteAnlieferung(works);
    const { i, j } = lagerOrt(hill.area);
    const job = { order: 'a', kind: 'dump' as const, i: i + 6, j, units: 25, from: [i + 3, j, 1, 500] as const };
    const erdarbeit = new Erdarbeit(works, {
      orders: [{ id: 'a', origin: 'manual', ref: '', by: '', prio: 1, paused: false, done: false, dumpMaterials: [], targets: [{ i: i + 6, j, cm: 0 }], walled: [] }],
      soil: [job.from], changes: 0, cm: (a, b) => works.field.cm(a, b), nextOrderJob: () => job, workOrder: () => job,
      keeps: null, spare: () => 0, takeSoil: () => 0,
    });
    scene.update();
    const bare = scene.root.count;
    works.erdarbeit = erdarbeit;
    scene.update();
    expect(scene.root.count).toBe(bare + 3);
    let loaded = false;
    for (let tick = 20; tick <= 400; tick += 20) {
      erdarbeit.schritt(tick);
      loaded ||= carriersOf(works, tick).some((c) => c.ware === WARE.soil);
    }
    expect(loaded).toBe(true);
    expect(works.fuhrwerk!.arbeiter).toEqual([]);
  });

  it('zeichnet jede Stufe mit eigenem Körper, je Art ein Zeichenaufruf mehr', () => {
    const { works, hill } = site();
    starteAnlieferung(works);
    for (const stufe of [1, 3, 4, 6] as const) stelleEin(works.fuhrwerk!, stufe, { i: 100, j: 100 });
    const scene = new CarrierScene(works);
    scene.update(hill.site.tick, true);
    // Vier Rümpfe und die Beine; ohne Last kein Aufruf für Lasten.
    expect(scene.root.children.filter((m) => m.visible)).toHaveLength(5);
    scene.dispose();
  });
});
