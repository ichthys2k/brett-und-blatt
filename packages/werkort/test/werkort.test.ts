import { advanceFactory, createFactory, createSite, saveFactory, WARE, WORK_SITES } from '@brett-und-blatt/fabrik';
import { buildChain } from '@brett-und-blatt/fabrik/testing';
import { DigSite, HEIGHT_MIN, MATERIAL_VERSION, TILE_CELLS, freezeForest, freezeGround, regionIndex, type Column, type Region } from '@brett-und-blatt/gelaende';
import { describe, expect, it } from 'vitest';
import {
  EMPTY_BAG, EMPTY_GEAR, HOME_PLANT, adoptFactory, amountOf, changeMaterial, changeSaplings, changeWare, changedEntries, createWorksite, creditDug, loadWorksite,
  WORKSITE_FORMAT, MAX_WILD_CUTS, MAX_HEAPS, MAX_HEAPS_EACH, HEAP_TICKS, freshHeaps, withHeap, withoutHeap, disownHeaps, type Heap, WILD_REGROWTH, freshCuts, withCut, type WildCut, openGrove, openPit, putDug, saveWorksite, setTool,
  type Pit, type SavedWorksite, type Tally, type Worksite, type Station,
} from '../src';
import FIRST from './fassung-1.json';

const WORLD = { ground: 3, strata: 2 };
const REGION: Region = { id: 'grube-1', layer: 'group', owner: 'mia', tx: -2, tz: 5, tw: 2, th: 1 };
const ground = freezeGround(REGION, (x, z) => 40 + x / 7 - z / 11 + Math.sin(x) * 3);

const at = (i: number, j: number): number => regionIndex(REGION, REGION.tx * TILE_CELLS + i, REGION.tz * TILE_CELLS + j);
const column = (index: number, dug: number, ...loose: Column['loose'][number][]): [number, Column] => [index, { firm: ground.cm[index]! - dug, loose }];

function factorySave(): Record<string, string> {
  const site = createSite(WORK_SITES[0]!, { [WARE.board]: 200 });
  buildChain(site, 0, 0);
  const factory = createFactory([site]);
  advanceFactory(factory, 3000);
  return saveFactory(factory);
}

function example(): Worksite {
  const pit = {
    ...openPit(REGION, ground, WORLD),
    // Je Kachel etwas, auch beiderseits der Naht.
    columns: [column(at(4, 3), 120), column(at(31, 9), 7, [1, 20], [3, 5]), column(at(32, 9), 0, [4, 300])],
    sliding: [at(32, 9), at(31, 9), at(33, 9)],
  };
  const bag = changeWare(putDug(EMPTY_BAG, [[1, 60], [4, 33], [1, 7]]), WARE.board, 4);
  const saved = factorySave();
  const plants = [
    { id: HOME_PLANT, saved, computedUntil: 1_798_000_000_000, anchors: [{ site: 1, i: -60, j: 170 }], origin: null },
    { id: 'stufe', saved: { ...saved, zusatz: '1' }, computedUntil: null, anchors: [], origin: { adoptedAt: 4, level: '{"epoche":3}' } },
  ];
  const wood = { ...REGION, id: 'wald-1' };
  const grove = { ...openGrove(wood, freezeForest(wood, (i, j) => (i % 4 === 0 ? 1 : j % 8 === 0 ? 2 : null)), 1_798_000_000_000), state: [[33, 1, 1, 500, 0], [40, 2, 0, 700, 12]] as const, tick: 800 };
  const stations: Station[] = [{ kind: 'bench', i: REGION.tx * TILE_CELLS + 4, j: REGION.tz * TILE_CELLS + 4, turn: 1, load: 0, since: 0 }, { kind: 'oven', i: REGION.tx * TILE_CELLS + 8, j: REGION.tz * TILE_CELLS + 4, turn: 3, load: 2, since: 1_798_000_000_000 }];
  const gear = changeSaplings(setTool(EMPTY_GEAR, 'axe', 1), 2, 3);
  return { ...createWorksite('mia'), revision: 8, tick: 900, nextSeq: 12, bag, gear, pits: [pit], groves: [grove], stations, plants };
}

const load = (saved: SavedWorksite, world = WORLD) => loadWorksite(saved, world);
const edited = (saved: SavedWorksite, key: string, change: (value: any) => void): SavedWorksite => {
  const value = JSON.parse(saved[key]!) as unknown;
  change(value);
  return { ...saved, [key]: JSON.stringify(value) };
};

describe('Speichern und Laden', () => {
  it('gibt denselben Stand zurück, auch einen leeren', () => {
    for (const worksite of [createWorksite('mia'), example()]) expect(load(saveWorksite(worksite))).toEqual({ ok: true, worksite });
  });

  it('lässt eine mitten im Rutschen gesicherte Halde nach dem Laden genauso weiterlaufen', () => {
    const strata = { version: 1, bands: () => [{ material: 4 as const, bottom: HEIGHT_MIN }] };
    const site = new DigSite(REGION, ground, strata);
    const [i, j] = [REGION.tx * TILE_CELLS + 32, REGION.tz * TILE_CELLS + 16];
    for (let seq = 0; seq < 6; seq++) site.apply({ kind: 'dump', tick: 0, seq, region: REGION.id, i, j, units: 1000, material: 3 });
    for (let tick = 0; tick < 3; tick++) site.slide();
    expect(site.waiting).toBeGreaterThan(1);

    const pit: Pit = { ...openPit(REGION, ground, WORLD), ...site.state() };
    const read = load(saveWorksite({ ...createWorksite('mia'), pits: [pit] }));
    if (!read.ok) throw new Error(read.reason);
    const again = new DigSite(REGION, read.worksite.pits[0]!.ground, strata, read.worksite.pits[0]!);
    while (site.waiting > 0) {
      expect(again.state()).toEqual(site.state());
      site.slide();
      again.slide();
    }
    expect(again.state()).toEqual(site.state());
  });

  it('schreibt nach einem Spatenstich nur Kopf, Beutel und die eine Kachel', () => {
    const before = example();
    const pit = before.pits[0]!;
    const after = { ...before, revision: 9, bag: changeMaterial(before.bag, 1, 3), pits: [{ ...pit, columns: [column(at(4, 3), 123), ...pit.columns.slice(1)] }] };
    const { put, remove } = changedEntries(saveWorksite(before), saveWorksite(after));
    expect(put.map(([key]) => key).sort()).toEqual(['beutel', 'gebiet:grube-1:saeulen:-2,5', 'kopf']);
    expect(remove).toEqual([]);
  });

  it('entfernt eine Kachel, in der nichts mehr verändert ist', () => {
    const before = example();
    const pit = before.pits[0]!;
    const after = { ...before, pits: [{ ...pit, columns: pit.columns.slice(0, 2) }] };
    expect(changedEntries(saveWorksite(before), saveWorksite(after)).remove).toEqual(['gebiet:grube-1:saeulen:-1,5']);
  });

  it('liest Gebiete aus einer älteren Landschaft mit ihrer eigenen Abschrift und behält den Stempel', () => {
    const saved = saveWorksite(example());
    const r = load(saved, { ground: 9, strata: 9 });
    expect(r.ok && r.worksite.pits[0]!.ground.cm).toEqual(ground.cm);
    expect(r.ok && saveWorksite(r.worksite)).toEqual(saved);
  });

  it('liest Stände ohne Werkzeuge und Wald (Fassung 1) und schreibt sie in der neuen', () => {
    const { werkzeug: _, werkplaetze: __, ...old } = saveWorksite({ ...example(), gear: EMPTY_GEAR, groves: [], stations: [] });
    const first = edited(old, 'kopf', (h) => {
      h.format = 1;
      h.entries -= 2;
      delete h.groves;
    });
    const read = load(first);
    if (!read.ok) throw new Error(read.reason);
    expect(read.worksite).toEqual({ ...example(), gear: EMPTY_GEAR, groves: [], stations: [] });
    expect(load(saveWorksite(read.worksite))).toEqual(read);
  });

  it('liest Stände ohne Werkbank und Ofen (Fassung 2 und 3)', () => {
    const { werkplaetze: _, ...old } = saveWorksite({ ...example(), stations: [] });
    for (const format of [2, 3]) expect(load(edited(old, 'kopf', (h) => Object.assign(h, { format, entries: h.entries - 1 })))).toEqual({ ok: true, worksite: { ...example(), stations: [] } });
  });

  it('nimmt keine beschädigten Werkplätze an', () => {
    const saved = saveWorksite(example());
    const broken = (change: (rows: any[][]) => void) => load(edited(saved, 'werkplaetze', change));
    for (const change of [
      (r: any[][]) => (r[0]![0] = 'kiosk'), (r: any[][]) => (r[0]![1] = 9999), (r: any[][]) => (r[0]![3] = 4), (r: any[][]) => (r[0]![4] = 1),
      (r: any[][]) => (r[1]![4] = -1), (r: any[][]) => (r[1]![1] = r[0]![1]), (r: any[][]) => r[0]!.push('Hallo'),
    ]) expect(broken(change)).toEqual({ ok: false, reason: 'broken' });
  });

  it('merkt sich Aufträge der Leute (Fassung 5) und liest Stände ohne sie', () => {
    const jobs = [{ id: 'first-hut', done: false, brought: [[WARE.wood, 4]] as const }, { id: 'dry-feet', done: true, brought: [] }];
    const saved = saveWorksite({ ...example(), jobs });
    expect(load(saved)).toEqual({ ok: true, worksite: { ...example(), jobs } });
    // Eine frühere Fassung hatte den Eintrag nicht; dort ist er beschädigt.
    expect(load(edited(saved, 'kopf', (h) => (h.format = 4)))).toEqual({ ok: false, reason: 'broken' });
    expect(load(edited(saveWorksite(example()), 'kopf', (h) => (h.format = 4)))).toEqual({ ok: true, worksite: example() });
    expect(load({ ...saved, anliegen: '[["first-hut",0,[[9999,1]]]]' })).toEqual({ ok: false, reason: 'newer' });
    for (const bad of ['{}', '[["first-hut",2,[]]]', '[["a:b",0,[]]]', '[["a",0,[]],["a",1,[]]]', '[["a",0,[[1,0]]]]']) expect(load({ ...saved, anliegen: bad }), bad).toEqual({ ok: false, reason: 'broken' });
  });

  it('merkt sich gefällte Bäume der Welt (Fassung 6), höchstens einen Tag lang', () => {
    const wild = withCut(withCut([], -4021, 77, 50, 12), 300, -8, 20, 0);
    expect(wild).toEqual([[300, -8, 20, 0], [-4021, 77, 50, 12]]);
    const saved = saveWorksite({ ...example(), wild });
    expect(load(saved)).toEqual({ ok: true, worksite: { ...example(), wild } });
    expect(load(edited(saved, 'kopf', (h) => (h.format = 5)))).toEqual({ ok: false, reason: 'broken' });
    for (const bad of ['{}', '[[1,2,3]]', '[[1,2,-1,0]]', '[[1,2,5,0],[1,2,6,0]]', '[[1,2,5,0],[1,1,5,0]]', '[[1.5,2,5,0]]']) expect(load({ ...saved, wildholz: bad }), bad).toEqual({ ok: false, reason: 'broken' });
    expect(freshCuts(wild, 40)).toBe(wild);
    expect(freshCuts(wild, 20 + WILD_REGROWTH)).toEqual([[-4021, 77, 50, 12]]);
    let many: readonly WildCut[] = [];
    for (let n = 0; n < MAX_WILD_CUTS + 5; n++) many = withCut(many, n, 0, n, 0);
    expect(many).toHaveLength(MAX_WILD_CUTS);
    expect(many[0]).toEqual([5, 0, 5, 0]);
  });

  it('merkt sich abgelegte Waren (Fassung 8), sieben Tage lang', () => {
    const heaps = withHeap(withHeap([], [120, -44, WARE.wood, 5, 10])!, [-7, 3, WARE.iron, 2, 4, '0000000a'])!;
    expect(heaps).toEqual([[-7, 3, WARE.iron, 2, 4, '0000000a'], [120, -44, WARE.wood, 5, 10]]);
    const saved = saveWorksite({ ...example(), heaps });
    expect(load(saved)).toEqual({ ok: true, worksite: { ...example(), heaps } });
    expect(load(edited(saved, 'kopf', (h) => (h.format = 7)))).toEqual({ ok: false, reason: 'broken' });
    expect(load(edited(saveWorksite(example()), 'kopf', (h) => (h.format = 7)))).toEqual({ ok: true, worksite: example() });
    expect(load({ ...saved, haufen: '[[1,2,9999,1,0]]' })).toEqual({ ok: false, reason: 'newer' });
    for (const bad of ['{}', '[[1,2,2,0,0]]', '[[1,2,2,1]]', '[[1,2,2,1,-1]]', '[[1,2,2,1,0,"Anna"]]', '[[1,2,2,1,0],[1,2,2,1,5]]', '[[1,2,2,1,5],[3,2,2,1,0]]', '[[1.5,2,2,1,0]]']) expect(load({ ...saved, haufen: bad }), bad).toEqual({ ok: false, reason: 'broken' });
    // Dazulegen zählt zusammen und verlängert, bei fremdem Besitz nicht.
    expect(withHeap(heaps, [120, -44, WARE.wood, 3, 20])!.at(-1)).toEqual([120, -44, WARE.wood, 8, 20]);
    expect(withHeap(heaps, [-7, 3, WARE.iron, 1, 20, '0000000b'])).toBeNull();
    expect(withoutHeap(heaps, heaps[1]!, 2)).toEqual([heaps[0], [120, -44, WARE.wood, 3, 10]]);
    expect(withoutHeap(heaps, heaps[1]!, 5)).toEqual([heaps[0]]);
    expect(disownHeaps(heaps, '0000000a')[0]).toEqual([-7, 3, WARE.iron, 2, 4]);
    expect(freshHeaps(heaps, 3 + HEAP_TICKS)).toBe(heaps);
    expect(freshHeaps(heaps, 4 + HEAP_TICKS)).toEqual([heaps[1]]);
    const fill = (n: number, ...owner: [] | [string]): readonly Heap[] | null => Array.from({ length: n }).reduce<readonly Heap[] | null>((all, _, k) => all && withHeap(all, [k, 0, WARE.wood, 1, 0, ...owner] as Heap), []);
    expect(fill(MAX_HEAPS)).toHaveLength(MAX_HEAPS);
    expect(fill(MAX_HEAPS + 1)).toBeNull();
    expect(fill(MAX_HEAPS_EACH, '0000000a')).toHaveLength(MAX_HEAPS_EACH);
    expect(fill(MAX_HEAPS_EACH + 1, '0000000a')).toBeNull();
  });

  it('liest einen echten Stand der Fassung 1 vollständig', () => {
    // Mit `saveWorksite` vom 28.12.2026 geschrieben, vor Werkzeug und Wald.
    const read = loadWorksite(FIRST, { ground: 2, strata: 1 });
    if (!read.ok) throw new Error(read.reason);
    const { pits: [pit], ...rest } = read.worksite;
    expect(rest).toEqual({ id: 'alt', revision: 0, tick: 90, nextSeq: 12, bag: { materials: [[1, 130]], wares: [] }, gear: EMPTY_GEAR, credits: [], groves: [], wild: [], heaps: [], orders: [], soil: [], stations: [], jobs: [], plants: [], hands: [] });
    expect([...pit!.columns]).toEqual([[70, { firm: 1650, loose: [[2, 20]] }]]);
    expect(new Set(pit!.ground.cm)).toEqual(new Set([1700]));
  });

  it('meldet neuere Stände als neuer, nicht als kaputt', () => {
    const saved = saveWorksite(example());
    const newer = { ok: false, reason: 'newer' };
    expect(load(edited(saved, 'kopf', (h) => (h.format = WORKSITE_FORMAT + 1)))).toEqual(newer);
    expect(load({ kopf: `{"format":${WORKSITE_FORMAT + 1}}` })).toEqual(newer);
    expect(load(saved, { ground: 2, strata: 2 })).toEqual(newer);
    expect(load(edited(saved, 'gebiet:grube-1:kopf', (p) => (p.stamp.material = MATERIAL_VERSION + 1)))).toEqual(newer);
    expect(load(edited(saved, 'beutel', (b) => b.wares.push([9999, 1])))).toEqual(newer);
  });

  it('erkennt jeden fehlenden Eintrag', () => {
    const saved = saveWorksite(example());
    for (const key of Object.keys(saved)) {
      const { [key]: _, ...rest } = saved;
      expect(load(rest), key).toEqual({ ok: false, reason: 'broken' });
    }
  });

  it('lehnt beschädigte Einträge ab', () => {
    const saved = saveWorksite(example());
    const tile = 'gebiet:grube-1:saeulen:-2,5';
    const pit = 'gebiet:grube-1:kopf';
    const cases: [string, (value: any) => void][] = [
      ['beutel', (b) => (b.materials[0][1] = -5)],
      ['beutel', (b) => b.materials.reverse()],
      [tile, (rows) => (rows[0][0] = 1024)],
      [tile, (rows) => (rows[0][1] = 29_000)],
      [tile, (rows) => rows[0].push(1)],
      [tile, (rows) => rows.push(rows[0])],
      // Die äußerste Reihe eines Gebiets ist fest.
      [tile, (rows) => (rows[0][0] = 3)],
      ['gebiet:grube-1:grund:-1,5', (steps) => (steps[0] += 65_536)],
      ['gebiet:grube-1:grund:-1,5', (steps) => steps.pop()],
      [pit, (p) => (p.region.owner = 'lena')],
      [pit, (p) => (p.region.tw = 1)],
      [pit, (p) => p.sliding.push(p.sliding[0])],
      ['wald:wald-1:kopf', (w) => (w.region.owner = 'lena')],
      ['wald:wald-1:kopf', (w) => (w.tick = -1)],
      ['wald:wald-1:stand', (rows) => rows.reverse()],
      ['werkzeug', (g) => (g.tools.axe = 3)],
      ['werkzeug', (g) => (g.saplings[0][0] = 9)],
      ['kopf', (h) => h.groves.pop()],
      ['kopf', (h) => h.pits.push('grube-1')],
      ['kopf', (h) => h.pits.pop()],
      ['kopf', (h) => h.plants.pop()],
      ['kopf', (h) => h.plants.push(h.plants[0])],
      ['kopf', (h) => (h.plants[0].anchors[0].i = 0.5)],
      ['kopf', (h) => (h.tick = -1)],
    ];
    cases.forEach(([key, change], n) => expect(load(edited(saved, key, change)), `Fall ${n}: ${key}`).toEqual({ ok: false, reason: 'broken' }));
    expect(load({ ...saved, beutel: '{' })).toEqual({ ok: false, reason: 'broken' });
  });
});

describe('Beutel', () => {
  it('zählt je Stoff genau und gibt nie mehr heraus, als da ist', () => {
    const bag = putDug(EMPTY_BAG, [[4, 10], [1, 24], [4, 15]]);
    expect(bag.materials).toEqual([[1, 24], [4, 25]]);
    expect(changeMaterial(bag, 4, -25).materials).toEqual([[1, 24]]);
    expect(() => changeMaterial(bag, 1, -25)).toThrow();
    expect(() => changeMaterial(bag, 1, 0.5)).toThrow();
    expect(() => changeWare(bag, 9999, 1)).toThrow();
    expect(amountOf(bag.materials, 1)).toBe(24);
  });
});

describe('Übernahme', () => {
  it('kopiert Zeichen für Zeichen und lässt die Vorlage unberührt', () => {
    const legacy = Object.freeze({ ...factorySave(), zeit: '1798000000000', stufe: '{"epoche":3}' });
    const r = adoptFactory(createWorksite('mia'), 'stufe', legacy, WORK_SITES, 5);
    if (!r.ok) throw new Error(r.reason);
    const { zeit: _, stufe, ...factory } = legacy;
    expect(r.worksite.plants).toEqual([{ id: 'stufe', saved: factory, computedUntil: 1_798_000_000_000, anchors: [], origin: { adoptedAt: 5, level: stufe } }]);
    expect(load(saveWorksite(r.worksite))).toEqual(r);
    expect(adoptFactory(r.worksite, 'stufe', legacy, WORK_SITES, 6)).toEqual({ ok: false, reason: 'taken' });
    const second = adoptFactory(r.worksite, 'platz2', legacy, WORK_SITES, 6);
    expect(second.ok && second.worksite.plants.map((plant) => plant.id)).toEqual(['stufe', 'platz2']);
    expect(second.ok && second.worksite.plants[0]).toBe(r.worksite.plants[0]);
  });

  it('nimmt neuere und kaputte Stände nicht an, alte ohne Uhrzeit schon', () => {
    const legacy = factorySave();
    const adopt = (l: Record<string, string>) => adoptFactory(createWorksite('mia'), 'echazwerk', l, WORK_SITES, 5);
    expect(adopt(edited(legacy, 'kopf', (h) => (h.kernel = 999)))).toEqual({ ok: false, reason: 'newer' });
    expect(adopt({ ...legacy, kopf: '{' })).toEqual({ ok: false, reason: 'broken' });
    const r = adopt(legacy);
    expect(r.ok && r.worksite.plants[0]).toMatchObject({ computedUntil: null, origin: { level: null } });
  });
});

describe('Gutschrift aus Abbaubergen', () => {
  const account = (total: Tally, serial = 'a', mine = 'berg') => ({ mine, serial, total });

  it('bucht nur den Unterschied, Überholtes nie', () => {
    const one = creditDug(createWorksite('w'), account([[1, 30]]));
    const two = creditDug(one, account([[1, 50], [4, 7]]));
    expect(two.bag.materials).toEqual([[1, 50], [4, 7]]);
    expect(creditDug(two, account([[1, 50], [4, 7]]))).toBe(two);
    expect(creditDug(two, account([[1, 30]]))).toBe(two);
    expect(creditDug(two, account([[1, 5]], 'b')).bag.materials).toEqual([[1, 55], [4, 7]]);
    expect(creditDug(two, account([[1, 5]], 'a', 'anderer')).credits).toHaveLength(2);
  });

  it('wird zusammen mit dem Beutel gesichert; alte Stände haben keine', () => {
    const worksite = creditDug(createWorksite('w'), account([[4, 9]]));
    const saved = saveWorksite(worksite);
    expect(load(saved)).toEqual({ ok: true, worksite });
    expect(load({ ...saved, gutschrift: '[{"mine":"berg"}]' })).toEqual({ ok: false, reason: 'broken' });
    expect(load({ ...saved, gutschrift: '[{"mine":"berg","serial":"a","taken":[[99,1]]}]' })).toEqual({ ok: false, reason: 'newer' });
    // Eine echte Fassung 2 kennt auch noch keine Werkplätze.
    const { werkplaetze: _, ...plain } = saveWorksite(createWorksite('w'));
    expect(load(edited(plain, 'kopf', (h) => Object.assign(h, { format: 2, entries: h.entries - 1 })))).toEqual({ ok: true, worksite: createWorksite('w') });
    const old = {
      beutel: '{"materials":[[1,40]],"wares":[]}',
      kopf: '{"format":1,"id":"alt","revision":3,"tick":9,"nextSeq":2,"entries":2,"pits":[],"plants":[]}',
    };
    expect(load(old)).toEqual({ ok: true, worksite: { ...createWorksite('alt'), revision: 3, tick: 9, nextSeq: 2, bag: { materials: [[1, 40]], wares: [] } } });
  });
});
