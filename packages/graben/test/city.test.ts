/* Die gemeinsame Stadt am Server: rechnet wie die Geräte, sichert, schreibt mit, nimmt zurück und sperrt. */
import { MATERIALS, freezeGround, toCm, type HeightField, type Region, type Strata } from '@brett-und-blatt/gelaende';
import { Journal, cityPrint, createWorksite, loadWorksite, openPit, saveWorksite, type JournalRow, type SavedWorksite, type Worksite } from '@brett-und-blatt/werkort';
import { CityRoom, LiveReplica, type CitySaved, type CityStore, type Entry, type FromRoom, type Line, type LivePoint } from '@brett-und-blatt/werkort/live';
import { describe, expect, it } from 'vitest';
import { DigCity, LiveDigWork, carriedUnits, type DigCommand, type LiveClock } from '../src';

const [SOIL, CLAY, , LIMESTONE] = MATERIALS.map((m) => m.id) as [number, number, number, number];
const WORLD = { ground: 1, strata: 1 };
const strata: Strata = { version: 1, bands: (_i, _j, g) => [{ material: SOIL, bottom: g - 40 }, { material: CLAY, bottom: g - 200 }, { material: LIMESTONE, bottom: -5000 }] };
const hill = (x: number): number => 10 + x * 0.1;
const base: HeightField = { cm: (i) => toCm(hill(i * 2)), surface: () => null, revision: () => 0 };
const region: Region = { id: 'grube', layer: 'group', owner: 'wir', tx: 0, tz: 0, tw: 1, th: 1 };
const [ANNA, BEN] = ['0000000a', '0000000b'];
const place = { base, strata };
const first = (): Worksite => ({ ...createWorksite('wir'), pits: [openPit(region, freezeGround(region, hill), WORLD)] });
const read = (entries: SavedWorksite): Worksite => {
  const loaded = loadWorksite(entries, WORLD);
  if (!loaded.ok) throw new Error(loaded.reason);
  return loaded.worksite;
};
const copy = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T;

/** Ablage wie die Datenbank des Servers: Was hineingeht, ist eine Abschrift. */
class Store implements CityStore {
  saved: CitySaved | null = null;
  rows = new Map<number, JournalRow>();
  load = (): CitySaved | null => copy(this.saved);
  append(queue: CitySaved['queue'], entries: readonly Entry<unknown>[]): void {
    this.saved = copy({ ...this.saved!, queue, log: [...this.saved!.log, ...entries] });
  }
  save({ revision, put, remove, queue, drop, journal, cut }: Parameters<CityStore['save']>[0]): void {
    const old = this.saved ?? { entries: {}, log: [], bans: {}, cut: 0 };
    const entries = Object.fromEntries([...Object.entries(old.entries).filter(([key]) => !remove.includes(key)), ...put]);
    this.saved = copy({ revision, entries, queue, log: old.log.filter(({ seq }) => !drop.includes(seq)), bans: old.bans, cut: cut ?? old.cut });
    for (const row of journal) if (row.changes.length > 0) this.rows.set(row.id, copy(row)); else this.rows.delete(row.id);
  }
  bans(bans: Record<string, number>): void {
    this.saved = copy({ ...this.saved!, bans });
  }
  journal = ({ who, from, to }: { who?: string; from: number; to: number }): JournalRow[] =>
    [...this.rows.values()].filter((r) => (who === undefined || r.who === who) && r.to >= from && r.from <= to).sort((a, b) => a.id - b.id);
}

class Town {
  now = 1_800_000_000_000;
  readonly store = new Store();
  room = this.open();
  open(): CityRoom<DigCommand> {
    const next = Math.max(0, ...this.store.rows.keys()) + 1;
    return CityRoom.open<DigCommand>(this.store, { version: 'a', first, build: (entries, at) => new DigCity(read(entries), place, at, new Journal(next)), random: () => crypto.randomUUID() }, this.now);
  }
  run(seconds: number, phones: Phone[] = []): void {
    for (let k = 0; k < seconds * 5; k++) {
      this.now += 200;
      this.room.beat(this.now);
      for (const p of phones) p.replica?.catchUp();
    }
  }
}

/** Jedes Gerät hat andere Nummern für die Personen; verglichen wird, was sie haben. */
const text = (worksite: Worksite): string => {
  const hands = worksite.hands.map(({ bag, gear }) => JSON.stringify({ bag, gear })).sort();
  return JSON.stringify([hands, saveWorksite({ ...worksite, hands: [], revision: 0, tick: 0 })]);
};

class Phone {
  you = '';
  work!: LiveDigWork;
  replica: LiveReplica<DigCommand> | null = null;
  got: FromRoom[] = [];
  closed = false;
  /** Eigener Stand an der letzten Sicherungsstelle. */
  private mark: { point: LivePoint; worksite: Worksite } | null = null;
  readonly line: Line = { send: (text) => this.receive(JSON.parse(text) as FromRoom), close: () => { this.closed = true; } };
  constructor(readonly town: Town, readonly who: string, private readonly dev = `geraet-${who}`, version = 'a') {
    this.entries = town.room.standFor(who, dev).entries;
    town.room.hello(this.line, who, { dev, version }, town.now);
  }
  private entries: SavedWorksite;
  private receive(m: FromRoom): void {
    this.got.push(m);
    if (m.t === 'welcome') {
      this.you = m.you;
      const clock: LiveClock = { ms: m.base.ms };
      this.work = new LiveDigWork(read(this.entries), place, clock, m.you, (c) => this.replica!.act(c));
      this.replica = new LiveReplica<DigCommand>(
        { tick: (ms) => this.work.liveTick(ms), act: (who, c) => { if (c) this.work.apply(who, c); }, away: () => {}, left: (who) => this.work.forget(who), reload: () => {} },
        this.dev, m.base, { send: (n, c) => this.town.room.act(this.line, n, copy(c), this.town.now), save: (point) => { this.mark = { point, worksite: this.work.snapshot() }; } });
      expect(this.replica.welcome(m.welcome as never)).toBe(true);
      this.replica.catchUp();
    } else if (m.t === 'beat') expect(this.replica!.receive(m.beat as never)).toBe(true);
    else if (m.t === 'stored') {
      this.replica!.catchUp();
      expect(this.mark!.point.seq).toBe(m.seq);
      expect(cityPrint(saveWorksite({ ...this.mark!.worksite, revision: m.revision }))).toBe(m.print);
    }
  }
  dig(x: number, z: number): void {
    this.replica!.act({ k: 'dig', aim: [x * 100, z * 100], feet: [x * 100 - 200, z * 100] });
  }
  text(): string {
    return text(this.work.snapshot());
  }
  columns(): readonly unknown[] {
    return this.work.pitStates()[0]!.columns;
  }
}
const stored = (town: Town): string => text(read(town.store.saved!.entries));
const all = { from: 0, to: Number.MAX_SAFE_INTEGER };

describe('Gemeinsame Stadt am Server', () => {
  it('rechnet wie die Geräte und sichert selbst, auch wenn die Letzten gehen', () => {
    const town = new Town();
    const phones = [new Phone(town, ANNA), new Phone(town, BEN)];
    for (let k = 0; k < 12; k++) {
      phones[0]!.dig(40, 40);
      phones[1]!.dig(20, 20);
      town.run(0.4, phones);
    }
    town.run(3, phones);
    expect(carriedUnits(phones[0]!.work.bag)).toBeGreaterThan(0);
    expect(phones[1]!.text()).toBe(phones[0]!.text());
    for (const p of phones) town.room.gone(p.line, town.now);
    town.run(0.2);
    expect(stored(town)).toBe(phones[0]!.text());
    expect(town.store.saved!.log).toEqual([]);
    const late = new Phone(town, ANNA);
    expect(late.text()).toBe(phones[0]!.text());
  });

  it('macht nach einem Absturz ohne Verlust weiter', () => {
    const town = new Town();
    const anna = new Phone(town, ANNA);
    for (let k = 0; k < 8; k++) {
      anna.dig(40, 40);
      town.run(0.4, [anna]);
    }
    expect(town.store.saved!.log.length).toBeGreaterThan(0);
    const before = anna.text();
    town.now += 60_000;
    town.room = town.open();
    const again = new Phone(town, ANNA);
    town.run(1, [again]);
    expect(again.text()).toBe(before);
    // Das Protokoll kennt die nachgerechneten Stiche genau einmal.
    const { people } = town.room.people(all, town.now);
    expect(people.map((p) => p.who)).toEqual([ANNA]);
    expect(people[0]!.places).toBe(again.columns().length);
  });

  it('nimmt zurück, was eine Person gegraben hat, erst zur Probe, auch wenn niemand da ist', () => {
    const town = new Town();
    const phones = [new Phone(town, ANNA), new Phone(town, BEN)];
    for (let k = 0; k < 6; k++) {
      phones[0]!.dig(40, 40);
      phones[1]!.dig(20, 20);
      town.run(0.4, phones);
    }
    const both = phones[0]!.columns().length;
    const probe = town.room.revert({ ...all, who: ANNA }, true, town.now);
    expect(probe).toMatchObject({ kept: 0 });
    expect(probe.places).toBeGreaterThan(0);
    town.run(1, phones);
    expect(phones[0]!.columns()).toHaveLength(both);
    for (const p of phones) town.room.gone(p.line, town.now);
    town.run(0.2);
    town.now += 3_600_000;
    town.room = town.open();
    expect(town.room.revert({ ...all, who: ANNA }, false, town.now)).toEqual(probe);
    const ben = new Phone(town, BEN);
    town.run(1, [ben]);
    expect(ben.columns()).toHaveLength(both - probe.places);
    expect(ben.columns().length).toBeGreaterThan(0);
    town.room.gone(ben.line, town.now);
    town.run(0.2);
    expect(stored(town)).toBe(ben.text());
    expect(town.room.revert({ ...all, who: ANNA }, true, town.now).places).toBe(0);
  });

  it('lässt Gesperrte zusehen, aber nicht bauen, und behält sie im Takt', () => {
    const town = new Town();
    const phones = [new Phone(town, ANNA), new Phone(town, BEN)];
    town.room.ban(ANNA, town.now + 10_000, town.now);
    expect(phones[0]!.got.at(-1)).toEqual({ t: 'banned', until: town.now + 10_000 });
    phones[0]!.dig(40, 40);
    town.run(1, phones);
    expect(phones[1]!.columns()).toEqual([]);
    expect(phones[0]!.replica!.waiting).toBe(0);
    town.run(10, phones);
    phones[0]!.dig(40, 40);
    town.run(1, phones);
    expect(phones[1]!.columns().length).toBeGreaterThan(0);
    expect(phones[1]!.text()).toBe(phones[0]!.text());
  });

  it('nimmt eine Rücknahme nur von der Leitung und Unlesbares gar nicht', () => {
    const town = new Town();
    const phones = [new Phone(town, ANNA), new Phone(town, BEN)];
    phones[1]!.dig(40, 40);
    town.run(1, phones);
    const before = phones[1]!.columns();
    const index = (before[0] as readonly unknown[])[0] as number;
    for (const c of [{ k: 'restore', region: 'grube', columns: [[index, null]] }, { k: 'factory', move: {} }, 7, null, 'x']) phones[0]!.replica!.act(c as never);
    town.run(1, phones);
    expect(phones[1]!.columns()).toEqual(before);
    expect(phones[0]!.closed).toBe(false);
    expect(phones[0]!.replica!.waiting).toBe(0);
  });

  it('lässt niemanden mit dem Gerät einer anderen Person hinein, auch nicht nach einem Neustart', () => {
    const town = new Town();
    const anna = new Phone(town, ANNA);
    anna.dig(40, 40);
    town.run(1, [anna]);
    const thief = new Phone(town, BEN, `geraet-${ANNA}`);
    expect(thief.got).toEqual([{ t: 'denied' }]);
    expect([thief.closed, anna.closed]).toEqual([true, false]);
    town.room = town.open();
    expect(new Phone(town, BEN, `geraet-${ANNA}`).closed).toBe(true);
    expect(new Phone(town, ANNA).closed).toBe(false);
  });

  it('vergisst Beutel und Sperre, wenn jemand geht, und weist andere Fassungen ab', () => {
    const town = new Town();
    const phones = [new Phone(town, ANNA), new Phone(town, BEN)];
    phones[0]!.dig(40, 40);
    town.run(1, phones);
    town.room.ban(ANNA, town.now + 60_000, town.now);
    const hands = () => phones[1]!.work.snapshot().hands.length;
    expect(hands()).toBe(1);
    town.room.forget(ANNA, town.now);
    town.run(1, [phones[1]!]);
    expect(phones[0]!.got.at(-1)).toEqual({ t: 'denied' });
    expect(phones[0]!.closed).toBe(true);
    expect(hands()).toBe(0);
    expect(Object.keys(town.store.saved!.entries).some((key) => key.includes(ANNA))).toBe(false);
    expect(town.store.saved!.bans).toEqual({});
    const old = new Phone(town, ANNA, 'alt', 'b');
    expect(old.got).toEqual([{ t: 'version' }]);
    expect(old.closed).toBe(true);
  });

  it('hält beliebige lesbare Handgriffe aus: Einer, der den Server abbrechen lässt, legte die Stadt lahm', () => {
    const town = new Town();
    const anna = new Phone(town, ANNA);
    let seed = 7;
    const rnd = (n: number) => (seed = (seed * 48271) % 2147483647) % n;
    const num = () => [0, 1, -1, rnd(64), rnd(12_800), -rnd(1e9), Number.MAX_SAFE_INTEGER, 1e15][rnd(8)]!;
    const pair = () => [num(), num()];
    const kinds = ['workbench', 'oven', 'chest', 'furnace', 'stack', 'toString', ''];
    for (let k = 0; k < 3000; k++) {
      const c = [
        { k: 'dig', aim: rnd(4) ? pair() : null, feet: pair(), ...(rnd(2) ? { tree: pair() } : {}), ...(rnd(3) ? {} : { wild: [num(), num(), 1] }) },
        { k: 'dump', what: rnd(2) ? rnd(9) : ['soil', 'sapling', 'beech'][rnd(3)], aim: pair(), feet: pair() },
        { k: 'put', station: kinds[rnd(kinds.length)], i: num(), j: num(), turn: rnd(5) },
        { k: 'craft', id: ['hoe', 'axe', 'bag', 'constructor'][rnd(4)], feet: pair() },
        { k: ['clear', 'stoke', 'unload'][rnd(3)], i: num(), j: num() },
        { k: ['bring', 'finish'][rnd(2)], job: 'x' },
        { k: 'wood', wares: num() },
      ][rnd(7)];
      anna.replica!.act(c as never);
      if (k % 50 === 0) town.run(0.2, [anna]);
    }
    town.run(2, [anna]);
    expect(anna.replica!.waiting).toBe(0);
    town.room.gone(anna.line, town.now);
    town.run(0.2);
    expect(stored(town)).toBe(anna.text());
  });
});
