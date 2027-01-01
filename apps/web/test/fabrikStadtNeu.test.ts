/*
 * Bausperre der neuen Stadt (`stadt=neu`) in der Fabrik: Ein Stand mit Bauten in der Sperrfläche lädt und läuft weiter,
 * nur neues Setzen lehnt die Hand ab; ohne den Schalter bleibt alles frei.
 */
import { BUILDING } from '@brett-und-blatt/fabrik';
import { areaAt } from '@brett-und-blatt/fabrik-gelaende/area';
import { Hill } from '@brett-und-blatt/fabrik-gelaende/hill';
import { restoreWorks, storeWorks } from '@brett-und-blatt/fabrik-gelaende/save';
import { foundingBuild, previewPlot, type NewHouse } from '@brett-und-blatt/fabrik-gelaende/shared/tools';
import { CITY_CLOSED, cityPlot } from '@brett-und-blatt/fabrik-gelaende/stadtSperre';
import { Works } from '@brett-und-blatt/fabrik-gelaende/works';
import { createWorksite } from '@brett-und-blatt/werkort';
import { DIG_VERSIONS } from '@brett-und-blatt/world-mutschelbach';
import { cityPlace } from '@brett-und-blatt/world-mutschelbach/stadt-boden';
import { describe, expect, it, vi } from 'vitest';
import { closeCity } from '../src/console/fabrikGelaende/citySperre';
import { Runner } from '../src/console/fabrikGelaende/runner';

// Der Stand mit Bauten in der Sperrfläche entsteht in der alten Stadt; die Sperre schaltet die Probe selbst ein.
vi.hoisted(() => {
  Object.assign(globalThis, { location: { hash: '#/welt/mutschelbach?stadt=alt' } });
});

const TYPE = BUILDING['stack-yard']!;

/** Ein Platz in der neuen Stadt mit einem Haus darin, so wie er ohne den Schalter entsteht. */
function cityFactory() {
  const ground = cityPlace();
  const runner = new Runner(new Works(new Hill(ground), ground));
  for (const [tx, tz] of [[1, -1], [1, 0], [-2, 0], [-2, -1], [0, 1], [1, 1]] as const) {
    const area = areaAt(tx, tz);
    if (!area.buildable || area.existing !== null || !cityPlot(tx, tz)) continue;
    const preview = previewPlot(runner.works, tx, tz);
    if (typeof preview === 'string') continue;
    for (let feld = 0; feld < area.side * area.side; feld += 5) {
      const house: NewHouse = { type: TYPE, feld, ware: -1 };
      const plan = foundingBuild(runner.works, preview, house);
      if (typeof plan === 'string') continue;
      expect(runner.found(plan.found)).toBe(true);
      const plot = runner.works.hills.length - 1;
      expect(runner.build(plot, plan.zug)).toBe(true);
      return { ground, runner, plot, tx, tz };
    }
  }
  throw new Error('Kein Platz in der Stadt gefunden.');
}

describe('Fabrik in der neuen Stadt', () => {
  const { ground, runner, plot } = cityFactory();
  const stored = storeWorks(createWorksite('probe'), runner.works, DIG_VERSIONS, 0);

  it('lädt einen Stand mit Bauten in der Sperrfläche, lässt ihn laufen und nur Neues nicht zu', () => {
    expect(stored.ok).toBe(true);
    const restored = restoreWorks((stored as Extract<typeof stored, { ok: true }>).worksite, ground, DIG_VERSIONS);
    expect(restored.ok).toBe(true);
    const { works } = restored as Extract<typeof restored, { ok: true }>;
    const again = new Runner(works);
    const hill = again.works.hills[plot]!;
    const houses = hill.site.buildings.size;
    expect(houses).toBeGreaterThan(0);
    const refused: string[] = [];
    closeCity(again, (reason) => (refused.push(reason), false), true);
    again.frame(1, []);
    expect(hill.site.tick).toBeGreaterThan(0);

    const [built] = [...hill.site.buildings.values()];
    const free = Array.from({ length: hill.area.side ** 2 }, (_, i) => i).find((i) => typeof hill.foresee(TYPE, i) !== 'string')!;
    expect(again.build(plot, { art: 'haus', type: TYPE, feld: free, ware: -1 })).toBe(false);
    expect(again.level(plot, free)).toBe(false);
    expect(again.markHeap(plot, free, 4)).toBe(false);
    expect(refused).toEqual([CITY_CLOSED, CITY_CLOSED, CITY_CLOSED]);
    expect(hill.site.buildings.size).toBe(houses);
    // Abreißen bleibt frei.
    expect(again.build(plot, { art: 'abreissen', felder: [built!.at] })).toBe(true);
  });

  it('legt dort keinen neuen Bauplatz an, weit weg schon', () => {
    const fresh = new Runner(new Works(new Hill(ground), ground));
    const first = runner.works.hills[plot]!.area.region;
    const preview = previewPlot(fresh.works, first.tx, first.tz);
    expect(typeof preview).not.toBe('string');
    const refused: string[] = [];
    closeCity(fresh, (reason) => (refused.push(reason), false), true);
    expect(fresh.found((preview as Exclude<typeof preview, string>).move)).toBe(false);
    expect(refused).toEqual([CITY_CLOSED]);
    expect(cityPlot(8, 8)).toBe(false);
  });

  it('ändert ohne den Schalter nichts', () => {
    const open = new Runner(new Works(new Hill(ground), ground));
    const build = open.build;
    closeCity(open, () => false);
    expect(open.build).toBe(build);
  });
});
