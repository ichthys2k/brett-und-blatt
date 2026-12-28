import {
  MATERIALS, TILE_CELLS, UNITS_PER_WARE, columnTop, freezeGround, heightAt, toCm,
  type FirmBand, type HeightField, type Region, type Strata,
} from '@brett-und-blatt/gelaende';
import { hudContractChecks } from '@brett-und-blatt/hud/light';
import { changeMaterial, createWorksite, loadWorksite, openPit, saveWorksite, type Worksite } from '@brett-und-blatt/werkort';
import { describe, expect, it } from 'vitest';
import {
  BAG_UNITS, BAG_WARES, DIG_HUD, DigPointer, DigWork, REACH_M, REST_MS, bagBar, bagContainer, carriedUnits, deedHint, hitGround, nextChoice, questDeeds, spotAhead, inReach, withinReach,
  type Deed, type WorkInput,
} from '../src';

const [SOIL, CLAY, , LIMESTONE] = MATERIALS.map((m) => m.id) as [number, number, number, number];
const WORLD = { ground: 1, strata: 1 };
const strata: Strata = {
  version: 1,
  bands: (_i, _j, ground): FirmBand[] => [{ material: SOIL, bottom: ground - 40 }, { material: CLAY, bottom: ground - 200 }, { material: LIMESTONE, bottom: -5000 }],
};
/** Sanfter Hang, damit „höchster“ und „tiefster“ Punkt verschieden sind. */
const hill = (x: number): number => 10 + x * 0.1;
const base: HeightField = { cm: (i) => toCm(hill(i * 2)), surface: () => null, revision: () => 0 };
const region: Region = { id: 'grube', layer: 'group', owner: 'ich', tx: 0, tz: 0, tw: 1, th: 1 };

function start(change: (w: Worksite) => Worksite = (w) => w, mayChange?: (i: number, j: number) => boolean) {
  const work = new DigWork(change(createWorksite('ich')), { base, strata, ...(mayChange ? { mayChange } : {}) });
  expect(work.open(openPit(region, freezeGround(region, hill), WORLD))).toBe(true);
  return work;
}

const FEET = { x: 30, z: 30 };
const AIM = { x: 34, z: 30 };
const dig: WorkInput = { dig: true, dump: null, aim: AIM, feet: FEET };
const idle: WorkInput = { dig: false, dump: null, aim: null, feet: FEET };
const run = (work: DigWork, input: WorkInput, seconds: number): Deed[] =>
  Array.from({ length: Math.round(seconds * 20) }, () => work.step(0.05, input)).flat();

/** Alles, was im Boden und im Beutel liegt, in Einheiten. */
function everything(work: DigWork): number {
  let sum = carriedUnits(work.bag);
  for (let j = 0; j < TILE_CELLS; j++) for (let i = 0; i < TILE_CELLS; i++) sum += work.cm(i, j);
  return sum;
}

describe('Graben und Tragen', () => {
  it('gräbt vier Stiche je Sekunde, den ersten sofort', () => {
    const work = start();
    expect(work.step(0.05, dig)).toEqual([{ kind: 'dug', i: 18, j: 15, material: SOIL, units: 10, wares: 0 }]);
    expect(run(work, dig, 0.2)).toEqual([]);
    expect(run(work, dig, 1).filter((d) => d.kind === 'dug')).toHaveLength(4);
  });

  it('verliert und erfindet nichts, auch nicht beim Rutschen und Schütten', () => {
    const work = start();
    const before = everything(work);
    run(work, dig, 9);
    expect(carriedUnits(work.bag)).toBeGreaterThan(100);
    expect(everything(work)).toBe(before);
    run(work, { ...idle, aim: { x: 26, z: 30 }, dump: CLAY }, 3);
    run(work, idle, 5);
    expect(everything(work)).toBe(before);
  });

  it('hört auf, wenn der Beutel voll ist, und sagt es einmal je Drücken', () => {
    const work = start((w) => ({ ...w, bag: changeMaterial(w.bag, SOIL, BAG_UNITS - 7) }));
    const deeds = run(work, dig, 2);
    expect(deeds).toEqual([{ kind: 'dug', i: 18, j: 15, material: SOIL, units: 7, wares: 1 }, { kind: 'bagFull' }]);
    expect(carriedUnits(work.bag)).toBe(BAG_UNITS);
    run(work, idle, 0.1);
    expect(run(work, dig, 1)).toEqual([{ kind: 'bagFull' }]);
  });

  it('schüttet am tiefsten Punkt, höchstens was da ist, und nie unter die Füße', () => {
    const work = start((w) => ({ ...w, bag: changeMaterial(w.bag, SOIL, 30) }));
    const dump = { ...idle, dump: SOIL, aim: AIM };
    expect(run(work, dump, 1)).toEqual([
      { kind: 'dumped', i: 16, j: 15, material: SOIL, units: 25, wares: 1 },
      expect.objectContaining({ kind: 'dumped', units: 5, wares: 0 }),
      { kind: 'refused', reason: 'empty' },
    ]);
    const own = start((w) => ({ ...w, bag: changeMaterial(w.bag, SOIL, 400) }));
    const standing = [31, 31] as const;
    for (const deed of run(own, { ...dump, feet: { x: standing[0], z: standing[1] }, aim: { x: standing[0], z: standing[1] } }, 3)) {
      if (deed.kind === 'dumped') expect(Math.abs(deed.i * 2 - standing[0]) >= 2 || Math.abs(deed.j * 2 - standing[1]) >= 2).toBe(true);
    }
  });

  it('achtet auf Reichweite, Rand und Gebautes', () => {
    expect(run(start(), { ...dig, aim: { x: FEET.x + REACH_M + 1, z: 30 } }, 1)).toEqual([{ kind: 'refused', reason: 'far' }]);
    expect(run(start(), { ...dig, feet: { x: -8, z: 30 }, aim: { x: -6, z: 30 } }, 1)).toEqual([{ kind: 'refused', reason: 'bounds' }]);
    const kept = start(undefined, () => false);
    expect(run(kept, dig, 1)).toEqual([{ kind: 'refused', reason: 'kept' }]);
    expect(kept.changes).toBe(1);
  });

  it('übersteht Sichern und Laden mitten im Rutschen und läuft danach gleich weiter', () => {
    // Mehr offene Punkte, als ein Takt prüft: So bleibt beim Sichern etwas in der Warteschlange.
    const pit = { ...openPit(region, freezeGround(region, hill), WORLD), sliding: Array.from({ length: 1000 }, (_, n) => n) };
    const work = new DigWork({ ...createWorksite('ich'), pits: [pit] }, { base, strata });
    work.step(0.05, dig);
    expect(work.sliding).toBeGreaterThan(0);
    const read = loadWorksite(JSON.parse(JSON.stringify(saveWorksite(work.snapshot()))) as Record<string, string>, WORLD);
    if (!read.ok) throw new Error(read.reason);
    const again = new DigWork(read.worksite, { base, strata });
    expect(again.bag).toEqual(work.bag);
    // Die gehaltene Taste gehört nicht zum Stand: Nach dem Laden beginnt sie neu, darum hier in beiden.
    for (const w of [work, again]) {
      run(w, idle, 0.1);
      run(w, dig, 2);
    }
    expect(again.snapshot()).toEqual(work.snapshot());
  });

  it('meldet, wenn es deutlich nachrutscht, aber nicht in einem fort', () => {
    const work = start((w) => ({ ...w, bag: changeMaterial(w.bag, SOIL, 60 * UNITS_PER_WARE) }));
    const slides = (deeds: Deed[]) => deeds.filter((d) => d.kind === 'slid').length;
    expect(slides(run(work, idle, 1))).toBe(0);
    const told = slides(run(work, { ...idle, aim: AIM, dump: SOIL }, 14));
    expect(told).toBeGreaterThan(0);
    expect(told).toBeLessThanOrEqual(7);
  });

  it('ist das Höhenfeld der Welt: Grube innen, Grundgelände außen, neue Fassung nur nach Änderungen', () => {
    const work = start();
    expect([work.covers(0, 0), work.covers(1, 0), work.covers(0, -1)]).toEqual([true, false, false]);
    // Die Naht zur Nachbarkachel gehört schon zum Grundgelände und bleibt lesbar.
    expect(work.cm(TILE_CELLS, 3)).toBe(base.cm(TILE_CELLS, 3));
    const before = work.revision(0, 0);
    run(work, dig, 1);
    expect(work.revision(0, 0)).toBeGreaterThan(before);
    expect(work.revision(5, 5)).toBe(0);
    expect(work.cm(-3, 4)).toBe(base.cm(-3, 4));
    expect(work.surface(18, 15)).not.toBeNull();
    const [index, column] = work.snapshot().pits[0]!.columns.find(([n]) => n === 15 * TILE_CELLS + 18)!;
    expect([index, columnTop(column)]).toEqual([498, work.cm(18, 15)]);
  });

  it('nimmt kein fremdes und kein überdecktes Gebiet', () => {
    const work = start();
    const pit = (r: Region) => openPit(r, freezeGround(r, hill), WORLD);
    expect(work.open(pit({ ...region, id: 'zwei' }))).toBe(false);
    expect(work.open(pit({ ...region, id: 'zwei', tx: 3, owner: 'du' }))).toBe(false);
    expect(work.open(pit({ ...region, id: 'zwei', tx: 3 }))).toBe(true);
  });
});

describe('Zielen', () => {
  it('findet den Boden unter dem Strahl', () => {
    const spot = hitGround(base, [30, 18, 40], [0, -Math.SQRT1_2, -Math.SQRT1_2], 30)!;
    expect(spot.x).toBe(30);
    expect(40 - spot.z).toBeCloseTo(18 - heightAt(base, 30, spot.z), 1);
    expect(hitGround(base, [30, 18, 40], [0, 1, 0], 30)).toBeNull();
  });

  it('zielt ohne Maus vor die Füße', () => {
    expect(spotAhead({ x: 5, z: 5 }, 0)).toEqual({ x: 5, z: 2 });
  });
});

describe('Taten und Anzeige', () => {
  it('zählt für Quests nur ganze Waren, einmal gesamt und einmal je Stoff', () => {
    const deeds: Deed[] = [
      { kind: 'dug', i: 1, j: 1, material: CLAY, units: 5, wares: 0 },
      { kind: 'dug', i: 1, j: 1, material: CLAY, units: 5, wares: 1 },
      { kind: 'dug', i: 1, j: 1, material: SOIL, units: 10, wares: 1 },
      { kind: 'bagFull' },
    ];
    expect(questDeeds(deeds)).toEqual([{ name: 'dug', count: 2 }, { name: 'dug:clay', count: 1 }, { name: 'dug:soil', count: 1 }]);
  });

  it('zeigt ganze Waren und ist erst voll, wenn nichts mehr hineinpasst', () => {
    const bag = changeMaterial(changeMaterial(createWorksite('ich').bag, CLAY, 3 * UNITS_PER_WARE + 24), SOIL, 10);
    expect(bagContainer(bag, 'ich').slots).toEqual([{ item: 'clay', count: 3 }]);
    expect(bagBar(bag).value).toBe(4);
    expect(bagBar(changeMaterial(bag, SOIL, BAG_UNITS - carriedUnits(bag) - 1)).value).toBe(BAG_WARES - 1);
  });

  it('behält die Wahl, solange etwas davon da ist', () => {
    const bag = changeMaterial(createWorksite('ich').bag, CLAY, 1);
    expect(nextChoice(bag, CLAY, SOIL)).toBe(CLAY);
    expect(nextChoice(bag, LIMESTONE, SOIL)).toBe(SOIL);
  });

  it('erklärt jede Ablehnung in Worten', () => {
    for (const reason of ['bounds', 'kept', 'far', 'empty'] as const) expect(deedHint({ kind: 'refused', reason })).toMatch(/\.$/);
  });
});

describe('HUD-Vertrag', () => {
  for (const check of hudContractChecks(DIG_HUD, { world: 'graben' })) it(check.name, check.run);
});

describe('Halten mit Maus und Finger', () => {
  const touch = { id: 1, button: 0, mouse: false, locked: false, x: 100, y: 100 };

  it('gräbt mit gefangener Maus sofort in der Bildmitte, rechts schüttet', () => {
    const pointer = new DigPointer();
    pointer.down({ ...touch, mouse: true, locked: true }, 0);
    expect(pointer.held(0)).toEqual({ kind: 'dig', at: null });
    pointer.up(1);
    expect(pointer.held(10)).toBeNull();
    pointer.down({ ...touch, button: 2, mouse: true, locked: true }, 20);
    expect(pointer.held(20)).toEqual({ kind: 'dump', at: null });
  });

  it('wartet beim Finger auf Ruhe, dann darf er wandern', () => {
    const pointer = new DigPointer();
    pointer.down(touch, 0);
    expect(pointer.held(REST_MS - 1)).toBeNull();
    expect(pointer.held(REST_MS)).toEqual({ kind: 'dig', at: { x: 100, y: 100 } });
    pointer.move(1, 160, 100, REST_MS + 50);
    expect(pointer.held(REST_MS + 60)).toEqual({ kind: 'dig', at: { x: 160, y: 100 } });
  });

  it('bleibt bei gefangener Maus am Graben, auch wenn eine Bewegung keine Taste meldet', () => {
    const win = Object.assign(new EventTarget(), { document: { pointerLockElement: {} } });
    const send = (type: string, button: number, buttons: number) => win.dispatchEvent(Object.assign(new Event(type), { pointerType: 'mouse', pointerId: 1, button, buttons, clientX: 0, clientY: 0 }));
    const pointer = new DigPointer();
    const detach = pointer.attach(win as unknown as Window, () => true);
    const kind = () => pointer.held(performance.now())?.kind ?? null;
    send('pointerdown', 0, 1);
    send('pointermove', -1, 0);
    expect(kind()).toBe('dig');
    // Rechts dazu, dann links los: Es bleibt beim Schütten, bis auch rechts los ist.
    send('pointermove', 2, 3);
    send('pointermove', 0, 2);
    expect(kind()).toBe('dump');
    send('pointerup', 2, 0);
    expect(kind()).toBeNull();
    detach();
  });

  it('hält Ziehen und zwei Finger für Kamera', () => {
    const pointer = new DigPointer();
    pointer.down(touch, 0);
    pointer.move(1, 130, 100, 50);
    expect(pointer.held(REST_MS * 2)).toBeNull();
    pointer.down(touch, 0);
    pointer.down({ ...touch, id: 2 }, 100);
    expect(pointer.held(REST_MS * 2)).toBeNull();
  });
});

it('holt ein zu weites Ziel in Reichweite', () => {
  const far = withinReach(FEET, { x: FEET.x + 30, z: FEET.z + 40 });
  expect(inReach(FEET, far)).toBe(true);
  expect(far.x - FEET.x).toBeCloseTo((REACH_M - 0.01) * 0.6);
  expect(withinReach(FEET, AIM)).toBe(AIM);
});
