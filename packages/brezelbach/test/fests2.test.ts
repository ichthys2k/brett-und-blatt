import { describe, expect, it } from 'vitest';
import {
  BIRTHDAY_WISHES,
  DRAGON_THRESHOLDS,
  FESTIVALS,
  FEST_GUILDS,
  FEST_IDS,
  FOOL_RULES,
  ORDERERS,
  RACE_MEDALS,
  activeFests,
  balance,
  birthdayAllowed,
  bornOf,
  buy,
  canClaimGolden,
  canServeDish,
  canShareMartin,
  clickValue,
  claimGolden,
  createBrezelbach,
  deliverOrder,
  dishCost,
  easterSunday,
  feedSourdough,
  festCounter,
  festDay,
  festGame,
  festStatus,
  festWindow,
  foolRule,
  guildDayUntil,
  hasFestItem,
  knowledgeEarned,
  mergeBrezelbach,
  ordersDelivered,
  ordersFor,
  production,
  sanitizeBrezelbach,
  serveDish,
  shareMartin,
  startGuildDay,
  tick,
  winRace,
  yearOverview,
  GUILD_DAY_MS,
  applyReward,
  type BrezelbachState,
} from '../src';

const at = (y: number, m: number, d: number, h = 12): number => new Date(y, m - 1, d, h).getTime();
const ymd = (d: Date): string => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

const rich = (extra: Partial<BrezelbachState['devices'][string]> = {}): BrezelbachState => {
  const s = createBrezelbach();
  s.devices.a = { earned: 1e12, spent: 0, clicks: 1, bought: { oven: 5 }, lastTick: at(2027, 1, 1), days: {}, ...extra };
  return s;
};

describe('Zeiträume der weiteren Feste', () => {
  it('Fasching, Brezelsonntag, Sommer, Herbst, Martin', () => {
    const f = festWindow('fasching', 2027);
    expect([ymd(f.start), ymd(f.end)]).toEqual(['2027-02-04', '2027-02-10']); // Ostern 2027-03-28
    expect(f.start.getDay()).toBe(4); // Donnerstag
    expect(f.end.getDay()).toBe(3); // Mittwoch (Aschermittwoch)
    const b = festWindow('brezelsonntag', 2027);
    expect([ymd(b.start), ymd(b.end)]).toEqual(['2027-03-01', '2027-03-07']);
    expect(b.end.getDay()).toBe(0); // Laetare ist ein Sonntag
    expect(ymd(festWindow('sommer', 2027).start)).toBe('2027-07-11');
    expect(ymd(festWindow('herbst', 2027).end)).toBe('2027-10-30');
    expect(ymd(festWindow('martin', 2027).end)).toBe('2027-11-11');
    for (let y = 2026; y < 2040; y++) {
      expect(festWindow('fasching', y).end.getDay()).toBe(3);
      expect(festWindow('brezelsonntag', y).end.getDay()).toBe(0);
      expect(festWindow('fasching', y).end.getTime()).toBeLessThan(easterSunday(y).getTime());
    }
    expect(FEST_IDS).toHaveLength(9);
  });

  it('Dorfgeburtstag: um den Jahrestag der ersten Brezel, erst ab 300 Tagen, nur mit Datum', () => {
    const born = at(2026, 11, 28);
    expect(activeFests(new Date(at(2027, 6, 1)), born)).not.toContain('geburtstag');
    expect(birthdayAllowed(new Date(at(2027, 6, 1)), born)).toBe(false);
    expect(birthdayAllowed(new Date(at(2027, 11, 28)), born)).toBe(true);
    for (const [m, d, on] of [[11, 24, false], [11, 25, true], [11, 28, true], [12, 1, true], [12, 2, false]] as const) {
      expect(activeFests(new Date(at(2027, m, d)), born).includes('geburtstag'), `${m}-${d}`).toBe(on);
    }
    expect(activeFests(new Date(at(2027, 11, 28)))).not.toContain('geburtstag');
    expect(festDay('geburtstag', new Date(at(2027, 11, 25)), born)).toBe(1);
    expect(festStatus('geburtstag', new Date(at(2026, 12, 1)), born).year).toBe(2027);
    expect(yearOverview(new Date(at(2027, 1, 10))).some((s) => s.id === 'geburtstag')).toBe(false);
    expect(yearOverview(new Date(at(2027, 1, 10)), born).some((s) => s.id === 'geburtstag')).toBe(true);
  });

  it('Daten: jedes Fest hat Funde, höchstens 30, mit Hinweis', () => {
    for (const id of FEST_IDS) {
      const f = FESTIVALS[id];
      expect(f.items.length, id).toBeGreaterThan(0);
      expect(f.items.length).toBeLessThanOrEqual(30);
      expect(new Set(f.items.map((i) => i.id)).size).toBe(f.items.length);
      for (const i of f.items) expect(i.name && i.hint && i.emoji).toBeTruthy();
    }
    expect(FESTIVALS.fasching.items).toHaveLength(7);
    expect(FESTIVALS.brezelsonntag.items).toHaveLength(5);
    expect(FESTIVALS.sommer.items).toHaveLength(10);
    expect(FESTIVALS.martin.items).toHaveLength(7);
    expect(FESTIVALS.herbst.items).toHaveLength(6);
    expect(FESTIVALS.geburtstag.items).toHaveLength(BIRTHDAY_WISHES.length);
  });

  it('Dorf-Geburtstag: bornOf hält den ersten Besuch fest, früheres Gerät gewinnt, bleibt beim Abgleich', () => {
    const empty = createBrezelbach();
    expect(bornOf(empty)).toBe(0);
    const t = tick(empty, 'a', at(2026, 11, 28)).state;
    expect(bornOf(t)).toBe(at(2026, 11, 28));
    expect(bornOf(tick(t, 'a', at(2027, 1, 1)).state)).toBe(at(2026, 11, 28));
    const other = tick(createBrezelbach(), 'b', at(2026, 10, 1)).state;
    expect(bornOf(mergeBrezelbach(t, other))).toBe(at(2026, 10, 1));
    expect(bornOf(sanitizeBrezelbach(JSON.parse(JSON.stringify(t))))).toBe(at(2026, 11, 28));
  });
});

describe('Fasching (#936)', () => {
  it('sieben Narrenregeln, eine je Tag; außerhalb keine', () => {
    expect(FOOL_RULES).toHaveLength(7);
    expect(foolRule(at(2027, 2, 4))!.id).toBe('klick-wiegt');
    expect(foolRule(at(2027, 2, 10))!.id).toBe('wissens-tag');
    expect(foolRule(at(2027, 2, 11))).toBeNull();
    expect(foolRule(at(2027, 6, 1))).toBeNull();
  });

  it('Maske des Tages durch die erste gewertete Partie', () => {
    const r = festGame(rich(), 'a', 'baker', at(2027, 2, 6));
    expect(r.found.some((f) => f.fest === 'fasching' && f.index === 2)).toBe(true);
    expect(hasFestItem(r.state, 'fasching', 2)).toBe(true);
    expect(festGame(r.state, 'a', 'baker', at(2027, 2, 6)).found.filter((f) => f.fest === 'fasching')).toEqual([]);
    expect(festGame(rich(), 'a', 'baker', at(2027, 2, 12)).found).toEqual([]);
  });

  it('Klicken wiegt: +10 % der Produktion je Klick', () => {
    const s = rich();
    const day = at(2027, 2, 4);
    expect(clickValue(s, day) - clickValue(s, at(2027, 2, 12))).toBeCloseTo(production(s, day) * 0.1, 6);
  });

  it('Narrenfreiheit: Produktion und Gutschrift +25 %', () => {
    const s = rich({ lastTick: at(2027, 2, 5) });
    expect(production(s, at(2027, 2, 5)) / production(s, at(2027, 2, 12))).toBeCloseTo(1.25, 6);
    const lucky = tick(s, 'a', at(2027, 2, 5) + 60_000).gained;
    const normal = tick({ ...s, devices: { a: { ...s.devices.a!, lastTick: at(2027, 2, 12) } } }, 'a', at(2027, 2, 12) + 60_000).gained;
    expect(lucky / normal).toBeCloseTo(1.25, 6);
  });

  it('Zunft-Trubel: Zunfttage doppelt so lang', () => {
    const day = at(2027, 2, 6);
    expect(guildDayUntil(startGuildDay(rich(), 'a', 'baker', day), 'baker')).toBe(day + 2 * GUILD_DAY_MS);
    expect(guildDayUntil(startGuildDay(rich(), 'a', 'baker', at(2027, 2, 12)), 'baker')).toBe(at(2027, 2, 12) + GUILD_DAY_MS);
  });

  it('Goldener Tag: zwei goldene Brezeln mehr', () => {
    let s = rich();
    const day = at(2027, 2, 7);
    for (let i = 0; i < 6; i++) s = claimGolden(s, 'a', day).state;
    expect(canClaimGolden(s, day)).toBe(true);
    s = claimGolden(claimGolden(s, 'a', day).state, 'a', day).state;
    expect(canClaimGolden(s, day)).toBe(false);
    let n = rich();
    for (let i = 0; i < 6; i++) n = claimGolden(n, 'a', at(2027, 2, 12)).state;
    expect(canClaimGolden(n, at(2027, 2, 12))).toBe(false);
  });

  it('Sauerteig-Eile und Wissens-Tag', () => {
    const dough = rich({ sourdough: { started: at(2027, 2, 9), fedMs: 0, lostMs: 0, harvested: 0, spent: 0 } });
    const fed = feedSourdough(dough, 'a', at(2027, 2, 9));
    expect(fed.devices.a!.sourdough!.fedMs).toBe(8 * 3600_000);
    const later = rich({ sourdough: { started: at(2027, 2, 12), fedMs: 0, lostMs: 0, harvested: 0, spent: 0 } });
    expect(feedSourdough(later, 'a', at(2027, 2, 12)).devices.a!.sourdough!.fedMs).toBe(4 * 3600_000);
    const input = { sessionId: 'p', gameId: 'skat', outcome: 'win' as const, durationMs: 20 * 60_000, opponent: 'medium' as const };
    const doubled = knowledgeEarned(applyReward(createBrezelbach(), 'a', input, at(2027, 2, 10)).state);
    const normal = knowledgeEarned(applyReward(createBrezelbach(), 'a', input, at(2027, 2, 12)).state);
    expect(doubled / normal).toBeCloseTo(2, 6);
  });
});

describe('Brezelsonntag: Bestellzettel (#931)', () => {
  const day = at(2027, 3, 2);

  it('drei Bestellungen je Tag aus dem Datum, überall gleich, nur in der Woche', () => {
    const s = rich();
    const orders = ordersFor(s, day);
    expect(orders).toHaveLength(3);
    expect(orders.map((o) => o.requester.id)).toEqual(ordersFor(s, day).map((o) => o.requester.id));
    expect(new Set(orders.map((o) => o.requester.id)).size).toBe(3);
    for (const o of orders) expect(ORDERERS).toContain(o.requester);
    expect(orders[0]!.cost).toBeLessThan(orders[2]!.cost);
    expect(ordersFor(s, at(2027, 3, 10))).toEqual([]);
    expect(ordersFor(s, at(2027, 6, 1))).toEqual([]);
  });

  it('Liefern kostet Brezeln, die Zunft feiert, nichts doppelt, zu wenig Vorrat geht nicht', () => {
    const s = rich({ earned: 1e12 });
    const order = ordersFor(s, day)[1]!;
    const done = deliverOrder(s, 'a', 1, day);
    expect(balance(done)).toBeCloseTo(balance(s) - order.cost, 3);
    expect(guildDayUntil(done, order.requester.guild)).toBeGreaterThan(day);
    expect(ordersFor(done, day)[1]!.delivered).toBe(true);
    expect(deliverOrder(done, 'a', 1, day)).toBe(done);
    expect(ordersDelivered(done, day)).toBe(1);
    const poor = rich({ earned: 0 });
    expect(deliverOrder(poor, 'a', 0, day)).toBe(poor);
    expect(deliverOrder(s, 'a', 0, at(2027, 6, 1))).toBe(s);
    expect(deliverOrder(s, 'a', 7, day)).toBe(s);
  });

  it('der Umzug wächst mit den gelieferten Bestellungen: 3, 6, 10, 15, 21', () => {
    let s = rich({ earned: 1e15 });
    let total = 0;
    const stages: number[] = [];
    for (let d = 0; d < 7; d++) {
      const when = at(2027, 3, 1 + d);
      for (let k = 0; k < 3; k++) {
        s = deliverOrder(s, 'a', k, when);
        total += 1;
        if (hasFestItem(s, 'brezelsonntag', stages.length)) stages.push(total);
      }
    }
    expect(stages).toEqual([3, 6, 10, 15, 21]);
    expect(festCounter(s, 'brezelsonntag:2027:orders')).toBe(21);
  });
});

describe('Sommer-Brezelfest (#933)', () => {
  const day = at(2027, 7, 12);

  it('Gericht des Tages im Festzelt: kostet Brezeln, gibt das Fundstück des Tages', () => {
    const s = rich({ earned: 1e12 });
    expect(canServeDish(s, day)).toBe(true);
    const served = serveDish(s, 'a', day);
    expect(hasFestItem(served, 'sommer', 1)).toBe(true);
    expect(balance(served)).toBeCloseTo(balance(s) - dishCost(s), 3);
    expect(canServeDish(served, day)).toBe(false);
    expect(serveDish(served, 'a', day)).toBe(served);
    expect(serveDish(s, 'a', at(2027, 7, 20))).toBe(s);
    expect(serveDish(rich({ earned: 0 }), 'a', day).devices.a!.fest).toBeUndefined();
  });

  it('Wettschlingen: Bronze 60, Silber 100, Gold 140; nur in der Festwoche, jede Medaille einmal', () => {
    const s = rich();
    expect(RACE_MEDALS).toEqual([60, 100, 140]);
    expect(winRace(s, 'a', 59, day).medals).toEqual([]);
    expect(winRace(s, 'a', 60, day).medals).toEqual([7]);
    const r = winRace(s, 'a', 145, day);
    expect(r.medals).toEqual([7, 8, 9]);
    expect(winRace(r.state, 'a', 145, day).medals).toEqual([]);
    expect(winRace(s, 'a', 145, at(2027, 7, 20)).medals).toEqual([]);
  });
});

describe('Martinstag (#935)', () => {
  it('ein Laternenteil je Zunft für eine Partie im Fest', () => {
    const r = festGame(rich(), 'a', 'innkeeper', at(2027, 11, 3));
    expect(r.found).toEqual([{ fest: 'martin', index: FEST_GUILDS.indexOf('innkeeper') }]);
    expect(festGame(r.state, 'a', 'innkeeper', at(2027, 11, 4)).found).toEqual([]);
    expect(festGame(rich(), 'a', 'innkeeper', at(2027, 11, 20)).found).toEqual([]);
  });

  it('Martinsbrezel teilen: erst am 10. und 11. November, einmal, das Kloster feiert', () => {
    const s = rich();
    expect(canShareMartin(s, at(2027, 11, 9))).toBe(false);
    expect(shareMartin(s, 'a', at(2027, 11, 9))).toBe(s);
    expect(canShareMartin(s, at(2027, 11, 10))).toBe(true);
    const shared = shareMartin(s, 'a', at(2027, 11, 11));
    expect(hasFestItem(shared, 'martin', 6)).toBe(true);
    expect(guildDayUntil(shared, 'monastery')).toBeGreaterThan(at(2027, 11, 11));
    expect(canShareMartin(shared, at(2027, 11, 11))).toBe(false);
    expect(shareMartin(shared, 'a', at(2027, 11, 11))).toBe(shared);
  });
});

describe('Herbstwind (#937)', () => {
  it('jede Partie frischt den Wind auf: Drachenteile bei 1, 3, 6, 10, 15, 21', () => {
    let s = rich();
    const stages: number[] = [];
    for (let i = 1; i <= 21; i++) {
      s = festGame(s, 'a', 'baker', at(2027, 10, 15 + (i % 10))).state;
      if (hasFestItem(s, 'herbst', stages.length)) stages.push(i);
    }
    expect(stages).toEqual([...DRAGON_THRESHOLDS]);
    expect(festCounter(s, 'herbst:2027:wind')).toBe(21);
    expect(festGame(rich(), 'a', 'baker', at(2027, 9, 1)).found).toEqual([]);
  });
});

describe('Dorfgeburtstag (#938)', () => {
  const born = at(2026, 11, 28);
  const base = (): BrezelbachState => rich({ born });
  const day = at(2027, 11, 28);

  it('Wünsche: 1 Partie, 3 Partien, drei Zünfte, alle sechs Zünfte, 10 Partien', () => {
    let s = base();
    const lit = () => [0, 1, 2, 3, 4].filter((i) => hasFestItem(s, 'geburtstag', i));
    s = festGame(s, 'a', 'baker', day).state;
    expect(lit()).toEqual([0]);
    s = festGame(s, 'a', 'baker', day).state;
    s = festGame(s, 'a', 'miller', day).state;
    expect(lit()).toEqual([0, 1]);
    s = festGame(s, 'a', 'merchant', day).state;
    expect(lit()).toEqual([0, 1, 2]);
    for (const g of ['innkeeper', 'monastery', 'court']) s = festGame(s, 'a', g, day).state;
    expect(lit()).toEqual([0, 1, 2, 3]);
    for (let i = 0; i < 3; i++) s = festGame(s, 'a', 'baker', day).state;
    expect(lit()).toEqual([0, 1, 2, 3, 4]);
  });

  it('nur in der eigenen Woche und erst nach 300 Tagen', () => {
    expect(festGame(base(), 'a', 'baker', at(2027, 6, 1)).found.filter((f) => f.fest === 'geburtstag')).toEqual([]);
    expect(festGame(base(), 'a', 'baker', at(2027, 1, 5)).found.filter((f) => f.fest === 'geburtstag')).toEqual([]);
    expect(festGame(rich(), 'a', 'baker', day).found.filter((f) => f.fest === 'geburtstag')).toEqual([]);
  });
});
