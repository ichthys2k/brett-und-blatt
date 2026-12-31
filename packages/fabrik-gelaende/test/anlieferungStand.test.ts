/* Baustellen und Fuhren im Spielstand: mitten in einer Fuhre sichern, Pausen nachholen, Beschädigtes, Platz entfernen, ältere Apps. */
import { BUILDING, FORMAT, WARE, changeStock, extraEntries, type SavedFactory, type WareKey } from '@brett-und-blatt/fabrik';
import { UNITS_PER_WARE } from '@brett-und-blatt/gelaende';
import { createWorksite, loadWorksite, saveWorksite, shownEntries, type Worksite } from '@brett-und-blatt/werkort';
import { DIG_VERSIONS, cityPlace } from '@brett-und-blatt/world-mutschelbach/stadt-boden';
import { describe, expect, it } from 'vitest';
import { catchUpWorksite } from '../../werkort/src/absence';
import { bestelleGleis, gebracht, gibGleisZurueck, gleisBestellungen, starteAnlieferung } from '../src/baustellen';
import { geliefert, neuesFuhrwerk, readFuhrwerk, stelleEin, trage, type Fuhrwerk } from '../src/fuhren';
import { HANG } from '../src/hill';
import { plantSitesFrom } from '../src/plots';
import { restoreWorks, withoutPlot } from '../src/save';
import { priceOf, type Purse } from '../src/shared/cost';
import { advanceTo, applyMove, factoryChecksum, openFactory, putFactory, skipTo, type SharedFactory } from '../src/shared/factory';
import type { FactoryMove } from '../src/shared/moves';
import { foundingMove } from '../src/shared/tools';

const ground = cityPlace();
const NOW = 1_800_000_000_000;
const cell = (x: number, y: number): number => y * HANG.side + x;
const AT = cell(60, 60);
const HOUR = 3_600_000;

function open(worksite: Worksite, now: number): SharedFactory {
  const r = openFactory(worksite, ground, DIG_VERSIONS, now, 'empty');
  if (!r.ok) throw new Error(r.reason);
  return r.factory;
}
function start(wood = 0, anlieferung = true): SharedFactory {
  const f = open(createWorksite('probe'), NOW);
  if (anlieferung) starteAnlieferung(f.works);
  changeStock(f.works.hills[0]!.site, WARE.wood, wood);
  return f;
}
/** Sichern und durch die Ablage wieder lesen. */
function saved(f: SharedFactory): Worksite {
  const r = putFactory(createWorksite('probe'), f, DIG_VERSIONS);
  if (!r.ok) throw new Error(r.reason);
  const read = loadWorksite(JSON.parse(JSON.stringify(saveWorksite(r.worksite))), DIG_VERSIONS);
  if (!read.ok) throw new Error(read.reason);
  return read.worksite;
}
const entries = (w: Worksite): SavedFactory => w.plants[0]!.saved;
const changed = (w: Worksite, change: SavedFactory): Worksite => ({ ...w, plants: [{ ...w.plants[0]!, saved: { ...entries(w), ...change } }] });
const formatOf = (w: Worksite): number => (JSON.parse(entries(w).kopf!) as { format: number }).format;
const purseOf = (goods: Partial<Record<WareKey, number>> = {}): Purse => ({
  count: (key) => goods[key as WareKey] ?? 0,
  take(key, n) {
    const taken = Math.min(n, goods[key as WareKey] ?? 0);
    if (taken > 0) goods[key as WareKey]! -= taken;
    return taken;
  },
});
const house = (key: keyof typeof BUILDING, at: number, area = 0): FactoryMove => ({ k: 'house', area, type: BUILDING[key], at, ware: -1 });
function good(f: SharedFactory, move: FactoryMove | string, purse: Purse = purseOf()): void {
  if (typeof move === 'string') throw new Error(move);
  const r = applyMove(f, move, purse);
  if (!r.ok) throw new Error(r.reason);
}
const hang = (f: SharedFactory) => f.works.hills[0]!;
const wood = (f: SharedFactory, area = 0): number => f.works.hills[area]!.site.stock[WARE.wood]!;
const carrying = (f: SharedFactory): boolean => f.works.fuhrwerk!.arbeiter.some((a) => a.fuhre?.phase === 'bringen');
function untilCarrying(f: SharedFactory): void {
  for (let n = 0; !carrying(f); n++) {
    if (n > 400) throw new Error('niemand trägt');
    advanceTo(f, f.ms + 350);
  }
}
/** Holz im Baulager, unterwegs, auf Baustellen und verbaut. */
function allWood(f: SharedFactory): number {
  const { hills, fuhrwerk } = f.works;
  let n = 0;
  for (const { site, baustellen } of hills) {
    n += site.stock[WARE.wood]!;
    for (const b of site.buildings.values()) n += priceOf(b.type.id).find(([ware]) => ware === WARE.wood)?.[1] ?? 0;
    for (const b of baustellen) n += gebracht(fuhrwerk!, b).find(({ ware }) => ware === WARE.wood)?.da ?? 0;
  }
  for (const { fuhre } of fuhrwerk!.arbeiter) if (fuhre?.phase === 'bringen') n += fuhre.menge / UNITS_PER_WARE;
  return n;
}

describe('Baustellen im Spielstand', () => {
  it('geht nach dem Laden mitten in einer Fuhre weiter wie ohne Unterbrechung', () => {
    const f = start(33);
    good(f, house('sawmill', AT), purseOf({ wood: 3 }));
    good(f, house('stack-yard', cell(72, 60)));
    good(f, house('sawmill', cell(60, 72)));
    untilCarrying(f);
    let late = open(saved(f), f.ms);
    expect(factoryChecksum(late)).toBe(factoryChecksum(f));
    expect(saved(late)).toEqual(saved(f));
    let most = 0;
    for (let n = 0; n < 90; n++) {
      advanceTo(f, f.ms + 750);
      advanceTo(late, f.ms);
      expect(factoryChecksum(late)).toBe(factoryChecksum(f));
      if (n % 7 === 0) late = open(saved(late), late.ms);
      most = Math.max(most, hang(f).site.buildings.size);
    }
    expect([most, hang(f).baustellen.length, allWood(f)]).toEqual([2, 1, 36]);
  });

  it('rechnet eine kurze Pause genau nach', () => {
    for (const ms of [50, 7_300, 30_000, 60_000]) {
      const f = start(40);
      good(f, house('sawmill', AT));
      untilCarrying(f);
      const stand = saved(f);
      advanceTo(f, f.ms + ms);
      expect(factoryChecksum(open(stand, f.ms)), `${ms} ms`).toBe(factoryChecksum(f));
    }
  });

  it('macht nach einer langen Pause fertig, wofür alles da ist, und verliert nichts', () => {
    const f = start(40);
    good(f, house('sawmill', AT));
    good(f, house('stonemason', cell(60, 72)));
    good(f, house('stack-yard', cell(72, 60)));
    untilCarrying(f);
    const stand = saved(f);
    const back = open(stand, f.ms + HOUR);
    // Dem Steinmetz fehlt der Kalkstein. Das Holz, das schon zu ihm unterwegs war, bleibt seines.
    expect([...hang(back).site.buildings.values()].map((b) => b.type.key).sort()).toEqual(['sawmill', 'stack-yard']);
    expect(hang(back).baustellen.map((b) => b.at)).toEqual([cell(60, 72)]);
    expect([allWood(back), wood(back)]).toEqual([40, 0]);
    expect(back.works.canUndo).toBe(false);
    // In der Gruppe holen alle dieselbe Pause nach, und es geht danach normal weiter.
    const skipped = skipTo(f, ground, DIG_VERSIONS, f.ms + HOUR);
    expect(skipped.ok && factoryChecksum(skipped.factory)).toBe(factoryChecksum(back));
    good(back, { k: 'unload', area: 0 }, purseOf({ limestone: 10 }));
    advanceTo(back, back.ms + 60_000);
    expect([hang(back).baustellen.length, hang(back).site.buildings.size, wood(back)]).toEqual([0, 3, 0]);
  });

  it('macht auch fertig, wenn der Server die Fabrik inzwischen nachgeholt hat', () => {
    const f = start(20);
    good(f, foundingMove(f.works, 13, 15));
    good(f, house('sawmill', AT));
    advanceTo(f, f.ms + 3_000);
    const stand = saved(f);
    const later = f.ms + HOUR;
    const server = catchUpWorksite(stand, later, plantSitesFrom)!.worksite;
    expect(extraEntries(entries(server))).toMatchObject(extraEntries(entries(stand)));
    expect(formatOf(server)).toBe(FORMAT);
    const back = open(server, later);
    expect([hang(back).site.buildings.size, hang(back).baustellen.length]).toEqual([1, 0]);
    expect(factoryChecksum(back)).toBe(factoryChecksum(open(stand, later)));
    // Nur ansehen holt nichts nach.
    const look = restoreWorks(server, ground, DIG_VERSIONS);
    expect(look.ok && look.works.hills[0]!.baustellen.length).toBe(1);
  });

  it('behält den Grund, wenn das Haus nicht geht, und das gelieferte Material', () => {
    const f = start(20);
    good(f, house('sawmill', AT));
    hang(f).site.spec = { ...hang(f).site.spec, maxMachines: 0 };
    advanceTo(f, f.ms + 60_000);
    const { grund } = hang(f).baustellen[0]!;
    expect(grund).not.toBeNull();
    const back = open(saved(f), f.ms);
    expect(hang(back).baustellen).toEqual(hang(f).baustellen);
    advanceTo(back, back.ms + 1_000);
    expect(hang(back).site.buildings.size).toBe(1);
  });
});

describe('Fassungen', () => {
  it('schreibt ohne Anlieferung weiter die alte Fassung und schaltet beim Laden nichts ein', () => {
    const f = start(20, false);
    const stand = saved(f);
    expect(formatOf(stand)).toBe(1);
    expect(Object.keys(entries(stand)).filter((key) => /anlieferung|baustellen|fuhren/.test(key))).toEqual([]);
    const back = open(stand, f.ms + HOUR);
    expect(back.works.fuhrwerk).toBeNull();
    good(back, house('sawmill', AT));
    expect(hang(back).site.buildings.size).toBe(1);
    good(back, foundingMove(back.works, 13, 15));
    expect(formatOf(saved(back))).toBe(2);
  });

  it('schreibt mit Anlieferung eine Fassung, die ältere Apps ablehnen, auch ohne Baustelle', () => {
    const stand = saved(start());
    expect([formatOf(stand), entries(stand).anlieferung, entries(stand).baustellen]).toEqual([4, '1', undefined]);
    expect(open(stand, NOW).works.fuhrwerk).toEqual(neuesFuhrwerk(0));
  });

  it('nimmt auch mit mehr als acht Plätzen die Fassung der Anlieferung und lädt beides', () => {
    const f = start(5);
    good(f, house('sawmill', AT));
    for (let n = 0; n < 8; n++) good(f, foundingMove(f.works, 13 + 4 * n, 15));
    const stand = saved(f);
    expect(f.works.hills.length).toBeGreaterThan(8);
    expect(formatOf(stand)).toBe(4);
    const back = open(stand, f.ms);
    expect(back.works.hills.length).toBe(f.works.hills.length);
    expect(back.works.fuhrwerk).toEqual(f.works.fuhrwerk);
    expect(back.works.hills[0]!.baustellen).toEqual(f.works.hills[0]!.baustellen);
  });

  it('zeigt Besuchern nicht, wer eine Baustelle gesetzt hat', () => {
    const f = start(5);
    applyMove(f, house('sawmill', AT), purseOf(), 'anna1234');
    const all = saveWorksite(saved(f));
    expect(JSON.stringify(all)).toContain('anna1234');
    const shown = shownEntries(all);
    expect(JSON.stringify(shown)).not.toContain('anna1234');
    const read = loadWorksite(shown, DIG_VERSIONS);
    expect(read.ok && restoreWorks(read.worksite, ground, DIG_VERSIONS).ok).toBe(true);
  });
});

describe('Beschädigte Einträge', () => {
  function halfway(): SharedFactory {
    const f = start(30);
    good(f, house('sawmill', AT), purseOf({ wood: 2 }));
    good(f, house('stack-yard', cell(72, 60)));
    untilCarrying(f);
    return f;
  }

  it.each(['', '{', 'null', '[]', '{"tick":0}', '7'])('lädt mit unlesbaren Fuhren %j und bestellt neu', (fuhren) => {
    const f = halfway();
    const back = open(changed(saved(f), { fuhren }), f.ms);
    expect(hang(back).baustellen.map((b) => [b.at, b.da])).toEqual([[AT, { wood: 2 }], [cell(72, 60), {}]]);
    changeStock(hang(back).site, WARE.wood, 40);
    advanceTo(back, back.ms + 60_000);
    expect([hang(back).baustellen.length, hang(back).site.buildings.size]).toEqual([0, 2]);
  });

  it.each(['', '{', 'null', '7', '[null, 3, {}]', '[{"site":101,"id":1,"type":9999,"at":0}]'])('lädt mit unlesbaren Baustellen %j und legt das Geholte ins Baulager', (baustellen) => {
    const f = halfway();
    const back = open(changed(saved(f), { baustellen }), f.ms);
    expect([hang(back).baustellen.length, wood(back), back.works.fuhrwerk!.auftraege.length]).toEqual([0, 30, 0]);
    expect(back.works.fuhrwerk!.arbeiter.every((a) => a.fuhre === null)).toBe(true);
  });

  it('verliert mit einer kaputten Zeile nur diese Baustelle', () => {
    const f = halfway();
    const rows = JSON.parse(entries(saved(f)).baustellen!) as { at: number }[];
    rows[0]!.at = -1;
    const back = open(changed(saved(f), { baustellen: JSON.stringify(rows) }), f.ms);
    expect(hang(back).baustellen).toEqual([hang(f).baustellen[1]]);
    // Die zwei Holz aus dem Beutel standen in der kaputten Zeile.
    expect(allWood(back)).toBe(30);
  });

  it('gleicht aus, wenn der Preis nicht mehr zu Hingelegtem und Bestelltem passt', () => {
    const f = halfway();
    const rows = JSON.parse(entries(saved(f)).baustellen!) as { da: Record<string, number> }[];
    rows[0]!.da = { wood: 25, board: 4 };
    const back = open(changed(saved(f), { baustellen: JSON.stringify(rows) }), f.ms);
    expect(gebracht(back.works.fuhrwerk!, hang(back).baustellen[0]!)).toEqual([{ ware: WARE.wood, da: 20, braucht: 20 }]);
    expect(hang(back).site.stock[WARE.board]).toBe(4);
    expect(allWood(back)).toBe(30 + 25);
  });

  it('behält aufgewertete Lasttiere, ohne neue Fassung und ohne neuen Eintrag', () => {
    const f = halfway();
    const before = saved(f);
    const tier = f.works.fuhrwerk!.arbeiter.find((w) => w.stufe === 3)!;
    good(f, { k: 'upgrade', area: 0, id: tier.id, stufe: 4 }, purseOf({ board: 20, 'wooden-gear': 4 }));
    const stand = saved(f);
    expect([formatOf(stand), Object.keys(entries(stand))]).toEqual([formatOf(before), Object.keys(entries(before))]);
    const back = open(stand, f.ms);
    expect(back.works.fuhrwerk!.arbeiter.map((w) => w.stufe)).toEqual([1, 1, 4, 3]);
    expect(factoryChecksum(back)).toBe(factoryChecksum(f));
  });

  it('nimmt nur ein Fuhrwerk an, das in sich stimmt', () => {
    const werk = neuesFuhrwerk(40);
    stelleEin(werk, 1, { i: 0, j: 0 });
    const id = trage(werk, null, { i: 5, j: 5 }, { ware: WARE.wood }, 4 * UNITS_PER_WARE);
    werk.arbeiter[0]!.fuhre = { auftrag: id, phase: 'bringen', von: { i: 0, j: 0 }, zu: { i: 5, j: 5 }, menge: 2 * UNITS_PER_WARE, ab: 20, an: 100 };
    const text = JSON.stringify(werk);
    expect(JSON.stringify(readFuhrwerk(text))).toBe(text);
    const breaks: ((w: Fuhrwerk) => void)[] = [
      (w) => { w.tick = 0.5; }, (w) => { w.naechste = 2; }, (w) => { w.arbeiter[0]!.id = id; }, (w) => { w.arbeiter[0]!.stufe = 2 as never; },
      (w) => { w.arbeiter[0]!.fuhre!.auftrag = 9; }, (w) => { w.arbeiter[0]!.fuhre!.phase = 'arbeiten'; }, (w) => { w.arbeiter[0]!.fuhre!.menge = 5 * UNITS_PER_WARE; },
      (w) => { w.arbeiter[0]!.fuhre!.menge = 3; }, (w) => { w.auftraege[0]!.prio = 7 as never; }, (w) => { (w.auftraege[0] as { last: unknown }).last = { ware: 9999 }; },
      (w) => { (w.auftraege[0] as { da: number }).da = 3 * UNITS_PER_WARE; }, (w) => { (w.auftraege[0] as { nach: unknown }).nach = null; },
    ];
    for (const [n, change] of breaks.entries()) {
      const w = JSON.parse(text) as Fuhrwerk;
      change(w);
      expect(readFuhrwerk(JSON.stringify(w)), `Fall ${n}`).toBeNull();
    }
  });
});

describe('Platz entfernen', () => {
  it('nimmt seine Baustellen mit, die der anderen Plätze bleiben am richtigen Platz', () => {
    const f = start();
    for (const x of [13, 14]) good(f, foundingMove(f.works, x, 15));
    const spot = (area: number): number => {
      const hill = f.works.hills[area]!;
      for (let at = 0; at < hill.area.side ** 2; at += 3) {
        const place = hill.foresee(BUILDING['stack-yard'], at);
        if (typeof place !== 'string' && place.at === at) return at;
      }
      throw new Error('kein Platz');
    };
    for (const area of [2, 3]) {
      changeStock(f.works.hills[area]!.site, WARE.wood, 10);
      good(f, house('stack-yard', spot(area), area));
    }
    untilCarrying(f);
    const [gone, kept] = [f.works.hills[2]!, f.works.hills[3]!];
    const stand = saved(f);
    const bare = withoutPlot(stand, gone.site.id, ground, DIG_VERSIONS)!;
    expect(JSON.parse(entries(bare).baustellen!)).toEqual([{ site: kept.site.id, ...kept.baustellen[0] }]);
    const back = open(bare, f.ms);
    expect(back.works.hills.map((h) => h.baustellen.length)).toEqual([0, 0, 1]);
    expect(back.works.fuhrwerk!.auftraege).toHaveLength(1);
    advanceTo(back, back.ms + 90_000);
    expect([back.works.hills[2]!.site.buildings.size, back.works.hills[2]!.baustellen.length, wood(back, 2)]).toEqual([1, 0, 0]);
  });

  it('behält Bestellungen für Gleise beim Laden; ihr Material kommt mit dem Platz nicht weg', () => {
    const f = start();
    good(f, foundingMove(f.works, 13, 15));
    const hill = f.works.hills[2]!;
    const at = [...Array(hill.area.side ** 2).keys()].find((n) => {
      const place = hill.foresee(BUILDING['stack-yard'], n);
      return typeof place !== 'string' && place.at === n;
    })!;
    expect(hill.build({ art: 'haus', type: BUILDING['stack-yard'], feld: at, ware: -1 })).toBeNull();
    const store = { area: 2, id: [...hill.site.buildings.values()][0]!.id };
    changeStock(hill.site, WARE.rail, 20);
    const id = bestelleGleis(f.works, store, { rail: 30, gravel: 4 }, purseOf({ rail: 3, gravel: 4 })) as number;
    expect(geliefert(f.works.fuhrwerk!, id)).toEqual({ rail: 3, gravel: 4 });
    untilCarrying(f);
    const stand = saved(f);
    const back = open(stand, f.ms);
    expect(factoryChecksum(back)).toBe(factoryChecksum(f));
    expect(gleisBestellungen(back.works)).toEqual(gleisBestellungen(f.works));
    const rails = (g: SharedFactory): number => g.works.hills.reduce((n, { site }) => n + site.stock[WARE.rail]!, 0);
    const left = rails(f);
    const bare = open(withoutPlot(stand, hill.site.id, ground, DIG_VERSIONS)!, f.ms);
    expect(gleisBestellungen(bare.works)).toEqual([]);
    // Nur was noch im Baulager des Platzes lag, geht mit ihm.
    expect(rails(bare)).toBe(23 - left);
    gibGleisZurueck(back.works, gleisBestellungen(back.works)[0]!);
    expect([rails(back), back.works.hills[2]!.site.stock[WARE.gravel]]).toEqual([23, 4]);
  });
});
