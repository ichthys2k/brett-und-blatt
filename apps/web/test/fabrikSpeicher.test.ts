import { BUILDING, FORMAT, HANG_SITE, TAL_SITE, TERRAIN_PLANT, WARE, WORK_SITES, factoryFingerprint, saveFactory } from '@brett-und-blatt/fabrik';
import { freezeGround, type Region } from '@brett-und-blatt/gelaende';
import { createWorksite, loadWorksite, openPit, saveWorksite, type Worksite } from '@brett-und-blatt/werkort';
import { DIG_VERSIONS, digPlace, holeSpielWelt } from '@brett-und-blatt/world-mutschelbach';
import { describe, expect, it, vi } from 'vitest';
import type { SaveOutcome } from '../src/lib/worksiteStore';
import { HANG, TAL, type Ground } from '@brett-und-blatt/fabrik-gelaende/hill';
import { FactorySaver, SAVE_ID, advanceWorks, locks, openSession, type Trouble } from '../src/console/fabrikGelaende/persist';
import { Runner } from '../src/console/fabrikGelaende/runner';
import { restoreWorks, storeWorks } from '@brett-und-blatt/fabrik-gelaende/save';
import { exampleWorks, type Works } from '@brett-und-blatt/fabrik-gelaende/works';

const ground: Ground = digPlace(holeSpielWelt());
const NOW = 1_800_000_000_000;

function stored(worksite: Worksite, works: Works): Worksite {
  const r = storeWorks(worksite, works, DIG_VERSIONS, NOW);
  if (!r.ok) throw new Error(r.reason);
  return r.worksite;
}

function restored(worksite: Worksite): Works {
  const r = restoreWorks(worksite, ground, DIG_VERSIONS);
  if (!r.ok) throw new Error(r.reason);
  expect(r.emptied).toEqual([]);
  return r.works;
}

/** Durch die Ablage des Werkorts und wieder zurück. */
function reloaded(worksite: Worksite): Worksite {
  const r = loadWorksite(saveWorksite(worksite), DIG_VERSIONS);
  if (!r.ok) throw new Error(r.reason);
  return r.worksite;
}

function same(a: Works, b: Works): void {
  expect(factoryFingerprint(b.factory)).toEqual(factoryFingerprint(a.factory));
  for (const [n, hill] of a.hills.entries()) {
    const other = b.hills[n]!;
    expect(other.pitState()).toEqual(hill.pitState());
    expect(other.site.heights).toEqual(hill.site.heights);
    expect(other.stock).toBe(hill.stock);
  }
}

/** Ein Gebiet an diesen Kacheln, das einem anderen Spiel gehört. */
function foreign(id: string, tx: number, tz: number): Worksite {
  const region: Region = { id, layer: 'group', owner: 'mia', tx, tz, tw: 1, th: 1 };
  return {
    ...createWorksite('mia'),
    bag: { materials: [[4, 30]], wares: [[WARE.wood, 3]] },
    pits: [openPit(region, freezeGround(region, () => 40), DIG_VERSIONS)],
    plants: [{ id: 'heimat', saved: { kopf: '{"irgendwas":1}' }, computedUntil: null, anchors: [], origin: null }],
  };
}

/** Beispielfabrik, mitten in einer Sekunde angehalten, damit Gefördertes noch nicht abgegraben ist. */
function running(): Works {
  const works = exampleWorks(ground);
  works.build(0, { art: 'haus', type: BUILDING.store, feld: 76 * HANG.side + 46, ware: -1 });
  works.build(0, { art: 'haus', type: BUILDING.quarry, feld: 40 * HANG.side + 62, ware: -1 });
  works.run(works.hills[0]!.site.tick + 137, Infinity);
  return works;
}

describe('Spielstand der Fabrik im Gelände', () => {
  it('hat feste Kennungen, getrennt von den anderen Werkorten', () => {
    expect([HANG.spec.id, TAL.spec.id, HANG.region.id, TAL.region.id, TERRAIN_PLANT]).toEqual([101, 102, 'fabrik-hang', 'fabrik-tal', 'albtrauf']);
    expect(WORK_SITES.map((s) => s.id)).not.toContain(HANG_SITE.id);
    expect(WORK_SITES.map((s) => s.id)).not.toContain(TAL_SITE.id);
  });

  it('übersteht Sichern, die Ablage des Werkorts und Laden', () => {
    const works = running();
    const worksite = stored(createWorksite('mia'), works);
    expect(worksite.pits.map((p) => [p.region.id, p.region.owner])).toEqual([['fabrik-hang', 'mia'], ['fabrik-tal', 'mia']]);
    expect(worksite.plants).toMatchObject([{ id: 'albtrauf', origin: null, computedUntil: NOW, anchors: [{ site: 101 }, { site: 102 }] }]);
    const back = reloaded(worksite);
    expect(saveWorksite(back)).toEqual(saveWorksite(worksite));
    const again = restored(back);
    same(works, again);
    expect(saveFactory(again.factory)).toEqual(saveFactory(works.factory));
    expect(again.canUndo).toBe(false);
    // Ein zweites Sichern ohne Änderung schreibt dasselbe.
    expect(saveWorksite(stored(back, again))).toEqual(saveWorksite(worksite));
  });

  it('läuft nach dem Laden beim Abbauen genauso weiter wie ohne', () => {
    const [control, saved] = [running(), running()];
    const again = restored(reloaded(stored(createWorksite('mia'), saved)));
    const mined = control.hills[0]!.site.deposits.get(1)!.mined;
    for (const works of [control, again]) works.skip(20 * 90 + 7);
    expect(control.hills[0]!.site.deposits.get(1)!.mined).toBeGreaterThan(mined + 20);
    same(control, again);
  });

  it('erneuert nur die eigenen Einträge und zählt die Fassung des Gebiets weiter', () => {
    const works = running();
    const first = stored(foreign('hang', 1, -9), works);
    works.skip(20 * 60);
    const second = stored(first, works);
    expect(second.pits[0]).toBe(first.pits[0]);
    expect(second.plants[0]).toBe(first.plants[0]);
    expect(second.pits.map((p) => p.stamp.revision)).toEqual([0, 1, 0]);
    same(works, restored(reloaded(second)));
  });

  it('lässt, was schon am Werkort liegt, Zeichen für Zeichen stehen', () => {
    const before = foreign('hang', 1, -9);
    const after = stored(before, running());
    const [old, next] = [saveWorksite(before), saveWorksite(after)];
    for (const [key, text] of Object.entries(old)) if (key !== 'kopf') expect(next[key]).toBe(text);
    expect(after.pits[0]).toBe(before.pits[0]);
    expect(after.plants[0]).toBe(before.plants[0]);
    expect([after.bag, after.tick, after.nextSeq]).toEqual([before.bag, before.tick, before.nextSeq]);
    expect(reloaded(after).pits).toHaveLength(3);
  });

  it('legt nichts dazu, wo schon ein Gebiet liegt', () => {
    const works = running();
    for (const [tx, tz] of [[12, 16], [11, 13]] as const) {
      expect(storeWorks(foreign('anderes', tx, tz), works, DIG_VERSIONS, NOW)).toEqual({ ok: false, reason: 'overlap' });
    }
    expect(storeWorks(foreign('fabrik-tal', 1, -9), works, DIG_VERSIONS, NOW)).toEqual({ ok: false, reason: 'conflict' });
  });

  it('lässt einen neueren oder beschädigten Stand unberührt', () => {
    const works = running();
    const worksite = stored(createWorksite('mia'), works);
    const plant = worksite.plants[0]!;
    const withHead = (kopf: string): Worksite => ({ ...worksite, plants: [{ ...plant, saved: { ...plant.saved, kopf } }] });
    const newer = withHead(JSON.stringify({ ...JSON.parse(plant.saved.kopf!), format: FORMAT + 1 }));
    const newerPit: Worksite = { ...worksite, pits: worksite.pits.map((p) => ({ ...p, stamp: { ...p.stamp, ground: p.stamp.ground + 1 } })) };
    const halved: Worksite = { ...worksite, pits: worksite.pits.slice(0, 1) };
    for (const [broken, reason] of [[newer, 'newer'], [newerPit, 'newer'], [withHead('{'), 'broken'], [halved, 'broken']] as const) {
      const text = JSON.stringify(broken);
      expect(restoreWorks(broken, ground, DIG_VERSIONS)).toEqual({ ok: false, reason });
      expect(storeWorks(broken, works, DIG_VERSIONS, NOW)).toEqual({ ok: false, reason });
      expect(JSON.stringify(broken)).toBe(text);
    }
    expect(restoreWorks(createWorksite('mia'), ground, DIG_VERSIONS)).toEqual({ ok: false, reason: 'none' });
  });
});

describe('Laden und Sichern der Fabrik im Gelände', () => {
  const ticks = (seconds: number) => seconds * 20;

  it('holt beim Laden die Zeit seit dem Sichern nach und gräbt das Geförderte ab', () => {
    const [control, saved] = [running(), running()];
    const worksite = reloaded(stored(createWorksite(SAVE_ID), saved));
    const before = control.hills[0]!.site.deposits.get(1)!.mined;
    control.skip(ticks(90));
    control.hills[0]!.pitState();
    const r = restoreWorks(worksite, ground, DIG_VERSIONS, NOW + 90_000);
    if (!r.ok) throw new Error(r.reason);
    expect(r.works.hills[0]!.site.deposits.get(1)!.mined).toBeGreaterThan(before);
    same(control, r.works);
    // Der übergebene Werkort bleibt, wie er war, und eine zurückgestellte Uhr holt nichts nach.
    same(running(), restored(worksite));
    const back = restoreWorks(worksite, ground, DIG_VERSIONS, NOW - 90_000);
    expect(back.ok && factoryFingerprint(back.works.factory)).toEqual(factoryFingerprint(running().factory));
  });

  it('holt auch 30 Tage in kurzer Zeit nach und lässt sich danach wieder laden', () => {
    const worksite = stored(createWorksite(SAVE_ID), running());
    const start = performance.now();
    const r = restoreWorks(worksite, ground, DIG_VERSIONS, NOW + 40 * 24 * 3600_000);
    if (!r.ok) throw new Error(r.reason);
    expect(performance.now() - start).toBeLessThan(5000);
    same(r.works, restored(reloaded(stored(worksite, r.works))));
  });

  it('holt eine Pause im Hintergrund nach', () => {
    const [control, works] = [running(), running()];
    control.skip(ticks(120));
    control.hills[0]!.pitState();
    same(control, advanceWorks(works, ground, NOW, NOW + 120_000)!);
  });

  it('öffnet leer, gespeichert, fremd und unlesbar richtig', () => {
    const worksite = stored(createWorksite(SAVE_ID), running());
    expect(openSession({ ok: true, worksite: null }, true, ground, NOW)).toMatchObject({ stored: false, trouble: null });
    expect(openSession({ ok: true, worksite }, true, ground, NOW + 90_000)).toMatchObject({ stored: true, trouble: null, awayMs: 90_000 });
    expect(openSession({ ok: true, worksite }, false, ground, NOW)).toMatchObject({ stored: true, trouble: 'foreign' });
    for (const reason of ['newer', 'broken', 'blocked'] as const) {
      expect(openSession({ ok: false, reason }, true, ground, NOW)).toMatchObject({ stored: false, trouble: reason });
    }
    expect(openSession({ ok: true, worksite: { ...worksite, pits: [] } }, true, ground, NOW).trouble).toBe('broken');
    expect(['newer', 'broken', 'foreign', 'blocked', 'full'].map((t) => locks(t as Trouble))).toEqual([true, true, true, false, false]);
  });

  it('legt vor dem ersten Umbau keinen Stand an', async () => {
    const writes: Worksite[] = [];
    const save = async (w: Worksite) => (writes.push(w), 'saved' as const);
    const saver = new FactorySaver({ save }, createWorksite(SAVE_ID), false, () => undefined);
    const works = running();
    await saver.save(works, 0, NOW);
    expect(writes).toHaveLength(0);
    await saver.save(works, 1, NOW + 1);
    // Danach wird auch ohne neuen Umbau weiter gesichert.
    await saver.save(works, 0, NOW + 2);
    expect(writes.map((w) => w.plants[0]!.computedUntil)).toEqual([NOW + 1, NOW + 2]);
  });

  it('ist erst fertig, wenn alle Schreibvorgänge fertig sind, und hört nach einem fremden auf', async () => {
    const pending: ((outcome: SaveOutcome) => void)[] = [];
    const seen: (Trouble | null)[] = [];
    const saver = new FactorySaver({ save: () => new Promise<SaveOutcome>((done) => pending.push(done)) }, createWorksite(SAVE_ID), true, (t) => seen.push(t));
    const works = running();
    void saver.save(works, 0, NOW);
    void saver.save(works, 0, NOW + 1);
    let done = false;
    void saver.settled().then(() => (done = true));
    pending[1]!('saved');
    await new Promise((r) => setTimeout(r));
    expect(done).toBe(false);
    pending[0]!('foreign');
    await saver.settled();
    await new Promise((r) => setTimeout(r));
    expect(done).toBe(true);
    void saver.save(works, 1, NOW + 2);
    expect(pending).toHaveLength(2);
    expect(seen).toEqual([null, 'foreign']);
  });

  it('baut nicht, solange die Fabrik gesperrt ist', () => {
    const works = running();
    const runner = new Runner(works, 'gesperrt');
    const before = factoryFingerprint(works.factory);
    expect(runner.build(0, { art: 'haus', type: BUILDING.store, feld: 90 * HANG.side + 46, ware: -1 })).toBe(false);
    expect(runner.undo()).toBe(false);
    expect([runner.changes, runner.message?.text]).toEqual([0, 'gesperrt']);
    expect(factoryFingerprint(works.factory)).toEqual(before);
  });
});

it('liest den geladenen Stand beim Sichern nicht noch einmal: Zu mehreren hinge sonst jedes Gerät bei jeder Sicherung', () => {
  const base = reloaded(stored(createWorksite('mia'), running()));
  const works = restored(base);
  const parse = vi.spyOn(JSON, 'parse');
  const again = stored(base, works);
  const reads = parse.mock.calls.length;
  parse.mockRestore();
  expect(reads).toBe(0);
  same(works, restored(reloaded(again)));
});
