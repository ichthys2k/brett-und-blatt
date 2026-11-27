import { describe, expect, it } from 'vitest';
import { DAILY_CAP_SECONDS, bakeBook, bookHerald, bookReward, buy, createBrezelbach, dayKey } from '../src';

const NOW = new Date(2026, 10, 27, 12).getTime();

describe('Backbuch (#877)', () => {
  it('leerer Stand: alles 0', () => {
    const b = bakeBook(createBrezelbach(), NOW);
    expect(b).toMatchObject({ todaySeconds: 0, full: false, gamesToday: 0, distinctToday: 0, lessonsToday: 0, buildings: 0, perBuilding: [] });
    expect(b.capSeconds).toBe(DAILY_CAP_SECONDS);
  });

  it('zwei Geräte, Ausrufer und Lernrunden', () => {
    let s = createBrezelbach();
    s = bookReward(s, 'a', { sessionId: '1', gameId: 'skat', seconds: 600, pretzels: 1, now: NOW });
    s = bookReward(s, 'b', { sessionId: '2', gameId: 'uno', seconds: 300, pretzels: 1, now: NOW });
    s = bookReward(s, 'b', { sessionId: '3', gameId: 'lernen', seconds: 60, pretzels: 1, now: NOW });
    s = bookHerald(s, 'a', dayKey(NOW), 120, 5);
    const b = bakeBook(s, NOW);
    expect(b.todaySeconds).toBe(600 + 300 + 60 + 120);
    expect(b.gamesToday).toBe(2);
    expect(b.distinctToday).toBe(2);
    expect(b.lessonsToday).toBe(1);
  });

  it('Anteile summieren sich auf 1, absteigend', () => {
    let s = createBrezelbach();
    s.devices.a = { earned: 1e9, spent: 0, clicks: 0, bought: {}, lastTick: 0, days: {} };
    s = buy(s, 'a', 'dough-bowl', 5);
    s = buy(s, 'a', 'oven', 3);
    s = buy(s, 'a', 'mill', 2);
    const b = bakeBook(s, NOW);
    expect(b.perBuilding.reduce((x, r) => x + r.share, 0)).toBeCloseTo(1, 9);
    for (let i = 1; i < b.perBuilding.length; i++) expect(b.perBuilding[i - 1]!.rate).toBeGreaterThanOrEqual(b.perBuilding[i]!.rate);
    expect(b.buildings).toBe(10);
  });
});
