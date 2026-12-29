/* Zurücknehmen am gemeinsamen Hang: Der Server schreibt mit, die Rücknahme geht als Handgriff an alle. */
import { MATERIALS, freezeGround, toCm, type HeightField, type Region, type Strata } from '@brett-und-blatt/gelaende';
import { Journal, createWorksite, openPit, planRevert, saveWorksite, type JournalRow } from '@brett-und-blatt/werkort';
import { describe, expect, it } from 'vitest';
import { Chronicle, LEAD, LiveDigWork, isDigCommand, readSoilKey, restoreCommands, type DigCommand, type LiveClock, type WorkPlace } from '../src';

const [SOIL, CLAY, , LIMESTONE] = MATERIALS.map((m) => m.id) as [number, number, number, number];
const strata: Strata = {
  version: 1,
  bands: (_i, _j, ground) => [{ material: SOIL, bottom: ground - 40 }, { material: CLAY, bottom: ground - 200 }, { material: LIMESTONE, bottom: -5000 }],
};
const hill = (x: number): number => 10 + x * 0.1;
const base: HeightField = { cm: (i) => toCm(hill(i * 2)), surface: () => null, revision: () => 0 };
const region: Region = { id: 'grube', layer: 'group', owner: 'wir', tx: 0, tz: 0, tw: 1, th: 1 };
const [ANNA, BEN] = ['0000000a', '0000000b'];
const START = 1_800_000_000_000;

/** Server und zwei Geräte an derselben Reihe. */
function town(place: Partial<WorkPlace> = {}) {
  const first = { ...createWorksite('wir'), pits: [openPit(region, freezeGround(region, hill), { ground: 1, strata: 1 })] };
  const works = [0, 1, 2].map(() => {
    const clock: LiveClock = { ms: START };
    return new LiveDigWork(first, { base, strata, ...place }, clock, 'server', () => {});
  });
  const [server] = works as [LiveDigWork];
  const chronicle = new Chronicle(new Journal());
  server.follow(chronicle);
  const rows = new Map<number, JournalRow>();
  let ms = START;
  const apply = (who: string, command: DigCommand): void => {
    const sent = JSON.parse(JSON.stringify(command)) as unknown;
    if (!isDigCommand(sent)) throw new Error('unlesbar');
    for (const work of works) work.apply(who, sent);
  };
  const run = (ticks: number): void => {
    for (let k = 0; k < ticks; k++) {
      ms += 50;
      for (const work of works) work.liveTick(ms);
    }
  };
  const calm = (): void => {
    do run(1); while (server.sliding > 0);
  };
  const store = (): JournalRow[] => {
    for (const row of chronicle.journal.take(ms)) rows.set(row.id, row);
    return [...rows.values()].filter((r) => r.changes.length > 0);
  };
  return {
    server, run, calm, store, apply,
    dig: (who: string, x: number, z: number) => apply(who, { k: 'dig', aim: [x * 100, z * 100], feet: [x * 100 - 200, z * 100] }),
    revert: (who: string) => {
      const plan = planRevert(store(), (key) => server.savedValue(key), { who, from: 0, to: Infinity });
      for (const command of restoreCommands(plan.changes)) apply(LEAD, command);
      calm();
      return plan;
    },
    leave: (who: string) => works.forEach((w) => w.forget(who)),
    same: () => new Set(works.map((w) => JSON.stringify(saveWorksite(w.snapshot())))).size === 1,
    columns: () => server.pitStates()[0]!.columns,
  };
}

describe('Protokoll am gemeinsamen Hang', () => {
  it('stellt den Hang wieder her, samt allem, was nachgerutscht ist, auf allen Geräten gleich', () => {
    const t = town();
    for (let k = 0; k < 60; k++) {
      for (const [x, z] of [[40, 40], [42, 40], [40, 42], [42, 42], [44, 42]] as const) t.dig(ANNA, x, z);
      // Leerer Beutel, damit das Loch tief genug zum Nachrutschen wird.
      t.leave(ANNA);
      t.run(5);
    }
    t.calm();
    expect(t.columns().length).toBeGreaterThan(12);
    expect(new Set(t.store().map((r) => r.who))).toEqual(new Set([ANNA]));
    const plan = t.revert(ANNA);
    expect(plan.kept).toBe(0);
    expect(t.columns()).toEqual([]);
    expect(t.same()).toBe(true);
  });

  it('lässt das Loch der anderen Person, wie es ist, und nimmt die Rücknahme wieder zurück', () => {
    const t = town();
    for (let k = 0; k < 12; k++) { t.dig(ANNA, 20, 20); t.dig(BEN, 90, 90); t.run(5); }
    t.calm();
    const before = JSON.stringify(t.columns());
    const bens = t.store().filter((r) => r.who === BEN).flatMap((r) => r.changes.map(([key]) => readSoilKey(key)!.index));
    t.revert(ANNA);
    expect(t.columns().map(([index]) => index)).toEqual([...new Set(bens)].sort((a, b) => a - b));
    t.revert(LEAD);
    expect(JSON.stringify(t.columns())).toBe(before);
    expect(t.same()).toBe(true);
  });

  it('nimmt nichts an, was nicht von der Leitung kommt oder nicht zum Boden passt', () => {
    const t = town();
    t.apply(ANNA, { k: 'restore', region: 'grube', columns: [[500, '100']] });
    t.apply(LEAD, { k: 'restore', region: 'grube', columns: [[500, '9999'], [500, 'x'], [999_999, null], [0, '100']] });
    t.apply(LEAD, { k: 'restore', region: 'anderswo', columns: [[500, '100']] });
    expect(t.columns()).toEqual([]);
    expect(isDigCommand({ k: 'restore', region: 'grube', columns: [[-1, null]] })).toBe(false);
  });

  it('ändert nichts unter einem Bau', () => {
    let built = false;
    const t = town({ mayChange: () => !built });
    t.dig(ANNA, 40, 40);
    t.calm();
    const before = JSON.stringify(t.columns());
    built = true;
    t.revert(ANNA);
    expect(JSON.stringify(t.columns())).toBe(before);
  });
});
