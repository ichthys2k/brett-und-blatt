/* Baustellen mit Anlieferung: setzen, beliefern, bauen, abbrechen, auf allen Geräten gleich. Ohne Anlieferung bleibt alles wie vorher. */
import { BUILDING, RECIPES, WARE, WARES, changeStock, type WareKey } from '@brett-und-blatt/fabrik';
import { UNITS_PER_WARE } from '@brett-und-blatt/gelaende';
import { createWorksite } from '@brett-und-blatt/werkort';
import { DIG_VERSIONS, cityPlace } from '@brett-und-blatt/world-mutschelbach/stadt-boden';
import { describe, expect, it } from 'vitest';
import { BAUSTELLE_WEG, MANNSCHAFT, eilt, gebracht, lasttiereAn, starteAnlieferung, warumWartet } from '../src/baustellen';
import { LASTTIERE, STUFEN, naechsteStufe, standort } from '../src/fuhren';
import { HANG, SITE_KEEP } from '../src/hill';
import { newProject } from '../src/projects';
import { priceOf, upgradePrice, type Purse } from '../src/shared/cost';
import { advanceTo, applyMove, factoryChecksum, openFactory, type SharedFactory } from '../src/shared/factory';
import type { FactoryMove } from '../src/shared/moves';
import { foundingMove } from '../src/shared/tools';
import { HOUSES } from '../src/works';

const ground = cityPlace();
const NOW = 1_800_000_000_000;
const cell = (x: number, y: number): number => y * HANG.side + x;
const AT = cell(60, 60);

function start(anlieferung = true): SharedFactory {
  const r = openFactory(createWorksite('probe'), ground, DIG_VERSIONS, NOW, 'empty');
  if (!r.ok) throw new Error(r.reason);
  if (anlieferung) starteAnlieferung(r.factory.works);
  return r.factory;
}
const purseOf = (goods: Partial<Record<WareKey, number>> = {}): Purse & { goods: Record<string, number> } => {
  const have: Record<string, number> = { ...goods };
  return {
    goods: have,
    count: (key) => have[key] ?? 0,
    take(key, n) {
      const taken = Math.min(n, have[key] ?? 0);
      if (taken > 0) have[key]! -= taken;
      return taken;
    },
  };
};
const house = (key: keyof typeof BUILDING, at: number, area = 0): FactoryMove => ({ k: 'house', area, type: BUILDING[key], at, ware: -1 });
const demolish = (...cells: number[]): FactoryMove => ({ k: 'demolish', area: 0, cells });
const good = (f: SharedFactory, move: FactoryMove | string, purse?: Purse) => {
  if (typeof move === 'string') throw new Error(move);
  const r = applyMove(f, move, purse);
  if (!r.ok) throw new Error(`${JSON.stringify(move).slice(0, 200)}: ${r.reason}`);
  return r;
};
const run = (f: SharedFactory, seconds: number): void => advanceTo(f, f.ms + seconds * 1000);
const hang = (f: SharedFactory) => f.works.hills[0]!;
const wood = (f: SharedFactory, area = 0): number => f.works.hills[area]!.site.stock[WARE.wood]!;

/** Alles Holz: Baulager, Lager, unterwegs, auf Baustellen und verbaut. */
function allWood(f: SharedFactory): number {
  const { hills, fuhrwerk } = f.works;
  let n = 0;
  for (const { site, baustellen } of hills) {
    n += site.stock[WARE.wood]!;
    for (const b of site.buildings.values()) {
      n += priceOf(b.type.id).find(([ware]) => ware === WARE.wood)?.[1] ?? 0;
      if (b.type.kind === 'store') n += b.input[WARE.wood]!;
    }
    for (const b of baustellen) n += gebracht(fuhrwerk!, b).find(({ ware }) => ware === WARE.wood)?.da ?? 0;
  }
  for (const { fuhre } of fuhrwerk!.arbeiter) {
    const last = fuhre?.phase === 'bringen' ? fuhrwerk!.auftraege.find((o) => o.id === fuhre.auftrag) : undefined;
    if (last?.art === 'tragen' && 'ware' in last.last && last.last.ware === WARE.wood) n += fuhre!.menge / UNITS_PER_WARE;
  }
  return n;
}

describe('Baustellen mit Anlieferung', () => {
  it('bringt das Material und baut, der Vorrat ist genau um den Preis kleiner', () => {
    const f = start();
    changeStock(hang(f).site, WARE.wood, 50);
    expect(good(f, house('sawmill', AT), purseOf())).toMatchObject({ undo: { gone: [], back: [], cancel: [[BUILDING.sawmill, AT, -1, -1]] }, built: { houses: [], belts: 0 } });
    expect([hang(f).site.buildings.size, hang(f).baustellen.length, wood(f)]).toEqual([0, 1, 50]);
    let seconds = 0;
    for (; hang(f).site.buildings.size === 0 && seconds < 120; seconds++) {
      run(f, 1);
      expect(allWood(f)).toBe(50);
    }
    // Startwerte: Ein kleines Haus soll in unter 30 Sekunden stehen.
    expect(seconds).toBeGreaterThan(2);
    expect(seconds).toBeLessThan(30);
    expect([hang(f).baustellen.length, wood(f), hang(f).site.owner[AT]! > 0]).toEqual([0, 30, true]);
    expect(f.works.fuhrwerk!.auftraege).toEqual([]);
    // Abreißen gibt wie immer den vollen Preis zurück.
    good(f, demolish(AT), purseOf());
    expect(wood(f)).toBe(50);
  });

  it('wartet ohne Vorrat und baut, sobald welcher da ist', () => {
    const f = start();
    good(f, house('sawmill', AT), purseOf());
    run(f, 60);
    const [b] = hang(f).baustellen;
    expect(gebracht(f.works.fuhrwerk!, b!)).toEqual([{ ware: WARE.wood, da: 0, braucht: 20 }]);
    good(f, { k: 'unload', area: 0 }, purseOf({ wood: 20 }));
    run(f, 60);
    expect([hang(f).baustellen.length, hang(f).site.buildings.size, wood(f)]).toEqual([0, 1, 0]);
  });

  it('legt aus dem Beutel gleich hin, was da ist, und holt nur den Rest', () => {
    const f = start();
    const purse = purseOf({ wood: 15 });
    changeStock(hang(f).site, WARE.wood, 9);
    good(f, house('sawmill', AT), purse);
    expect([purse.goods.wood, wood(f), gebracht(f.works.fuhrwerk!, hang(f).baustellen[0]!)[0]!.da]).toEqual([0, 9, 15]);
    run(f, 60);
    expect([hang(f).site.buildings.size, wood(f)]).toEqual([1, 4]);
    // Reicht der Beutel, läuft niemand los.
    good(f, house('stack-yard', cell(70, 60)), purseOf({ wood: 10 }));
    expect(f.works.fuhrwerk!.auftraege).toEqual([]);
    run(f, 1);
    expect(hang(f).site.buildings.size).toBe(2);
  });

  it('gibt beim Abbrechen Geliefertes, Unterwegs und Hingelegtes ins Baulager', () => {
    const f = start();
    changeStock(hang(f).site, WARE.wood, 40);
    good(f, house('sawmill', AT), purseOf({ wood: 3 }));
    while (!f.works.fuhrwerk!.arbeiter.some((a) => a.fuhre?.phase === 'bringen')) run(f, 1);
    expect(wood(f)).toBeLessThan(40);
    // Ein Haus und die Baustelle in einem Zug.
    good(f, house('store', cell(64, 60)), purseOf());
    good(f, demolish(AT, AT + 1, cell(64, 60)), purseOf());
    expect([hang(f).baustellen.length, hang(f).site.buildings.size, wood(f)]).toEqual([0, 0, 43]);
    expect(f.works.fuhrwerk!.arbeiter.every((a) => a.fuhre === null)).toBe(true);
    expect(applyMove(f, demolish(AT))).toMatchObject({ ok: false });
    run(f, 60);
    expect(hang(f).site.buildings.size).toBe(0);
  });

  it('sperrt die Felder für alles andere', () => {
    const f = start();
    good(f, house('sawmill', AT), purseOf());
    const before = factoryChecksum(f);
    const moves: FactoryMove[] = [
      house('sawmill', AT), house('store', AT + 1), { k: 'belt', area: 0, from: AT - 2, way: '000' }, { k: 'shafts', area: 0, cells: [AT + 1] }, { k: 'heap', area: 0, cell: AT, points: 4 },
      { k: 'ditch', area: 0, cell: AT },
    ];
    for (const move of moves) {
      const r = applyMove(f, move, purseOf());
      expect(r.ok ? null : r.reason, JSON.stringify(move)).toMatch(/Baustelle/);
    }
    expect(applyMove(f, house('store', AT + 1), purseOf())).toEqual({ ok: false, reason: SITE_KEEP });
    expect(factoryChecksum(f)).toBe(before);
    expect(hang(f).plot(false).blocked[AT + 1]).toBe(1);
  });

  it('lässt Kostenloses und alles ohne Beutel sofort stehen', () => {
    const f = start();
    good(f, house('woodlot', AT), purseOf());
    good(f, house('sawmill', cell(70, 60)));
    expect([hang(f).site.buildings.size, hang(f).baustellen.length]).toEqual([2, 0]);
  });

  it('nennt den Grund, wenn das Haus am Ende nicht geht, und baut, sobald es wieder geht', () => {
    const f = start();
    changeStock(hang(f).site, WARE.wood, 20);
    good(f, house('sawmill', AT), purseOf());
    const { spec } = hang(f).site;
    hang(f).site.spec = { ...spec, maxMachines: 0 };
    run(f, 60);
    expect([hang(f).site.buildings.size, hang(f).baustellen[0]!.grund, wood(f)]).toEqual([0, 'Mehr davon passt nicht auf diese Baufläche.', 0]);
    hang(f).site.spec = spec;
    run(f, 1);
    expect([hang(f).site.buildings.size, hang(f).baustellen.length]).toEqual([1, 0]);
  });

  it('lässt ein Großprojekt weichen und zählt Geholtes dort nicht als geliefert', () => {
    const f = start();
    const hill = hang(f);
    hill.project = newProject('church', { x: 66, y: 48, turn: 2 }, hill.site.delivered);
    const since = { ...hill.project.since };
    changeStock(hill.site, WARE.wood, 40);
    good(f, house('stack-yard', cell(66, 48)), purseOf());
    expect(hill.project.place).toBeNull();
    run(f, 60);
    expect([hill.site.buildings.size, hill.project.since]).toEqual([1, since]);
  });

  it('nimmt beim Zurücknehmen allein nichts in eine Baustelle zurück', () => {
    const f = start();
    expect(f.works.build(0, { art: 'haus', type: BUILDING.store, feld: AT, ware: -1 })).toBeNull();
    expect(f.works.build(0, { art: 'abreissen', felder: [AT] })).toBeNull();
    good(f, house('sawmill', AT), purseOf());
    expect(f.works.undo()).toMatch(/Baustelle/);
    expect(hang(f).site.buildings.size).toBe(0);
  });

  it('holt aus der Nachbarschaft bis 128 m und stellt je Umkreis zwei Träger und zwei Esel', () => {
    const f = start();
    const [tx, tz] = [13, 15];
    for (const x of [tx, tx + 1, tx + 4]) good(f, foundingMove(f.works, x, tz));
    const spot = (area: number): number => {
      const hill = f.works.hills[area]!;
      for (let at = 0; at < hill.area.side ** 2; at += 3) {
        const place = hill.foresee(BUILDING['stack-yard'], at);
        if (typeof place !== 'string' && place.at === at) return at;
      }
      throw new Error('kein Platz');
    };
    good(f, house('stack-yard', spot(2), 2));
    const lager = [...f.works.hills[2]!.site.buildings.values()][0]!;
    lager.input[WARE.wood] = 100;
    changeStock(f.works.hills[3]!.site, WARE.wood, 4);
    good(f, house('stack-yard', spot(3), 3), purseOf());
    good(f, house('stack-yard', spot(2), 2), purseOf());
    expect(f.works.fuhrwerk!.arbeiter.map((a) => a.stufe)).toEqual([1, 1, 3, 3]);
    good(f, house('stack-yard', spot(4), 4), purseOf());
    expect(f.works.fuhrwerk!.arbeiter).toHaveLength(2 * MANNSCHAFT.length);
    run(f, 300);
    // Erst der eigene Platz (4), dann das Lager nebenan (6); der dritte Platz liegt zu weit weg.
    expect(f.works.hills.map((h) => h.site.buildings.size)).toEqual([0, 0, 2, 1, 0]);
    expect([wood(f, 3), lager.input[WARE.wood]]).toEqual([0, 84]);
  });
});

describe('„Zurück“ als Zug der gemeinsamen Reihe', () => {
  const undoOf = (r: ReturnType<typeof good>): FactoryMove => {
    if (!r.undo) throw new Error('kein Zurück');
    return r.undo;
  };

  it('bricht eine offene Baustelle ab und setzt sie mit „Vor“ neu, ohne dass etwas verloren geht', () => {
    const f = start();
    changeStock(hang(f).site, WARE.wood, 40);
    const placed = good(f, house('sawmill', AT), purseOf({ wood: 3 }));
    run(f, 4);
    const back = good(f, undoOf(placed), purseOf());
    expect([hang(f).baustellen.length, allWood(f), wood(f)]).toEqual([0, 43, 43]);
    const again = good(f, undoOf(back), purseOf());
    expect(hang(f).baustellen.map((b) => b.at)).toEqual([AT]);
    run(f, 60);
    // Inzwischen fertig: Dann geht das Haus selbst weg, für den vollen Preis.
    expect(hang(f).site.buildings.size).toBe(1);
    const gone = good(f, undoOf(again), purseOf());
    expect([hang(f).site.buildings.size, wood(f)]).toEqual([0, 43]);
    good(f, undoOf(gone), purseOf());
    expect([hang(f).site.buildings.size, wood(f)]).toEqual([1, 23]);
  });

  it('holt nach dem Abreißen Haus und Baustelle in einem zurück', () => {
    const f = start();
    changeStock(hang(f).site, WARE.wood, 40);
    good(f, house('store', cell(64, 60)));
    good(f, house('sawmill', AT), purseOf());
    const torn = good(f, demolish(AT, cell(64, 60)), purseOf());
    expect([hang(f).site.buildings.size, hang(f).baustellen.length]).toEqual([0, 0]);
    good(f, undoOf(torn), purseOf({ wood: 99, board: 99, ashlar: 99 }));
    expect([hang(f).site.buildings.size, hang(f).baustellen.length]).toEqual([1, 1]);
  });

  it('lehnt ab, wenn dort inzwischen etwas anderes steht, und ohne Anlieferung immer', () => {
    const f = start();
    const placed = undoOf(good(f, house('sawmill', AT), purseOf()));
    good(f, demolish(AT), purseOf());
    expect(applyMove(f, placed, purseOf())).toMatchObject({ ok: false, reason: expect.stringContaining('inzwischen') });
    good(f, house('store', AT), purseOf());
    expect(applyMove(f, placed, purseOf()).ok).toBe(false);
    expect(applyMove(start(false), placed, purseOf()).ok).toBe(false);
    expect(applyMove(f, { ...placed, cancel: [[BUILDING.sawmill, -1, -1, -1]] }, purseOf()).ok).toBe(false);
  });
});

describe('Baustellen auf mehreren Geräten', () => {
  /** Feste Folge statt Zufall. */
  const dice = (seed: number) => {
    let s = seed;
    return (n: number): number => {
      s = (s * 48_271) % 2_147_483_647;
      return s % n;
    };
  };
  const TYPES = ['sawmill', 'stack-yard', 'quarry', 'store', 'field', 'well'] as const;

  it.each([1, 2, 3])('rechnet in jeder Schrittweite gleich und verliert nichts (Folge %i)', (seed) => {
    const roll = dice(seed);
    const devices = [start(), start()];
    const purses = devices.map(() => purseOf({ wood: 60 }));
    for (const f of devices) changeStock(hang(f).site, WARE.wood, 150);
    let ms = NOW;
    let [placed, cancelled, most] = [0, 0, 0];
    for (let n = 0; n < 120; n++) {
      ms += 50 * (1 + roll(160));
      advanceTo(devices[0]!, ms);
      while (devices[1]!.ms < ms) advanceTo(devices[1]!, Math.min(ms, devices[1]!.ms + 50 * (1 + (n % 7))));
      const at = cell(40 + roll(34), 46 + roll(26));
      const open = hang(devices[0]!).baustellen;
      const move: FactoryMove = roll(4) > 0 ? house(TYPES[roll(TYPES.length)]!, at) : demolish(open.length > 0 && roll(2) ? open[roll(open.length)]!.at : at);
      const cancels = move.k === 'demolish' && hang(devices[0]!).baustelleAt(move.cells[0]!) !== null;
      const results = devices.map((f, k) => applyMove(f, structuredClone(move), purses[k]));
      expect(results[1]).toEqual(results[0]);
      if (cancels) cancelled++;
      if (move.k === 'house' && results[0]!.ok) placed++;
      most = Math.max(most, hang(devices[0]!).baustellen.length);
      expect(factoryChecksum(devices[1]!)).toBe(factoryChecksum(devices[0]!));
      expect(allWood(devices[0]!) + purses[0]!.goods.wood!).toBe(210);
    }
    expect([placed > 10, cancelled > 0, most > 1, hang(devices[0]!).site.buildings.size > 5]).toEqual([true, true, true, true]);
  });

  it('nimmt Baustellen und Fuhren in die Prüfsumme auf', () => {
    const [plain, empty, waiting] = [start(false), start(), start()];
    expect(factoryChecksum(empty)).not.toBe(factoryChecksum(plain));
    const before = factoryChecksum(waiting);
    good(waiting, house('sawmill', AT), purseOf());
    const placed = factoryChecksum(waiting);
    expect(placed).not.toBe(before);
    hang(waiting).baustellen = [];
    expect(factoryChecksum(waiting)).not.toBe(placed);
  });

  it('zeigt, wo jemand gerade läuft', () => {
    const f = start();
    changeStock(hang(f).site, WARE.wood, 20);
    good(f, house('sawmill', cell(90, 90)), purseOf());
    run(f, 6);
    const [porter] = f.works.fuhrwerk!.arbeiter;
    expect(STUFEN[porter!.stufe].name).toBe('Träger');
    expect(standort(porter!, f.works.fuhrwerk!.tick)).not.toEqual(porter!.heim);
  });
});

describe('Ohne Anlieferung', () => {
  it('steht das Haus sofort und wird sofort bezahlt', () => {
    const f = start(false);
    changeStock(hang(f).site, WARE.wood, 25);
    expect(good(f, house('sawmill', AT), purseOf()).undo).not.toBeNull();
    expect([hang(f).site.buildings.size, hang(f).baustellen.length, wood(f), f.works.fuhrwerk]).toEqual([1, 0, 5, null]);
    expect(applyMove(f, house('sawmill', cell(70, 60)), purseOf())).toEqual({ ok: false, reason: 'Es fehlen noch 15 Holz.' });
  });
});

describe('„Zuerst bauen“ und die Karte', () => {
  const later = cell(70, 60);
  const two = (): SharedFactory => {
    const f = start();
    changeStock(hang(f).site, WARE.wood, 100);
    good(f, house('sawmill', AT), purseOf());
    good(f, house('sawmill', later), purseOf());
    return f;
  };
  const rush = (f: SharedFactory, id: number): FactoryMove => ({ k: 'rush', area: 0, id: id || hang(f).baustellen[0]!.id });

  it('zieht die Baustelle vor, auf allen Geräten gleich', () => {
    const [a, b] = [two(), two()];
    for (const f of [a, b]) {
      const second = hang(f).baustellen[1]!;
      expect(eilt(f.works.fuhrwerk!, second)).toBe(false);
      good(f, rush(f, second.id));
      expect(eilt(f.works.fuhrwerk!, second)).toBe(true);
    }
    for (let s = 0; s < 120 && hang(a).site.buildings.size === 0; s++) run(a, 1);
    for (let s = 0; s < 120 && hang(b).site.buildings.size === 0; s++) run(b, 1);
    expect([...hang(a).site.buildings.values()].map((h) => h.at)).toEqual([later]);
    expect(factoryChecksum(a)).toBe(factoryChecksum(b));
  });

  it('lehnt eine Baustelle ab, die es nicht gibt', () => {
    expect(applyMove(start(), { k: 'rush', area: 0, id: 999 })).toEqual({ ok: false, reason: BAUSTELLE_WEG });
    expect(applyMove(start(), { k: 'rush', area: 0, id: 0 }).ok).toBe(false);
  });

  it('sagt, was im Lager fehlt, und schweigt, solange etwas kommt', () => {
    const f = start();
    good(f, house('sawmill', AT), purseOf());
    const why = () => warumWartet(f.works, hang(f).baustellen[0]!);
    expect(why()).toBe(`Es fehlt ${WARES[WARE.wood]!.name} im Lager.`);
    changeStock(hang(f).site, WARE.wood, 100);
    expect(why()).toBeNull();
    run(f, 2);
    expect(why()).toBeNull();
  });
});

describe('Lasttiere aufwerten', () => {
  const GEAR = WARE['wooden-gear'];
  /** Eine wartende Baustelle, damit die Mannschaft da ist, und Material für beide Stufen. */
  const crew = (stock = true): SharedFactory => {
    const f = start();
    good(f, house('sawmill', AT), purseOf());
    if (stock) for (const [ware, n] of [[WARE.board, 20], [WARE.ashlar, 20], [GEAR, 12]] as const) changeStock(hang(f).site, ware, n);
    return f;
  };
  const up = (f: SharedFactory, stufe: number, n = 0): FactoryMove => ({ k: 'upgrade', area: 0, id: lasttiereAn(f.works, hang(f))[n]!.id, stufe: stufe as 4 });
  const stages = (f: SharedFactory) => f.works.fuhrwerk!.arbeiter.map((a) => a.stufe);

  it('geht Stufe für Stufe und kostet genau den Preis', () => {
    const f = crew();
    good(f, up(f, 4), purseOf());
    expect([stages(f), hang(f).site.stock[WARE.board], hang(f).site.stock[GEAR]]).toEqual([[1, 1, 4, 3], 0, 8]);
    good(f, up(f, 6), purseOf());
    expect([stages(f), hang(f).site.stock[WARE.ashlar], hang(f).site.stock[GEAR]]).toEqual([[1, 1, 6, 3], 0, 0]);
    expect(naechsteStufe(6)).toBeNull();
  });

  it('nimmt auch, was im Beutel ist', () => {
    const f = crew(false);
    const purse = purseOf({ board: 20, 'wooden-gear': 5 });
    good(f, up(f, 4), purse);
    expect([stages(f), purse.goods]).toEqual([[1, 1, 4, 3], { board: 0, 'wooden-gear': 1 }]);
  });

  it('lehnt ab und ändert nichts: ohne Material, übersprungen, doppelt, Träger, fremder Platz, erfundene Stufe', () => {
    const f = crew(false);
    expect(applyMove(f, up(f, 4), purseOf({ board: 20 }))).toEqual({ ok: false, reason: 'Es fehlen noch 4 Zahnrad (Holz).' });
    const rich = purseOf({ board: 99, ashlar: 99, 'wooden-gear': 99 });
    const [porter] = f.works.fuhrwerk!.arbeiter;
    const before = factoryChecksum(f);
    const twice = up(f, 4);
    const moves: unknown[] = [up(f, 6), up(f, 3), { ...up(f, 4), id: porter!.id }, { ...up(f, 4), id: 999 }, { ...up(f, 4), stufe: 2 }, { ...up(f, 4), stufe: 1 }, { ...up(f, 4), area: 9 }];
    for (const move of moves) expect(applyMove(f, move, rich).ok, JSON.stringify(move)).toBe(false);
    expect([factoryChecksum(f), rich.goods.board]).toEqual([before, 99]);
    good(f, twice, rich);
    expect(applyMove(f, twice, rich).ok).toBe(false);
    expect(rich.goods.board).toBe(79);
    // Ohne Anlieferung gibt es niemanden.
    expect(applyMove(start(false), twice, rich).ok).toBe(false);
  });

  it('verliert unterwegs nichts, trägt danach mehr und rechnet in jeder Schrittweite gleich', () => {
    const [a, b] = [crew(), crew()];
    for (const f of [a, b]) changeStock(hang(f).site, WARE.wood, 120);
    for (const f of [a, b]) {
      const by = f === a ? 1 : 7;
      const go = (ticks: number): void => { for (let left = ticks; left > 0; left -= by) advanceTo(f, f.ms + 50 * Math.min(by, left)); };
      go(30);
      expect(f.works.fuhrwerk!.arbeiter.some((w) => w.stufe === 3 && w.fuhre)).toBe(true);
      good(f, up(f, 4), purseOf());
      good(f, up(f, 6), purseOf());
      expect(allWood(f)).toBe(120);
      for (let n = 0; n < 4; n++) good(f, house('sawmill', cell(40 + n * 6, 70)), purseOf());
      go(1200);
      expect(allWood(f)).toBe(120);
      expect(hang(f).baustellen).toEqual([]);
    }
    expect(factoryChecksum(a)).toBe(factoryChecksum(b));
  });

  it('lädt so viel, wie die Stufe trägt', () => {
    const f = crew(false);
    good(f, demolish(AT), purseOf());
    const { fuhrwerk } = f.works;
    fuhrwerk!.arbeiter = fuhrwerk!.arbeiter.slice(2);
    good(f, up(f, 4), purseOf({ board: 20, 'wooden-gear': 4 }));
    changeStock(hang(f).site, WARE.wood, 20);
    good(f, house('sawmill', AT), purseOf());
    run(f, 1);
    expect(fuhrwerk!.arbeiter.map((w) => (w.fuhre?.menge ?? 0) / UNITS_PER_WARE)).toEqual([20, 0]);
  });

  it('kostet nur, was sich im Gelände herstellen lässt', () => {
    for (const stufe of LASTTIERE.slice(1)) {
      expect(upgradePrice(stufe).length).toBeGreaterThan(0);
      for (const [ware] of upgradePrice(stufe)) expect(RECIPES.some((r) => HOUSES.includes(r.building) && r.outputs.some(([out]) => out === ware)), WARES[ware]!.name).toBe(true);
    }
  });
});
