/* Viele Bauplätze messen (#2577, Plan „Überall bauen“, E2). Die Zahlen stehen im Plan `docs/plaene/fabrik/grundriss.md`. */
import { TERRAIN_PLANT } from '@brett-und-blatt/fabrik';
import { digPlace, holeSpielWelt, DIG_VERSIONS } from '@brett-und-blatt/world-mutschelbach';
import { MAX_PLOTS, readPlots } from '@brett-und-blatt/fabrik-gelaende/plots';
import { restoreWorks } from '@brett-und-blatt/fabrik-gelaende/save';
import { describe, expect, it } from 'vitest';
import { CHAINS, STAGES, denseTiles, factoryText, loadMany, loadUnlimited, manyWorks, measureWorks, storeMany } from '../src/console/fabrikMessung/many';

const welt = holeSpielWelt();
const ground = digPlace(welt.relief.abbau ? { ...welt, relief: welt.relief.abbau.grund } : welt);

// Die großen Stufen dauern rund eine Minute; ihre Zahlen gibt es mit `FABRIK_VIELE=1 … --disable-console-intercept`.
const stages = process.env.FABRIK_VIELE ? STAGES : STAGES.slice(0, 2);

describe('Viele Bauplätze', () => {
  const moves = denseTiles(ground, Math.max(...stages));

  it('lädt ohne die Grenze dasselbe wie das Spiel', () => {
    const { entries, worksite } = storeMany(manyWorks(ground, moves.slice(0, 2)), 0);
    const restored = restoreWorks(worksite, ground, DIG_VERSIONS);
    if (!restored.ok) throw new Error(restored.reason);
    const saved = worksite.plants.find((p) => p.id === TERRAIN_PLANT)!.saved;
    const records = readPlots(saved)!.map(({ plot }) => plot);
    expect(factoryText(loadUnlimited(ground, worksite, saved, records))).toBe(factoryText(restored.works));
    expect(factoryText(loadMany(ground, entries))).toBe(factoryText(restored.works));
  });

  it.each(stages)('misst %i bebaute Plätze', (count) => {
    const works = manyWorks(ground, moves.slice(0, count));
    const cost = measureWorks(ground, works);
    expect(cost.plots).toBe(count);
    expect(cost.houses).toBeGreaterThanOrEqual(count * CHAINS * 9);
    const { entries, worksite } = storeMany(works, 0);
    expect(factoryText(loadMany(ground, entries))).toBe(factoryText(works));
    // Stand heute: Mehr als `MAX_PLOTS` liest das Spiel nicht.
    if (count > MAX_PLOTS) expect(restoreWorks(worksite, ground, DIG_VERSIONS)).toMatchObject({ ok: false });
    console.info(`E2 ${JSON.stringify(cost)}`);
  }, 120_000);
});
