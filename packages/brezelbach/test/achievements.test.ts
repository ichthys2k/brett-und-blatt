import { describe, expect, it } from 'vitest';
import { ACHIEVEMENTS, applyReward, buyUpgrade, click, createBrezelbach, earnedAchievements, startGuildDay, type BrezelbachState } from '../src';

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
    expect(earnedAchievements(s)).toEqual(['erste-brezel', 'fleissige-haende', 'erstes-gebaeude', 'teigschuesseln', 'tausend', 'erste-backzeit', 'erster-zunfttag', 'alle-zuenfte', 'erste-verbesserung']);
  });

  it('einmal verdient, bleibt verdient (Klicks wachsen nur)', () => {
    const s = click(createBrezelbach(), 'a');
    expect(earnedAchievements(click(s, 'a'))).toContain('erste-brezel');
  });
});
