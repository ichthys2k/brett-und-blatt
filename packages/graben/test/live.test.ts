/* Zu mehreren am selben Hang: Alle Geräte rechnen dieselbe Reihe, auch wer später kommt oder unterwegs neu lädt. */
import { MATERIALS, TILE_CELLS, UNITS_PER_WARE, freezeForest, freezeGround, toCm, type HeightField, type Region, type Strata } from '@brett-und-blatt/gelaende';
import { changeSaplings, createWorksite, loadWorksite, openGrove, openPit, saveWorksite, type Worksite } from '@brett-und-blatt/werkort';
import { WARE } from '@brett-und-blatt/fabrik';
import { describe, expect, it } from 'vitest';
import { LiveDigWork, UPGRADES, carriedUnits, clay, freeUnits, give, isDigCommand, stone, waresOf, wood, type Deed, type DigCommand, type LiveClock, type WorkInput, type WorkPlace } from '../src';

const [SOIL, CLAY, , LIMESTONE] = MATERIALS.map((m) => m.id) as [number, number, number, number];
const WORLD = { ground: 1, strata: 1 };
const strata: Strata = {
  version: 1,
  bands: (_i, _j, ground) => [{ material: SOIL, bottom: ground - 40 }, { material: CLAY, bottom: ground - 200 }, { material: LIMESTONE, bottom: -5000 }],
};
const hill = (x: number): number => 10 + x * 0.1;
const base: HeightField = { cm: (i) => toCm(hill(i * 2)), surface: () => null, revision: () => 0 };
const region: Region = { id: 'grube', layer: 'group', owner: 'wir', tx: 0, tz: 0, tw: 1, th: 1 };
const forest: Region = { ...region, id: 'wald' };
const ANNA = '0000000a';
const BEN = '0000000b';
const START = 1_800_000_000_000;

function site(): Worksite {
  const trees = freezeForest(forest, (x) => (x > 20 ? 1 : null));
  return { ...createWorksite('wir'), pits: [openPit(region, freezeGround(region, hill), WORLD)], groves: [openGrove(forest, trees, START)] };
}

/** Eine Reihe ohne Netz: Was jemand schickt, gilt im nächsten Takt für alle. */
class Line {
  readonly devices: { work: LiveDigWork; who: string }[] = [];
  sent: { who: string; c: DigCommand }[] = [];
  ms = START;
  constructor(readonly first: Worksite) {}
  join(who: string, from: Worksite = this.first, wildTree?: WorkPlace['wildTree']): LiveDigWork {
    const clock: LiveClock = { ms: this.ms };
    const work = new LiveDigWork(from, { base, strata, wildTree }, clock, who, (c) => this.sent.push({ who, c: JSON.parse(JSON.stringify(c)) as DigCommand }));
    this.devices.push({ work, who });
    return work;
  }
  tick(): void {
    this.ms += 50;
    for (const { work } of this.devices) work.liveTick(this.ms);
    const { sent } = this;
    this.sent = [];
    for (const { who, c } of sent) for (const { work } of this.devices) work.apply(who, c);
  }
}

const idle: WorkInput = { dig: false, dump: null, aim: null, feet: { x: 30, z: 30 } };
const digging: WorkInput = { ...idle, dig: true, aim: { x: 34, z: 30 } };
const text = (work: LiveDigWork): string => JSON.stringify(saveWorksite(work.snapshot()));
function hold(line: Line, work: LiveDigWork, input: WorkInput, seconds: number): Deed[] {
  const deeds: Deed[] = [];
  for (let k = 0; k < seconds * 20; k++) {
    deeds.push(...work.step(0.05, input));
    line.tick();
  }
  return [...deeds, ...work.step(0, idle)];
}
const read = (saved: string): Worksite => {
  const loaded = loadWorksite(JSON.parse(saved) as Record<string, string>, WORLD);
  if (!loaded.ok) throw new Error(loaded.reason);
  return loaded.worksite;
};

describe('Gemeinsam graben', () => {
  it('lässt Abgelegtes für alle liegen; in der öffentlichen Stadt hebt es nur auf, wer es hingelegt hat', () => {
    const hands = [{ member: ANNA, bag: give([wood(8)], { materials: [], wares: [] }), gear: createWorksite('x').gear }];
    for (const own of [false, true]) {
      const line = new Line({ ...site(), hands });
      const [anna, ben] = [line.join(ANNA), line.join(BEN)];
      for (const work of [anna, ben]) work.heapRule = own ? 'own' : 'all';
      anna.drop(WARE.wood, 5, idle.feet, 0);
      expect(hold(line, anna, idle, 0.2)).toEqual([{ kind: 'dropped', ware: WARE.wood, wares: 5 }]);
      const heap = ben.heaps[0]!;
      expect(heap[3]).toBe(5);
      expect(heap[5]).toBe(own ? ANNA : undefined);
      expect(ben.mayPick(heap)).toBe(!own);
      ben.pick(heap, idle.feet);
      hold(line, ben, idle, 0.2);
      expect(waresOf(ben.bag, 'wood')).toBe(own ? 0 : 5);
      expect(text(ben)).toBe(text(anna));
      expect(text(line.join(BEN, read(text(anna))))).toBe(text(anna));
      if (!own) continue;
      // Wer geht, nimmt seinen Namen mit; das Holz darf dann jeder aufheben.
      for (const { work } of line.devices) work.forget(ANNA);
      expect(text(ben)).not.toContain(ANNA);
      expect(ben.mayPick(ben.heaps[0]!)).toBe(true);
    }
  });

  it('ändert den Boden für alle, füllt aber nur den eigenen Beutel', () => {
    const line = new Line(site());
    const [anna, ben] = [line.join(ANNA), line.join(BEN)];
    const deeds = hold(line, anna, digging, 2);
    expect(deeds.filter((d) => d.kind === 'dug')).toHaveLength(8);
    expect(carriedUnits(anna.bag)).toBeGreaterThan(0);
    expect(carriedUnits(ben.bag)).toBe(0);
    expect(text(ben)).toBe(text(anna));
    expect(ben.takeOthers().filter(({ deed }) => deed.kind === 'dug')).toHaveLength(8);
    expect(ben.step(0, idle).filter((d) => d.kind === 'dug')).toEqual([]);
  });

  it('gräbt den Stumpf nicht aus, solange man nach dem Fällen weiter hält', () => {
    const line = new Line(site());
    const anna = line.join(ANNA);
    const tree = Array.from({ length: TILE_CELLS * TILE_CELLS }, (_, n) => ({ i: n % TILE_CELLS, j: Math.floor(n / TILE_CELLS) })).find(({ i, j }) => (anna.forest!.at(i, j, anna.forestNow)?.stage ?? 0) >= 2)!;
    const feet = { x: tree.i * 2, z: tree.j * 2 + 2 };
    const deeds = hold(line, anna, { ...idle, dig: true, tree, aim: { x: tree.i * 2, z: tree.j * 2 }, feet }, 20);
    expect(deeds.filter((d) => d.kind === 'felled')).toHaveLength(1);
    expect(deeds.at(-1)!.kind).toBe('felled');
    expect(waresOf(anna.bag, 'wood')).toBeGreaterThan(0);
  });

  it('fällt draußen einen Baum auch auf Geräten, die ihn nicht zeichnen', () => {
    const line = new Line(site());
    const anna = line.join(ANNA, line.first, (x, z) => (x === 900 && z === 300 ? 1 : null));
    const ben = line.join(BEN);
    const feet = { x: 88, z: 30 };
    const deeds = hold(line, anna, { ...idle, dig: true, aim: { x: 90, z: 30 }, feet, tree: { i: 45, j: 15, wild: { x: 900, z: 300 } } }, 20);
    expect(deeds.filter((d) => d.kind === 'wildFelled')).toHaveLength(1);
    expect(anna.wildCuts.map(([x, z, , left]) => [x, z, left])).toEqual([[900, 300, 0]]);
    expect(waresOf(anna.bag, 'wood')).toBeGreaterThan(0);
    expect(waresOf(ben.bag, 'wood')).toBe(0);
    expect(text(ben)).toBe(text(anna));
    expect(text(line.join(BEN, read(text(anna))))).toBe(text(anna));
    expect(isDigCommand({ k: 'dig', aim: null, feet: [0, 0], wild: [1, 2, 7] })).toBe(false);
  });

  it('sagt beim Halten nur einmal, was nicht geht', () => {
    const line = new Line(site());
    const anna = line.join(ANNA);
    expect(hold(line, anna, { ...digging, aim: { x: 60, z: 60 } }, 2)).toEqual([{ kind: 'refused', reason: 'far' }]);
    expect(hold(line, anna, { ...digging, aim: { x: 60, z: 60 } }, 1)).toEqual([{ kind: 'refused', reason: 'far' }]);
  });

  it('nimmt beim Verlassen den Beutel aus dem gemeinsamen Stand', () => {
    const line = new Line(site());
    const [anna, ben] = [line.join(ANNA), line.join(BEN)];
    hold(line, anna, digging, 1);
    expect(text(ben)).toContain(ANNA);
    ben.forget(ANNA);
    expect(text(ben)).not.toContain(ANNA);
  });

  it('übergeht Unsinn von fremden Geräten', () => {
    for (const bad of [null, 3, {}, { k: 'dig', aim: [1, 2], feet: [0.5, 1] }, { k: 'dump', what: 999, aim: null, feet: [0, 0] }, { k: 'put', station: 'kiosk', i: 0, j: 0, turn: 0 },
      { k: 'put', station: 'oven', i: 0, j: 0, turn: 4 }, { k: 'craft', id: 'laser', feet: [0, 0] }, { k: 'wood', wares: -5 }, { k: 'toString' }]) expect(isDigCommand(bad), JSON.stringify(bad)).toBe(false);
    expect(isDigCommand({ k: 'dig', aim: [1, 2], feet: [0, 0], tree: [4, 4] })).toBe(true);
    expect(isDigCommand({ k: 'dump', what: 'sapling', aim: null, feet: [0, 0] })).toBe(true);
  });

  const kinds = new Set<string>();
  it.each([1, 2, 3, 4])('rechnet überall dasselbe, auch bei Nachzüglern (Lauf %i)', (run) => {
    let seed = run * 7919;
    const rnd = () => (seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff) / 0x7fffffff;
    const pick = <T,>(list: readonly T[]): T => list[Math.floor(rnd() * list.length)]!;
    const rich = [ANNA, BEN].map((member) => {
      const { bag, gear } = createWorksite('x');
      // Genau für einen Ofen und zwei Eisen.
      return { member, bag: give([clay(6), stone(3), wood(4), { key: 'bog-iron', name: '', count: 6 }], bag), gear: changeSaplings(gear, 1, 5) };
    });
    const line = new Line({ ...site(), hands: rich });
    line.join(ANNA);
    line.join(BEN);
    const { work: smith } = line.devices[0]!;
    smith.build('oven', { x: 30, z: 30 }, 0);
    hold(line, smith, idle, 1);
    smith.stoke(smith.stations[0]!);
    for (const d of hold(line, smith, idle, 11)) kinds.add(d.kind);
    smith.unload(smith.stations[0]!);
    for (let round = 0; round < 100; round++) {
      const { work, who } = line.devices[round % 2]!;
      const feet = { x: 18 + rnd() * 28, z: 20 + rnd() * 20 };
      const aim = { x: feet.x + rnd() * 6 - 3, z: feet.z + rnd() * 6 - 3 };
      const at = { i: Math.round(feet.x / 2), j: Math.round(feet.z / 2) };
      const trees = [];
      for (let j = at.j - 4; j <= at.j + 4; j++) for (let i = at.i - 4; i <= at.i + 4; i++) if ((work.forest!.at(i, j, work.forestNow)?.stage ?? 0) >= 2) trees.push({ i, j });
      const what = pick(['dig', 'dig', 'dump', 'chop', 'sapling', 'build', 'craft', 'oven', 'clear', 'wood', 'wood'] as const);
      if (what === 'build') work.build(pick(['bench', 'oven'] as const), feet, rnd() * 6);
      else if (what === 'craft') for (const u of UPGRADES) work.craft(u, work.stations[0] ? { x: work.stations[0].i * 2, z: work.stations[0].j * 2 } : feet);
      else if (what === 'oven') for (const s of work.stations.filter((x) => x.kind === 'oven')) (rnd() < 0.5 ? work.stoke(s) : work.unload(s));
      else if (what === 'clear') { if (rnd() < 0.3 && work.stations[0]) work.clear(work.stations[0]); }
      else if (what === 'wood') {
        // Erst aufheben, dann wieder ablegen und fünf dazu: Im Beutel muss Platz für den nächsten Baum bleiben.
        const [heap] = work.heaps;
        const n = heap ? Math.min(heap[3], Math.floor(freeUnits(work.bag) / UNITS_PER_WARE)) : 0;
        if (heap && n > 0) work.pick(heap, { x: heap[0] / 10, z: heap[1] / 10 });
        work.drop(WARE.wood, 5 + n, feet, 0);
      }
      // Platz im Beutel, sonst fällt kein Baum.
      if (what === 'chop') for (const m of [SOIL, CLAY]) hold(line, work, { ...idle, dump: m, aim, feet }, 2);
      const input: WorkInput = what === 'dig' ? { ...idle, dig: true, aim, feet } : what === 'chop' && trees.length ? { ...idle, dig: true, tree: pick(trees), aim, feet }
        : what === 'dump' ? { ...idle, dump: pick([SOIL, CLAY]), aim, feet } : what === 'sapling' ? { ...idle, dump: 'sapling', aim, feet } : idle;
      for (const d of hold(line, work, input, 1 + rnd() * 3)) if (d.kind !== 'refused') kinds.add(d.kind);
      // Jemand kommt dazu, mit dem gespeicherten Stand mitten im Rutschen.
      if (round % 25 === 7) line.join(who, read(text(work)));
      const texts = new Set(line.devices.map((d) => text(d.work)));
      expect(texts.size, `${run}/${round} ${what}`).toBe(1);
    }
    expect(line.devices).toHaveLength(6);
  }, 60_000);

  it('kam dabei an allen Handgriffen vorbei', () => {
    for (const kind of ['dug', 'dumped', 'chopped', 'felled', 'planted', 'built', 'crafted', 'stoked', 'smelted', 'cleared', 'dropped', 'picked']) expect(kinds, kind).toContain(kind);
  });
});
