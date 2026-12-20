import { describe, expect, it } from 'vitest';
import {
  FESTIVALS,
  FEST_COUNTS_KEPT,
  FEST_GUILDS,
  FEST_IDS,
  FEST_PERCENT,
  HARVEST_NEEDS,
  activeFests,
  awardFestItem,
  bringHarvest,
  buildingRate,
  bumpFestCounter,
  buy,
  canBringHarvest,
  createBrezelbach,
  easterSunday,
  erntedankSunday,
  festBits,
  festCount,
  festCounter,
  festDay,
  festFactor,
  festLength,
  festStatus,
  festTotal,
  festWindow,
  festYear,
  festGame,
  findHuntEgg,
  hasFestItem,
  huntSpots,
  mergeBrezelbach,
  owned,
  rise,
  sanitizeBrezelbach,
  todaysEggSpots,
  yearOverview,
  type BrezelbachState,
} from '../src';

/** Brezeln, die der Abschnitt Nr. `rank` braucht, damit ein Aufstieg Siegel bringt (jeder Abschnitt hundertmal so viel). */
const needFor = (rank: number): number => 1e9 * 100 ** (rank - 1);

const at = (y: number, m: number, d: number, h = 12): number => new Date(y, m - 1, d, h).getTime();
const ymd = (d: Date): string => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

const base = (): BrezelbachState => {
  const s = createBrezelbach();
  s.devices.a = { earned: 1e15, spent: 0, clicks: 1, bought: {}, lastTick: 0, days: {} };
  return s;
};

describe('Kalender der Feste (#929)', () => {
  it('Ostersonntag nach der gaußschen Formel', () => {
    const known: Record<number, string> = { 2024: '2024-03-31', 2025: '2025-04-20', 2026: '2026-04-05', 2027: '2027-03-28', 2028: '2028-04-16', 2029: '2029-04-01', 2030: '2030-04-21', 2038: '2038-04-25' };
    for (const [year, date] of Object.entries(known)) expect(ymd(easterSunday(Number(year))), year).toBe(date);
  });

  it('Erntedank ist der erste Sonntag im Oktober', () => {
    expect(ymd(erntedankSunday(2026))).toBe('2026-10-04');
    expect(ymd(erntedankSunday(2027))).toBe('2027-10-03');
    for (let y = 2026; y < 2040; y++) expect(erntedankSunday(y).getDay()).toBe(0);
  });

  it('Zeiträume: Palmsonntag bis Ostermontag, 25. April bis 15. Mai, zwei Wochen um Erntedank', () => {
    const o = festWindow('ostern', 2027);
    expect([ymd(o.start), ymd(o.end)]).toEqual(['2027-03-21', '2027-03-29']);
    expect(festLength('ostern', 2027)).toBe(9);
    const m = festWindow('mai', 2027);
    expect([ymd(m.start), ymd(m.end)]).toEqual(['2027-04-25', '2027-05-15']);
    const e = festWindow('erntedank', 2027);
    expect([ymd(e.start), ymd(e.end)]).toEqual(['2027-09-26', '2027-10-10']);
  });

  it('welche Feste laufen, am Rand und dazwischen', () => {
    expect(activeFests(new Date(at(2027, 3, 21)))).toEqual(['ostern']);
    expect(activeFests(new Date(at(2027, 3, 29, 23)))).toEqual(['ostern']);
    expect(activeFests(new Date(at(2027, 3, 30)))).toEqual([]);
    expect(activeFests(new Date(at(2027, 3, 20)))).toEqual([]);
    expect(activeFests(new Date(at(2027, 5, 1)))).toEqual(['mai']);
    expect(activeFests(new Date(at(2027, 10, 1)))).toEqual(['erntedank']);
    expect(activeFests(new Date(at(2027, 7, 1)))).toEqual([]);
    expect(festYear('ostern', new Date(at(2027, 3, 25)))).toBe(2027);
    expect(festYear('ostern', new Date(at(2027, 6, 25)))).toBeNull();
    expect(festDay('ostern', new Date(at(2027, 3, 21)))).toBe(1);
    expect(festDay('ostern', new Date(at(2027, 3, 29)))).toBe(9);
    expect(festDay('mai', new Date(at(2027, 6, 1)))).toBeNull();
  });

  it('nächstes Fest und Übersicht: laufende zuerst, dann nach Beginn; nach dem Fest das nächste Jahr', () => {
    const run = festStatus('ostern', new Date(at(2027, 3, 23)));
    expect(run.state).toBe('running');
    expect(run.daysUntil).toBe(0);
    const after = festStatus('ostern', new Date(at(2027, 4, 5)));
    expect(after.state).toBe('upcoming');
    expect(after.year).toBe(2028);
    expect(after.daysUntil).toBeGreaterThan(300);
    const o = yearOverview(new Date(at(2027, 5, 1)));
    expect(o.map((x) => x.id)).toEqual(['mai', 'sommer', 'erntedank', 'herbst', 'martin', 'fasching', 'brezelsonntag', 'ostern']);
    expect(o[0]!.state).toBe('running');
    expect(yearOverview(new Date(at(2027, 1, 10))).map((x) => x.id)).toEqual(['fasching', 'brezelsonntag', 'ostern', 'mai', 'sommer', 'erntedank', 'herbst', 'martin']);
  });
});

describe('Sammlung der Feste (#929)', () => {
  it('Daten: je Fest Funde mit Namen und Hinweis, eindeutige Kennungen, höchstens 30 Bit', () => {
    for (const id of FEST_IDS) {
      const f = FESTIVALS[id];
      expect(f.items.length).toBeGreaterThan(0);
      expect(f.items.length).toBeLessThanOrEqual(30);
      expect(new Set(f.items.map((i) => i.id)).size).toBe(f.items.length);
      for (const i of f.items) expect(i.name && i.hint && i.emoji).toBeTruthy();
    }
    expect(FESTIVALS.ostern.items).toHaveLength(14);
    expect(FESTIVALS.mai.items).toHaveLength(12);
    expect(FESTIVALS.erntedank.items).toHaveLength(11);
  });

  it('jeder Fund gibt dauerhaft 1 % Ertrag; doppelte und ungültige ändern nichts', () => {
    let s = buy(base(), 'a', 'oven', 1);
    const before = buildingRate(s, 'oven', 1);
    expect(festFactor(s)).toBe(1);
    s = awardFestItem(s, 'a', 'ostern', 0);
    s = awardFestItem(s, 'a', 'mai', 3);
    expect(festTotal(s)).toBe(2);
    expect(festCount(s, 'ostern')).toBe(1);
    expect(festFactor(s)).toBeCloseTo(1 + (2 * FEST_PERCENT) / 100, 8);
    expect(buildingRate(s, 'oven', 1) / before).toBeCloseTo(1.02, 6);
    expect(awardFestItem(s, 'a', 'ostern', 0)).toBe(s);
    expect(awardFestItem(s, 'a', 'ostern', 99)).toBe(s);
    expect(awardFestItem(s, 'a', 'ostern', -1)).toBe(s);
  });

  it('Abgleich: Bits vereinigt, Zähler je Gerät größer und über Geräte summiert; Bereinigung; bleibt beim Aufstieg', () => {
    const start = base();
    const two: BrezelbachState = { ...start, devices: { ...start.devices, b: { ...start.devices.a! } } };
    const a = bumpFestCounter(awardFestItem(two, 'a', 'ostern', 1), 'a', 'mai:2027:baker', 2);
    const b = bumpFestCounter(awardFestItem(two, 'b', 'ostern', 4), 'b', 'mai:2027:baker', 5);
    const ab = mergeBrezelbach(a, b);
    expect(JSON.stringify(mergeBrezelbach(b, a))).toBe(JSON.stringify(ab));
    expect(festBits(ab, 'ostern')).toBe((1 << 1) | (1 << 4));
    expect(festCounter(ab, 'mai:2027:baker')).toBe(7);
    const clean = sanitizeBrezelbach(JSON.parse(JSON.stringify(ab)));
    expect(clean).toEqual(ab);
    const dirty = sanitizeBrezelbach({ version: 1, devices: { a: { fest: { ostern: 99999999, foo: 3 }, festCounts: { 'x y': 4, 'mai:2027:baker': 'x', 'mai:2027:miller': 3 } } }, credited: [] });
    expect(festBits(dirty, 'ostern')).toBe(99999999 & ((1 << 14) - 1));
    expect(festCounter(dirty, 'mai:2027:miller')).toBe(3);
    expect(festCounter(dirty, 'x y')).toBe(0);
    let s = awardFestItem(base(), 'a', 'erntedank', 2);
    s = { ...s, devices: { a: { ...s.devices.a!, earned: needFor(1) } } };
    expect(hasFestItem(rise(s, 'a', at(2027, 1, 1)), 'erntedank', 2)).toBe(true);
  });

  it('Zähler heben höchstens so viele Schlüssel auf; die ältesten Jahre fallen heraus', () => {
    let s = base();
    for (let y = 2000; y < 2000 + FEST_COUNTS_KEPT + 5; y++) s = bumpFestCounter(s, 'a', `mai:${y}:baker`);
    expect(Object.keys(s.devices.a!.festCounts!)).toHaveLength(FEST_COUNTS_KEPT);
    expect(festCounter(s, 'mai:2000:baker')).toBe(0);
    expect(festCounter(s, `mai:${2000 + FEST_COUNTS_KEPT + 4}:baker`)).toBe(1);
  });
});

describe('Ostern (#930)', () => {
  it('Zunft-Eier: eine Partie der Zunft in der Osterzeit gibt ihr Ei, außerhalb nicht', () => {
    const during = festGame(base(), 'a', 'miller', at(2027, 3, 22));
    expect(during.found).toEqual([{ fest: 'ostern', index: FEST_GUILDS.indexOf('miller') }]);
    expect(hasFestItem(during.state, 'ostern', 1)).toBe(true);
    expect(festGame(during.state, 'a', 'miller', at(2027, 3, 23)).found).toEqual([]);
    expect(festGame(base(), 'a', 'miller', at(2027, 4, 20)).found).toEqual([]);
    expect(festGame(base(), 'a', 'gibt-es-nicht', at(2027, 3, 22)).found).toEqual([]);
  });

  it('Suche: jeden Tag zwei Plätze, überall dieselben; Funde nur an den heutigen Plätzen', () => {
    expect(huntSpots(1)).toEqual([0, 1]);
    expect(huntSpots(2)).toEqual([2, 3]);
    expect(huntSpots(4)).toEqual([6, 7]);
    expect(huntSpots(5)).toEqual([0, 1]);
    // über die neun Tage kommt jeder der acht Plätze mindestens einmal dran
    const seen = new Set<number>();
    for (let d = 1; d <= 9; d++) huntSpots(d).forEach((p) => seen.add(p));
    expect(seen.size).toBe(8);
    expect(todaysEggSpots(at(2027, 3, 22))).toEqual([2, 3]);
    expect(todaysEggSpots(at(2027, 6, 22))).toEqual([]);
    const s = base();
    expect(findHuntEgg(s, 'a', 5, at(2027, 3, 22)).fresh).toBe(false);
    const found = findHuntEgg(s, 'a', 2, at(2027, 3, 22));
    expect(found.fresh).toBe(true);
    expect(hasFestItem(found.state, 'ostern', FEST_GUILDS.length + 2)).toBe(true);
    expect(findHuntEgg(found.state, 'a', 2, at(2027, 3, 22)).fresh).toBe(false);
    expect(findHuntEgg(s, 'a', 2, at(2027, 7, 22)).fresh).toBe(false);
  });
});

describe('Maibaum (#932)', () => {
  it('3 Partien einer Zunft: Schild, 9: vergoldetes Schild; nur im Fest, je Jahr gezählt', () => {
    let s = base();
    const day = at(2027, 5, 1);
    for (let i = 1; i <= 2; i++) {
      const r = festGame(s, 'a', 'baker', day);
      s = r.state;
      expect(r.found).toEqual([]);
    }
    let r = festGame(s, 'a', 'baker', day);
    s = r.state;
    expect(r.found).toEqual([{ fest: 'mai', index: 0 }]);
    for (let i = 4; i <= 8; i++) s = festGame(s, 'a', 'baker', day).state;
    r = festGame(s, 'a', 'baker', day);
    s = r.state;
    expect(r.found).toEqual([{ fest: 'mai', index: FEST_GUILDS.length }]);
    expect(festCounter(s, 'mai:2027:baker')).toBe(9);
    // andere Zunft zählt für sich, ein anderes Jahr von vorn
    expect(festCounter(s, 'mai:2027:miller')).toBe(0);
    expect(festGame(s, 'a', 'baker', at(2028, 5, 1)).found).toEqual([]);
    expect(festCounter(festGame(s, 'a', 'baker', at(2028, 5, 1)).state, 'mai:2028:baker')).toBe(1);
    // außerhalb zählt nichts
    expect(festCounter(festGame(s, 'a', 'baker', at(2027, 6, 1)).state, 'mai:2027:baker')).toBe(9);
  });
});

describe('Erntedank (#934)', () => {
  it('eine Gabe braucht das Fest, genug Gebäude und gilt einmal', () => {
    let s = base();
    const day = at(2027, 10, 1);
    expect(canBringHarvest(s, 'weizen', day)).toBe(false);
    s = buy(s, 'a', 'mill', 5);
    expect(owned(s, 'mill')).toBe(5);
    expect(canBringHarvest(s, 'weizen', day)).toBe(true);
    expect(canBringHarvest(s, 'weizen', at(2027, 7, 1))).toBe(false);
    expect(bringHarvest(s, 'a', 'weizen', at(2027, 7, 1))).toBe(s);
    s = bringHarvest(s, 'a', 'weizen', day);
    expect(hasFestItem(s, 'erntedank', 0)).toBe(true);
    expect(canBringHarvest(s, 'weizen', day)).toBe(false);
    expect(bringHarvest(s, 'a', 'honig', day)).toBe(s);
    expect(bringHarvest(s, 'a', 'gibt-es-nicht', day)).toBe(s);
  });

  it('die Bedingungen nennen echte Gebäude', () => {
    expect(HARVEST_NEEDS.map((n) => n.item)).toEqual(FESTIVALS.erntedank.items.slice(0, 5).map((i) => i.id));
    for (const n of HARVEST_NEEDS) expect(owned(buy(base(), 'a', n.building as never, n.count), n.building as never)).toBeGreaterThanOrEqual(n.count);
  });
});

describe('Mutscheltag (#2081)', () => {
  it('läuft vom Donnerstag nach Dreikönig bis Sonntag, sonst nicht', () => {
    // 2027: erster Donnerstag zwischen 7. und 13. Januar ist der 7.
    expect(festDay('mutscheltag', new Date(at(2027, 1, 7)))).toBe(1);
    expect(festDay('mutscheltag', new Date(at(2027, 1, 10)))).toBe(4);
    expect(festDay('mutscheltag', new Date(at(2027, 1, 11)))).toBeNull();
    expect(festDay('mutscheltag', new Date(at(2027, 1, 6)))).toBeNull();
    // 2028: der 13. ist der Donnerstag.
    expect(festDay('mutscheltag', new Date(at(2028, 1, 13)))).toBe(1);
  });

  it('je Zunft eine Zacke, mit allen sechs kommt die ganze Mutschel dazu', () => {
    let s = base();
    for (const guild of ['baker', 'miller', 'merchant', 'innkeeper', 'monastery']) s = festGame(s, 'a', guild, at(2027, 1, 7)).state;
    expect(hasFestItem(s, 'mutscheltag', 6)).toBe(false);
    const last = festGame(s, 'a', 'court', at(2027, 1, 8));
    expect(last.found.map((f) => f.index)).toEqual([5, 6]);
    expect(hasFestItem(last.state, 'mutscheltag', 6)).toBe(true);
  });
});
