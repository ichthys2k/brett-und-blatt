import { describe, expect, it } from 'vitest';
import { addToRankBook, mergeRankBooks, parseRankBook, rankTotal, sanitizeRankBook } from '../src/lib/tafelRank';
import { rowsFor } from '../src/lib/passRecorder';

describe('Rangliste der Tafelrunde auf dem Gerät', () => {
  it('trennt Partien mit Menschen von Partien gegen Bots und summiert über Geräte', () => {
    let book = addToRankBook({}, 'geraet-a', { place: 1, players: 8, humans: 1 });
    book = addToRankBook(book, 'geraet-b', { place: 2, players: 4, humans: 2 });
    expect(rankTotal(book)).toMatchObject({ games: 2, wins: 1, points: 11 });
    expect(rankTotal(book, false)).toMatchObject({ games: 1, wins: 0, points: 3 });
  });
  it('gleicht zwei Stände ohne Doppelzählung ab', () => {
    const a = addToRankBook({}, 'geraet-a', { place: 1, players: 2, humans: 2 });
    const b = addToRankBook(a, 'geraet-a', { place: 2, players: 2, humans: 2 });
    expect(rankTotal(mergeRankBooks(a, b))).toMatchObject({ games: 2, points: 3 });
    expect(rankTotal(mergeRankBooks(b, a))).toMatchObject({ games: 2, points: 3 });
  });
  it('verwirft fremde Schlüssel und kaputten Text', () => {
    expect(sanitizeRankBook(JSON.parse('{"__proto__":{}, "constructor":{}, "!":{}}'))).toEqual({});
    expect(parseRankBook('kaputt')).toEqual({});
  });
  it('trägt den Platz jedes Sitzes ins Partiebuch ein (Hot-Seat)', () => {
    const rows = rowsFor({
      gameId: 'tafelrunde',
      sessionId: 's1',
      result: { kind: 'win', winners: [1] },
      seats: [{ kind: 'human', name: 'A', passId: 'p1' }, { kind: 'human', name: 'B', passId: 'p2' }],
      places: [2, 1],
      endedAt: 1,
      durationMs: 120_000,
    });
    expect(rows.map((r) => r.game.place)).toEqual([2, 1]);
  });
});
