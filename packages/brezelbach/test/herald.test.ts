import { describe, expect, it } from 'vitest';
import { DAILY_CAP_SECONDS, HERALD_ORDERS, HERALD_REWARD_SECONDS, applyReward, claimHerald, createBrezelbach, heraldDone, mergeBrezelbach, orderOfDay, orderProgress, balance, sameBrezelbach, sanitizeBrezelbach, secondsOn, type GuildId, type HeraldOrder } from '../src';

const NOW = Date.UTC(2026, 10, 27, 12, 0, 0);
const DAY = '2026-11-27';
const guildOf = (id: string): GuildId => (id === 'chess' ? 'miller' : id === 'rummy' ? 'innkeeper' : id === 'sum' ? 'merchant' : 'court');

const play = (s: ReturnType<typeof createBrezelbach>, gameId: string, n: number, device = 'a') => {
  let state = s;
  for (let i = 0; i < n; i += 1) state = applyReward(state, device, { sessionId: `${gameId}-${n}-${i}-${state.credited.length}`, gameId, outcome: 'win', durationMs: 600_000, opponent: 'none' }, NOW).state;
  return state;
};

const order = (rule: HeraldOrder['rule']): HeraldOrder => ({ id: 't', text: 't', task: 't', rule });

describe('Ausrufer (#844)', () => {
  it('wählt den Auftrag allein aus dem Datum, auf jedem Gerät derselbe', () => {
    expect(orderOfDay(DAY)).toBe(orderOfDay(DAY));
    const picks = new Set(Array.from({ length: 60 }, (_, i) => orderOfDay(`2026-12-${String((i % 28) + 1).padStart(2, '0')}`).id));
    expect(picks.size).toBeGreaterThan(5);
    expect(new Set(HERALD_ORDERS.map((o) => o.id)).size).toBe(HERALD_ORDERS.length);
  });

  it('zählt Fortschritt je Regel aus dem Tagesbuch', () => {
    let s = createBrezelbach();
    expect(orderProgress(s, order({ kind: 'distinct', n: 3 }), DAY, guildOf)).toEqual({ done: 0, need: 3, complete: false });
    s = play(play(s, 'chess', 2), 'rummy', 1);
    expect(orderProgress(s, order({ kind: 'plays', n: 5 }), DAY, guildOf).done).toBe(3);
    expect(orderProgress(s, order({ kind: 'distinct', n: 2 }), DAY, guildOf).complete).toBe(true);
    expect(orderProgress(s, order({ kind: 'guild', guild: 'miller', n: 2 }), DAY, guildOf).complete).toBe(true);
    expect(orderProgress(s, order({ kind: 'guild', guild: 'merchant', n: 1 }), DAY, guildOf).complete).toBe(false);
    expect(orderProgress(s, order({ kind: 'guilds', n: 2 }), DAY, guildOf).complete).toBe(true);
    expect(orderProgress(s, order({ kind: 'plays', n: 1 }), '2026-11-26', guildOf).done).toBe(0);
  });

  it('zählt Partien mehrerer Geräte zusammen', () => {
    const s = play(play(createBrezelbach(), 'chess', 1, 'a'), 'rummy', 1, 'b');
    expect(orderProgress(s, order({ kind: 'distinct', n: 2 }), DAY, guildOf).complete).toBe(true);
  });

  it('gibt die Festmutscheln einmal je Tag, erst wenn der Auftrag erfüllt ist', () => {
    const o = orderOfDay(DAY);
    let s = createBrezelbach();
    expect(claimHerald(s, 'a', NOW, DAY, guildOf).reward).toBeNull();
    const games = ['chess', 'rummy', 'sum', 'fool', 'x1', 'x2', 'x3'];
    for (const g of games) {
      s = play(s, g, 1);
      const r = claimHerald(s, 'a', NOW, DAY, guildOf);
      if (r.reward) {
        expect(r.reward.order).toBe(o);
        expect(r.reward.seconds).toBe(HERALD_REWARD_SECONDS);
        expect(r.reward.pretzels).toBeGreaterThanOrEqual(50);
        const before = balance(s);
        s = r.state;
        expect(balance(s)).toBeCloseTo(before + r.reward.pretzels);
        expect(heraldDone(s, DAY)).toBe(true);
        expect(claimHerald(s, 'a', NOW, DAY, guildOf).reward).toBeNull();
        return;
      }
    }
    throw new Error('Auftrag wurde nie erfüllt');
  });

  it('bleibt in der Tagesration', () => {
    let s = createBrezelbach();
    s = { ...s, devices: { a: { earned: 0, spent: 0, clicks: 0, bought: {}, lastTick: 0, days: { [DAY]: { seconds: DAILY_CAP_SECONDS - 120, games: { chess: 1, rummy: 1, sum: 1, fool: 1, y: 1, z: 1, w: 1 } } } } } };
    const r = claimHerald(s, 'a', NOW, DAY, guildOf);
    expect(r.reward?.seconds).toBe(120);
    expect(secondsOn(r.state, DAY)).toBe(DAILY_CAP_SECONDS);
  });

  it('gleicht sich verlustfrei ab', () => {
    let a = createBrezelbach();
    a = { ...a, devices: { a: { earned: 5, spent: 0, clicks: 0, bought: {}, lastTick: 0, days: {}, herald: [DAY] } } };
    const b = createBrezelbach();
    expect(heraldDone(mergeBrezelbach(a, b), DAY)).toBe(true);
    expect(sameBrezelbach(mergeBrezelbach(a, b), mergeBrezelbach(b, a))).toBe(true);
    expect(heraldDone(sanitizeBrezelbach(JSON.parse(JSON.stringify(a))), DAY)).toBe(true);
    expect(heraldDone(sanitizeBrezelbach({ ...a, devices: { a: { ...a.devices.a, herald: ['kaputt', 5] } } }), DAY)).toBe(false);
  });
});
