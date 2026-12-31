/* Allein mit Anlieferung (`?anlieferung=1`): Baustellen setzen, abbrechen, fertig werden lassen, „Zurück“ und „Vor“, nichts geht verloren. */
import { BUILDING, WARE, WARES, changeStock, type WareId } from '@brett-und-blatt/fabrik';
import { gebracht, starteAnlieferung } from '@brett-und-blatt/fabrik-gelaende/baustellen';
import type { Erdarbeit } from '@brett-und-blatt/fabrik-gelaende/erdarbeit';
import type { Zug } from '@brett-und-blatt/fabrik-gelaende/echazwerk/zug';
import { HANG, Hill } from '@brett-und-blatt/fabrik-gelaende/hill';
import { newProject } from '@brett-und-blatt/fabrik-gelaende/projects';
import { storeWorks } from '@brett-und-blatt/fabrik-gelaende/save';
import { priceOf, type Purse } from '@brett-und-blatt/fabrik-gelaende/shared/cost';
import { foundingBuild, previewPlot } from '@brett-und-blatt/fabrik-gelaende/shared/tools';
import { Works, exampleWorks } from '@brett-und-blatt/fabrik-gelaende/works';
import { UNITS_PER_WARE } from '@brett-und-blatt/gelaende';
import { createWorksite, type Worksite } from '@brett-und-blatt/werkort';
import { DIG_VERSIONS, digPlace, holeSpielWelt } from '@brett-und-blatt/world-mutschelbach';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { FactorySaver, advanceWorks, openSession } from '../src/console/fabrikGelaende/persist';
import { Runner } from '../src/console/fabrikGelaende/runner';
import { deliveryAsked } from '../src/console/fabrikGelaende/soloFactory';

const ground = digPlace(holeSpielWelt());
const NOW = 1_800_000_000_000;
const cell = (x: number, y: number): number => y * HANG.side + x;
const AT = cell(60, 60);
const house = (key: keyof typeof BUILDING, at: number): Zug => ({ art: 'haus', type: BUILDING[key], feld: at, ware: -1 });
const demolish = (...felder: number[]): Zug => ({ art: 'abreissen', felder });

type Bag = Purse & { goods: Record<string, number> };
const bagOf = (goods: Record<string, number>): Bag => ({
  goods,
  count: (key) => goods[key] ?? 0,
  take(key, n) {
    const taken = Math.min(n, goods[key] ?? 0);
    if (taken > 0) goods[key]! -= taken;
    return taken;
  },
});

/** Leere Fabrik mit Anlieferung, so viel Holz im Baulager und im Beutel. */
function alone(yard: number, bag = 0) {
  const works = new Works(new Hill(ground), ground);
  starteAnlieferung(works);
  const runner = new Runner(works);
  const purse = bagOf({ wood: bag });
  runner.purse = purse;
  const hill = works.hills[0]!;
  changeStock(hill.site, WARE.wood, yard);
  const run = (seconds: number): void => {
    for (let n = 0; n < seconds * 4; n++) runner.frame(0.25, []);
  };
  const state = () => ({ sites: hill.baustellen.length, houses: hill.site.buildings.size, yard: hill.site.stock[WARE.wood]!, bag: purse.goods.wood! });
  return { runner, works, hill, purse, run, state, all: (ware: WareId = WARE.wood) => total(works, purse, ware) };
}

/** Von einer Ware alles: Beutel, Baulager, Lager, unterwegs, auf Baustellen und verbaut. */
function total({ hills, fuhrwerk }: Works, purse: Bag, ware: WareId): number {
  let n = purse.goods[WARES[ware]!.key] ?? 0;
  for (const { site, baustellen } of hills) {
    n += site.stock[ware]!;
    for (const b of site.buildings.values()) {
      n += priceOf(b.type.id).find(([w]) => w === ware)?.[1] ?? 0;
      if (b.type.kind === 'store') n += b.input[ware]!;
    }
    for (const b of baustellen) n += gebracht(fuhrwerk!, b).find((g) => g.ware === ware)?.da ?? 0;
  }
  for (const { fuhre } of fuhrwerk!.arbeiter) {
    const o = fuhre?.phase === 'bringen' ? fuhrwerk!.auftraege.find(({ id }) => id === fuhre.auftrag) : undefined;
    if (o?.art === 'tragen' && 'ware' in o.last && o.last.ware === ware) n += fuhre!.menge / UNITS_PER_WARE;
  }
  return n;
}

describe('Allein mit Anlieferung', () => {
  it('setzt eine Baustelle, legt den Beutel hin, lässt den Rest bringen und baut', () => {
    const f = alone(30, 5);
    const done = vi.fn();
    expect(f.runner.build(0, house('sawmill', AT), done)).toBe(true);
    expect(done).toHaveBeenCalledOnce();
    expect(f.state()).toEqual({ sites: 1, houses: 0, yard: 30, bag: 0 });
    const before = f.runner.changes;
    for (let n = 0; n < 30; n++) {
      f.run(1);
      expect(f.all()).toBe(35);
    }
    expect(f.state()).toEqual({ sites: 0, houses: 1, yard: 15, bag: 0 });
    // Das fertige Haus wird gleich gesichert.
    expect(f.runner.changes).toBe(before + 1);
  });

  it('schickt die Arbeiter zu jeder vollen Sekunde an die Geländeaufträge, außer wo nur zugesehen wird', () => {
    const f = alone(0);
    const schritt = vi.fn();
    f.works.erdarbeit = { schritt } as unknown as Erdarbeit;
    f.run(3);
    const tick = f.hill.site.tick;
    expect(schritt.mock.calls.map(([t]) => t)).toEqual([tick - 40, tick - 20, tick]);
    f.runner.lock('gesperrt');
    f.run(2);
    expect(schritt).toHaveBeenCalledTimes(3);
  });

  it('wertet ein Lasttier auf, sichert es und sagt, was fehlt', () => {
    const f = alone(30);
    f.runner.build(0, house('sawmill', AT));
    const { id } = f.works.fuhrwerk!.arbeiter[2]!;
    const [done, before] = [vi.fn(), f.runner.changes];
    expect(f.runner.upgrade(0, id, 4, done)).toBe(false);
    expect([f.runner.message?.text, f.runner.changes, done.mock.calls.length]).toEqual(['Es fehlen noch 20 Brett und 4 Zahnrad (Holz).', before, 0]);
    changeStock(f.hill.site, WARE.board, 20);
    changeStock(f.hill.site, WARE['wooden-gear'], 4);
    expect(f.runner.upgrade(0, id, 4, done)).toBe(true);
    expect([f.works.fuhrwerk!.arbeiter[2]!.stufe, f.runner.changes, done.mock.calls.length]).toEqual([4, before + 1, 1]);
  });

  it('wartet ohne Material, bis der Beutel abgeladen ist', () => {
    const f = alone(0);
    expect(f.runner.build(0, house('sawmill', AT))).toBe(true);
    f.run(30);
    expect(f.state()).toEqual({ sites: 1, houses: 0, yard: 0, bag: 0 });
    f.purse.goods.wood = 25;
    expect(f.runner.unload(0)).toBe(true);
    f.run(30);
    expect(f.state()).toEqual({ sites: 0, houses: 1, yard: 5, bag: 0 });
  });

  it('bricht mit „Abreißen“ ab, „Zurück“ setzt die Baustelle wieder, „Vor“ bricht wieder ab', () => {
    const f = alone(40, 3);
    f.runner.build(0, house('sawmill', AT));
    while (!f.works.fuhrwerk!.arbeiter.some((a) => a.fuhre?.phase === 'bringen')) f.run(1);
    f.runner.build(0, house('store', cell(64, 60)));
    // Ein fertiges Lager und die Baustelle in einem Zug.
    expect(f.runner.build(0, demolish(AT, cell(64, 60)))).toBe(true);
    expect(f.state()).toEqual({ sites: 0, houses: 0, yard: 43, bag: 0 });
    expect(f.runner.undo()).toBe(true);
    expect(f.state()).toMatchObject({ sites: 1, houses: 1 });
    expect(f.runner.redo()).toBe(true);
    expect(f.state()).toEqual({ sites: 0, houses: 0, yard: 43, bag: 0 });
    // Wird sie zwischendurch fertig, nimmt „Vor“ das Haus weg.
    f.runner.undo();
    f.run(40);
    expect(f.state()).toMatchObject({ sites: 0, houses: 2 });
    expect(f.runner.redo()).toBe(true);
    expect(f.state()).toEqual({ sites: 0, houses: 0, yard: 43, bag: 0 });
  });

  it('bricht mit „Zurück“ eine offene Baustelle ab und legt sie mit „Vor“ neu an', () => {
    const f = alone(40);
    f.runner.build(0, house('sawmill', AT));
    f.run(1);
    expect(f.state().sites).toBe(1);
    expect(f.runner.undo()).toBe(true);
    expect([f.state(), f.runner.canUndo]).toEqual([{ sites: 0, houses: 0, yard: 40, bag: 0 }, false]);
    expect(f.works.fuhrwerk!.auftraege).toEqual([]);
    expect(f.runner.redo()).toBe(true);
    expect(f.state().sites).toBe(1);
    f.run(40);
    expect(f.state()).toEqual({ sites: 0, houses: 1, yard: 20, bag: 0 });
    expect(f.runner.redo()).toBe(false);
  });

  it('nimmt nach dem Fertigwerden das Haus zurück; „Vor“ baut es sofort und nur gegen Bezahlung', () => {
    const f = alone(20);
    f.runner.build(0, house('sawmill', AT));
    f.run(40);
    expect(f.state()).toMatchObject({ houses: 1, yard: 0 });
    f.runner.undo();
    expect(f.state()).toEqual({ sites: 0, houses: 0, yard: 20, bag: 0 });
    f.hill.site.stock[WARE.wood] = 5;
    expect(f.runner.redo()).toBe(false);
    expect(f.runner.message?.text).toBe('Es fehlen noch 15 Holz.');
    f.hill.site.stock[WARE.wood] = 20;
    expect(f.runner.redo()).toBe(true);
    expect(f.state()).toEqual({ sites: 0, houses: 1, yard: 0, bag: 0 });
  });

  it('geht in der Reihenfolge der Handgriffe zurück, auch wenn ein Haus erst später fertig wird', () => {
    const f = alone(20);
    const { site } = f.hill;
    f.runner.build(0, house('sawmill', AT));
    f.runner.build(0, house('store', cell(80, 60)));
    f.runner.build(0, house('store', cell(90, 60)));
    f.runner.undo();
    f.run(40);
    expect([site.owner[AT]! > 0, site.owner[cell(80, 60)]! > 0]).toEqual([true, true]);
    // Das Fertigwerden löscht „Vor“ nicht.
    expect(f.runner.redo()).toBe(true);
    expect(site.owner[cell(90, 60)]).toBeGreaterThan(0);
    f.runner.undo();
    f.runner.undo();
    expect([site.owner[AT]! > 0, site.owner[cell(80, 60)]]).toEqual([true, 0]);
    f.runner.undo();
    expect([f.state(), f.runner.canUndo]).toEqual([{ sites: 0, houses: 0, yard: 20, bag: 0 }, false]);
    for (let n = 0; n < 3; n++) expect(f.runner.redo()).toBe(true);
    expect(f.state()).toEqual({ sites: 0, houses: 3, yard: 0, bag: 0 });
  });

  it('holt nichts in eine Baustelle zurück, die nicht zum Verlauf gehört', () => {
    const f = alone(0);
    f.runner.purse = null;
    f.runner.build(0, house('store', AT));
    f.runner.build(0, demolish(AT));
    f.hill.baustellen = [{ id: 1, type: BUILDING.sawmill, at: AT, ware: -1, da: {}, bestellung: 0, owner: '', grund: null }];
    expect(f.runner.undo()).toBe(false);
    expect(f.runner.message?.text).toMatch(/Baustelle/);
    expect(f.state()).toMatchObject({ sites: 1, houses: 0 });
  });

  it.each([1, 2, 3, 4])('verliert und erfindet nichts, wie auch immer gebaut wird (Folge %i)', (seed) => {
    const f = alone(120, 40);
    let s = seed;
    const roll = (n: number): number => {
      s = (s * 48_271) % 2_147_483_647;
      return s % n;
    };
    const seen = { undo: 0, redo: 0, cancelled: 0, finished: 0 };
    for (let n = 0; n < 250; n++) {
      const at = cell(44 + roll(30), 46 + roll(26));
      const before = f.state();
      switch (roll(6)) {
        case 0: case 1: f.runner.build(0, house((['sawmill', 'stack-yard', 'quarry', 'store', 'well'] as const)[roll(5)]!, at)); break;
        case 2: {
          const open = f.hill.baustellen;
          f.runner.build(0, demolish(at, open.length > 0 ? open[roll(open.length)]!.at : at));
          if (f.state().sites < before.sites) seen.cancelled++;
          break;
        }
        case 3: if (f.runner.undo()) seen.undo++; break;
        case 4: if (f.runner.redo()) seen.redo++; break;
        default: {
          f.run(1 + roll(12));
          if (f.state().sites < before.sites) seen.finished++;
        }
      }
      expect(f.all()).toBe(160);
    }
    expect(Math.min(...Object.values(seen)), JSON.stringify(seen)).toBeGreaterThan(0);
    while (f.runner.canUndo) f.runner.undo();
    expect(f.all()).toBe(160);
  });

  it('lässt ein Großprojekt beim Setzen weichen und zählt nichts davon als geliefert', () => {
    const f = alone(40);
    f.hill.project = newProject('church', { x: 66, y: 48, turn: 2 }, f.hill.site.delivered);
    const since = { ...f.hill.project.since };
    f.runner.build(0, house('stack-yard', cell(66, 48)));
    f.run(40);
    expect(f.state().houses).toBe(1);
    expect(f.hill.project.place).not.toEqual({ x: 66, y: 48, turn: 2 });
    expect(f.hill.project.since).toEqual(since);
  });

  it('baut auch auf einem neuen Platz ohne Material', () => {
    const f = alone(0);
    const preview = previewPlot(f.works, 13, 15);
    if (typeof preview === 'string') throw new Error(preview);
    let feld = 0;
    while (typeof preview.hill.foresee(BUILDING['stack-yard'], feld) === 'string') feld += 3;
    const wanted = { type: BUILDING['stack-yard'], feld, ware: -1 };
    const plan = foundingBuild(f.works, preview, wanted, f.purse);
    if (typeof plan === 'string') throw new Error(plan);
    expect(f.runner.found(plan.found)).toBe(true);
    expect(f.runner.build(2, plan.zug)).toBe(true);
    expect(f.works.hills[2]!.baustellen).toHaveLength(1);
    f.works.fuhrwerk = null;
    expect(foundingBuild(f.works, preview, wanted, f.purse)).toBe('Es fehlen noch 10 Holz.');
  });

  it('rechnet eine Pause im Hintergrund nach', () => {
    const f = alone(20);
    f.runner.build(0, house('sawmill', AT));
    f.run(3);
    const later = advanceWorks(f.works, ground, NOW, NOW + 600_000)!;
    expect([later.hills[0]!.site.buildings.size, later.hills[0]!.baustellen.length, later.fuhrwerk !== null]).toEqual([1, 0, true]);
  });
});

describe('Anlieferung einschalten', () => {
  afterEach(() => vi.unstubAllGlobals());
  const saved = (works: Works): Worksite => {
    const r = storeWorks(createWorksite('eigen'), works, DIG_VERSIONS, NOW);
    if (!r.ok) throw new Error(r.reason);
    return r.worksite;
  };
  const entries = (worksite: Worksite) => worksite.plants[0]!.saved;

  it('liest nur „anlieferung=1“', () => {
    for (const [hash, on] of [['#/welt/mutschelbach?aufbau=1&anlieferung=1', true], ['#/welt/mutschelbach?anlieferung=1&aufbau=1', true], ['#/welt/mutschelbach?anlieferung=10', false], ['#/welt/mutschelbach?aufbau=1', false]] as const) {
      vi.stubGlobal('location', { hash });
      expect(deliveryAsked(), hash).toBe(on);
    }
  });

  it('gilt nur für einen neuen Stand und bleibt dann ohne Adresse', async () => {
    const opened = openSession({ ok: true, worksite: null }, true, ground, NOW, 'eigen', true);
    expect(opened.works.fuhrwerk).not.toBeNull();
    let kept: Worksite | null = null;
    const saver = new FactorySaver({ save: async (w) => { kept = w; return 'saved'; } }, opened.worksite, opened.stored, () => undefined);
    // Ansehen allein legt nichts an.
    await saver.save(opened.works, 0, NOW);
    expect(kept).toBeNull();
    await saver.save(opened.works, 1, NOW);
    expect(entries(kept!).anlieferung).toBe('1');
    expect(openSession({ ok: true, worksite: kept }, true, ground, NOW, 'eigen').works.fuhrwerk).not.toBeNull();
    expect(openSession({ ok: true, worksite: null }, true, ground, NOW, 'eigen').works.fuhrwerk).toBeNull();
  });

  it('stellt keinen bestehenden Stand um', () => {
    const old = saved(exampleWorks(ground));
    const opened = openSession({ ok: true, worksite: old }, true, ground, NOW, 'eigen', true);
    expect([opened.stored, opened.works.fuhrwerk]).toEqual([true, null]);
    expect(Object.keys(entries(saved(opened.works)))).toEqual(Object.keys(entries(old)));
    expect(entries(saved(opened.works)).anlieferung).toBeUndefined();
    // Unlesbares und ein zweites Fenster zeigen nur die Beispielfabrik.
    for (const reason of ['newer', 'broken'] as const) expect(openSession({ ok: false, reason }, true, ground, NOW, 'eigen', true).works.fuhrwerk).toBeNull();
    expect(openSession({ ok: true, worksite: null }, false, ground, NOW, 'eigen', true).works.fuhrwerk).toBeNull();
  });

  it('lässt ohne Anlieferung alles wie bisher', () => {
    const runner = new Runner(new Works(new Hill(ground), ground));
    runner.purse = bagOf({ wood: 20 });
    expect(runner.build(0, house('sawmill', AT))).toBe(true);
    expect(runner.works.hills[0]!.site.buildings.size).toBe(1);
    expect(runner.build(0, house('sawmill', cell(80, 60)))).toBe(false);
    expect(runner.undo()).toBe(true);
    expect(runner.redo()).toBe(true);
  });
});
