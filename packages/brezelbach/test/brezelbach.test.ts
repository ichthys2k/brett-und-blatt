import { describe, expect, it } from 'vitest';
import {
  BASE_MAX_SECONDS,
  BASE_MIN_SECONDS,
  BUILDINGS,
  CREDITED_LIMIT,
  DAILY_CAP_SECONDS,
  DAYS_KEPT,
  awayTotalMs,
  PRICE_GROWTH,
  glazeFactor,
  applyReward,
  balance,
  buy,
  canBuy,
  click,
  createBrezelbach,
  dayKey,
  formatDuration,
  formatPretzels,
  formatRate,
  owned,
  priceOf,
  production,
  rewardFor,
  sanitizeBrezelbach,
  tick,
  totalClicks,
  type BrezelbachState,
  type RewardInput,
} from '../src';

const NOON = new Date(2026, 10, 26, 12, 0, 0).getTime();
const HOUR = 3600 * 1000;

/** Stand mit einem festen Vorrat auf Gerät `a` (ohne Klick-Schleife). */
function withPretzels(n: number): BrezelbachState {
  const state = createBrezelbach();
  return { ...state, devices: { a: { earned: n, spent: 0, clicks: 0, bought: {}, lastTick: 0, days: {} } } };
}

const game = (over: Partial<RewardInput> = {}): RewardInput => ({
  sessionId: 's1',
  gameId: 'skat',
  outcome: 'win',
  durationMs: 10 * 60 * 1000,
  opponent: 'medium',
  ...over,
});

describe('Gebäude', () => {
  it('haben eindeutige Kennungen und steigen in Preis, Produktion und Amortisation', () => {
    expect(new Set(BUILDINGS.map((b) => b.id)).size).toBe(BUILDINGS.length);
    expect(BUILDINGS).toHaveLength(16);
    for (let i = 1; i < BUILDINGS.length; i++) {
      const [prev, cur] = [BUILDINGS[i - 1]!, BUILDINGS[i]!];
      expect(cur.baseCost).toBeGreaterThan(prev.baseCost);
      expect(cur.rate).toBeGreaterThan(prev.rate);
      expect(cur.baseCost / cur.rate).toBeGreaterThan(prev.baseCost / prev.rate);
    }
  });
});

describe('Preise und Kaufen', () => {
  it('das erste Stück kostet den Grundpreis, jedes weitere ×1,12', () => {
    let state = withPretzels(1000);
    expect(priceOf(state, 'dough-bowl')).toBeCloseTo(10);
    state = buy(state, 'a', 'dough-bowl');
    expect(owned(state, 'dough-bowl')).toBe(1);
    expect(priceOf(state, 'dough-bowl')).toBeCloseTo(10 * PRICE_GROWTH);
    expect(balance(state)).toBeCloseTo(990);
  });

  it('mehrere Stück auf einmal kosten so viel wie einzeln nacheinander', () => {
    const state = withPretzels(10_000);
    const bulk = priceOf(state, 'oven', 5);
    let single = state;
    let paid = 0;
    for (let i = 0; i < 5; i++) {
      paid += priceOf(single, 'oven');
      single = buy(single, 'a', 'oven');
    }
    expect(bulk).toBeCloseTo(paid);
    expect(balance(buy(state, 'a', 'oven', 5))).toBeCloseTo(balance(single));
  });

  it('reicht der Vorrat nicht, ändert sich nichts', () => {
    const state = withPretzels(5);
    expect(canBuy(state, 'dough-bowl')).toBe(false);
    expect(buy(state, 'a', 'dough-bowl')).toBe(state);
    expect(canBuy(state, 'dough-bowl', 0)).toBe(false);
  });

  it('ändert den alten Stand nicht (reine Funktion)', () => {
    const state = withPretzels(100);
    const copy = JSON.parse(JSON.stringify(state));
    buy(state, 'a', 'dough-bowl');
    click(state, 'a');
    tick(state, 'a', NOON);
    expect(state).toEqual(copy);
  });
});

describe('Klicken und Produktion', () => {
  it('jede geschlungene Mutschel bringt eine Mutschel', () => {
    let state = createBrezelbach();
    for (let i = 0; i < 12; i++) state = click(state, 'a');
    expect(balance(state)).toBe(12);
    expect(totalClicks(state)).toBe(12);
  });

  it('die Produktion ist die Summe aller Gebäude', () => {
    let state = withPretzels(1e6);
    state = buy(state, 'a', 'dough-bowl', 3);
    state = buy(state, 'b', 'oven', 2);
    expect(production(state)).toBeCloseTo((3 * 0.1 + 2 * 0.8) * glazeFactor(state));
  });

  it('der erste Tick stellt nur die Uhr, danach zählt die Zeit', () => {
    let state = buy(withPretzels(1000), 'a', 'oven');
    const first = tick(state, 'a', NOON);
    expect(first.gained).toBe(0);
    state = first.state;
    const second = tick(state, 'a', NOON + 10_000);
    expect(second.seconds).toBe(10);
    expect(second.gained).toBeCloseTo(8 * glazeFactor(state));
  });

  it('in der Abwesenheit kühlen die Öfen ab und sind nach 1 Std. kalt (#943)', () => {
    let state = tick(buy(withPretzels(1000), 'a', 'oven'), 'a', NOON).state;
    const after = tick(state, 'a', NOON + 30 * 24 * HOUR);
    expect(after.capped).toBe(true);
    expect(after.seconds).toBe(awayTotalMs(0) / 1000);
    // 15 Minuten ×1, ×0,75, ×0,5, ×0,25 = 37,5 Minuten Vollertrag
    expect(after.gained).toBeCloseTo(0.8 * 37.5 * 60 * glazeFactor(state));
    state = after.state;
    expect(tick(state, 'a', NOON + 30 * 24 * HOUR).gained).toBe(0);
  });

  it('dieselbe Zeit zählt nicht auf zwei Geräten', () => {
    let state = tick(buy(withPretzels(1000), 'a', 'oven'), 'a', NOON).state;
    state = tick(state, 'a', NOON + HOUR).state;
    // Gerät b kommt nach dem Abgleich dazu und rechnet ab dem jüngsten Zeitpunkt aller Geräte.
    const b = tick(state, 'b', NOON + HOUR + 60_000);
    expect(b.seconds).toBe(60);
  });

  it('eine Uhr, die zurückspringt, bringt nichts', () => {
    const state = tick(buy(withPretzels(1000), 'a', 'oven'), 'a', NOON).state;
    expect(tick(state, 'a', NOON - HOUR).gained).toBe(0);
  });
});

describe('Backzeit am Partieende', () => {
  it('Grundzeit folgt der Partiedauer zwischen 5 und 20 Minuten', () => {
    const state = createBrezelbach();
    expect(rewardFor(state, game({ durationMs: 10_000 }), NOON).seconds).toBe(BASE_MIN_SECONDS);
    expect(rewardFor(state, game({ durationMs: 12 * 60_000 }), NOON).seconds).toBe(12 * 60);
    expect(rewardFor(state, game({ durationMs: 3 * HOUR }), NOON).seconds).toBe(BASE_MAX_SECONDS);
  });

  it('Ergebnis und Gegner wirken als Faktoren', () => {
    const state = createBrezelbach();
    const base = 10 * 60;
    expect(rewardFor(state, game({ outcome: 'draw' }), NOON).seconds).toBe(Math.round(base * 0.6));
    expect(rewardFor(state, game({ outcome: 'loss' }), NOON).seconds).toBe(Math.round(base * 0.3));
    expect(rewardFor(state, game({ opponent: 'easy' }), NOON).seconds).toBe(Math.round(base * 0.7));
    expect(rewardFor(state, game({ opponent: 'hard' }), NOON).seconds).toBe(Math.round(base * 1.4));
    expect(rewardFor(state, game({ opponent: 'online' }), NOON).seconds).toBe(Math.round(base * 1.2));
    expect(rewardFor(state, game({ opponent: 'none' }), NOON).seconds).toBe(base);
  });

  it('Mutscheln = Produktion × Backzeit, mit Mindestgutschrift am Anfang', () => {
    const empty = createBrezelbach();
    expect(rewardFor(empty, game(), NOON).pretzels).toBeCloseTo(5 * 10);
    const baker = buy(withPretzels(1e6), 'a', 'pretzel-shop', 2);
    expect(rewardFor(baker, game(), NOON).pretzels).toBeCloseTo(10 * 600 * glazeFactor(baker));
  });

  it('Wiederholungen desselben Spiels zählen weniger, andere Spiele nicht', () => {
    let state = createBrezelbach();
    state = applyReward(state, 'a', game({ sessionId: 's1' }), NOON).state;
    expect(rewardFor(state, game({ sessionId: 's2' }), NOON).seconds).toBe(Math.round(600 * 0.8));
    state = applyReward(state, 'a', game({ sessionId: 's2' }), NOON).state;
    expect(rewardFor(state, game({ sessionId: 's3' }), NOON).seconds).toBe(Math.round(600 * 0.64));
    expect(rewardFor(state, game({ sessionId: 's4', gameId: 'chess' }), NOON).seconds).toBe(600);
    // Am nächsten Tag zählt das Spiel wieder voll.
    expect(rewardFor(state, game({ sessionId: 's5' }), NOON + 24 * HOUR).seconds).toBe(600);
  });

  it('die Tagesration begrenzt die Backzeit, auch über Geräte hinweg', () => {
    let state = createBrezelbach();
    let i = 0;
    let total = 0;
    while (total < DAILY_CAP_SECONDS && i < 100) {
      const device = i % 2 === 0 ? 'a' : 'b';
      const result = applyReward(state, device, game({ sessionId: `p${i}`, gameId: `spiel-${i}`, durationMs: HOUR }), NOON);
      state = result.state;
      total += result.reward.seconds;
      i++;
    }
    expect(total).toBe(DAILY_CAP_SECONDS);
    const more = rewardFor(state, game({ sessionId: 'mehr', gameId: 'neu' }), NOON);
    expect(more.seconds).toBe(0);
    expect(more.pretzels).toBe(0);
    expect(more.capped).toBe(true);
    expect(rewardFor(state, game({ sessionId: 'morgen', gameId: 'neu', durationMs: HOUR }), NOON + 24 * HOUR).seconds).toBe(BASE_MAX_SECONDS);
  });

  it('jede Partie zählt nur einmal', () => {
    const first = applyReward(createBrezelbach(), 'a', game(), NOON);
    const again = applyReward(first.state, 'b', game(), NOON);
    expect(again.reward.duplicate).toBe(true);
    expect(again.state).toBe(first.state);
    expect(balance(first.state)).toBeCloseTo(50);
  });

  it('merkt sich nur eine begrenzte Zahl von Partien und Tagen', () => {
    let state = createBrezelbach();
    for (let i = 0; i < CREDITED_LIMIT + 20; i++) {
      state = applyReward(state, 'a', game({ sessionId: `p${i}`, gameId: `g${i}` }), NOON + i * 24 * HOUR).state;
    }
    expect(state.credited).toHaveLength(CREDITED_LIMIT);
    expect(state.credited.at(-1)).toBe(`p${CREDITED_LIMIT + 19}`);
    expect(Object.keys(state.devices.a!.days)).toHaveLength(DAYS_KEPT);
  });
});

describe('sanitize', () => {
  it('nimmt einen gültigen Stand unverändert', () => {
    let state = buy(withPretzels(1000), 'a', 'oven');
    state = applyReward(state, 'a', game(), NOON).state;
    state = tick(state, 'a', NOON).state;
    expect(sanitizeBrezelbach(JSON.parse(JSON.stringify(state)))).toEqual(state);
  });

  it('macht aus kaputten Daten einen gültigen Stand', () => {
    for (const raw of [null, 42, 'x', [], { version: 2 }, { version: 1, devices: 'kaputt' }]) {
      expect(sanitizeBrezelbach(raw)).toEqual(createBrezelbach());
    }
    const dirty = sanitizeBrezelbach({
      version: 1,
      devices: {
        a: {
          earned: Infinity,
          spent: -5,
          clicks: 2.5,
          lastTick: 'gestern',
          bought: { oven: 3, rakete: 9, mill: -1, beehive: 1.5 },
          days: { '2026-11-26': { seconds: 60, games: { skat: 2, '': 1, chess: 'viel' } }, morgen: { seconds: 1 } },
        },
        '': { earned: 5 },
      },
      credited: ['p1', 'p1', 7, 'p2'],
    });
    expect(dirty.devices).toEqual({
      a: { earned: 0, spent: 0, clicks: 0, lastTick: 0, bought: { oven: 3 }, days: { '2026-11-26': { seconds: 60, games: { skat: 2 } } } },
    });
    expect(dirty.credited).toEqual(['p1', 'p2']);
  });
});

describe('Anzeige', () => {
  it('formatiert Mutscheln deutsch bis weit über ein Googol', () => {
    expect(formatPretzels(0)).toBe('0');
    expect(formatPretzels(0.4)).toBe('0');
    expect(formatPretzels(0.4, true)).toBe('0,4');
    expect(formatPretzels(9.9)).toBe('9');
    expect(formatPretzels(7)).toBe('7');
    expect(formatPretzels(12_345.9)).toBe('12.345');
    expect(formatPretzels(2_345_000)).toBe('2,35 Mio.');
    expect(formatPretzels(4e9)).toBe('4 Mrd.');
    expect(formatPretzels(1e15)).toBe('1 Brd.');
    expect(formatPretzels(3.5e21)).toBe('3,5 Trd.');
    expect(formatPretzels(1e100)).toBe('1 · 10^100');
    expect(formatPretzels(-1500)).toBe('−1.500');
    expect(formatRate(0.8)).toBe('0,8/s');
    expect(formatPretzels(Number.NaN)).toBe('–');
  });

  it('formatiert Dauern', () => {
    expect(formatDuration(45)).toBe('45 Sek.');
    expect(formatDuration(15 * 60)).toBe('15 Min.');
    expect(formatDuration(3 * 3600)).toBe('3 Std.');
    expect(formatDuration(2 * 3600 + 5 * 60)).toBe('2 Std. 5 Min.');
  });

  it('Tagesschlüssel in Ortszeit', () => {
    expect(dayKey(NOON)).toBe('2026-11-26');
  });
});
