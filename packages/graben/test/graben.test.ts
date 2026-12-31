import {
  MATERIALS, SPECIES, TILE_CELLS, UNITS_PER_WARE, columnTop, freezeForest, freezeGround, heightAt, toCm,
  type FirmBand, type HeightField, type Region, type Strata,
} from '@brett-und-blatt/gelaende';
import { hudContractChecks, reconcileSlots } from '@brett-und-blatt/hud/light';
import { amountOf, changeMaterial, changeSaplings, changeWare, createWorksite, loadWorksite, openGrove, openPit, saplingsOf, saveWorksite, setTool, cornersOf, type Station, type Worksite } from '@brett-und-blatt/werkort';
import { WARE, WARES } from '@brett-und-blatt/fabrik';
import { describe, expect, it } from 'vitest';
import { choiceAt, forestHotbar, slotOf, stepChoice,
  BAG_UNITS, BAG_WARES, DIG_HUD, DIG_ITEMS, pourContainer, DigPointer, DigWork, REACH_M, REST_MS, bagBar, bagContainer, carriedUnits, deedHint, hitGround, nextChoice, questDeeds, spotAhead, inReach, withinReach,
  UPGRADES, nextSapling, tappedTree, openUpgrades, treeInWay, treeOnWay, upgradeBlocker, upgradeOf, upgradeState, waresOf,
  GUIDE_LINES, SMELT, centreOf, guideStep, nextGoal, secondsLeft, smelted,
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

describe('Boden unter Bauten', () => {
  it('rutscht nicht weg und wird nicht verschüttet, wenn daneben tief gegraben wird', () => {
    const haus = (i: number, j: number) => i >= 19 && i <= 21 && j >= 14 && j <= 16;
    const grube = (mayChange?: (i: number, j: number) => boolean) => {
      let work = start(undefined, mayChange);
      // Zehn volle Beutel; dazwischen wird er geleert.
      for (let k = 0; k < 10; k++) {
        run(work, dig, 15);
        work = new DigWork({ ...work.snapshot(), bag: createWorksite('ich').bag }, { base, strata, ...(mayChange ? { mayChange } : {}) });
      }
      run(work, idle, 20);
      return work;
    };
    const work = grube((i, j) => !haus(i, j));
    const frei = grube();
    let bewegt = 0;
    for (let j = 14; j <= 16; j++) for (let i = 19; i <= 21; i++) {
      expect(work.cm(i, j)).toBe(base.cm(i, j));
      if (frei.cm(i, j) !== base.cm(i, j)) bewegt++;
    }
    expect(bewegt).toBeGreaterThan(0);
  });
});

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

describe('Fällen und Pflanzen', () => {
  const SLOT = { i: 18, j: 16 };
  const HOUR = 3_600_000;
  /** Buche auf (18, 16), Fichte daneben; die Uhr stellt der Test. */
  function woods(change: (w: Worksite) => Worksite = (w) => w) {
    const clock = { now: 1000 };
    const natural = freezeForest(region, (i, j) => (i === SLOT.i && j === SLOT.j ? 1 : i === 26 && j === 16 ? 2 : null));
    const worksite = change({ ...createWorksite('ich'), pits: [openPit(region, freezeGround(region, hill), WORLD)], groves: [openGrove(region, natural, clock.now)] });
    const work = new DigWork(worksite, { base, strata, clock: () => clock.now });
    return { work, clock };
  }
  const chop: WorkInput = { dig: true, dump: null, aim: { x: 36, z: 32 }, feet: { x: 33, z: 32 }, tree: SLOT };
  const plant: WorkInput = { ...chop, dig: false, dump: 'sapling', tree: null };

  it('fällt mit bloßen Händen in unter vier Sekunden, gibt Holz und Setzlinge und gräbt beim Weiterhalten nicht', () => {
    const { work } = woods();
    const deeds = run(work, chop, 6);
    expect(deeds.at(-1)).toEqual({ kind: 'felled', ...SLOT, species: 1, stage: 3, wood: SPECIES[1].wood, saplings: 2 });
    expect(deeds).toHaveLength(15);
    expect(amountOf(work.bag.wares, WARE.wood)).toBe(6);
    expect(nextSapling(work.gear)).toBe(1);
    expect(work.forest!.at(SLOT.i, SLOT.j, work.forestNow)!.stage).toBe(0);
  });

  it('fällt mit der Axt schneller', () => {
    const strokes = [0, 1, 2].map((tier) => run(woods((w) => ({ ...w, gear: setTool(w.gear, 'axe', tier as 0 | 1 | 2) })).work, chop, 6).length);
    expect(strokes).toEqual([15, 6, 3]);
  });

  it('fängt nicht an, wenn das Holz nicht in den Beutel passt', () => {
    const { work } = woods((w) => ({ ...w, bag: changeWare(w.bag, WARE.wood, BAG_WARES - 5) }));
    expect(run(work, chop, 2)).toEqual([{ kind: 'bagFull' }]);
    expect(work.drop(WARE.wood, 1, idle.feet, 0)).toMatchObject({ kind: 'dropped', wares: 1 });
    expect(run(work, idle, 0.1)).toEqual([]);
    expect(run(work, chop, 5).at(-1)).toMatchObject({ kind: 'felled' });
  });

  it('pflanzt einen Setzling je Drücken, und der wächst auch ohne Spiel', () => {
    const { work, clock } = woods((w) => ({ ...w, gear: changeSaplings(w.gear, 2, 2) }));
    const spot = { ...plant, aim: { x: 29, z: 25 }, feet: { x: 30, z: 30 } };
    expect(run(work, spot, 1)).toEqual([{ kind: 'planted', i: 14, j: 12, species: 2 }]);
    expect(saplingsOf(work.gear, 2)).toBe(1);
    run(work, idle, 0.1);
    expect(run(work, spot, 1)).toEqual([{ kind: 'refused', reason: 'taken' }]);
    const read = loadWorksite(saveWorksite(work.snapshot()), WORLD);
    if (!read.ok) throw new Error(read.reason);
    clock.now += 2 * HOUR;
    const later = new DigWork(read.worksite, { base, strata, clock: () => clock.now });
    expect(later.forest!.at(14, 12, later.forestNow)!.stage).toBe(3);
    // Eine zurückgestellte Uhr lässt nichts schrumpfen.
    clock.now = 0;
    expect(later.forest!.at(14, 12, later.forestNow)!.stage).toBe(3);
  });

  it('gräbt nicht unter Bäumen, aber Stümpfe und Setzlinge gehen mit der Erde weg', () => {
    const { work } = woods();
    const under = { ...chop, tree: null };
    expect(run(work, { ...under, aim: { x: 36, z: 32 } }, 1)[0]).toMatchObject({ kind: 'refused', reason: 'tree' });
    run(work, idle, 0.1);
    run(work, chop, 5);
    run(work, idle, 0.1);
    run(work, plant, 0.3);
    run(work, idle, 0.1);
    expect(saplingsOf(work.gear, 1)).toBe(1);
    expect(run(work, under, 1)[0]).toMatchObject({ kind: 'dug' });
    expect(saplingsOf(work.gear, 1)).toBe(2);
    expect(work.forest!.at(SLOT.i, SLOT.j, work.forestNow)).toBeNull();
  });

  it('meint den angetippten Baum, sonst den auf dem Weg vor den Füßen', () => {
    const tree = (x: number, z: number) => ({ i: x / 2, j: z / 2, x, z, y: 10, crown: 14, r: 3 });
    const [near, far, aside] = [tree(0, -3), tree(0, -5), tree(4, -3)];
    expect(treeOnWay([far, near, aside], { x: 0, z: 0 }, { x: 0, z: -6 })).toBe(near);
    expect(treeOnWay([tree(0, 1)], { x: 0, z: 0 }, { x: 0, z: -3 })).toBeNull();
    expect(treeInWay([aside], { x: 6, z: -4 })).toBe(aside);
    expect(treeInWay([aside], { x: 8, z: -4 })).toBeNull();
    expect(tappedTree([far, near], [0, 14, 10], [0, 0, -1])).toBe(near);
    expect(tappedTree([aside], [-9, 11, 10], [0, 0, -1])).toBeNull();
  });
});

const loaded = (wood: number, stone: number) => (w: Worksite): Worksite => ({ ...w, bag: changeMaterial(changeWare(w.bag, WARE.wood, wood), LIMESTONE, stone * UNITS_PER_WARE) });

describe('Werkzeuge', () => {
  it('baut nur mit allem Nötigen, eine Stufe nach der anderen, die Hacke nur an der Werkbank', () => {
    const work = start(loaded(9, 4));
    const craft = (id: string) => work.craft(upgradeOf(id)!, FEET);
    expect(craft('iron-hoe')).toBeNull();
    expect(craft('stone-axe')).toMatchObject({ kind: 'crafted' });
    expect(craft('stone-axe')).toBeNull();
    expect(craft('stone-hoe')).toBeNull();
    expect(work.build('bench', FEET, 0)).toEqual({ kind: 'built', station: 'bench' });
    expect(craft('stone-hoe')).toMatchObject({ kind: 'crafted' });
    expect(work.gear.tools).toEqual({ hoe: 1, axe: 1 });
    expect([waresOf(work.bag, 'wood'), waresOf(work.bag, 'limestone')]).toEqual([0, 0]);
    expect(questDeeds([{ kind: 'crafted', upgrade: UPGRADES[0]! }])).toEqual([{ name: 'crafted:stone-axe', count: 1 }]);
  });

  it('gräbt mit der Steinhacke doppelt so viel je Stich', () => {
    expect(start((w) => ({ ...w, gear: setTool(w.gear, 'hoe', 1) })).step(0.05, dig)[0]).toMatchObject({ units: 20 });
  });

  it('nennt in Worten, was fehlt und wo gebaut wird', () => {
    const { bag, gear } = createWorksite('ich');
    const blocker = (id: string, have = bag, atBench = false) => upgradeBlocker(upgradeOf(id)!, upgradeState(upgradeOf(id)!, have, gear, atBench), have);
    expect(blocker('stone-axe')).toBe('Es fehlen 2 Holz und 2 Kalkstein.');
    expect(blocker('stone-axe', loaded(2, 1)(createWorksite('ich')).bag)).toBe('Es fehlt 1 Kalkstein.');
    expect(blocker('stone-hoe')).toMatch(/fehlen.*Werkbank\.$/);
    expect(blocker('stone-hoe', loaded(3, 2)(createWorksite('ich')).bag)).toBe('Geh dafür zur Werkbank.');
    expect(blocker('stone-hoe', loaded(3, 2)(createWorksite('ich')).bag, true)).toBeNull();
    expect(openUpgrades(gear).map((r) => r.id)).toEqual(['stone-axe', 'stone-hoe']);
    expect(openUpgrades(setTool(gear, 'axe', 1)).map((r) => r.id)).toEqual(['stone-hoe', 'iron-axe']);
  });
});

describe('Werkbank und Ofen', () => {
  const ORE = MATERIALS.find((m) => m.key === 'bog-iron')!.id;
  const all = (w: Worksite): Worksite => ({ ...w, bag: { materials: [[CLAY, 6 * UNITS_PER_WARE], [LIMESTONE, 3 * UNITS_PER_WARE]], wares: [[WARE.wood, 4]] } });
  const fuel = { materials: [[ORE, 6 * UNITS_PER_WARE]], wares: [[WARE.wood, 5]] } as const;
  /** Werkort mit gefülltem Beutel und einem Ofen vor der Figur; die Uhr stellt der Test. */
  function smithy() {
    const clock = { now: 1_000_000 };
    const pits = [openPit(region, freezeGround(region, hill), WORLD)];
    const place = { base, strata, clock: () => clock.now };
    const first = new DigWork({ ...all(createWorksite('ich')), pits }, place);
    expect(first.build('oven', FEET, 0)).toMatchObject({ kind: 'built' });
    const work = new DigWork({ ...first.snapshot(), bag: fuel }, place);
    return { work, clock, oven: () => work.near('oven', FEET)!, reload: () => {
      const read = loadWorksite(saveWorksite(work.snapshot()), WORLD);
      if (!read.ok) throw new Error(read.reason);
      return new DigWork(read.worksite, place);
    } };
  }

  it('stellt vor die Figur, mit der Vorderseite zu ihr, und sperrt dort Graben, Schütten und Pflanzen', () => {
    const work = start(all);
    work.build('bench', FEET, 0);
    const [bench] = work.stations;
    const { x, z } = centreOf(bench!);
    expect(z).toBeLessThan(FEET.z);
    expect(Math.abs(x - FEET.x)).toBeLessThan(2);
    expect(bench!.turn).toBe(0);
    const before = cornersOf(bench!).map(([i, j]) => work.cm(i, j));
    run(work, { ...dig, aim: { x, z } }, 3);
    run(work, { ...idle, dump: CLAY, aim: { x, z } }, 3);
    expect(cornersOf(bench!).map(([i, j]) => work.cm(i, j))).toEqual(before);
    expect(waresOf(work.bag, 'wood')).toBe(0);
  });

  it('stellt nichts auf schiefen, verbauten oder fremden Boden und sagt, warum', () => {
    const steep = new DigWork({ ...all(createWorksite('ich')), pits: [openPit(region, freezeGround(region, (x) => 10 + x * 0.5), WORLD)] }, { base, strata });
    expect(steep.build('bench', FEET, 0)).toEqual({ kind: 'noRoom', reason: 'steep' });
    expect(start(all, () => false).build('bench', FEET, 0)).toEqual({ kind: 'noRoom', reason: 'blocked' });
    expect(start(all).build('bench', { x: -40, z: 30 }, 0)).toEqual({ kind: 'noRoom', reason: 'blocked' });
    expect(start().build('bench', FEET, 0)).toBeNull();
    const rocky = new DigWork({ ...all(createWorksite('ich')), pits: [openPit(region, freezeGround(region, hill), WORLD)] }, { base, strata, cluttered: () => true });
    expect(rocky.build('bench', FEET, 0)).toEqual({ kind: 'noRoom', reason: 'blocked' });
    for (const reason of ['steep', 'blocked'] as const) expect(deedHint({ kind: 'noRoom', reason })).toMatch(/\.$/);
  });

  it('gibt beim Wegräumen alles zurück, auch den Inhalt des Ofens', () => {
    const { work, clock, oven } = smithy();
    work.stoke(oven());
    clock.now += SMELT.ms;
    expect(work.clear(oven())).toEqual({ kind: 'cleared', station: 'oven' });
    expect(work.stations).toEqual([]);
    expect(['clay', 'limestone', 'iron', 'bog-iron', 'wood'].map((key) => waresOf(work.bag, key))).toEqual([6, 3, 1, 3, 3]);
  });

  it('schmilzt nach der Uhr, auch ohne Spiel, und verliert beim Neuladen nichts', () => {
    const { work, clock, oven, reload } = smithy();
    expect(work.stoke(oven())).toEqual({ kind: 'stoked', iron: 2 });
    expect([waresOf(work.bag, 'bog-iron'), waresOf(work.bag, 'wood')]).toEqual([0, 1]);
    expect(work.unload(oven())).toBeNull();
    clock.now += SMELT.ms + 100;
    expect(secondsLeft(oven(), clock.now)).toBeCloseTo(SMELT.ms / 1000 - 0.1);
    expect(work.unload(oven())).toEqual({ kind: 'smelted', iron: 1 });
    const later = reload();
    clock.now += SMELT.ms;
    expect(later.unload(later.near('oven', FEET)!)).toEqual({ kind: 'smelted', iron: 1 });
    expect(waresOf(later.bag, 'iron')).toBe(2);
    expect(later.unload(later.near('oven', FEET)!)).toBeNull();
  });

  it('gibt mit einer zurückgestellten Uhr weder etwas doppelt noch wartet es länger als eine Schmelze', () => {
    const { work, clock, oven } = smithy();
    work.stoke(oven());
    clock.now -= 500_000;
    expect(work.unload(oven())).toBeNull();
    expect(secondsLeft(oven(), clock.now)).toBeLessThanOrEqual(SMELT.ms / 1000);
  });

  it('fängt Nachgelegtes erst an, wenn es im Ofen ist', () => {
    const { work, clock, oven } = smithy();
    work.stoke(oven());
    clock.now += 60 * SMELT.ms;
    const again = new DigWork({ ...work.snapshot(), bag: fuel }, { base, strata, clock: () => clock.now });
    again.stoke(again.near('oven', FEET)!);
    expect(smelted(again.near('oven', FEET)!, clock.now)).toBe(2);
    expect(again.near('oven', FEET)!.load).toBe(4);
  });

  it('löst Bohnerz erst mit der Steinhacke', () => {
    const ore: Strata = { version: 1, bands: () => [{ material: ORE, bottom: -5000 }] };
    const site = (tier: 0 | 1) => new DigWork({ ...createWorksite('ich'), gear: setTool(createWorksite('ich').gear, 'hoe', tier), pits: [openPit(region, freezeGround(region, hill), WORLD)] }, { base, strata: ore });
    expect(run(site(0), dig, 1)).toEqual([{ kind: 'refused', reason: 'hard' }]);
    expect(run(site(1), dig, 0.1)[0]).toMatchObject({ kind: 'dug', material: ORE, units: 5 });
  });

  it('führt mit einem Ziel nach dem anderen bis zur Eisenhacke', () => {
    const { bag, gear } = createWorksite('ich');
    const title = (over: { bag?: Worksite['bag']; tools?: [0 | 1 | 2, 0 | 1 | 2]; stations?: Station[] }) => nextGoal(over.bag ?? bag, over.tools ? { ...gear, tools: { axe: over.tools[0], hoe: over.tools[1] } } : gear, over.stations ?? [], 100_000)?.title;
    const bench: Station = { kind: 'bench', i: 1, j: 1, turn: 0, load: 0, since: 0 };
    const oven = (load: number, since: number): Station => ({ kind: 'oven', i: 5, j: 1, turn: 0, load, since });
    expect(title({})).toBe('Steinaxt: fälle einen Baum');
    expect(title({ bag: loaded(2, 0)(createWorksite('ich')).bag })).toBe('Steinaxt: grabe an den Felsen');
    expect(title({ bag: loaded(2, 2)(createWorksite('ich')).bag })).toBe('Steinaxt: öffne „Werkstatt“');
    expect(title({ tools: [1, 0] })).toBe('Werkbank: fälle einen Baum');
    expect(title({ tools: [1, 0], bag: loaded(4, 0)(createWorksite('ich')).bag })).toBe('Werkbank: öffne „Werkstatt“');
    expect(title({ tools: [1, 0], stations: [bench], bag: loaded(3, 2)(createWorksite('ich')).bag })).toBe('Steinhacke: geh zur Werkbank');
    expect(title({ tools: [1, 1], stations: [bench] })).toBe('Lehmofen: grabe nach Lehm');
    expect(title({ tools: [1, 1], stations: [bench, oven(0, 0)] })).toBe('Eisenaxt: grabe nach Bohnerz');
    expect(title({ tools: [1, 1], stations: [bench, oven(0, 0)], bag: fuel })).toBe('Eisenaxt: fülle den Ofen');
    expect(title({ tools: [1, 1], stations: [bench, oven(2, 95_000)] })).toBe('Eisenaxt: der Ofen schmilzt');
    expect(title({ tools: [1, 1], stations: [bench, oven(2, 0)] })).toBe('Eisenaxt: leere den Ofen');
    expect(title({ tools: [2, 1], stations: [bench, oven(0, 0)] })).toMatch(/^Eisenhacke/);
    expect(title({ tools: [2, 2], stations: [bench, oven(0, 0)] })).toBeUndefined();
  });
});

describe('Einstieg mit Mats', () => {
  it('sagt kurze Sätze ohne Tasten und überspringt, was man schon hat', () => {
    for (const [step, line] of Object.entries(GUIDE_LINES)) {
      expect(line.length, step).toBeLessThanOrEqual(90);
      expect(line, step).not.toMatch(/klick|taste|tipp|knopf|schnell,|beeil/i);
    }
    const { bag, gear } = createWorksite('ich');
    const step = (axe: 0 | 1 | 2, hoe: 0 | 1 | 2, b = bag) => guideStep(b, { ...gear, tools: { axe, hoe } }, [], 0);
    expect(step(0, 0)).toBe('dig');
    expect(step(0, 0, changeMaterial(bag, SOIL, 25))).toBe('axe:wood');
    expect(step(0, 0, loaded(2, 2)(createWorksite('ich')).bag)).toBe('axe:make');
    expect(step(1, 0)).toBe('bench:wood');
    expect(step(2, 1)).toBe('done');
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
    expect(questDeeds(deeds)).toEqual([{ name: 'dug:clay', count: 1 }, { name: 'dug:soil', count: 1 }]);
  });

  it('zeigt ganze Waren und ist erst voll, wenn nichts mehr hineinpasst', () => {
    const bag = changeMaterial(changeMaterial(createWorksite('ich').bag, CLAY, 3 * UNITS_PER_WARE + 24), SOIL, 10);
    expect(bagContainer(bag, 'ich').slots).toEqual([{ item: 'clay', count: 3 }]);
    expect(bagBar(bag).value).toBe(4);
    expect(bagBar(changeMaterial(bag, SOIL, BAG_UNITS - carriedUnits(bag) - 1)).value).toBe(BAG_WARES - 1);
  });

  it('hat für jeden Stoff und jede Ware genau einen Eintrag mit Stapeln bis 10', () => {
    const ids = DIG_ITEMS.map((i) => i.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const { key } of [...MATERIALS, ...WARES]) expect(DIG_ITEMS.find((i) => i.id === key)?.maxStack).toBe(10);
  });

  it('legt Stoffe und Waren auf Plätze, ohne etwas zu verlieren; die Leiste zählt nur Gegrabenes', () => {
    let bag = changeMaterial(createWorksite('ich').bag, CLAY, 9 * UNITS_PER_WARE + 3);
    bag = changeWare(changeWare(bag, WARE.clay, 4), WARE.wood, 6);
    const counts = Object.fromEntries(bagContainer(bag, 'ich').slots.map((s) => [s!.item, s!.count]));
    expect(counts).toEqual({ clay: 13, wood: 6 });
    const slots = reconcileSlots([], counts, DIG_ITEMS, {}, 18);
    expect(slots).toHaveLength(18);
    expect(slots.filter((s) => s !== null)).toEqual([{ item: 'clay', count: 10 }, { item: 'clay', count: 3 }, { item: 'wood', count: 6 }]);
    expect(pourContainer(bag, 'ich').slots).toEqual([{ item: 'clay', count: 9 }]);
  });

  it('behält die Wahl, solange etwas davon da ist', () => {
    const bag = changeMaterial(createWorksite('ich').bag, CLAY, 1);
    expect(nextChoice(bag, CLAY, SOIL)).toBe(CLAY);
    expect(nextChoice(bag, LIMESTONE, SOIL)).toBe(SOIL);
  });

  it('erklärt jede Ablehnung in Worten', () => {
    for (const reason of ['bounds', 'kept', 'far', 'empty', 'hard', 'station'] as const) expect(deedHint({ kind: 'refused', reason })).toMatch(/\.$/);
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

describe('Leiste mit fernen Stoffen', () => {
  const bag = (...ids: number[]) => ({ materials: ids.map((id) => [id, UNITS_PER_WARE] as [number, number]), wares: [] });

  it('zeigt den geteilten Platz erst, wenn man etwas davon trägt', () => {
    expect(forestHotbar(bag(1, 4), 1).slots).toHaveLength(7);
    expect(forestHotbar(bag(1, 9), 1).slots[7]).toEqual({ kind: 'item', item: 'salt' });
    expect(choiceAt(7, true, bag(1), 1)).toBeNull();
  });

  it('wechselt dort bei jedem Wählen zum nächsten Stoff', () => {
    const b = bag(7, 9);
    expect(choiceAt(7, true, b, 1)).toBe(7);
    expect(choiceAt(7, true, b, 7)).toBe(9);
    expect(choiceAt(7, true, b, 9)).toBe(7);
    expect([slotOf(9), slotOf('sapling'), slotOf(6)]).toEqual([7, 6, 5]);
  });

  it('läuft mit LB/RB einmal durch alles', () => {
    const b = bag(8);
    expect(stepChoice('sapling', 1, true, b)).toBe(8);
    expect(stepChoice(8, 1, true, b)).toBe(1);
    expect(stepChoice(1, -1, false, bag(1))).toBe(6);
  });
});
