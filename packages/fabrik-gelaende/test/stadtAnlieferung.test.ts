/* Baustellen und Träger in gemeinsamen Städten (P6): ohne Schalter bleibt alles gleich, mit ihm gelten Rechte, Anteile, Protokoll und Rücknahme. */
import { alignment, travelTicks } from '@brett-und-blatt/bahn';
import { BUILDING, WARE, WARES } from '@brett-und-blatt/fabrik';
import { UNITS_PER_WARE } from '@brett-und-blatt/gelaende';
import { fingerprint, saveWorksite, shownEntries, type SavedWorksite } from '@brett-und-blatt/werkort';
import { LEAD } from '@brett-und-blatt/werkort/live';
import { cityPlace } from '@brett-und-blatt/world-mutschelbach/stadt-boden';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { areaAt } from '../src/area';
import { gebracht } from '../src/baustellen';
import { cityView } from '../src/cityDevice';
import { foundMove } from '../src/plots';
import { factoryValue } from '../src/shared/chronicle';
import { MAX_SITES_EACH, NOT_YOURS, SITES_FULL } from '../src/shared/city';
import { priceOf } from '../src/shared/cost';
import type { FactoryMove } from '../src/shared/moves';
import { lineMove } from '../src/shared/tools';
import * as stadt from '../src/stadt';
import { HOUSES, type StoreRef } from '../src/works';
import { ANNA, BEN, Town, cell, demolish, house, railMove, read } from './town';

const NOW = 1_800_000_000_000;
/** Der Anfang einer Stadt zu einer festen Uhrzeit. */
function first(delivery?: boolean): SavedWorksite {
  vi.useFakeTimers({ now: NOW });
  return saveWorksite(stadt.firstCity('stadt', delivery));
}
afterEach(() => void vi.useRealTimers());

const FACTORY = 'fabrik:albtrauf:';
const delivery = (own: boolean, n = 0): Town => new Town(own, n, first(true));
const hang = (town: Town) => town.works.hills[0]!;
const open = (town: Town): number[] => hang(town).baustellen.map((b) => b.at);
const yard = (x: number, y = 40): FactoryMove => house('stack-yard', x, y);
/** Was `who` öffentlich im Baulager am Hang hat, sonst der gemeinsame Vorrat. */
const wood = (town: Town, who = ''): number => (who ? town.works.shares.of(town.site, who) : town.site.stock)[WARE.wood]!;

/** Mit den Nummern des Kerns von damals im Kopf: Mit Kern 12 (Bänder über den Rand) hat sich an bestehenden Ständen nur das geändert. */
const print = (entries: SavedWorksite): string => {
  const head = JSON.parse(entries[`${FACTORY}kopf`]!) as object;
  return fingerprint({ ...entries, [`${FACTORY}kopf`]: JSON.stringify({ ...head, kernel: 11, catalog: 15 }) });
};

describe('Ohne Schalter', () => {
  /** Ein bunter Nachmittag: bauen, abreißen, umstellen, Linie, Rücknahme der Leitung. */
  function afternoon(own: boolean): Town {
    const town = new Town(own, 90, first());
    town.do(ANNA, yard(40));
    town.do(ANNA, house('quarry', 60, 60));
    town.do(BEN, house('sawmill', 46, 40));
    town.do(BEN, house('mill', 80, 40));
    town.do(ANNA, { k: 'belt', area: 0, from: cell(30, 50), way: '000000' });
    town.do(ANNA, { k: 'house', area: 1, type: BUILDING['stack-yard'], at: 20 * 56 + 20, ware: -1 });
    town.do(ANNA, { k: 'unload', area: 0 });
    const [a, b] = town.works.stores().map(({ ref }) => ref) as [StoreRef, StoreRef];
    town.do(ANNA, lineMove(town.works, { from: a, to: b, ware: WARE.limestone!, vehicle: 'donkey', count: 1, partial: true }) as FactoryMove);
    town.do(ANNA, { k: 'set', area: 0, id: a.id, ware: WARE.limestone! });
    town.run(30);
    town.do(ANNA, demolish(40, 40));
    town.do(BEN, demolish(46, 40));
    town.do(BEN, yard(46));
    town.run(5);
    town.revert(BEN);
    town.revert(ANNA);
    town.expectSame();
    return town;
  }

  // Die Prüfzahlen stammen aus der Fassung vor P6 (`CITY_RULES` .20). Wer das gemeinsame Rechnen absichtlich ändert, trägt neue ein.
  it.each([[false, '304031c5-af3dd99b'], [true, '4950596b-e809f109']])('rechnet, sichert und schreibt Zeichen für Zeichen wie vorher (öffentlich: %s)', (own, stand) => {
    expect(print(first())).toBe('2f8f4c81-84f19690');
    const town = afternoon(own);
    expect(print(town.text)).toBe(stand);
    expect(fingerprint(Object.fromEntries([...town.rows.values()].map((r) => [String(r.id), JSON.stringify(r)])))).toBe('3d2a6014-ede13b41');
  });

  // Prüfzahlen aus der Fassung `CITY_RULES` .21, in der noch das Gerät die Fahrzeit mitschickte.
  it.each([
    [false, ['580fc988-24d08d9b', 'f1c53e6b-e0af7da7'], 'beeb4eac-823e32c4'],
    [true, ['2270d8dc-1bfc2631', 'a24feaac-38636887'], '75c3d99-c400c39c'],
  ])('ein Gleis fährt, liegt im Stand und steht im Protokoll wie vorher (öffentlich: %s)', (own, stand, protokoll) => {
    const town = new Town(own, 90, first());
    town.do(ANNA, yard(40));
    town.do(ANNA, { k: 'house', area: 1, type: BUILDING['stack-yard'], at: 20 * 56 + 20, ware: -1 });
    const move = railMove(town.works);
    const line = alignment(move.track);
    if (!line.ok) throw new Error('kein Verlauf');
    const { there, back } = travelTicks(line.value, 'rail', 'train')!;
    expect(town.do(ANNA, { ...move, travel: [there, back] } as FactoryMove)).toBeNull();
    town.run(70);
    const fahrend = print(town.text);
    expect(town.do(own ? ANNA : BEN, { k: 'unline', area: 0, id: town.works.rails[0]!.line.id })).toBeNull();
    town.run(5);
    town.expectSame();
    for (const row of town.journal.take(town.now)) town.rows.set(row.id, row);
    expect([fahrend, print(town.text)]).toEqual(stand);
    expect(fingerprint(Object.fromEntries([...town.rows.values()].map((r) => [String(r.id), JSON.stringify(r)])))).toBe(protokoll);
  });

  it('kennt keine Baustellen, und eine bestehende Stadt bekommt auch später keine', () => {
    const town = new Town(false, 90, first(false));
    expect(town.do(ANNA, yard(40))).toBeNull();
    expect([town.kinds, open(town), town.works.fuhrwerk]).toEqual([['stack-yard'], [], null]);
    expect(Object.keys(town.text).filter((key) => /anlieferung|baustellen|fuhren/.test(key))).toEqual([]);
    expect(JSON.parse(town.text[`${FACTORY}kopf`]!)).not.toMatchObject({ format: 4 });
  });
});

describe('Mit Schalter: neue Klassenstadt und private Welt', () => {
  it('setzt Baustellen, beliefert sie aus dem gemeinsamen Vorrat und nennt niemanden im Stand', () => {
    const town = delivery(false);
    expect(first(true)[`${FACTORY}anlieferung`]).toBe('1');
    // Daran stürzte das Mitschreiben ab: Am Rechenkern hat sich noch nichts geändert.
    expect(town.do(ANNA, yard(40))).toBeNull();
    expect(town.do(BEN, yard(46))).toBeNull();
    expect([town.kinds, open(town)]).toEqual([[], [cell(40, 40), cell(46, 40)]]);
    town.expectSame();
    const plant = JSON.stringify(read(town.text).plants);
    for (const who of [ANNA, BEN]) expect(plant).not.toContain(who);
    town.give(ANNA, WARE.wood, 25);
    town.run(60);
    expect([town.kinds, open(town), wood(town)]).toEqual([['stack-yard', 'stack-yard'], [], 5]);
    town.expectSame();
  });

  it('jeder darf vorziehen und abbrechen; Gleise kosten weiter nichts', () => {
    const town = delivery(false);
    town.do(ANNA, yard(40));
    expect(town.do(BEN, { k: 'rush', area: 0, id: hang(town).baustellen[0]!.id })).toBeNull();
    expect(town.do(BEN, demolish(40, 40))).toBeNull();
    expect(open(town)).toEqual([]);
    town.give(ANNA, WARE.wood, 20);
    town.do(ANNA, yard(40));
    town.do(ANNA, { k: 'house', area: 1, type: BUILDING['stack-yard'], at: 20 * 56 + 20, ware: -1 });
    town.run(300);
    expect(town.works.stores()).toHaveLength(2);
    const stock = [...town.site.stock];
    expect(town.do(ANNA, railMove(town.works))).toBeNull();
    expect([town.works.rails.length, [...town.site.stock]]).toEqual([1, stock]);
    town.expectSame();
  });

  it('die Leitung nimmt eine offene Baustelle zurück und holt sie wieder', () => {
    const town = delivery(false);
    town.give(ANNA, WARE.wood, 4);
    town.do(ANNA, yard(40));
    town.run(20);
    expect(gebracht(town.works.fuhrwerk!, hang(town).baustellen[0]!)[0]!.da).toBe(4);
    expect(town.revert(ANNA)).toEqual({ places: 1, kept: 0 });
    expect([open(town), wood(town)]).toEqual([[], 4]);
    town.expectSame();
    expect(town.revert(LEAD)).toEqual({ places: 1, kept: 0 });
    expect([open(town), town.kinds]).toEqual([[cell(40, 40)], []]);
    town.give(ANNA, WARE.wood, 6);
    town.run(60);
    expect([town.kinds, wood(town)]).toEqual([['stack-yard'], 0]);
    town.expectSame();
  });

  it('die Leitung nimmt auch das inzwischen fertige Haus zurück, und es kommt unter seiner Nummer wieder', () => {
    const town = delivery(false);
    town.give(ANNA, WARE.wood, 10);
    town.do(ANNA, yard(40));
    town.run(60);
    const id = [...town.site.buildings.keys()][0]!;
    expect(town.revert(ANNA)).toEqual({ places: 1, kept: 0 });
    // Kein Material zurück, wie bei jedem Haus.
    expect([town.kinds, wood(town)]).toEqual([[], 0]);
    expect(town.revert(LEAD)).toEqual({ places: 1, kept: 0 });
    expect([...town.site.buildings.keys()]).toEqual([id]);
    town.expectSame();
  });

  it('stellt wieder her, was jemand anders abgebrochen, umgestellt oder abgerissen hat', () => {
    const town = delivery(false);
    town.give(ANNA, WARE.wood, 20);
    town.do(ANNA, yard(40));
    town.do(ANNA, yard(46));
    town.run(60);
    town.do(ANNA, yard(52));
    const [a, b] = [...town.site.buildings.keys()] as [number, number];
    town.do(BEN, { k: 'set', area: 0, id: a, ware: WARE.wood });
    town.do(BEN, demolish(46, 40));
    town.do(BEN, demolish(52, 40));
    // Was Ben zuletzt geändert hat, bleibt bei Annas Rücknahme stehen.
    expect(town.revert(ANNA)).toEqual({ places: 0, kept: 3 });
    expect(town.revert(BEN)).toEqual({ places: 3, kept: 0 });
    expect([[...town.site.buildings.keys()], town.site.buildings.get(a)!.filter, town.site.buildings.get(b)!.at, open(town)]).toEqual([[a, b], -1, cell(46, 40), [cell(52, 40)]]);
    town.expectSame();
    expect(town.revert(ANNA)).toEqual({ places: 3, kept: 0 });
    expect([town.kinds, open(town)]).toEqual([[], []]);
    town.expectSame();
  });

  it('fasst Setzen, Umstellen und Abreißen einer Person richtig zusammen, auch über Minuten', () => {
    const town = delivery(false);
    town.give(ANNA, WARE.wood, 30);
    town.do(ANNA, yard(40));
    town.run(70);
    town.do(ANNA, { k: 'set', area: 0, id: [...town.site.buildings.keys()][0]!, ware: WARE.wood });
    town.run(70);
    town.do(ANNA, demolish(40, 40));
    town.run(70);
    expect(town.revert(ANNA)).toEqual({ places: 0, kept: 0 });
    town.do(ANNA, yard(40));
    town.run(70);
    expect(town.kinds).toEqual(['stack-yard']);
    expect(town.revert(ANNA)).toEqual({ places: 1, kept: 0 });
    expect(town.kinds).toEqual([]);
    town.expectSame();
  });

  it('setzt nichts zurück, wo inzwischen etwas anderes steht', () => {
    const town = delivery(false);
    town.do(ANNA, yard(40));
    town.do(BEN, demolish(40, 40));
    town.do(ANNA, house('sawmill', 41, 41));
    expect(town.revert(BEN)).toEqual({ places: 0, kept: 1 });
    expect(open(town)).toEqual([cell(41, 41)]);
    town.expectSame();
  });

  it('führt jedes Haus im Protokoll als Baustelle und fertig unter demselben Wert', () => {
    const town = delivery(false);
    for (const { id } of WARES) town.give(ANNA, id, 5000);
    const values = new Map<string, string>();
    for (const type of HOUSES) {
      if (priceOf(type).length === 0) continue;
      const done = town.works.hills.slice(0, 2).some((hill, area) => {
        const { side } = hill.area;
        for (let at = side * 4 + 4; at < side * side; at += 5) {
          const place = hill.foresee(type, at);
          if (typeof place === 'string' || place.at !== at) continue;
          expect(town.do(ANNA, { k: 'house', area, type, at, ware: -1 })).toBeNull();
          const key = `stelle:${hill.site.id}:${at}`;
          values.set(key, factoryValue(town.works, key)!);
          return true;
        }
        return false;
      });
      if (done) expect([...values.values()].at(-1)).toMatch(new RegExp(`^${type} `));
    }
    expect(values.size).toBeGreaterThan(10);
    // Lange Pause: Alles, wofür Material da ist, steht danach.
    const from = town.now;
    town.now += 3_600_000;
    for (const w of [town.server, town.device]) w.away(from, town.now);
    expect(town.works.hills.flatMap((h) => h.baustellen)).toEqual([]);
    for (const [key, text] of values) expect(factoryValue(town.works, key), key).toMatch(new RegExp(`^${text}#\\d+$`));
    town.expectSame();
    expect(town.revert(ANNA)).toEqual({ places: values.size, kept: 0 });
    expect(town.works.hills.flatMap((h) => [...h.site.buildings.values()])).toEqual([]);
  });

  it('entfernt einen Bauplatz samt Baustelle und Protokoll', () => {
    const town = delivery(false);
    const tile = Array.from({ length: 900 }, (_, k) => areaAt((k % 30) - 15, Math.floor(k / 30) - 15)).find((a) => a.buildable && a.existing === null)!;
    expect(town.do(ANNA, foundMove(tile, cityPlace().base))).toBeNull();
    const { site, area: { side } } = town.works.hills[2]!;
    const at = Array.from({ length: side * side }, (_, k) => k).find((k) => {
      const place = town.works.hills[2]!.foresee(BUILDING['stack-yard'], k);
      return typeof place !== 'string' && place.at === k;
    })!;
    town.do(ANNA, { k: 'house', area: 2, type: BUILDING['stack-yard'], at, ware: -1 });
    town.do(ANNA, yard(40));
    const after = stadt.cityWithoutPlot(town.text, site.id, 7)!;
    const { works } = town.open(after).factory!;
    expect(works.hills.map((h) => h.baustellen.length)).toEqual([1, 0]);
    expect(works.fuhrwerk!.auftraege).toHaveLength(1);
    expect([`stelle:${site.id}:5`, `stelle:${site.id}1:5`].map(stadt.ofPlot(site.id))).toEqual([true, false]);
  });
});

describe('Mit Schalter: neue öffentliche Stadt', () => {
  it('fremde Baustellen lassen sich weder abbrechen noch vorziehen, die Leitung darf', () => {
    const town = delivery(true);
    town.give(ANNA, WARE.wood, 4);
    town.do(ANNA, yard(40));
    town.run(20);
    const { id, type, at } = hang(town).baustellen[0]!;
    const foreign: FactoryMove[] = [
      demolish(40, 40), demolish(41, 41), { k: 'rush', area: 0, id },
      { k: 'demolish', area: 0, cells: [cell(20, 20), at] },
      { k: 'undo', area: 0, lanes: [], gone: [], back: [], cancel: [[type, at, -1, -1]] },
    ];
    for (const move of foreign) expect(town.do(BEN, move), JSON.stringify(move)).toBe(NOT_YOURS);
    expect(open(town)).toEqual([at]);
    expect(town.do(ANNA, { k: 'rush', area: 0, id })).toBeNull();
    expect(town.revert(ANNA)).toEqual({ places: 1, kept: 0 });
    // Annas Holz kommt zu ihrem Anteil zurück, nicht in einen Topf für alle.
    expect([open(town), wood(town, ANNA), wood(town, BEN)]).toEqual([[], 4, 0]);
    town.expectSame();
    // Wer sie beliefern sollte, weiß danach niemand mehr.
    expect(town.revert(LEAD)).toEqual({ places: 0, kept: 1 });
    expect(open(town)).toEqual([]);
  });

  it('auch nach dem Fertigwerden gehört das Haus, wem die Baustelle gehörte', () => {
    const town = delivery(true);
    town.give(ANNA, WARE.wood, 10);
    town.do(ANNA, yard(40));
    town.run(60);
    expect(town.kinds).toEqual(['stack-yard']);
    expect(town.do(BEN, demolish(40, 40))).toBe(NOT_YOURS);
    expect(town.do(BEN, { k: 'undo', area: 0, lanes: [], gone: [], back: [], cancel: [[BUILDING['stack-yard'], cell(40, 40), -1, -1]] })).toBe(NOT_YOURS);
    expect(town.do(ANNA, demolish(40, 40))).toBeNull();
    expect(wood(town, ANNA)).toBe(10);
    town.expectSame();
  });

  it('die Träger holen nur aus dem Anteil und den Lagern der Person, die gesetzt hat', () => {
    const town = delivery(true, 10);
    // Bens Lager steht mit Holz direkt daneben.
    expect(town.do(BEN, yard(30))).toBeNull();
    town.run(3);
    const [store] = [...town.site.buildings.values()];
    for (const w of [town.server as unknown as { site: Town['device'] }, { site: town.device }]) w.site.factory!.works.hills[0]!.site.buildings.get(store!.id)!.input[WARE.wood] = 50;
    town.do(ANNA, yard(40));
    town.run(3);
    town.do(ANNA, yard(46));
    town.give(BEN, WARE.wood, 40);
    town.run(60);
    expect([open(town), store!.input[WARE.wood], wood(town, BEN)]).toEqual([[cell(46, 40)], 50, 40]);
    // Beide holen am selben Baulager, jede Person ihren Teil.
    town.give(ANNA, WARE.wood, 10);
    town.do(BEN, yard(52));
    town.run(60);
    expect([open(town), wood(town, ANNA)]).toEqual([[], 0]);
    expect(store!.input[WARE.wood]! + wood(town, BEN)).toBe(80);
    town.expectSame();
  });

  it('hält eine lange Pause gleich nach, je Person mit dem eigenen Anteil', () => {
    const town = delivery(true);
    town.do(ANNA, yard(40));
    town.do(BEN, yard(46));
    town.give(BEN, WARE.wood, 15);
    const from = town.now;
    town.now += 3_600_000;
    for (const w of [town.server, town.device]) w.away(from, town.now);
    expect([open(town), wood(town, BEN), town.works.builders.house(town.site.id, [...town.site.buildings.keys()][0]!)]).toEqual([[cell(40, 40)], 5, BEN]);
    town.run(5);
    town.expectSame();
  });

  it('begrenzt die offenen Baustellen je Person', () => {
    const town = delivery(true);
    for (let k = 0; k < MAX_SITES_EACH; k++) expect(town.do(ANNA, yard(20 + (k % 6) * 6, 30 + Math.floor(k / 6) * 6))).toBeNull();
    expect(town.do(ANNA, yard(70, 60))).toBe(SITES_FULL);
    expect(town.do(ANNA, { k: 'undo', area: 0, lanes: [], gone: [], back: [], plan: [[BUILDING['stack-yard'], cell(70, 60), -1, -1]] })).toBe(SITES_FULL);
    expect(town.do(ANNA, house('woodlot', 70, 60))).toBeNull();
    expect(town.do(BEN, yard(80, 60))).toBeNull();
  });

  it('Besucher sehen keine Kennung, und wer geht, hinterlässt keine', () => {
    const town = delivery(true);
    town.give(ANNA, WARE.wood, 4);
    town.do(ANNA, yard(40));
    town.do(BEN, yard(46));
    town.run(5);
    const saved = town.text;
    expect(saved[`${FACTORY}baustellen`]).toContain(ANNA);
    const shown = shownEntries(saved);
    expect(JSON.stringify(shown)).not.toMatch(new RegExp(`${ANNA}|${BEN}`));
    expect(cityView(read(shown)).works!.hills[0]!.baustellen).toEqual([]);
    for (const w of [town.server, town.device]) w.left(ANNA);
    expect(JSON.stringify(town.text)).not.toContain(ANNA);
    // Bens Baustelle bleibt.
    expect(open(town)).toEqual([cell(46, 40)]);
    town.run(30);
    town.expectSame();
  });
});

describe('Mit Schalter: alle rechnen gleich', () => {
  const dice = (seed: number) => {
    let s = seed;
    return (n: number): number => (s = (s * 48_271) % 2_147_483_647) % n;
  };
  /** Holz einer Person: Anteil, Beutel, eigene Lager, Baustellen, unterwegs und verbaut. */
  function woodOf(town: Town, who: string): number {
    const { works } = town;
    let n = town.device.work.purseOf(who).count('wood');
    for (const { site, baustellen } of works.hills) {
      n += works.shares.of(site, who)[WARE.wood]!;
      for (const b of site.buildings.values()) if (works.builders.house(site.id, b.id) === who) n += (priceOf(b.type.id).find(([ware]) => ware === WARE.wood)?.[1] ?? 0) + (b.type.kind === 'store' ? b.input[WARE.wood]! : 0);
      for (const b of baustellen) {
        if (b.owner !== who) continue;
        n += gebracht(works.fuhrwerk!, b).find(({ ware }) => ware === WARE.wood)?.da ?? 0;
        for (const { fuhre } of works.fuhrwerk!.arbeiter) {
          const o = fuhre?.phase === 'bringen' ? works.fuhrwerk!.auftraege.find((a) => a.id === fuhre.auftrag) : undefined;
          if (o?.art === 'tragen' && o.bestellung === b.bestellung && 'ware' in o.last && o.last.ware === WARE.wood) n += fuhre!.menge / UNITS_PER_WARE;
        }
      }
    }
    return n;
  }

  it.each([[false, 1], [true, 2], [true, 3]])('Server, Gerät und wer mitten drin neu lädt (öffentlich: %s, Folge %i)', (own, seed) => {
    const roll = dice(seed);
    const town = delivery(own, 20);
    for (const who of [ANNA, BEN]) town.give(who, WARE.wood, 100);
    const undos: Record<string, FactoryMove[]> = { [ANNA]: [], [BEN]: [] };
    town.device.onFactory = ({ who, result }) => { if (result.ok && result.undo && who in undos) undos[who]!.push(result.undo); };
    let most = 0;
    for (let n = 0; n < 90; n++) {
      const who = roll(2) ? ANNA : BEN;
      const at = cell(40 + roll(34), 46 + roll(26));
      const sites = hang(town).baustellen;
      const kind = roll(8);
      if (kind < 4) town.act(who, { k: 'factory', move: house((['sawmill', 'stack-yard', 'store'] as const)[roll(3)]!, at % 128, Math.floor(at / 128)) });
      else if (kind < 5) town.act(who, { k: 'factory', move: { k: 'demolish', area: 0, cells: [sites.length > 0 ? sites[roll(sites.length)]!.at : at] } });
      else if (kind < 6) town.act(who, { k: 'factory', move: { k: 'demolish', area: 0, cells: [at] } });
      else if (kind < 7 && undos[who]!.length > 0) town.act(who, { k: 'factory', move: undos[who]!.pop()! });
      else if (sites.length > 0) town.act(who, { k: 'factory', move: { k: 'rush', area: 0, id: sites[roll(sites.length)]!.id } });
      town.run(roll(8));
      most = Math.max(most, hang(town).baustellen.length);
      if (own) expect([woodOf(town, ANNA), woodOf(town, BEN)]).toEqual([120, 120]);
      if (n % 15 === 14) town.expectSame();
    }
    expect([most > 1, town.kinds.length > 3]).toEqual([true, true]);
    // Wer jetzt erst dazukommt, rechnet dasselbe weiter.
    const late = town.open(town.text);
    for (let k = 1; k <= 400; k++) late.tick(town.now + k * 50);
    town.run(20);
    expect(saveWorksite({ ...late.snapshot(town.point, false), revision: 0 })).toEqual(town.text);
    for (const who of [ANNA, BEN]) town.revert(who);
    town.expectSame();
    // In der Klasse kommt dabei auch zurück, was eine Person der anderen abgebrochen hatte.
    if (own) expect(open(town)).toEqual([]);
  });
});
