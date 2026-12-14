import { describe, expect, it } from 'vitest';
import { DAILY_CAP_SECONDS, applyChoreReward, applyReward, choreFitsToday, choreRewardFor, choreSessionId, createBrezelbach, dayKey, gamesOn, rewardRoomSeconds, secondsOn } from '../src';

const NOON = new Date(2026, 11, 13, 12, 0, 0).getTime();

describe('Backzeit-Gutscheine aus den Hausaufträgen', () => {
  it('bringt genau die Minuten des Gutscheins als Backzeit', () => {
    const { state, reward } = applyChoreReward(createBrezelbach(), 'a', '0123456789abcdef', 30, NOON);
    expect(reward).toMatchObject({ seconds: 1800, uncapped: 1800, capped: false, duplicate: false });
    expect(reward.pretzels).toBeGreaterThan(0);
    expect(secondsOn(state, dayKey(NOON))).toBe(1800);
    expect(state.credited).toContain(choreSessionId('0123456789abcdef'));
  });

  it('zählt nicht als gespieltes Spiel (keine Wirkung auf Abwechslung und Aufträge)', () => {
    const { state } = applyChoreReward(createBrezelbach(), 'a', '0123456789abcdef', 30, NOON);
    expect(gamesOn(state, dayKey(NOON), 'hausauftrag')).toBe(0);
    expect(Object.values(state.devices)[0]!.gamesEver ?? []).toEqual([]);
  });

  it('gilt je Gutschein nur einmal', () => {
    const first = applyChoreReward(createBrezelbach(), 'a', '0123456789abcdef', 30, NOON);
    const second = applyChoreReward(first.state, 'b', '0123456789abcdef', 30, NOON + 1000);
    expect(second.reward.duplicate).toBe(true);
    expect(second.state).toBe(first.state);
  });

  it('beachtet die Tagesration, die er mit den Partien teilt', () => {
    let state = createBrezelbach();
    // Viele lange Partien füllen die Tagesration fast.
    for (let i = 0; state && rewardRoomSeconds(state, NOON) > 600; i++) {
      state = applyReward(state, 'a', { sessionId: `p${i}`, gameId: `spiel${i}`, outcome: 'win', durationMs: 20 * 60_000, opponent: 'hard' }, NOON).state;
    }
    const room = rewardRoomSeconds(state, NOON);
    expect(room).toBeLessThanOrEqual(600);
    expect(choreFitsToday(state, 10, NOON)).toBe(room >= 600);
    expect(choreFitsToday(state, 30, NOON)).toBe(false);
    const capped = choreRewardFor(state, 'fedcba9876543210', 30, NOON);
    expect(capped.seconds).toBe(room);
    expect(capped.capped).toBe(true);
    // Am nächsten Tag ist wieder Platz.
    expect(choreFitsToday(state, 30, NOON + 24 * 3600_000)).toBe(true);
    expect(secondsOn(applyChoreReward(state, 'a', 'fedcba9876543210', 30, NOON).state, dayKey(NOON))).toBe(DAILY_CAP_SECONDS);
  });
});
