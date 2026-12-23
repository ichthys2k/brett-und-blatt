import type { Result, SeatConfig } from '@brett-und-blatt/engine';
import { beforeEach, describe, expect, it } from 'vitest';
import { rowsFor, type RecordInput } from '../src/lib/passRecorder';
import { markResigned, resignedSeats, RESIGNED_KEPT } from '../src/lib/resigned';

const seats: SeatConfig[] = [
  { kind: 'human', name: 'A', passId: 'a' },
  { kind: 'human', name: 'B', passId: 'b' },
];
const win: Result = { kind: 'win', winners: [1], reason: 'resign' };
const input = (more: Partial<RecordInput>): RecordInput => ({ gameId: 'chess', sessionId: 's', result: win, seats, endedAt: 1000, durationMs: 3000, moves: 1, ...more });
const noReward = (more: Partial<RecordInput>) => rowsFor(input(more)).map((row) => row.noReward === true);

describe('Aufgeben bringt keine Backzeit (#2378)', () => {
  it('sofort aufgegeben: niemand bekommt etwas, auch der Gegner nicht', () => {
    expect(noReward({ resigned: [0] })).toEqual([true, true]);
  });

  it('nach langer Partie aufgegeben: nur wer aufgibt, geht leer aus', () => {
    expect(noReward({ durationMs: 600_000, moves: 40 })).toEqual([true, false]);
  });

  it('Aufgeben ohne Ende der Partie (resignMove): der Platz bekommt auch später nichts', () => {
    expect(noReward({ result: { kind: 'win', winners: [1] }, resigned: [0], durationMs: 600_000, moves: 40 })).toEqual([true, false]);
  });

  it('eine regulär beendete kurze Partie am Gerät zählt wie bisher', () => {
    expect(noReward({ result: { kind: 'win', winners: [1], reason: 'Ziel erreicht' } })).toEqual([false, false]);
  });

  it('online zählt eine nicht gewertete Partie nicht', () => {
    const online = { yourSeat: 1, tournament: false };
    expect(noReward({ result: { kind: 'win', winners: [1] }, online })).toEqual([true]);
    expect(noReward({ result: { kind: 'win', winners: [1] }, online, durationMs: 90_000 })).toEqual([false]);
  });

  it('ein festes Blatt hat für alle Versuche dieselbe Gutschrift-Kennung', () => {
    const rowsOf = (sessionId: string) => rowsFor(input({ sessionId, sheetSeed: 'abc', result: { kind: 'win', winners: [1] } }));
    expect(rowsOf('abc.1')[0]!.rewardId).toBe('blatt:chess:abc');
    expect(rowsOf('abc.2')[0]!.rewardId).toBe(rowsOf('abc.1')[0]!.rewardId);
  });

  it('Quests entfallen nur für den, der selbst aufgegeben hat', () => {
    expect(rowsFor(input({ resigned: [0] })).map((row) => row.gaveUp === true)).toEqual([true, false]);
    expect(rowsFor(input({ result: { kind: 'win', winners: [1] }, online: { yourSeat: 1, tournament: true } })).map((row) => row.gaveUp === true)).toEqual([false]);
  });

  describe('Merkliste', () => {
    const store = new Map<string, string>();
    beforeEach(() => {
      store.clear();
      (globalThis as { localStorage?: unknown }).localStorage = {
        getItem: (key: string) => store.get(key) ?? null,
        setItem: (key: string, value: string) => store.set(key, value),
      };
    });

    it('merkt sich Plätze je Partie und bleibt kurz', () => {
      markResigned('x', 1);
      expect(resignedSeats('x')).toEqual([1]);
      expect(resignedSeats('y')).toEqual([]);
      for (let i = 0; i < RESIGNED_KEPT; i++) markResigned(`n${i}`, 0);
      expect(resignedSeats('x')).toEqual([]);
    });
  });
});
