import { describe, expect, it } from 'vitest';
import { DAILY_CAP_SECONDS, applyChoreReward, applyQuestBackzeit, questBackzeitBooked, questBackzeitFits, applyReward, choreFitsToday, choreRewardFor, choreSessionId, createBrezelbach, dayKey, gamesOn, rewardRoomSeconds, secondsOn } from '../src';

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

describe('Backzeit aus Quests (Q2.3, Warten ab Q2.4)', () => {
  const NEXT_DAY = NOON + 24 * 3600_000;
  it('bringt genau die Minuten und merkt sich die Quest im Kassenbuch', () => {
    const { state, reward } = applyQuestBackzeit(createBrezelbach(), 'a', 'mit-menschen:zu-zweit', 10, NOON);
    expect(reward).toMatchObject({ seconds: 600, uncapped: 600, capped: false, duplicate: false });
    expect(secondsOn(state, dayKey(NOON))).toBe(600);
    expect(questBackzeitBooked(state, 'mit-menschen:zu-zweit')).toBe(true);
    expect(questBackzeitBooked(state, 'andere')).toBe(false);
    expect(Object.values(state.devices)[0]!.gamesEver ?? []).toEqual([]);
  });

  /** Ein Dorf, in dem heute genau `roomMinutes` Minuten Platz sind (Füllbuchung mit eigener Kennung). */
  const withRoom = (roomMinutes: number) => applyQuestBackzeit(createBrezelbach(), 'a', 'fuellung', DAILY_CAP_SECONDS / 60 - roomMinutes, NOON).state;

  it('Q2.4: passt die ganze Backzeit nicht, wird nichts gebucht (voll und fast voll), sie wartet', () => {
    for (const room of [0, 5, 19]) {
      const state = withRoom(room);
      expect(rewardRoomSeconds(state, NOON)).toBe(room * 60);
      expect(questBackzeitFits(state, 20, NOON)).toBe(false);
      const waiting = applyQuestBackzeit(state, 'a', 'q1', 20, NOON);
      expect(waiting.reward).toMatchObject({ seconds: 0, pretzels: 0, uncapped: 1200, capped: true, duplicate: false });
      // Kassenbuch und Tagessumme unverändert, keine Marke: nichts zerstückelt, nichts verbraucht.
      expect(waiting.state).toBe(state);
      expect(questBackzeitBooked(waiting.state, 'q1')).toBe(false);
      expect(secondsOn(waiting.state, dayKey(NOON))).toBe(DAILY_CAP_SECONDS - room * 60);
    }
  });

  it('Q2.4: genau passend wird ganz gebucht, die Ration ist danach voll', () => {
    const state = withRoom(20);
    expect(questBackzeitFits(state, 20, NOON)).toBe(true);
    const booked = applyQuestBackzeit(state, 'a', 'q1', 20, NOON);
    expect(booked.reward).toMatchObject({ seconds: 1200, capped: false, duplicate: false });
    expect(rewardRoomSeconds(booked.state, NOON)).toBe(0);
    expect(secondsOn(booked.state, dayKey(NOON))).toBe(DAILY_CAP_SECONDS);
    // Eine weitere Quest wartet jetzt.
    expect(applyQuestBackzeit(booked.state, 'a', 'q2', 10, NOON).state).toBe(booked.state);
  });

  it('Q2.4: nach dem Tageswechsel wird die wartende Belohnung ganz gebucht, danach nie wieder', () => {
    const full = withRoom(0);
    const waiting = applyQuestBackzeit(full, 'a', 'q1', 20, NOON);
    expect(waiting.state).toBe(full);
    const next = applyQuestBackzeit(waiting.state, 'a', 'q1', 20, NEXT_DAY);
    expect(next.reward).toMatchObject({ seconds: 1200, capped: false, duplicate: false });
    expect(secondsOn(next.state, dayKey(NEXT_DAY))).toBe(1200);
    expect(questBackzeitBooked(next.state, 'q1')).toBe(true);
    expect(applyQuestBackzeit(next.state, 'b', 'q1', 20, NEXT_DAY + 1000).state).toBe(next.state);
  });

  it('gilt je Quest nur einmal, auch von einem anderen Gerät', () => {
    const first = applyQuestBackzeit(createBrezelbach(), 'a', 'q1', 10, NOON);
    const second = applyQuestBackzeit(first.state, 'b', 'q1', 10, NOON + 1000);
    expect(second.reward.duplicate).toBe(true);
    expect(second.state).toBe(first.state);
  });
});
