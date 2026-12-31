/* Boden und Fabrik einer gemeinsamen Stadt: Server und Geräte rechnen gleich, das Protokoll nimmt zurück, öffentlich gilt nur Eigenes. */
import { BUILDING, WARE } from '@brett-und-blatt/fabrik';
import { CELL_M } from '@brett-und-blatt/gelaende';
import { EMPTY_GEAR, Journal, loadWorksite, looksChanged, planRevert, saveWorksite, shownEntries, type JournalRow, type SavedWorksite } from '@brett-und-blatt/werkort';
import { LEAD } from '@brett-und-blatt/werkort/live';
import { DIG_VERSIONS, cityPlace } from '@brett-und-blatt/world-mutschelbach/stadt-boden';
import { DEPOSITS } from '@brett-und-blatt/world-mutschelbach';
import type * as Declared from '@brett-und-blatt/fabrik-gelaende/stadt';
import { describe, expect, it } from 'vitest';
import { areaAt } from '../src/area';
import { MANNSCHAFT, lagerOrt, starteAnlieferung } from '../src/baustellen';
import { citySite, cityView } from '../src/cityDevice';
import { FactoryCity } from '../src/cityWorld';
import { stelleEin } from '../src/fuhren';
import { HANG } from '../src/hill';
import { foundMove } from '../src/plots';
import { progressOf, type Place } from '../src/projects';
import { stocked } from '../src/shared/cost';
import { lineMove } from '../src/shared/tools';
import type { StoreRef, Works } from '../src/works';
import { NOT_YOURS, type CitySite } from '../src/shared/city';
import type { FactoryMove } from '../src/shared/moves';
import type { SiteCommand } from '../src/shared/site';
import * as stadt from '../src/stadt';

const [ANNA, BEN] = ['0000000a', '0000000b'] as const;
const EMPTY = saveWorksite(stadt.firstCity('stadt'));
const cell = (x: number, y: number): number => y * HANG.side + x;
const read = (entries: SavedWorksite) => {
  const loaded = loadWorksite(entries, DIG_VERSIONS);
  if (!loaded.ok) throw new Error(loaded.reason);
  return loaded.worksite;
};
const house = (type: keyof typeof BUILDING, x: number, y: number): FactoryMove => ({ k: 'house', area: 0, type: BUILDING[type]!, at: cell(x, y), ware: -1 });
const demolish = (x: number, y: number): FactoryMove => ({ k: 'demolish', area: 0, cells: [cell(x, y)] });

/** Server und ein Gerät, die dieselbe Reihe rechnen; Anna und Ben haben Material im Beutel. */
class Town {
  now = 0;
  rows = new Map<number, JournalRow>();
  readonly journal = new Journal();
  readonly server: FactoryCity;
  readonly device: CitySite;
  reason: string | null = null;
  constructor(readonly own: boolean, n = 90) {
    const worksite = read(EMPTY);
    this.now = worksite.plants[0]!.computedUntil!;
    const bag = { materials: [], wares: [[WARE.wood, n], [WARE.limestone, n]].sort(([a], [b]) => a! - b!) as unknown as readonly (readonly [number, number])[] };
    const entries = saveWorksite({ ...worksite, hands: [ANNA, BEN].map((member) => ({ member, bag, gear: EMPTY_GEAR })) });
    this.server = stadt.buildCity(entries, this.point, this.journal, own) as unknown as FactoryCity;
    this.device = this.open(entries);
    this.device.onFactory = ({ result }) => { this.reason = result.ok ? null : result.reason; };
  }
  get point() { return { seq: 0, tick: 0, ms: this.now }; }
  open(entries: SavedWorksite): CitySite {
    return citySite(read(entries), ANNA, this.point, () => {}, this.own);
  }
  run(seconds: number): void {
    for (let k = 0; k < seconds * 20; k++) {
      this.now += 50;
      for (const w of [this.server, this.device]) w.tick(this.now);
    }
  }
  /** Der Grund einer Absage, sonst `null`. */
  do(who: string, move: FactoryMove): string | null {
    this.act(who, { k: 'factory', move });
    return this.reason;
  }
  act(who: string, c: SiteCommand): void {
    if (who !== LEAD) expect(this.server.accepts(who, c)).toBe(true);
    for (const w of [this.server, this.device]) w.act(who, JSON.parse(JSON.stringify(c)) as SiteCommand);
    this.run(0.1);
  }
  revert(who: string): { places: number; kept: number } {
    for (const row of this.journal.take(this.now)) this.rows.set(row.id, row);
    const plan = planRevert([...this.rows.values()].sort((a, b) => a.id - b.id), (key) => this.server.valueOf(key), { who, from: 0, to: this.now });
    const { commands, stuck } = this.server.restore(plan.changes);
    for (const c of commands) this.act(LEAD, c);
    return { places: plan.changes.length - stuck, kept: plan.kept + stuck };
  }
  get site() { return this.device.factory!.works.hills[0]!.site; }
  get kinds(): string[] { return [...this.site.buildings.values()].map((b) => b.type.key).sort(); }
  get lanes(): number { return this.site.lanes.filter((v) => v !== 0).length; }
  get text(): SavedWorksite { return saveWorksite({ ...this.device.snapshot(this.point, false), revision: 0 }); }
  expectSame(): void {
    expect(saveWorksite({ ...this.server.snapshot(this.point), revision: 0 })).toEqual(this.text);
  }
}

describe('Gemeinsame Stadt mit Fabrik', () => {
  it('lässt Abgelegtes in der Klasse für alle liegen; öffentlich ist es weg, und nirgends steht eine Kennung dabei', () => {
    for (const own of [false, true]) {
      const town = new Town(own, 8);
      const wood = (who: string): number => town.device.work.purseOf(who).count('wood');
      const drop = { k: 'drop', ware: WARE.wood, wares: 5, x: 100, z: 100 } as const;
      const pick = { k: 'pick', ware: WARE.wood, x: 100, z: 100, feet: [1000, 1000] } as const;
      town.act(ANNA, drop);
      expect(wood(ANNA)).toBe(3);
      expect(town.text.haufen === undefined).toBe(own);
      expect(town.text.haufen ?? '').not.toContain(ANNA);
      town.act(BEN, drop);
      expect(wood(BEN)).toBe(3);
      town.act(ANNA, pick);
      town.act(BEN, pick);
      expect(wood(ANNA) + wood(BEN)).toBe(own ? 6 : 16);
      town.act(ANNA, drop);
      expect(town.revert(ANNA)).toEqual({ places: 0, kept: 0 });
      expect(wood(ANNA) + wood(BEN)).toBe(own ? 3 : 11);
      town.expectSame();
    }
  });

  const SPOT: Place = { x: 66, y: 48, turn: 2 };
  const start: FactoryMove = { k: 'project', area: 0, kind: 'church', place: SPOT };
  const have = (town: Town): number[] => progressOf(town.device.factory!.works.hills[0]!.project!, town.site.delivered).needs.map((n) => n.have);
  /** Legt allen denselben Vorrat hin, öffentlich je Person. */
  const give = (town: Town, who: string, ware: number, n: number): void => {
    for (const works of [(town.server as unknown as { works: Works }).works, town.device.factory!.works]) {
      const { site } = works.hills[0]!;
      if (town.own) works.shares.during(site, who, () => { site.stock[ware]! += n; });
      site.stock[ware]! += n;
    }
  };

  it('baut zu mehreren am selben Großprojekt, und alle rechnen dasselbe', () => {
    const town = new Town(false);
    expect(town.do(ANNA, { k: 'bring', area: 0 })).toMatch(/kein Großprojekt/);
    expect(town.do(ANNA, start)).toBeNull();
    expect(town.do(BEN, start)).toMatch(/schon ein Großprojekt/);
    give(town, ANNA, WARE.ashlar, 25);
    expect(town.do(BEN, { k: 'bring', area: 0 })).toBeNull();
    expect(town.do(ANNA, { k: 'bring', area: 0 })).toMatch(/nichts, was die Baustelle braucht/);
    expect(have(town)[0]).toBe(25);
    // Ben baut mitten auf die Baustelle: Sie wartet, bis ein Gerät eine neue Stelle schickt, und behält alles.
    expect(town.do(BEN, house('stack-yard', SPOT.x, SPOT.y))).toBeNull();
    const project = () => town.device.factory!.works.hills[0]!.project;
    expect(project()!.place).toBeNull();
    expect(town.do(ANNA, start)).toMatch(/kein Platz mehr/);
    expect(town.do(BEN, demolish(SPOT.x, SPOT.y))).toBeNull();
    expect(town.do(ANNA, start)).toBeNull();
    expect(project()!.place).toEqual(SPOT);
    expect(have(town)[0]).toBe(25);
    town.expectSame();
    expect(town.open(town.text).factory!.works.hills[0]!.project).toEqual(project());
    // In der Klasse steht nirgends, wer die Baustelle eröffnet hat.
    expect(Object.entries(town.text).filter(([key, text]) => !key.startsWith('person:') && String(text).includes(ANNA))).toEqual([]);
  });

  it('holt ein abgebautes Großprojekt mit allem zurück, was verbaut war', () => {
    const town = new Town(false);
    town.do(ANNA, start);
    give(town, ANNA, WARE.ashlar, 25);
    town.do(ANNA, { k: 'bring', area: 0 });
    town.do(BEN, { k: 'unproject', area: 0 });
    expect(town.device.factory!.works.hills[0]!.project).toBeNull();
    expect(town.revert(BEN)).toEqual({ places: 1, kept: 0 });
    expect(town.device.factory!.works.hills[0]!.project!.place).toEqual(SPOT);
    expect(have(town)[0]).toBe(25);
    expect(town.revert(ANNA)).toEqual({ places: 1, kept: 0 });
    expect(town.device.factory!.works.hills[0]!.project).toBeNull();
    town.expectSame();
    // Von einem Gerät aus lässt sich keine halbfertige Baustelle beginnen.
    expect(town.do(ANNA, { ...start, since: { [WARE.ashlar]: -60 } })).toBe('Das geht hier nicht.');
  });

  it('öffentlich bringt jede Person nur Eigenes, und abbauen darf nur, wer eröffnet hat', () => {
    const town = new Town(true);
    town.do(ANNA, start);
    give(town, ANNA, WARE.ashlar, 10);
    expect(town.do(BEN, { k: 'bring', area: 0 })).toMatch(/nichts, was die Baustelle braucht/);
    give(town, BEN, WARE.ashlar, 5);
    expect(town.do(BEN, { k: 'bring', area: 0 })).toBeNull();
    expect(have(town)[0]).toBe(5);
    expect(town.do(ANNA, { k: 'bring', area: 0 })).toBeNull();
    expect(have(town)[0]).toBe(15);
    expect(town.do(BEN, { k: 'unproject', area: 0 })).toBe(NOT_YOURS);
    expect(JSON.stringify(shownEntries(town.text))).not.toMatch(new RegExp(`${ANNA}|${BEN}`));
    expect(town.do(ANNA, { k: 'unproject', area: 0 })).toBeNull();
    town.expectSame();
  });

  it('Lasttiere: jede Person darf aufwerten, öffentlich nur mit Eigenem, und die Leitung nimmt es zurück und holt es wieder', () => {
    for (const own of [false, true]) {
      const town = new Town(own);
      // In Städten schaltet noch nichts die Anlieferung ein (P6); die Regeln für den Zug gelten schon.
      for (const works of [(town.server as unknown as { works: Works }).works, town.device.factory!.works]) {
        starteAnlieferung(works);
        for (const stufe of MANNSCHAFT) stelleEin(works.fuhrwerk!, stufe, lagerOrt(works.hills[0]!.area));
      }
      const tiers = () => town.device.factory!.works.fuhrwerk!.arbeiter.map((a) => a.stufe);
      const { id } = town.device.factory!.works.fuhrwerk!.arbeiter[2]!;
      const boards = () => (own ? town.device.factory!.works.shares.of(town.site, ANNA) : town.site.stock)[WARE.board];
      const up: FactoryMove = { k: 'upgrade', area: 0, id, stufe: 4 };
      give(town, ANNA, WARE.board, 20);
      give(town, ANNA, WARE['wooden-gear'], 4);
      if (own) expect(town.do(BEN, up)).toMatch(/fehlen/);
      const who = own ? ANNA : BEN;
      expect(town.do(who, up)).toBeNull();
      expect([tiers(), boards()]).toEqual([[1, 1, 4, 3], 0]);
      town.expectSame();
      expect(town.revert(who).kept).toBe(0);
      // Kein Material zurück.
      expect([tiers(), boards()]).toEqual([[1, 1, 3, 3], 0]);
      town.expectSame();
      expect(town.revert(LEAD).kept).toBe(0);
      expect(tiers()).toEqual([1, 1, 4, 3]);
      town.expectSame();
    }
  });

  it('zeigt Besuchern, was gebaut ist, aber nicht, wem etwas gehört', () => {
    const town = new Town(true);
    const before = shownEntries(town.text);
    expect(town.do(ANNA, house('stack-yard', 40, 40))).toBeNull();
    const saved = town.text;
    expect(JSON.stringify(saved)).toContain(ANNA);
    const shown = shownEntries(saved);
    expect(JSON.stringify(shown)).not.toMatch(new RegExp(`${ANNA}|${BEN}`));
    expect(looksChanged(before, shown)).toBe(true);
    const { work, works } = cityView(read(shown));
    expect([...works!.hills[0]!.site.buildings.values()].map((b) => b.type.key)).toEqual(['stack-yard']);
    expect(work.pitStates()).toEqual(town.open(saved).work.pitStates());
    town.run(5);
    expect(looksChanged(shown, shownEntries(town.text))).toBe(false);
  });

  it('hält, was die Typen für den Server versprechen', () => {
    const { firstCity, buildCity, placeName, CITY_RULES }: typeof Declared = stadt;
    expect(CITY_RULES).toMatch(/^\d+\.\d+\.\d+$/);
    expect(firstCity('x').plants).toHaveLength(1);
    expect(placeName('0,0')).toBe('Mutschelbach');
    expect(typeof buildCity).toBe('function');
    const far = stadt.cityAreas([{ plot: '0,0', places: 2 }, { plot: '1,0', places: 1 }, { plot: '40,40', places: 9 }]);
    expect(far).toEqual([{ place: placeName('40,40'), places: 9 }, { place: 'Mutschelbach', places: 3 }]);
  });

  it('Klasse: alle dürfen alles ändern, und der Stand merkt sich niemanden', () => {
    const town = new Town(false);
    expect(town.do(ANNA, house('stack-yard', 40, 40))).toBeNull();
    expect(town.do(BEN, { k: 'belt', area: 0, from: cell(30, 50), way: '00000' })).toBeNull();
    expect(town.do(ANNA, { k: 'unload', area: 0 })).toBeNull();
    // Ben zahlt aus dem gemeinsamen Baulager.
    const before = town.device.work.purseOf(BEN).count('wood');
    expect(town.do(BEN, house('stack-yard', 46, 40))).toBeNull();
    expect(town.device.work.purseOf(BEN).count('wood')).toBe(before);
    expect(town.do(BEN, demolish(40, 40))).toBeNull();
    town.run(3);
    town.expectSame();
    const plant = JSON.stringify(read(town.text).plants);
    for (const who of [ANNA, BEN]) expect(plant).not.toContain(who);
  });

  it('die Leitung nimmt Häuser, Bahnen und Einstellungen einer Person zurück und dann auch das wieder', () => {
    const town = new Town(false);
    town.do(ANNA, house('stack-yard', 40, 40));
    town.do(ANNA, { k: 'belt', area: 0, from: cell(30, 50), way: '000000' });
    const id = [...town.site.buildings.keys()][0]!;
    // Ben räumt Annas Bahn ab, stellt ihr Lager um und baut selbst.
    expect(town.do(BEN, { k: 'demolish', area: 0, cells: [30, 31, 32, 33].map((x) => cell(x, 50)) })).toBeNull();
    expect(town.do(BEN, { k: 'set', area: 0, id, ware: WARE.wood })).toBeNull();
    expect(town.do(BEN, house('stack-yard', 46, 40))).toBeNull();
    expect([town.lanes, town.kinds.length, town.site.buildings.get(id)!.filter]).toEqual([3, 2, WARE.wood]);
    const purse = town.device.work.purseOf(BEN).count('wood');
    expect(town.revert(BEN)).toEqual({ places: 6, kept: 0 });
    expect([town.lanes, town.kinds.length, town.site.buildings.get(id)!.filter]).toEqual([7, 1, -1]);
    // Kein Material zurück, sonst lohnte sich das Zurücknehmen.
    expect([town.device.work.purseOf(BEN).count('wood'), town.site.stock[WARE.wood]]).toEqual([purse, 0]);
    town.expectSame();
    expect(town.revert(LEAD)).toEqual({ places: 6, kept: 0 });
    expect([town.lanes, town.kinds.length, town.site.buildings.get(id)!.filter]).toEqual([3, 2, WARE.wood]);
    town.expectSame();
  });

  it('holt nichts zurück, wo inzwischen etwas anderes steht', () => {
    const town = new Town(false);
    town.do(ANNA, house('stack-yard', 40, 40));
    town.do(ANNA, house('stack-yard', 46, 40));
    town.do(BEN, demolish(40, 40));
    town.do(BEN, demolish(46, 40));
    expect(town.do(ANNA, house('stonemason', 40, 40))).toBeNull();
    expect(town.revert(BEN)).toEqual({ places: 1, kept: 1 });
    expect(town.kinds).toEqual(['stack-yard', 'stonemason']);
    town.expectSame();
  });

  it('öffentlich ändert jede Person nur Eigenes und nimmt nur eigenes Material', () => {
    const town = new Town(true);
    expect(town.do(ANNA, house('stack-yard', 40, 40))).toBeNull();
    expect(town.do(ANNA, { k: 'belt', area: 0, from: cell(30, 50), way: '00000' })).toBeNull();
    const id = [...town.site.buildings.keys()][0]!;
    const foreign: FactoryMove[] = [
      demolish(40, 40), demolish(31, 50), { k: 'set', area: 0, id, ware: WARE.wood }, { k: 'turn', area: 0, cell: cell(31, 50), was: town.site.lanes[cell(31, 50) * 2]! },
      { k: 'undo', area: 0, lanes: [], gone: [id], back: [] }, { k: 'undo', area: 0, lanes: [[town.site.lanes[cell(31, 50) * 2]!, 0, cell(31, 50) * 2]], gone: [], back: [] },
    ];
    for (const move of foreign) expect(town.do(BEN, move), JSON.stringify(move)).toBe(NOT_YOURS);
    expect(town.do(ANNA, { k: 'unload', area: 0 })).toBeNull();
    expect(town.site.stock.every((n) => n === 0)).toBe(true);
    // Bens Beutel ist leer; Annas Vorrat hilft ihm nicht, ihr schon.
    expect(town.do(BEN, { k: 'unload', area: 0 })).toBeNull();
    for (let k = 0; k < 9; k++) expect(town.do(BEN, house('stack-yard', 20 + k * 4, 20))).toBeNull();
    expect(town.do(BEN, house('stack-yard', 20, 26))).toMatch(/Holz/);
    expect(town.do(ANNA, house('stack-yard', 20, 26))).toBeNull();
    // Anbauen darf man überall, auch an fremde Bahnen.
    expect(town.do(BEN, { k: 'belt', area: 0, from: cell(36, 50), way: '00' })).toBeNull();
    // Abgerissenes kommt der Person zugute, die abreißt.
    expect(town.do(BEN, demolish(20, 20))).toBeNull();
    expect(town.do(BEN, house('stack-yard', 20, 20))).toBeNull();
    town.expectSame();
    // Wer später kommt, kennt dieselben Rechte.
    const late = town.open(town.text);
    expect(late.factory!.works.shares.text()).toBe(town.device.factory!.works.shares.text());
    let reason = '';
    late.onFactory = ({ result }) => { reason = result.ok ? '' : result.reason; };
    late.act(BEN, { k: 'factory', move: demolish(40, 40) });
    expect(reason).toBe(NOT_YOURS);
  });

  it('öffentlich räumt die Leitung auf, und wer geht, hinterlässt keine Kennung', () => {
    const town = new Town(true);
    town.do(ANNA, house('stack-yard', 40, 40));
    town.do(BEN, house('stack-yard', 46, 40));
    town.do(ANNA, { k: 'unload', area: 0 });
    // Gezeigt wird der eigene Vorrat, nicht der von anderen.
    const { site } = town.device.factory!.works.hills[0]!;
    const purse = town.device.purse();
    expect(stocked(site, purse).length).toBeGreaterThan(0);
    expect(stocked(site, { ...purse, stock: () => town.device.factory!.works.shares.of(site, BEN) })).toEqual([]);
    expect(town.revert(BEN)).toEqual({ places: 1, kept: 0 });
    expect(town.kinds).toEqual(['stack-yard']);
    for (const w of [town.server, town.device]) w.left(ANNA);
    expect(JSON.stringify(town.text)).not.toContain(ANNA);
    expect(town.kinds).toEqual(['stack-yard']);
    town.expectSame();
  });

  it('eigene Bahn: die Leitung nimmt Gleis und Zug zurück und holt beides wieder, öffentlich nur ab dem eigenen Lager', () => {
    for (const own of [false, true]) {
      const town = new Town(own);
      expect(town.do(ANNA, house('stack-yard', 40, 40))).toBeNull();
      expect(town.do(ANNA, { k: 'house', area: 1, type: BUILDING['stack-yard']!, at: 20 * town.device.factory!.works.hills[1]!.area.side + 20, ware: -1 })).toBeNull();
      const [from, to] = town.device.factory!.works.hills.slice(0, 2).map(({ site }, area) => [area, [...site.buildings.keys()][0]!] as const);
      const rail = (x: number): FactoryMove => ({
        k: 'rail', from: from!, to: to!, ware: WARE.limestone!, travel: [400, 300],
        track: { format: 1, kind: 'rail', points: [{ x, z: 90_000, y: 1000 }, { x, z: 96_000, y: 1000 }] },
      });
      expect(town.do(BEN, rail(72_900))).toBe(own ? NOT_YOURS : null);
      expect(town.do(ANNA, rail(73_900))).toBeNull();
      const rails = () => town.device.factory!.works.rails;
      const lines = () => town.device.factory!.works.lines().length;
      const all = own ? 1 : 2;
      expect([rails().length, lines()]).toEqual([all, all]);
      town.expectSame();
      if (!own) {
        // Zwei Gleise zwischen denselben Lagern: Nur Bens geht weg.
        expect(town.revert(BEN)).toEqual({ places: 1, kept: 0 });
        expect(rails().map((r) => r.track.points[0]!.x)).toEqual([73_900]);
      }
      const { line, track } = rails()[0]!;
      const away: FactoryMove = { k: 'unline', area: line.area, id: line.id };
      expect(town.do(BEN, away)).toBe(own ? NOT_YOURS : null);
      if (own) expect(town.do(ANNA, away)).toBeNull();
      expect([rails().length, lines()]).toEqual([0, 0]);
      if (!own) {
        // „kept“: sein eigenes Gleis, das die Leitung schon entfernt hat.
        expect(town.revert(BEN)).toEqual({ places: 1, kept: 1 });
        expect(rails().map((r) => r.track)).toContainEqual(track);
        expect(lines()).toBe(rails().length);
      }
      town.expectSame();
    }
  });

  it('Werkbank: öffentlich räumt sie nur weg, wer sie gebaut hat, und die Leitung kann es zurücknehmen', () => {
    for (const own of [false, true]) {
      const town = new Town(own, 5); // Mit vollem Beutel ließe sich nichts wegräumen.
      const { x, z } = DEPOSITS.start;
      let spot: { i: number; j: number } | null = null;
      for (let k = 0; k < 200 && !spot; k++) {
        const at = { i: Math.round(x / CELL_M) - 10 + (k % 20), j: Math.round(z / CELL_M) + Math.floor(k / 20) };
        town.act(ANNA, { k: 'put', station: 'bench', ...at, turn: 0 });
        if (town.device.work.stations.length > 0) spot = at;
      }
      const count = () => town.device.work.stations.length;
      expect(count()).toBe(1);
      town.act(BEN, { k: 'clear', ...spot! });
      expect(count()).toBe(own ? 1 : 0);
      if (!own) {
        expect(town.revert(BEN)).toEqual({ places: 1, kept: 0 });
        expect(count()).toBe(1);
      }
      town.expectSame();
      expect(town.revert(ANNA)).toEqual({ places: 1, kept: 0 });
      expect(count()).toBe(0);
      town.expectSame();
      if (own) expect(JSON.stringify(read(town.text).plants)).not.toContain(ANNA);
    }
  });

  it('Linien gehen zurück, auch zusammen mit ihrem Lager', () => {
    for (const own of [false, true]) {
      const town = new Town(own);
      town.do(ANNA, house('stack-yard', 40, 40));
      town.do(BEN, { ...house('stack-yard', 0, 0), area: 1, at: 20 * 56 + 20 } as FactoryMove);
      const { works } = town.device.factory!;
      const [a, b] = works.stores().map(({ ref }) => ref) as [StoreRef, StoreRef];
      const lineOf = (from: StoreRef, to: StoreRef) => lineMove(works, { from, to, ware: WARE.limestone!, vehicle: 'donkey', count: 1, partial: true });
      const move = lineOf(a, b) as FactoryMove;
      if (own) expect(town.do(BEN, move)).toBe(NOT_YOURS);
      expect(town.do(ANNA, move)).toBeNull();
      const [line] = works.lines();
      const unline: FactoryMove = { k: 'unline', area: line!.area, id: line!.id };
      if (own) expect(town.do(BEN, unline)).toBe(NOT_YOURS);
      expect(town.do(own ? ANNA : BEN, unline)).toBeNull();
      if (own) expect(town.do(ANNA, lineOf(a, b) as FactoryMove)).toBeNull();
      // Bens Lager geht, also hat die Linie, die er entfernt hat, kein Ziel mehr.
      else expect(town.revert(BEN)).toEqual({ places: 1, kept: 1 });
      town.expectSame();
      expect(works.lines().length).toBe(own ? 1 : 0);
      town.revert(ANNA);
      expect(works.lines()).toEqual([]);
      town.expectSame();
    }
  });

  it('die Leitung entfernt einen Bauplatz: alles darauf ist fort, der Rest bleibt gleich und läuft gleich weiter', () => {
    const tiles = Array.from({ length: 900 }, (_, k) => areaAt((k % 30) - 15, Math.floor(k / 30) - 15)).filter((a) => a.buildable && a.existing === null);
    for (const own of [false, true]) {
      const town = new Town(own, 200);
      // Einer mit eigenem Gebiet am Werkort, einer ohne.
      const [first, second] = [tiles.find((a) => !a.keepGround)!, tiles.find((a) => a.keepGround) ?? tiles.filter((a) => !a.keepGround)[1]!];
      const third = tiles.find((a) => a !== first && a !== second)!;
      const gone = `fabrik-${first.region.tx}-${first.region.tz}`;
      for (const a of [first, second, third]) expect(town.do(ANNA, foundMove(a, cityPlace().base))).toBeNull();
      const { works } = town.device.factory!;
      const yard = (area: number): StoreRef => {
        const { site, side } = { site: works.hills[area]!.site, side: works.hills[area]!.area.side };
        for (let at = side * 6 + 6; at < side * side; at += 7) if (town.do(ANNA, { k: 'house', area, type: BUILDING['stack-yard']!, at, ware: -1 }) === null) return { area, id: [...site.buildings.keys()].at(-1)! };
        throw new Error(`kein Platz auf ${area}`);
      };
      const [hang, a, b, c] = [yard(0), yard(2), yard(3), yard(4)];
      // Fahrzeiten von Hand: Die Wege zwischen fernen Plätzen sind hier gleichgültig.
      const line = (from: StoreRef, to: StoreRef) => works.saveLine({ from, to, ware: WARE.limestone!, vehicle: 'donkey', count: 1, partial: true }, undefined, { there: 9000, back: 9000 });
      expect([line(hang, a), line(a, b), line(hang, c), line(c, b)]).toEqual([null, null, null, null]);
      works.hills[0]!.site.buildings.get(hang.id)!.input[WARE.limestone!] = 20;
      town.run(5);
      works.rails = [[hang, a], [c, b]].map(([from, to], n) => ({ track: { format: 1, kind: 'rail', points: [{ x: n * 100, z: 0, y: 0 }, { x: n * 100, z: 6000, y: 0 }] }, from: from!, to: to!, line: { area: from!.area, id: 1 } }));
      const before = town.text;
      const plots = stadt.cityPlots(before);
      expect(plots.map((p) => p.houses)).toEqual([1, 1, 1]);
      const after = stadt.cityWithoutPlot(before, plots[0]!.id, 7)!;
      expect(stadt.cityPlots(after)).toEqual(plots.slice(1));
      expect(JSON.stringify(after)).not.toContain(`platz:${plots[0]!.id}`);
      expect(read(after).pits.map((p) => p.region.id)).toEqual(read(before).pits.map((p) => p.region.id).filter((id) => id !== gone));
      const next = town.open(after).factory!.works;
      expect(next.lines().map(({ draft: { from, to } }) => [from.area, to.area])).toEqual([[0, 3], [3, 2]]);
      expect(next.rails.map((r) => [r.from.area, r.to.area, r.line.area])).toEqual([[3, 2, 3]]);
      expect(next.builders.house(plots[1]!.id, b.id)).toBe(own ? ANNA : null);
      // Boden, Beutel und alles Übrige: Zeichen für Zeichen wie vorher.
      const rest = (entries: SavedWorksite) => ({ ...read(entries), revision: 0, plants: [], pits: read(entries).pits.filter((p) => p.region.id !== gone) });
      expect(rest(after)).toEqual(rest(before));
      // Weiterrechnen auf zwei frisch geladenen Ständen, und an derselben Stelle ist wieder Platz.
      const again = [town.open(after), stadt.buildCity(after, town.point, new Journal(), own) as unknown as FactoryCity];
      const move = foundMove(first, cityPlace().base);
      for (const w of again) {
        for (let k = 1; k <= 600; k++) w.tick(town.now + k * 50);
        w.act(BEN, { k: 'factory', move });
      }
      const texts = again.map((w) => saveWorksite({ ...w.snapshot({ seq: 0, tick: 0, ms: town.now + 30_000 }, false), revision: 0 }));
      expect(texts[0]).toEqual(texts[1]);
      expect(stadt.cityPlots(texts[0]!)).toHaveLength(3);
      expect(stadt.cityWithoutPlot(before, 101, 7)).toBeNull();
    }
    expect(['haus:5:1', 'bahn:5:2', 'linie:5:1:6:1:2:x', 'linie:6:1:5:1:2:x', 'haus:55:5', 'linie:6:5:7:5:5:x', 'boden:5:5'].map(stadt.ofPlot(5))).toEqual([true, true, true, true, false, false, false]);
  });

  it('Mitglieder können sich nicht als Leitung ausgeben, und erfundene Plätze fallen durch', () => {
    const town = new Town(false);
    for (const c of [{ k: 'restoreStation', station: 'bench', i: 1, j: 1, turn: 0, stands: true }, { k: 'factory' }, { k: 'factory', move: { k: 'found', tx: 1, tz: 1 } }, null, 7]) expect(town.server.accepts(ANNA, c)).toBe(false);
  });
});
