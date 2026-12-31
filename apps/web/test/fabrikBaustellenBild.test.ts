/* Was man von den Baustellen sieht: Träger und Lasttiere aus den Fuhren, Gerüst und Stapel. */
import { BUILDING, WARE, changeStock } from '@brett-und-blatt/fabrik';
import { setzeBaustelle, beliefere, starteAnlieferung } from '@brett-und-blatt/fabrik-gelaende/baustellen';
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
