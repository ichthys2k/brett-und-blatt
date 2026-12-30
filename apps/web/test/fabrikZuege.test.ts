import { BUILDING, WARE } from '@brett-und-blatt/fabrik';
import { createWorksite, loadWorksite, saveWorksite, type SavedWorksite, type Worksite } from '@brett-und-blatt/werkort';
import { DIG_VERSIONS, digPlace, holeSpielWelt } from '@brett-und-blatt/world-mutschelbach';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Bauer } from '../src/console/echazwerk/bauer';
import type { Zug } from '@brett-und-blatt/fabrik-gelaende/echazwerk/zug';
import { FAR_SOURCES, HANG, TAL, quarryRecipe, type Ground } from '@brett-und-blatt/fabrik-gelaende/hill';
import { restoreWorks, storeWorks } from '@brett-und-blatt/fabrik-gelaende/save';
import { advanceTo, applyMove, factoryChecksum, openFactory, putFactory, skipTo, type MoveResult, type SharedFactory } from '@brett-und-blatt/fabrik-gelaende/shared/factory';
import { MOVE_CHARS, isFactoryMove, type AreaIndex, type FactoryMove } from '@brett-und-blatt/fabrik-gelaende/shared/moves';
import { available } from '@brett-und-blatt/fabrik-gelaende/shared/cost';
import { lineMove, moveFor } from '@brett-und-blatt/fabrik-gelaende/shared/tools';
import { HOUSES, type StoreRef } from '@brett-und-blatt/fabrik-gelaende/works';
import stand from './fixtures/fabrik-gelaende-k9.json';

/** Was es am Hang und im Tal gibt; die Quellen anderer Orte sind dort gesperrt. */
const HERE = HOUSES.filter((type) => !FAR_SOURCES.includes(type));
const ground: Ground = digPlace(holeSpielWelt());
const NOW = 1_800_000_000_000;
const cell = (x: number, y: number): number => y * HANG.side + x;
const valley = (x: number, y: number): number => y * TAL.side + x;

function open(worksite: Worksite, now = NOW): SharedFactory {
  const r = openFactory(worksite, ground, DIG_VERSIONS, now, 'empty');
  if (!r.ok) throw new Error(r.reason);
  expect(r.emptied).toEqual([]);
  return r.factory;
}

function put(worksite: Worksite, factory: SharedFactory): Worksite {
  const r = putFactory(worksite, factory, DIG_VERSIONS);
  if (!r.ok) throw new Error(r.reason);
  return r.worksite;
}

function parsed(saved: SavedWorksite): Worksite {
  const r = loadWorksite(saved, DIG_VERSIONS);
  if (!r.ok) throw new Error(r.reason);
  return r.worksite;
}

/** Ein Gerät legt die leere Fabrik an, alle laden dessen Stand. */
const START = put(createWorksite('gruppe'), open(createWorksite('gruppe')));

const wire = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T;
const good = (f: SharedFactory, move: FactoryMove | string): Extract<MoveResult, { ok: true }> => {
  if (typeof move === 'string') throw new Error(move);
  const r = applyMove(f, wire(move));
  if (!r.ok) throw new Error(`${JSON.stringify(move)}: ${r.reason}`);
  return r;
};
const house = (key: keyof typeof BUILDING, at: number, area: AreaIndex = 0, ware = -1): FactoryMove => ({ k: 'house', area, type: BUILDING[key], at, ware });
const buildingAt = (f: SharedFactory, at: number, area = 0): number => f.works.hills[area]!.site.owner[at]!;

/** Bahn wie mit dem Finger: zwei Felder antippen, noch einmal aufs Ende. */
function drag(f: SharedFactory, area: AreaIndex, from: number, to: number): FactoryMove | string {
  let made: Zug | null = null;
  const hand = new Bauer((zug) => (made = zug));
  hand.setzePlot(f.works.hills[area]!.plot(false));
  hand.nimm({ art: 'bahn' });
  for (const at of [from, to, to]) hand.tippe(at);
  return made ? moveFor(f.works, area, made) : hand.text ?? 'nichts';
}

/** Ein Beutel zum Nachzählen. */
const purseOf = (goods: Record<string, number>) => ({
  goods,
  count: (key: string) => goods[key] ?? 0,
  take(key: string, n: number) {
    const taken = Math.min(n, goods[key] ?? 0);
    if (taken > 0) goods[key]! -= taken;
    return taken;
  },
});

/** Steinbruch, Lager, Bahn und eine Linie ins Tal. */
function started(): SharedFactory {
  const f = open(START);
  good(f, house('quarry', cell(46, 40)));
  good(f, house('stack-yard', cell(46, 46)));
  good(f, house('stack-yard', valley(22, 14), 1));
  good(f, house('stonemason', valley(26, 14), 1));
  good(f, drag(f, 0, cell(46, 40), cell(46, 46)));
  const [from, to]: StoreRef[] = [{ area: 0, id: buildingAt(f, cell(46, 46)) }, { area: 1, id: buildingAt(f, valley(22, 14), 1) }];
  good(f, lineMove(f.works, { from: from!, to: to!, ware: WARE.limestone, vehicle: 'donkey', count: 2, partial: true }));
  return f;
}

/**
 * Ein Browser, der Wurzeln und Winkel in den letzten Stellen anders rundet. Genau das ist bei diesen Funktionen erlaubt; was
 * trotzdem gleich herauskommt, hängt nicht am Browser. Der Fehler ist hier weit größer als in echt.
 */
function otherBrowser<T>(run: () => T): T {
  const names = ['hypot', 'sin', 'cos', 'tan', 'atan', 'atan2', 'asin', 'acos', 'exp', 'log', 'log2', 'log10', 'pow', 'cbrt'] as const;
  const math = Math as unknown as Record<string, (...v: number[]) => number>;
  const real = names.map((name) => math[name]!);
  let n = 0;
  names.forEach((name, i) => (math[name] = (...v) => real[i]!(...v) * (1 + (n++ % 2 ? 1e-9 : -1e-9))));
  try {
    return run();
  } finally {
    names.forEach((name, i) => (math[name] = real[i]!));
  }
}

/** Fester Zufall für die Tests. */
function dice(seed: number): (n: number) => number {
  let s = seed;
  return (n) => {
    s = (Math.imul(s, 1103515245) + 12345) & 0x7fffffff;
    return (s >>> 8) % n;
  };
}

/** Ein zufälliger Zug, wie ihn die Leiste erzeugt oder wie er zu spät käme. */
function randomMove(f: SharedFactory, roll: (n: number) => number): FactoryMove | string {
  const area = (roll(3) === 0 ? 1 : 0) as AreaIndex;
  const { side } = f.works.hills[area]!.area;
  const { site } = f.works.hills[area]!;
  const pick = <T>(list: readonly T[]): T | undefined => list[roll(list.length || 1)];
  // Eng beieinander, damit es Streit um Felder gibt.
  const spot = (): number => (area === 1 ? (8 + roll(26)) * side + 12 + roll(26) : (30 + roll(34)) * side + 30 + roll(34));
  const built = pick([...site.buildings.values()]);
  const taken = built && roll(3) > 0 ? built.at : spot();
  switch (roll(14)) {
    case 0: case 1: case 2: {
      const type = pick(HERE)!;
      return moveFor(f.works, area, { art: 'haus', type, feld: spot(), ware: type === BUILDING.sorter ? WARE.soil : -1, ...(type === BUILDING.quarry && roll(2) ? { recipe: quarryRecipe(true) } : {}) });
    }
    case 3: return moveFor(f.works, area, { art: 'haus', type: BUILDING.quarry, feld: cell(38 + roll(28), 18 + roll(26)), ware: -1 });
    case 4: case 5: return drag(f, area, taken, pick([...site.buildings.values()])?.at ?? spot());
    case 6: return moveFor(f.works, area, { art: 'abreissen', felder: Array.from({ length: 1 + roll(4) }, (_, i) => taken + i) });
    case 7: return { k: 'ditch', area, cell: area === 0 ? cell(40 + roll(30), 48 + roll(8)) : spot() };
    case 8: return { k: 'level', area, cell: spot() };
    case 9: return roll(2) ? { k: 'heap', area, cell: spot(), points: 4 } : { k: 'unheap', area, cell: pick([...site.owner.keys()].filter((at) => f.works.hills[area]!.heapAt(at))) ?? taken };
    case 10: return moveFor(f.works, area, { art: 'drehen', feld: pick([...site.lanes.keys()].filter((lane) => site.lanes[lane]))! >> 1 || 0 });
    case 11: return built ? (built.type.kind === 'machine' ? { k: 'set', area, id: built.id, recipe: quarryRecipe(roll(2) === 1) } : { k: 'set', area, id: built.id, ware: roll(8) - 1 }) : { k: 'shafts', area, cells: [spot()] };
    case 12: {
      const [from, to] = [pick(f.works.stores().filter((s) => s.ref.area === area)), pick(f.works.stores().filter((s) => s.ref.area !== area))];
      return from && to ? lineMove(f.works, { from: from.ref, to: to.ref, ware: WARE.limestone, vehicle: 'porter', count: 1 + roll(3), partial: true }) : 'kein Lager';
    }
    default: {
      const line = pick(f.works.lines());
      return line ? { k: 'unline', area: line.area as AreaIndex, id: line.id } : { k: 'shafts', area, cells: [spot(), spot()] };
    }
  }
}

afterEach(() => vi.restoreAllMocks());

describe('Gemeinsame Fabrik im Gelände: Laden und Rechnen', () => {
  it('beginnt am leeren Werkort neu und lädt einen Stand allein gespielt unverändert', () => {
    const fresh = openFactory(createWorksite('gruppe'), ground, DIG_VERSIONS, NOW);
    expect(fresh.ok && fresh.fresh && fresh.factory.works.stores().length).toBe(2);
    const worksite = parsed(stand as SavedWorksite);
    const before = JSON.stringify(worksite);
    const solo = restoreWorks(worksite, ground, DIG_VERSIONS);
    if (!solo.ok) throw new Error(solo.reason);
    const shared = open(worksite, solo.computedUntil!);
    expect(factoryChecksum(shared)).toBe(factoryChecksum({ works: solo.works, ms: 0 }));
    expect(JSON.stringify(worksite)).toBe(before);
    // Gespeichert wird genau, was auch der Bau allein speichern würde.
    const alone = storeWorks(worksite, solo.works, DIG_VERSIONS, solo.computedUntil!);
    if (!alone.ok) throw new Error(alone.reason);
    // Nur die Fassung der Gebiete zählt gemeinsam anders: Sie ist der gerechnete Takt.
    const tick = shared.works.hills[0]!.site.tick;
    const pits = alone.worksite.pits.map((pit) => ({ ...pit, stamp: { ...pit.stamp, revision: tick } }));
    expect(saveWorksite(put(worksite, shared))).toEqual(saveWorksite({ ...alone.worksite, pits }));
  });

  it('kommt mit jeder Schrittweite zum selben Stand', () => {
    const sums = [50, 70, 950, 1337, 90_000].map((step) => {
      const f = started();
      for (let ms = NOW; ms < NOW + 180_000;) advanceTo(f, (ms = Math.min(NOW + 180_000, ms + step)));
      expect(f.ms).toBe(NOW + 180_000);
      return factoryChecksum(f);
    });
    expect(new Set(sums).size).toBe(1);
    expect(sums[0]).not.toBe(factoryChecksum(started()));
  });

  it('bestimmt das Gestein unter beiden Flächen unabhängig vom Browser', () => {
    // Die Frage „Wüste oder Alb?“ rechnet mit Wurzeln, liegt hier aber überall weit von der Grenze.
    const rock = (): string => JSON.stringify([HANG, TAL].map(({ region: { tx, tz, tw, th } }) =>
      Array.from({ length: tw * th * 32 * 32 }, (_, n) => ground.strata.bands(tx * 32 + (n % (tw * 32)), tz * 32 + Math.floor(n / (tw * 32)), 9_000))));
    expect(otherBrowser(rock) === rock()).toBe(true);
  });

  it('speichert denselben Text, egal ob ein Gerät von Anfang an dabei war oder unterwegs dazukam', () => {
    const a = started();
    advanceTo(a, NOW + 100_370);
    const joined = put(START, a);
    // Wer dazukommt, lädt mit der Uhrzeit des Stands, nicht mit der eigenen.
    const b = open(joined, joined.plants[0]!.computedUntil!);
    // Nur a sichert zwischendurch, mitten in einer Sekunde.
    advanceTo(a, NOW + 250_150);
    put(START, a);
    const ware = house('sorter', cell(60, 60), 0, WARE.soil);
    for (const f of [a, b]) {
      advanceTo(f, NOW + 300_000);
      good(f, ware);
      advanceTo(f, NOW + 600_420);
    }
    expect(factoryChecksum(b)).toBe(factoryChecksum(a));
    const text = (w: Worksite): string => JSON.stringify(saveWorksite(w));
    // Nach Einträgen verglichen: So zeigt ein Fehlschlag, wo die Stände auseinandergehen, statt alles auszugeben.
    const [sa, sb] = [saveWorksite(put(START, a)), saveWorksite(put(joined, b))] as unknown as Record<string, unknown>[];
    expect(Object.keys(sa!).filter((key) => JSON.stringify(sa![key]) !== JSON.stringify(sb![key]))).toEqual([]);
    expect(text(put(joined, b))).toBe(text(put(START, a)));
    expect(put(joined, b).pits[0]!.stamp.revision).toBeGreaterThan(joined.pits[0]!.stamp.revision);
  });

  it('holt eine Pause auf allen Geräten gleich nach und lässt die anderen Einträge des Werkorts stehen', () => {
    const f = started();
    const later = NOW + 3 * 3_600_000;
    const [a, b] = [skipTo(f, ground, DIG_VERSIONS, later), openFactory(put(START, f), ground, DIG_VERSIONS, later)];
    if (!a.ok || !b.ok) throw new Error('Pause');
    expect(a.factory.ms).toBe(later);
    expect(factoryChecksum(a.factory)).toBe(factoryChecksum(b.factory));
    const bag = { materials: [[4, 30]] as [number, number][], wares: [] };
    expect(put({ ...START, bag }, f).bag).toBe(bag);
  });
});

describe('Gemeinsame Fabrik im Gelände: Züge', () => {
  it('baut Steinbruch, Bahn, Lager und Linie, und unten kommt Kalkstein an', () => {
    const f = started();
    advanceTo(f, NOW + 600_000);
    expect(f.works.lines()).toHaveLength(1);
    expect(f.works.hills[1]!.site.consumed[WARE.limestone]).toBeGreaterThan(5);
  });

  it('baut aus den Zügen der Leiste dasselbe wie der Bau allein', () => {
    const [group, solo] = [started(), started()];
    const zuege: Zug[] = [
      { art: 'haus', type: BUILDING.sorter, feld: cell(60, 60), ware: WARE.soil },
      { art: 'haus', type: BUILDING.quarry, feld: cell(54, 40), ware: -1, recipe: quarryRecipe(true) },
      { art: 'wellen', felder: [cell(70, 62), cell(71, 62)] },
      { art: 'drehen', feld: cell(46, 45) },
      { art: 'abreissen', felder: [cell(46, 45), cell(70, 62)] },
    ];
    for (const zug of zuege) {
      const move = moveFor(group.works, 0, zug);
      expect(solo.works.hills[0]!.build(zug), JSON.stringify(zug)).toBe(null);
      good(group, move);
      expect(factoryChecksum(group), JSON.stringify(zug)).toBe(factoryChecksum(solo));
    }
  });

  it('lehnt den späteren von zwei streitenden Zügen auf allen Geräten gleich ab', () => {
    const store = (f: SharedFactory): number => buildingAt(f, cell(46, 46));
    const free = cell(60, 60);
    const pairs: ((f: SharedFactory) => [FactoryMove, FactoryMove])[] = [
      () => [house('store', free), house('oven', free + 1)],
      () => [house('store', free), house('store', free)],
      () => [{ k: 'level', area: 0, cell: free }, { k: 'level', area: 0, cell: free }],
      () => [{ k: 'heap', area: 0, cell: free, points: 4 }, house('store', free)],
      () => [{ k: 'ditch', area: 0, cell: cell(56, 54) }, { k: 'ditch', area: 0, cell: cell(56, 54) }],
      () => [{ k: 'demolish', area: 0, cells: [cell(46, 46)] }, { k: 'demolish', area: 0, cells: [cell(46, 46)] }],
      (f) => [{ k: 'demolish', area: 0, cells: [cell(46, 46)] }, { k: 'set', area: 0, id: store(f), ware: WARE.limestone }],
      () => [{ k: 'shafts', area: 0, cells: [free] }, { k: 'shafts', area: 0, cells: [free] }],
      () => [{ k: 'unline', area: 0, id: 1 }, { k: 'unline', area: 0, id: 1 }],
      (f) => {
        const to = f.works.stores().find((s) => s.ref.area === 1)!.ref;
        const line = lineMove(f.works, { from: { area: 0, id: store(f) }, to, ware: WARE.limestone, vehicle: 'porter', count: 1, partial: true }) as FactoryMove;
        return [{ k: 'demolish', area: 0, cells: [cell(46, 46)] }, line];
      },
      (f) => {
        const at = [...f.works.hills[0]!.site.lanes.keys()].find((lane) => f.works.hills[0]!.site.lanes[lane])!;
        const turn: FactoryMove = { k: 'turn', area: 0, cell: at >> 1, was: f.works.hills[0]!.site.lanes[at]! };
        return [turn, turn];
      },
    ];
    for (const make of pairs) {
      const [a, b] = [started(), started()];
      const [first, second] = make(a);
      const reasons = [a, b].map((f) => {
        const early = applyMove(f, wire(first));
        if (!early.ok) throw new Error(`${JSON.stringify(first)}: ${early.reason}`);
        const before = factoryChecksum(f);
        const late = applyMove(f, wire(second));
        expect(factoryChecksum(f)).toBe(before);
        return late.ok ? null : late.reason;
      });
      expect(reasons[0], JSON.stringify(second)).toMatch(/^[A-ZÄÖÜ].+[.!]$/);
      expect(reasons[1]).toBe(reasons[0]);
      expect(factoryChecksum(a)).toBe(factoryChecksum(b));
    }
  });

  it('weist Unlesbares ab, ohne etwas zu ändern', () => {
    const f = started();
    const before = factoryChecksum(f);
    const bad: unknown[] = [
      null, 7, 'house', {}, { k: 'house' }, house('quarry', -1), house('quarry', 1.5), { ...house('store', 5), type: BUILDING['hill-pasture'] }, { ...house('store', 5), area: 2 },
      { ...house('quarry', cell(54, 40)), recipe: 0 }, { k: 'belt', area: 0, from: 5, way: '04' }, { k: 'belt', area: 0, from: 5, way: '02' }, { k: 'belt', area: 0, from: 0, way: '2' }, { k: 'demolish', area: 0, cells: [] },
      { k: 'demolish', area: 0, cells: Array.from({ length: 900 }, (_, i) => i + 10_000) }, { k: 'set', area: 0, id: 1 }, { k: 'heap', area: 0, cell: 5, points: 5 },
      { k: 'line', from: [0, 2], to: [1, 1], ware: WARE.limestone, vehicle: 'donkey', count: 1, partial: true, travel: [3, 3] },
      { k: 'undo', area: 0, lanes: [], gone: [99], back: [] }, { k: 'undo', area: 0, lanes: [], gone: [], back: [] },
      { k: 'undo', area: 0, lanes: [], gone: [], back: [[2 ** 31 - 2, BUILDING.store, cell(60, 60), -1, -1, []]] },
    ];
    for (const move of bad) expect(applyMove(f, move), JSON.stringify(move)).toMatchObject({ ok: false });
    expect(factoryChecksum(f)).toBe(before);
  });

  it('nennt, was gebaut und abgerissen wurde', () => {
    const f = started();
    const made = good(f, house('store', cell(60, 60)));
    expect([made.built, made.removed]).toEqual([{ houses: [[BUILDING.store, 1]], belts: 0 }, { houses: [], belts: 0 }]);
    expect(good(f, { k: 'demolish', area: 0, cells: [cell(60, 60)] }).removed).toEqual(made.built);
  });
});

describe('Gemeinsame Fabrik im Gelände: Baukosten', () => {
  const at = cell(60, 60);

  it('baut ohne Material nichts, sagt, was fehlt, und nimmt nichts', () => {
    const f = started();
    const before = factoryChecksum(f);
    const purse = purseOf({ wood: 8 });
    expect(applyMove(f, house('sawmill', at), purse)).toEqual({ ok: false, reason: 'Es fehlen noch 12 Holz.' });
    expect([factoryChecksum(f), purse.goods]).toEqual([before, { wood: 8 }]);
    // Reicht das Material, scheitert aber der Platz, kostet es auch nichts.
    const rich = purseOf({ wood: 40 });
    expect(applyMove(f, house('sawmill', cell(46, 40)), rich)).toMatchObject({ ok: false });
    expect([factoryChecksum(f), rich.goods]).toEqual([before, { wood: 40 }]);
  });

  it('legen zwei zusammen, zahlt erst das Baulager, dann der Beutel; Abreißen gibt alles zurück', () => {
    const f = started();
    const { site } = f.works.hills[0]!;
    const [mia, ben] = [purseOf({ wood: 15, limestone: 3, clay: 5 }), purseOf({ wood: 20 })];
    expect(applyMove(f, { k: 'unload', area: 0 }, mia)).toMatchObject({ ok: true, undo: null });
    expect([mia.goods, site.stock[WARE.wood], site.stock[WARE.limestone]]).toEqual([{ wood: 0, limestone: 0, clay: 5 }, 15, 3]);
    expect(applyMove(f, { k: 'unload', area: 0 }, mia)).toMatchObject({ ok: false });
    const made = applyMove(f, house('sawmill', at), ben);
    expect(made.ok).toBe(true);
    expect([ben.goods.wood, site.stock[WARE.wood]]).toEqual([15, 0]);
    // Das Baulager gehört zum Stand der Fabrik und übersteht das Laden.
    applyMove(f, { k: 'demolish', area: 0, cells: [at] }, ben);
    const again = open(parsed(saveWorksite(put(START, f))));
    expect(again.works.hills[0]!.site.stock[WARE.wood]).toBe(20);
    expect(ben.goods.wood).toBe(15);
  });

  it('nimmt den Rest aus den Lagern am selben Platz', () => {
    const f = started();
    advanceTo(f, NOW + 240_000);
    const { site } = f.works.hills[0]!;
    const purse = purseOf({ wood: 10 });
    const had = available(site, purse, WARE.limestone);
    expect(had).toBeGreaterThanOrEqual(10);
    expect(applyMove(f, house('stonemason', at), purse).ok).toBe(true);
    expect([available(site, purse, WARE.limestone), purse.goods.wood]).toEqual([had - 10, 0]);
  });

  it('bezahlt auch, was „Zurück“ wieder aufbaut', () => {
    const f = started();
    const purse = purseOf({ wood: 20 });
    expect(applyMove(f, house('sawmill', at), purse).ok).toBe(true);
    const torn = applyMove(f, { k: 'demolish', area: 0, cells: [at] }, purse);
    if (!torn.ok) throw new Error(torn.reason);
    // Das zurückgegebene Holz ist inzwischen verbaut.
    expect(applyMove(f, house('sawmill', cell(76, 62)), purse).ok).toBe(true);
    expect(applyMove(f, torn.undo, purse)).toEqual({ ok: false, reason: 'Es fehlen noch 20 Holz.' });
    purse.goods.wood = 20;
    expect(applyMove(f, torn.undo, purse).ok).toBe(true);
    expect(purse.goods.wood).toBe(0);
  });
});

describe('Gemeinsame Fabrik im Gelände: Zurück', () => {
  it('nimmt den eigenen Umbau zurück, auch wenn andere weitergebaut haben und neu geladen wurde', () => {
    let f = started();
    const site = () => f.works.hills[0]!.site;
    const mine = good(f, house('store', cell(60, 60)));
    good(f, house('oven', cell(70, 62)));
    f = open(parsed(saveWorksite(put(START, f))));
    good(f, mine.undo!);
    expect([buildingAt(f, cell(60, 60)), buildingAt(f, cell(70, 62)) > 0]).toEqual([0, true]);
    // Ein zweites Mal geht nicht.
    expect(applyMove(f, mine.undo)).toMatchObject({ ok: false });

    advanceTo(f, NOW + 120_000);
    const [store, lanes] = [site().buildings.get(site().owner[cell(46, 46)]!)!, site().lanes.slice()];
    const [id, amount] = [store.id, store.input[WARE.limestone]!];
    expect(amount).toBeGreaterThan(0);
    const torn = good(f, { k: 'demolish', area: 0, cells: [cell(46, 46), ...[...lanes.keys()].filter((lane) => lanes[lane]).map((lane) => lane >> 1)] });
    expect(site().belts).toBe(0);
    const again = good(f, torn.undo!);
    // Dieselbe Nummer, also auch wieder dieselbe Linie, und der Inhalt liegt noch darin.
    expect(site().buildings.get(id)!.input[WARE.limestone]).toBe(amount);
    expect(site().lanes).toEqual(lanes);
    expect(f.works.lines()[0]!.from?.id).toBe(id);
    // „Vor“ ist die Rücknahme der Rücknahme.
    good(f, again.undo!);
    expect(site().belts).toBe(0);
  });

  it('lehnt ab, wenn dort inzwischen jemand etwas geändert hat', () => {
    const f = started();
    const torn = good(f, { k: 'demolish', area: 0, cells: [cell(46, 46)] });
    good(f, house('oven', cell(46, 46)));
    const before = factoryChecksum(f);
    expect(applyMove(f, torn.undo)).toMatchObject({ ok: false, reason: expect.stringContaining('inzwischen') });
    expect(factoryChecksum(f)).toBe(before);
  });
});

describe('Gemeinsame Fabrik im Gelände: Zufallsreihen', () => {
  // Mehr Reihen von Hand: ZUEGE_REIHEN=100
  const rows = Array.from({ length: Number(process.env.ZUEGE_REIHEN ?? 5) }, (_, i) => i + 1);
  const seen = new Set<string>();

  it.each(rows)('durchgehend, in anderen Schritten und immer wieder neu geladen gleich (Reihe %i)', (seed) => {
    const roll = dice(seed);
    const [steady, coarse] = [started(), started()];
    let joining = started();
    // Jedes Gerät führt denselben Beutel. Er wird knapp: Auch Ablehnungen aus Mangel müssen überall gleich fallen.
    const purses = [1, 2, 3].map(() => purseOf({ wood: 260, limestone: 200, board: 260, ashlar: 60 }));
    // Beides fragt kein Gerät: Käme es doch vor, fiele es hier auf.
    vi.spyOn(Math, 'random').mockImplementation(() => { throw new Error('Zufall'); });
    vi.spyOn(Date, 'now').mockImplementation(() => { throw new Error('Uhr'); });
    vi.spyOn(performance, 'now').mockImplementation(() => { throw new Error('Uhr'); });
    const undos: FactoryMove[] = [];
    // Ein Zug kommt oft erst an, wenn andere schon weitergebaut haben.
    const sent: FactoryMove[] = [];
    let ms = NOW;
    for (let n = 0; n < 140; n++) {
      const until = ms + roll(60) * 50 + (roll(6) === 0 ? 20_000 : 0);
      while (ms < until) advanceTo(steady, (ms = Math.min(until, ms + 50 + roll(400))));
      otherBrowser(() => advanceTo(coarse, until));
      // Wer neu dazukommt, lädt mitten in einer Sekunde und rechnet den Rest.
      if (n % 3 === 0) {
        advanceTo(joining, Math.min(until, joining.ms + roll(12) * 50));
        joining = open(parsed(saveWorksite(put(START, joining))), joining.ms);
      }
      advanceTo(joining, until);
      const next = roll(5) === 0 && undos.length > 0 ? undos.splice(roll(undos.length), 1)[0]! : randomMove(steady, roll);
      if (typeof next !== 'string') sent.push(next);
      if (roll(4) === 0 || sent.length === 0) continue;
      const move = sent.splice(roll(sent.length), 1)[0]!;
      expect(isFactoryMove(move), JSON.stringify(move)).toBe(true);
      const before = factoryChecksum(coarse);
      const results = [applyMove(steady, wire(move), purses[0]), otherBrowser(() => applyMove(coarse, wire(move), purses[1])), applyMove(joining, wire(move), purses[2])];
      expect(results[1], JSON.stringify(move)).toEqual(results[0]);
      expect(results[2], JSON.stringify(move)).toEqual(results[0]);
      const sum = factoryChecksum(steady);
      expect(factoryChecksum(coarse), JSON.stringify(move)).toBe(sum);
      expect(factoryChecksum(joining), JSON.stringify(move)).toBe(sum);
      const [result] = results;
      seen.add(`${move.k} ${result!.ok}`);
      expect([purses[1]!.goods, purses[2]!.goods]).toEqual([purses[0]!.goods, purses[0]!.goods]);
      if (!result!.ok) expect(sum, `${JSON.stringify(move)}: ${result!.reason}`).toBe(before);
      else if (result!.undo) {
        expect(JSON.stringify(result!.undo).length).toBeLessThan(MOVE_CHARS);
        undos.push(result!.undo);
      }
    }
    for (const f of [steady, coarse, joining]) advanceTo(f, ms + 60_000);
    expect(saveWorksite(put(START, coarse))).toEqual(saveWorksite(put(START, steady)));
    expect(saveWorksite(put(START, joining))).toEqual(saveWorksite(put(START, steady)));
  }, 60_000);

  it('dabei kam jede Art Zug vor, angenommen und abgelehnt', () => {
    const kinds = ['house', 'belt', 'shafts', 'ditch', 'demolish', 'turn', 'set', 'level', 'heap', 'unheap', 'line', 'unline', 'undo'];
    expect(kinds.filter((k) => !seen.has(`${k} true`))).toEqual([]);
    // Abgelehnte Wellen, Drehungen und Linien sind im Zufall selten; sie stehen oben bei den streitenden Zügen.
    expect(kinds.filter((k) => !seen.has(`${k} false`) && k !== 'line' && k !== 'shafts' && k !== 'turn')).toEqual([]);
  });
});
