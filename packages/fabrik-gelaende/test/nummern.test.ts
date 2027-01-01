/* Geräte bekommen je Verbindung Ersatznummern (`Numbers` in `packages/werkort/src/live/numbers.ts`): Ablage, Gleichschritt, Nachrichten. */
import { BUILDING, WARE } from '@brett-und-blatt/fabrik';
import { CELL_M, heightAt } from '@brett-und-blatt/gelaende';
import { EMPTY_GEAR, Journal, cityPrint, fingerprint, saveWorksite, type JournalRow, type SavedWorksite, type Worksite } from '@brett-und-blatt/werkort';
import { CityRoom, LiveReplica, type CitySaved, type CityStore, type Entry, type FromRoom, type Line, type LivePoint } from '@brett-und-blatt/werkort/live';
import { DEPOSITS } from '@brett-und-blatt/world-mutschelbach';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { citySite } from '../src/cityDevice';
import type { CitySite } from '../src/shared/city';
import type { SiteCommand } from '../src/shared/site';
import * as stadt from '../src/stadt';
import { cell, demolish, house, read } from './town';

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

/** Je Person die Handgriffe eines Nachmittags; was nicht geht, lehnen alle ab. */
function* deeds(works: () => CitySite): Generator<[who: 0 | 1, c: SiteCommand]> {
  const move = (m: Extract<SiteCommand, { k: 'factory' }>['move']): SiteCommand => ({ k: 'factory', move: m });
  const start = { i: Math.round(DEPOSITS.start.x / CELL_M), j: Math.round(DEPOSITS.start.z / CELL_M) };
  for (const ware of [WARE.wood!, WARE.limestone!]) yield [0, move({ k: 'stow', area: 0, id: 0, ware, n: 60 })];
  yield [0, move({ k: 'unload', area: 1 })];
  yield [1, move({ k: 'unload', area: 0 })];
  yield [0, move(house('stack-yard', 40, 40))];
  yield [1, move(house('stack-yard', 46, 40))];
  yield [0, move({ k: 'house', area: 1, type: BUILDING['stack-yard']!, at: 20 * 56 + 20, ware: -1 })];
  yield [1, move({ k: 'belt', area: 0, from: cell(30, 50), way: '00000' })];
  yield [0, move({ k: 'belt', area: 0, from: cell(30, 54), way: '0000' })];
  yield [1, move(demolish(40, 40))];
  yield [0, { k: 'order', shape: { kind: 'flat', a: { i: start.i - 6, j: start.j - 6 }, b: { i: start.i - 4, j: start.j - 4 }, step: -1 } }];
  for (let n = 0; n < 6; n++) {
    const feet = [Math.round(DEPOSITS.start.x * 100) + (n % 2) * 400, Math.round(DEPOSITS.start.z * 100)] as const;
    yield [n % 2 as 0 | 1, { k: 'dig', aim: [feet[0] + 100, feet[1] + 200], feet }];
  }
  for (let k = 0; k < 40; k++) yield [1, { k: 'put', station: 'bench', i: start.i - 10 + (k % 20), j: start.j + Math.floor(k / 20), turn: 0 }];
  yield [0, { k: 'drop', ware: WARE.wood!, wares: 1, x: 100, z: 100 }];
  const { factory } = works();
  const mine = factory!.works.stores().map(({ ref }) => ref);
  const [from, to] = [mine.find((r) => r.area === 0), mine.find((r) => r.area === 1)];
  if (!from || !to) return;
  const points = [from, to].map((ref) => {
    const c = factory!.works.centre(ref);
    return { x: Math.round(c.x * 100), z: Math.round(c.z * 100), y: Math.round(heightAt(factory!.works.field, c.x, c.z) * 100), build: 'earth' as const, rack: true };
  });
  yield [0, move({ k: 'railPlan', from: [from.area, from.id], to: [to.area, to.id], track: { format: 1, kind: 'rail', points } })];
  yield [0, move(house('stonemason', 20, 20))];
  yield [1, move(house('stonemason', 26, 20))];
}

const all = { from: 0, to: Number.MAX_SAFE_INTEGER };

beforeEach(() => void vi.useFakeTimers({ toFake: ['Date'], now: START }));
afterEach(() => void vi.useRealTimers());

/** Spielt den Nachmittag am Server allein; die Geräte hören nur zu. */
function serverOnly(own: boolean): City {
  const city = new City(own);
  const lines = [ANNA, BEN].map((who, n) => {
    const line: Line = { send: () => {}, close: () => {} };
    city.room.hello(line, who, { dev: `${n}`.repeat(16), version: 'a' }, city.now);
    return line;
  });
  const counts = [0, 0];
  const world = (city.room as unknown as { world: { site: CitySite } }).world;
  for (const [who, c] of deeds(() => world.site)) {
    city.room.act(lines[who]!, ++counts[who]!, copy(c), city.now);
    city.run(0.4);
    if (c.k === 'factory' && c.move.k === 'demolish') city.run(60);
  }
  city.room.current(city.now);
  city.run(70);
  city.room.ban(BEN, city.now + 60_000, city.now);
  city.room.revert({ ...all, who: BEN }, false, city.now);
  city.run(2);
  return city;
}

/** Prüfzahlen ohne Ersatznummern gerechnet. Wer das gemeinsame Rechnen absichtlich ändert, trägt neue ein. */
const PLAIN = {
  class: ['80b1f74e-7af3f1b8', 'f8ab96a8-8ab7106d', 'd6433a52-583f22b6', '5b027374-a989026f'],
  open: ['2f902078-6917475a', 'f488aa32-6601dde', 'c5ef65a0-271821eb', '6de917c0-b32f1f4e'],
};

describe('Ersatznummern', () => {
  it.each([[false, PLAIN.class], [true, PLAIN.open]])('Stände, Reihe, Protokoll, Sperren und Zählung in der Ablage bleiben Zeichen für Zeichen (öffentlich %s)', (own, plain) => {
    const { store } = serverOnly(own);
    const keys = new Set(store.stands.flatMap((entries) => Object.keys(entries)));
    // Alles, was eine Person nennen kann, kommt vor.
    for (const key of [`person:${ANNA}`, `person:${BEN}`, 'auftraege', ...['baustellen', 'gleisplaene', ...(own ? ['erbauer', 'vorrat'] : [])].map((k) => `fabrik:albtrauf:${k}`)]) expect(keys).toContain(key);
    const texts = [store.stands, store.queued, [...store.rows.values()], [store.saved!.bans, store.saved!.queue]].map((v) => JSON.stringify(v));
    expect(texts.map((text, n) => fingerprint({ [['e', 'r', 'p', 's'][n]!]: text }))).toEqual(plain);
    for (const who of [ANNA, BEN]) for (const text of texts.slice(0, 3)) expect(text).toContain(who);
  });

  it.each([[false], [true]])('Geräte rechnen mit eigenen Nummern dasselbe wie der Server und bekommen keine Kennung (öffentlich %s)', (own) => {
    const city = new City(own);
    const phones = [new Phone(city, ANNA, 'a'.repeat(16)), new Phone(city, BEN, 'b'.repeat(16))] as const;
    const late: Phone[] = [];
    let n = 0;
    for (const [who, c] of deeds(() => phones[0].site)) {
      phones[who].replica!.act(c);
      city.run(0.4, [...phones, ...late]);
      // Mitten in der Reihe kommt jemand dazu, auch Anna mit einem zweiten Gerät.
      if (++n === 8) late.push(new Phone(city, CEM, 'c'.repeat(16)), new Phone(city, ANNA, 'd'.repeat(16)));
      if (c.k === 'factory' && c.move.k === 'demolish') city.run(60, [...phones, ...late]);
    }
    const everyone = [...phones, ...late];
    city.room.current(city.now);
    city.room.revert({ ...all, who: BEN }, false, city.now);
    city.run(1, everyone);
    city.room.forget(BEN, city.now);
    city.run(1, everyone.filter((p) => p !== phones[1]));
    for (const p of everyone) {
      expect(p.same).toBeGreaterThan(2);
      const sent = p.got.join('\n');
      for (const who of [ANNA, BEN, CEM]) expect(sent).not.toContain(who);
      for (const other of everyone) if (other !== p) expect(sent).not.toContain(other.dev);
      expect(p.you).toMatch(/^[a-f][0-9a-f]{7}$/);
      // Cem hat nichts im Beutel, und Ben gehört nicht mehr dazu.
      if (p.who === ANNA) expect(p.text()).toHaveProperty([`person:${p.you}`]);
    }
    expect(new Set(everyone.map((p) => p.you)).size).toBe(everyone.length);
    // Das Protokoll kennt weiter die Kennungen, und die Leitung sieht sie.
    expect(city.room.people(all, city.now).people.map((p) => p.who)).toEqual(expect.arrayContaining([ANNA, BEN]));
  });

  it('nach einem Abbruch gelten dieselben Nummern, nach einem Neustart des Servers lädt das Gerät neu', () => {
    const city = new City(true);
    const [anna, ben] = [new Phone(city, ANNA, 'a'.repeat(16)), new Phone(city, BEN, 'b'.repeat(16))];
    anna.replica!.act({ k: 'factory', move: house('stack-yard', 40, 40) });
    city.run(1, [anna, ben]);
    const { you, site } = anna;
    anna.leave();
    city.run(5, [ben]);
    anna.connect();
    expect([anna.again, anna.you, anna.site]).toEqual([false, you, site]);
    city.run(1, [anna, ben]);
    expect(anna.text()).toHaveProperty([`person:${you}`]);

    city.room = city.open();
    anna.connect();
    expect(anna.again).toBe(true);
    anna.leave();
    anna.load();
    anna.connect();
    expect(anna.again).toBe(false);
    expect(anna.you).not.toBe(you);
    // Eigenes bleibt eigen.
    let reason: string | null = '';
    anna.site.onFactory = ({ result, mine }) => { if (mine) reason = result.ok ? null : result.reason; };
    anna.replica!.act({ k: 'factory', move: demolish(40, 40) });
    city.run(1, [anna]);
    expect(reason).toBeNull();
  });

  it('eine Antwort ohne Gerät bekommt eigene Nummern', () => {
    const { room } = serverOnly(true);
    const [one, two] = [room.standFor(ANNA), room.standFor(ANNA)];
    expect(one.view).not.toBe(two.view);
    const hands = ({ entries }: typeof one) => Object.keys(entries).filter((key) => key.startsWith('person:'));
    expect(hands(one)).toHaveLength(2);
    expect(hands(one)).not.toEqual(hands(two));
    expect(JSON.stringify([one, two])).not.toMatch(new RegExp(`${ANNA}|${BEN}`));
  });
});
