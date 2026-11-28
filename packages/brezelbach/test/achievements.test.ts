import { describe, expect, it, vi } from 'vitest';
import * as stateModule from '../src/state';
import { ACHIEVEMENTS, applyReward, bookHerald, buildingRate, buy, buyUpgrade, click, createBrezelbach, earnedAchievements, gamesEverOf, glazeFactor, heraldTotal, rise, stampOverview, startGuildDay, type BrezelbachState } from '../src';

describe('Erfolge (#837)', () => {
  it('eindeutige Kennungen und Namen, ein leeres Dorf hat keine', () => {
    expect(new Set(ACHIEVEMENTS.map((a) => a.id)).size).toBe(ACHIEVEMENTS.length);
    expect(new Set(ACHIEVEMENTS.map((a) => a.name)).size).toBe(ACHIEVEMENTS.length);
    expect(earnedAchievements(createBrezelbach())).toEqual([]);
  });

  it('folgen aus dem Dorfstand', () => {
    let s: BrezelbachState = { version: 1, devices: { a: { earned: 2000, spent: 0, clicks: 100, bought: { 'dough-bowl': 10 }, lastTick: 0, days: {} } }, credited: [] };
    s = buyUpgrade(s, 'a', 'dough-bowl-1');
    s = applyReward(s, 'a', { sessionId: 'x', gameId: 'skat', outcome: 'win', durationMs: 1, opponent: 'none' }, 1).state;
    for (const g of ['miller', 'merchant', 'innkeeper', 'monastery', 'court'] as const) s = startGuildDay(s, 'a', g, 1);
    expect(earnedAchievements(s)).toEqual(['erste-brezel', 'fleissige-haende', 'erstes-gebaeude', 'teigschuesseln', 'tausend', 'erste-backzeit', 'erster-zunfttag', 'alle-zuenfte', 'erste-verbesserung', 'bau-dough-bowl-1']);
  });

  it('einmal verdient, bleibt verdient (Klicks wachsen nur)', () => {
    const s = click(createBrezelbach(), 'a');
    expect(earnedAchievements(click(s, 'a'))).toContain('erste-brezel');
  });
});

describe('Mehr Stempel und Salzglanz (#881)', () => {
  const rich = (): BrezelbachState => ({ version: 1, devices: { a: { earned: 1e9, spent: 0, clicks: 0, bought: {}, lastTick: 0, days: {} } }, credited: [] });

  it('etwa 100 Stempel in vier Gruppen, bestehende Kennungen unverändert', () => {
    expect(ACHIEVEMENTS.length).toBe(130);
    expect(new Set(ACHIEVEMENTS.map((a) => a.group))).toEqual(new Set(['backen', 'gebaeude', 'dorf', 'spielen']));
    for (const id of ['erste-brezel', 'teigschuesseln', 'hofbaeckerei', 'volles-dorf', 'alle-zuenfte']) expect(ACHIEVEMENTS.some((a) => a.id === id)).toBe(true);
  });

  it('keine Bedingung rechnet mit Produktion, Ertrag oder Vorrat', () => {
    const spies = [vi.spyOn(stateModule, 'production'), vi.spyOn(stateModule, 'balance'), vi.spyOn(stateModule, 'buildingRate')];
    earnedAchievements(rich());
    for (const spy of spies) expect(spy).not.toHaveBeenCalled();
    vi.restoreAllMocks();
  });

  it('heraldTotal und gamesEverOf lesen auch alte Stände ohne neue Felder', () => {
    const old: BrezelbachState = {
      version: 1,
      devices: { a: { earned: 0, spent: 0, clicks: 0, bought: {}, lastTick: 0, days: { '2026-11-20': { seconds: 1, games: { skat: 1, lernen: 2 } } }, herald: ['2026-11-20', '2026-11-21'] } },
      credited: [],
    };
    expect(heraldTotal(old)).toBe(2);
    expect(gamesEverOf(old)).toEqual(['lernen', 'skat']);
    const booked = bookHerald(old, 'a', '2026-11-22', 60, 5);
    expect(heraldTotal(booked)).toBe(3);
  });

  it('Gebäude-Stempel bleiben nach dem Aufstieg verdient', () => {
    let s = rich();
    s = buy(s, 'a', 'dough-bowl', 10);
    expect(earnedAchievements(s)).toContain('bau-dough-bowl-1');
    s = rise(s, 'a', 0);
    expect(earnedAchievements(s)).toContain('bau-dough-bowl-1');
  });

  it('Salzglanz: 1 % je Stempel', () => {
    expect(glazeFactor(createBrezelbach())).toBe(1);
    const s = buy(rich(), 'a', 'oven', 1);
    const n = earnedAchievements(s).length;
    expect(n).toBeGreaterThan(0);
    expect(glazeFactor(s)).toBeCloseTo(1 + n / 100);
    expect(buildingRate(s, 'oven')).toBeCloseTo(0.8 * glazeFactor(s));
  });

  it('stampOverview zeigt nur die nächsten Gebäude-Stempel', () => {
    let s = rich();
    expect(stampOverview(s).groups.find((g) => g.group === 'gebaeude')!.open.filter((a) => a.building)).toHaveLength(1);
    s = buy(s, 'a', 'dough-bowl', 1);
    const open = stampOverview(s).groups.find((g) => g.group === 'gebaeude')!.open.filter((a) => a.building);
    expect(open.map((a) => a.id)).toEqual(['bau-dough-bowl-25', 'bau-oven-1']);
    const o = stampOverview(s);
    const shown = o.groups.reduce((n, g) => n + g.earned.length + g.open.length, 0);
    expect(shown + o.hiddenCount).toBe(ACHIEVEMENTS.length);
  });
});
