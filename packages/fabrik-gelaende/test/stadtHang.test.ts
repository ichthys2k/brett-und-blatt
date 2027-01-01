/*
 * Der Hang gehört in einer gemeinsamen Stadt allein der Fabrik. Früher hielt das Graben dort einen zweiten Boden, und beim Sichern
 * überschrieb die Fabrik, was Arbeiter oder Hände dort gegraben hatten: Nach dem Neuladen war es weg.
 */
import { WARE } from '@brett-und-blatt/fabrik';
import { EMPTY_GEAR, Journal, cityPrint, saveWorksite, type JournalRow, type SavedWorksite, type Worksite } from '@brett-und-blatt/werkort';
import { CityRoom, LiveReplica, type CitySaved, type CityStore, type Entry, type FromRoom, type Line, type LivePoint } from '@brett-und-blatt/werkort/live';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { citySite } from '../src/cityDevice';
import type { CitySite } from '../src/shared/city';
import type { SiteCommand } from '../src/shared/site';
import * as stadt from '../src/stadt';
import { read } from './town';

/** Bens Kennung sieht aus wie eine Zahl: Als Schlüssel eines Objekts stünde sie vor allen anderen. */
const [ANNA, BEN, CEM] = ['f3c9a1b2', '12345678', '0a0b0c0d'] as const;
const START = 1_800_000_000_000;
const copy = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T;

class Store implements CityStore {
  saved: CitySaved | null = null;
  readonly rows = new Map<number, JournalRow>();
  /** Alles, was je in die Reihe geschrieben wurde. */
  readonly queued: Entry<unknown>[] = [];
  /** Jeder gesicherte Stand. */
  readonly stands: SavedWorksite[] = [];
  load = (): CitySaved | null => copy(this.saved);
  append(queue: CitySaved['queue'], entries: readonly Entry<unknown>[]): void {
    this.queued.push(...copy(entries));
    this.saved = copy({ ...this.saved!, queue, log: [...this.saved!.log, ...entries] });
  }
  save({ revision, put, remove, queue, drop, journal, cut }: Parameters<CityStore['save']>[0]): void {
    const old = this.saved ?? { entries: {}, log: [], bans: {}, cut: 0 };
    const entries = Object.fromEntries([...Object.entries(old.entries).filter(([key]) => !remove.includes(key)), ...put]);
    this.saved = copy({ revision, entries, queue, log: old.log.filter(({ seq }) => !drop.includes(seq)), bans: old.bans, cut: cut ?? old.cut });
    this.stands.push(this.saved!.entries);
    for (const row of journal) if (row.changes.length > 0) this.rows.set(row.id, copy(row)); else this.rows.delete(row.id);
  }
  bans(bans: Record<string, number>): void {
    this.saved = copy({ ...this.saved!, bans });
  }
  journal = ({ who, from, to }: { who?: string; from: number; to: number }): JournalRow[] =>
    [...this.rows.values()].filter((r) => (who === undefined || r.who === who) && r.to >= from && r.from <= to).sort((a, b) => a.id - b.id);
}

class City {
  now = START;
  readonly store = new Store();
  private count = 0;
  room: CityRoom<unknown>;
  constructor(readonly own: boolean) {
    this.room = this.open();
  }
  /** Der Anfang: Anna und Ben haben Holz und Kalkstein im Beutel. */
  private first = (): Worksite => ({
    ...stadt.firstCity('stadt', true),
    hands: [BEN, ANNA].map((member) => ({ member, bag: { materials: [], wares: [[WARE.wood, 90], [WARE.limestone, 90]].sort(([a], [b]) => a! - b!) as never }, gear: EMPTY_GEAR })),
  });
  open(): CityRoom<unknown> {
    const next = Math.max(0, ...this.store.rows.keys()) + 1;
    return CityRoom.open<unknown>(this.store, {
      version: 'a', first: this.first,
      build: (entries, base) => stadt.buildCity(entries, base, new Journal(next), this.own, true, true),
      random: () => ((++this.count * 0x9e3779b1) >>> 0).toString(16).padStart(8, '0').repeat(4),
    }, this.now);
  }
  run(seconds: number, phones: readonly Phone[] = []): void {
    for (let k = 0; k < seconds * 5; k++) {
      this.now += 200;
      this.room.beat(this.now);
      for (const p of phones) p.replica?.catchUp();
    }
  }
}

/** Ein Gerät, das wie `GroupLive` lädt, mitrechnet und seinen Stand mit dem Fingerabdruck vergleicht. */
class Phone {
  site!: CitySite;
  replica: LiveReplica<SiteCommand> | null = null;
  you = '';
  /** Wortlaut von allem, was der Server geschickt hat. */
  got: string[] = [];
  /** So oft stimmte der eigene Stand mit dem des Servers überein. */
  same = 0;
  again = false;
  private view: string | undefined;
  private entries: SavedWorksite = {};
  private mark: { point: LivePoint; worksite: Worksite } | null = null;
  private line!: Line;
  constructor(readonly city: City, readonly who: string, readonly dev: string) {
    this.load();
    this.connect();
  }
  load(): void {
    const stand = this.city.room.standFor(this.who, this.dev);
    this.got.push(JSON.stringify(stand));
    ({ entries: this.entries, view: this.view } = copy(stand));
    this.replica = null;
  }
  connect(): void {
    this.again = false;
    this.line = { send: (text) => this.receive(text), close: () => {} };
    this.city.room.hello(this.line, this.who, { dev: this.dev, version: 'a' }, this.city.now);
  }
  leave(): void {
    this.city.room.gone(this.line, this.city.now);
  }
  private receive(text: string): void {
    this.got.push(text);
    const m = JSON.parse(text) as FromRoom<SiteCommand>;
    if (m.t === 'welcome') {
      if (m.view !== this.view) {
        this.again = true;
        return;
      }
      this.you = m.you;
      if (!this.replica) {
        this.site = citySite(read(this.entries), m.you, m.base, (c) => this.replica!.act(c), this.city.own);
        this.replica = new LiveReplica<SiteCommand>(this.site, this.dev, m.base, {
          send: (n, c) => this.city.room.act(this.line, n, copy(c), this.city.now),
          save: (point) => { this.mark = { point, worksite: this.site.snapshot(point, false) }; },
        });
      }
      expect(this.replica.welcome(m.welcome)).toBe(true);
      this.replica.catchUp();
    } else if (m.t === 'beat') expect(this.replica!.receive(m.beat)).toBe(true);
    else if (m.t === 'stored') {
      this.replica!.catchUp();
      expect(this.mark!.point.seq).toBe(m.seq);
      expect(cityPrint(saveWorksite({ ...this.mark!.worksite, revision: m.revision }))).toBe(m.print);
      this.same++;
    }
  }
  text(): SavedWorksite {
    return saveWorksite({ ...this.site.snapshot(this.replica!.point, false), revision: 0 });
  }
}


/** Punkte am Hang, an denen beide Aufträge arbeiten. */
const HANG_POINTS = [[375, 521], [377, 523], [377, 524], [382, 522]] as const;
const heights = (phone: CitySite['work']): number[] => HANG_POINTS.map(([i, j]) => phone.cm(i, j));

describe.each([['Klassenstadt', false], ['öffentliche Stadt', true]])('Fabrikhang in der %s', (_, own) => {
  beforeEach(() => void vi.useFakeTimers({ toFake: ['Date'], now: START }));
  afterEach(() => void vi.useRealTimers());

  const server = (city: City) => (city.room as unknown as { world: { site: CitySite } }).world.site.work;
  const stored = (city: City) => read(city.store.saved!.entries).pits.filter(({ region }) => region.id === 'fabrik-hang');

  it('behält, was Aufträge abtragen und aufschütten', () => {
    const city = new City(own);
    const anna = new Phone(city, ANNA, '1'.repeat(16));
    city.run(1, [anna]);
    const before = heights(server(city));
    anna.site.work.givePlan({ kind: 'dig', a: { i: 374, j: 520 }, b: { i: 376, j: 522 }, step: -2 });
    city.run(1.5, [anna]);
    anna.site.work.givePlan({ kind: 'dump', a: { i: 380, j: 520 }, b: { i: 384, j: 524 }, step: 3 });
    city.run(80, [anna]);
    const live = heights(server(city));
    expect(live).not.toEqual(before);
    city.room.current(city.now);
    city.run(1, [anna]);
    const ben = new Phone(city, BEN, '2'.repeat(16));
    city.run(1, [anna, ben]);
    expect(heights(ben.site.work)).toEqual(live);
    expect(heights(anna.site.work)).toEqual(live);
    // Ein Hang, ein Stand.
    expect(stored(city)).toHaveLength(1);
    expect(anna.same).toBeGreaterThan(0);
  });

  it('lässt dort, wie beim Spiel allein, nicht von Hand graben', () => {
    const city = new City(own);
    // Cem hat einen leeren Beutel: Mit vollem käme die Hacke gar nicht bis zum Boden.
    const cem = new Phone(city, CEM, '4'.repeat(16));
    city.run(1, [cem]);
    const before = heights(server(city));
    for (const [i, j] of HANG_POINTS) {
      for (let k = 0; k < 3; k++) {
        cem.replica!.act({ k: 'dig', aim: [i * 200, j * 200], feet: [i * 200, j * 200 + 200] });
        city.run(0.4, [cem]);
      }
    }
    expect(heights(server(city))).toEqual(before);
    expect(cem.site.work.step(0, { dig: false, dump: null, aim: null, feet: { x: 0, z: 0 } })).toContainEqual({ kind: 'refused', reason: 'plot' });
  });
});
