/* Einen eigenen Bauplatz entfernen (#2577): ein Schreiben, die anderen Plätze bleiben, bei Misserfolg ändert sich nichts. */
import { factoryFingerprint } from '@brett-und-blatt/fabrik';
import { createWorksite, type Worksite } from '@brett-und-blatt/werkort';
import { DIG_VERSIONS, digPlace, holeSpielWelt } from '@brett-und-blatt/world-mutschelbach';
import { describe, expect, it } from 'vitest';
import { railsWithout, type Rail } from '@brett-und-blatt/fabrik-gelaende/rails';
import { restoreWorks, storeWorks } from '@brett-und-blatt/fabrik-gelaende/save';
import { foundingMove } from '@brett-und-blatt/fabrik-gelaende/shared/tools';
import { exampleWorks, type Works } from '@brett-und-blatt/fabrik-gelaende/works';
import { unplotWarning } from '../src/console/fabrikGelaende/Found';
import { FactorySaver, SAVE_ID, type Trouble } from '../src/console/fabrikGelaende/persist';
import type { SaveOutcome } from '../src/lib/worksiteStore';

const welt = holeSpielWelt();
const ground = digPlace(welt.relief.abbau ? { ...welt, relief: welt.relief.abbau.grund } : welt);
const NOW = 1_700_000_000_000;

/** Zwei eigene Plätze, in der Wüste und auf der Alb. */
function twoPlots(): Works {
  const works = exampleWorks(ground);
  for (const [tx, tz] of [[23, -4], [13, 15]] as const) {
    const move = foundingMove(works, tx, tz);
    if (typeof move === 'string') throw new Error(move);
    expect(works.found(move)).toBeNull();
  }
  return works;
}

function restored(worksite: Worksite): Works {
  const r = restoreWorks(worksite, ground, DIG_VERSIONS);
  if (!r.ok) throw new Error(r.reason);
  return r.works;
}

function saverOf(outcomes: SaveOutcome[]) {
  const writes: Worksite[] = [];
  const seen: (Trouble | null)[] = [];
  const save = async (w: Worksite): Promise<SaveOutcome> => {
    writes.push(w);
    return outcomes.shift() ?? 'saved';
  };
  return { writes, seen, saver: new FactorySaver({ save }, createWorksite(SAVE_ID), false, (t) => seen.push(t)) };
}

describe('Bauplatz entfernen', () => {
  it('schreibt einmal und behält den anderen Platz', async () => {
    const works = twoPlots();
    const [first, second] = [works.hills[2]!.site.id, works.hills[3]!.site.id];
    const before = storeWorks(createWorksite(SAVE_ID), works, DIG_VERSIONS, NOW);
    if (!before.ok) throw new Error(before.reason);
    const kept = restored(before.worksite).hills[3]!;
    const { saver, writes } = saverOf([]);
    const bare = await saver.without(works, first, ground, NOW);
    expect(writes).toEqual([bare]);
    const after = restored(bare!);
    expect(after.hills.map((h) => h.site.id)).toEqual([101, 102, second]);
    expect(after.hills[2]!.area.name).toBe(kept.area.name);
    expect(after.hills[2]!.pitState()).toEqual(kept.pitState());
    expect(after.hills[2]!.site.heights).toEqual(kept.site.heights);
    expect(factoryFingerprint(after.factory).length).toBeGreaterThan(0);
    // Die nächste Sicherung baut auf dem neuen Stand auf.
    await saver.save(after, 1, NOW + 1);
    expect(restored(writes.at(-1)!).hills).toHaveLength(3);
  });

  it('ändert nichts, wenn das Speichern misslingt', async () => {
    const works = twoPlots();
    const { saver, writes, seen } = saverOf(['full']);
    expect(await saver.without(works, works.hills[2]!.site.id, ground, NOW)).toBeNull();
    // Danach liegt wieder der alte Stand mit beiden Plätzen da.
    expect(restored(writes.at(-1)!).hills).toHaveLength(4);
    expect(seen).toEqual(['full']);
    await saver.save(works, 1, NOW + 1);
    expect(restored(writes.at(-1)!).hills).toHaveLength(4);
  });

  it('entfernt weder Hang noch Talplatz', async () => {
    const works = twoPlots();
    const { saver, writes } = saverOf([]);
    for (const id of [101, 102]) expect(await saver.without(works, id, ground, NOW)).toBeNull();
    expect(writes).toEqual([]);
  });

  it('nimmt die Gleise zum Platz mit und zählt die späteren neu', () => {
    const rail = (from: number, to: number): Rail => ({ track: { format: 1, kind: 'rail', points: [] }, from: { area: from, id: 1 }, to: { area: to, id: 2 }, line: { area: from, id: 1 } });
    expect(railsWithout([rail(0, 2), rail(2, 3), rail(3, 0), rail(1, 4)], 2)).toEqual([rail(2, 0), rail(1, 3)]);
  });

  it('nennt vorher, was verloren geht', () => {
    expect(unplotWarning(0, 0)).toMatch(/^Dort steht kein Haus\. Mit dem Platz/);
    expect(unplotWarning(4, 1)).toMatch(/4 Bauteile\. 1 Linie führt .*Gleise.*Lagern.*nicht zurücknehmen/);
  });
});
