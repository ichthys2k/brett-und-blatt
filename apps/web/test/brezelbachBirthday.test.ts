import { createBrezelbach } from '@brett-und-blatt/brezelbach';
import { describe, expect, it } from 'vitest';
import { OLDEST_NEEDS_GAMES, birthdayContext } from '../src/lib/brezelbachBirthday';
import { emptyBook, type Book, type PlayedGame } from '../src/lib/partiebuch';

const at = (y: number, m: number, d: number, h = 12): number => new Date(y, m - 1, d, h).getTime();
const born = at(2026, 11, 28);
const day = at(2027, 11, 28);
const weekStart = at(2027, 11, 25, 0);

const state = () => {
  const s = createBrezelbach();
  s.devices.a = { earned: 1e9, spent: 0, clicks: 1, bought: {}, lastTick: 0, days: {}, born };
  return s;
};

const played = (gameId: string, endedAt: number): PlayedGame => ({ id: `${gameId}-${endedAt}`, gameId, endedAt, durationMs: 300_000, mode: 'bots', seats: [], outcome: 'win' });
const book = (recent: PlayedGame[], stamps: Record<string, number> = {}): Book => ({ ...emptyBook(), recent, stamps });

describe('Wünsche zum Dorfgeburtstag aus dem Partiebuch (#958)', () => {
  it('außerhalb der Woche kein Kontext', () => {
    expect(birthdayContext(state(), book([played('skat', at(2027, 1, 1))]), at(2027, 6, 1))).toEqual({});
  });

  it('das Spiel mit der ältesten letzten Partie vor der Woche, erst ab drei Spielen', () => {
    const few = book([played('skat', at(2027, 3, 1)), played('uno', at(2027, 4, 1))]);
    expect(birthdayContext(state(), few, day).oldestGame).toBeUndefined();
    const b = book([played('uno', at(2027, 11, 20)), played('skat', at(2027, 3, 1)), played('tic-tac-toe', at(2027, 8, 1)), played('skat', at(2027, 2, 1))]);
    expect(OLDEST_NEEDS_GAMES).toBe(3);
    // skat wurde zuletzt am 1. März gespielt, tic-tac-toe am 1. August, uno am 20. November
    expect(birthdayContext(state(), b, day).oldestGame).toBe('skat');
  });

  it('Partien in der Geburtstagswoche selbst ändern den Wunsch nicht', () => {
    const before = book([played('uno', at(2027, 11, 20)), played('skat', at(2027, 3, 1)), played('tic-tac-toe', at(2027, 8, 1))]);
    const during = book([played('skat', weekStart + 3_600_000), ...before.recent]);
    expect(birthdayContext(state(), during, day).oldestGame).toBe(birthdayContext(state(), before, day).oldestGame);
  });

  it('ältere Spiele ohne Partie in der Liste zählen über den ersten Stempel; gleiche Zeit: kleinere Kennung', () => {
    const b = book([played('uno', at(2027, 11, 20)), played('tic-tac-toe', at(2027, 8, 1))], { 'skat/first': at(2026, 12, 1), 'checkers/first': at(2026, 12, 1) });
    expect(birthdayContext(state(), b, day).oldestGame).toBe('checkers');
  });

  it('eine Zunft, die vor der Woche noch nie besucht war', () => {
    const b = book([played('skat', at(2027, 3, 1)), played('uno', at(2027, 4, 1)), played('tic-tac-toe', at(2027, 5, 1))]);
    const ctx = birthdayContext(state(), b, day);
    expect(['baker', 'miller', 'merchant', 'innkeeper', 'monastery', 'court']).toContain(ctx.newGuild);
    expect(birthdayContext(state(), book([]), day)).toEqual({});
  });
});
